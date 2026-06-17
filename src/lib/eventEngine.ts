import { prisma } from "./db";
import { projectClock, type Phase } from "./clock";
import { createRoom, createMeetingToken } from "./daily";

/**
 * DB-backed event engine (runtime core). State of record lives in Postgres; the
 * round clock is derived from the Event anchor via projectClock, so it survives
 * restarts. Round advance + Daily provisioning are idempotent via a
 * transaction-scoped Postgres advisory lock.
 *
 * Setup/admin operations live in eventAdmin.ts; mode ops in eventModes.ts.
 */

export type ParticipantView = {
  status: string;
  phase: Phase | "LOBBY";
  currentRound: number;
  totalRounds: number;
  phaseEndsAtMs: number | null;
  serverNowMs: number;
  participant: { name: string };
  assignment: { roomUrl: string; token: string; partnerName: string } | null;
  note: string;
};

export function lockKey(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h & 0x7fffffff) >>> 0;
}

/** Create the Daily room + tokens for every pairing in a round that lacks them. */
export async function provisionRound(eventId: string, roundIndex: number): Promise<void> {
  const round = await prisma.round.findUnique({
    where: { eventId_index: { eventId, index: roundIndex } },
    include: { pairings: { include: { a: true, b: true } } },
  });
  if (!round) return;

  const pending = round.pairings.filter((p) => p.bId && !p.roomUrl);
  if (pending.length === 0) return;

  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) return;

  await prisma.$transaction(
    async (tx) => {
      const key = lockKey(`${eventId}:provision:${roundIndex}`);
      const rows = await tx.$queryRaw<{ locked: boolean }[]>`SELECT pg_try_advisory_xact_lock(${key}) AS locked`;
      if (!rows[0]?.locked) return;

      // Long expiry so Daily's built-in "meeting will end in…" banner never
      // shows during a date — our own server clock controls round timing.
      const expSeconds = Math.floor(Date.now() / 1000) + 6 * 3600;
      for (const p of pending) {
        const fresh = await tx.pairing.findUnique({ where: { id: p.id } });
        if (!fresh || fresh.roomUrl || !p.bId) continue;

        const roomName = `sd-${eventId.slice(-6)}-r${roundIndex}-${p.id.slice(-6)}`.toLowerCase();
        const room = await createRoom(roomName, expSeconds);
        const [aToken, bToken] = await Promise.all([
          createMeetingToken(room.name, p.a.name, expSeconds),
          createMeetingToken(room.name, p.b!.name, expSeconds),
        ]);
        await tx.pairing.update({
          where: { id: p.id },
          data: { roomName: room.name, roomUrl: room.url, aToken, bToken },
        });
      }
    },
    { timeout: 120000, maxWait: 10000 }
  );
}

export async function startEvent(eventId: string) {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: { participants: true, rounds: true },
  });
  if (!event) throw new Error("Event not found");
  if (event.status === "RUNNING" || event.status === "FINISHED") return event;
  if (event.rounds.length === 0) throw new Error("No rounds — generate or shuffle the pairs first");
  if (event.participants.length < 2) throw new Error("Need at least 2 participants");

  await provisionRound(eventId, 0);

  return prisma.event.update({
    where: { id: eventId },
    data: { status: "RUNNING", phase: "DATE", totalRounds: event.rounds.length, currentRound: 0, roundStartedAt: new Date() },
  });
}

/** Reconcile the persisted Event with the derived clock; provision as needed. */
export async function ensureProgress(eventId: string) {
  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event || event.status !== "RUNNING" || !event.roundStartedAt) return event;

  const proj = projectClock({
    roundStartedAtMs: event.roundStartedAt.getTime(),
    nowMs: Date.now(),
    roundSeconds: event.roundSeconds,
    breakSeconds: event.breakSeconds,
    currentRound: event.currentRound,
    totalRounds: event.totalRounds,
  });

  if (proj.phase === "FINISHED") {
    if (event.status !== "FINISHED") {
      await prisma.event.update({
        where: { id: eventId },
        data: { status: "FINISHED", phase: "FINISHED", currentRound: proj.round },
      });
    }
    return prisma.event.findUnique({ where: { id: eventId } });
  }

  if (proj.round !== event.currentRound || event.phase !== proj.phase) {
    await prisma.event.update({
      where: { id: eventId },
      data: { currentRound: proj.round, phase: proj.phase, roundStartedAt: new Date(proj.roundStartedAtMs) },
    });
  }

  if (proj.phase === "DATE") await provisionRound(eventId, proj.round);
  else if (proj.phase === "BREAK" && proj.roundToProvision !== null) await provisionRound(eventId, proj.roundToProvision);

  return prisma.event.findUnique({ where: { id: eventId } });
}

export async function getParticipantViewByToken(token: string): Promise<ParticipantView> {
  const participant = await prisma.participant.findUnique({ where: { accessToken: token }, include: { event: true } });
  if (!participant) throw new Error("Invalid access link");

  const eventId = participant.eventId;
  await ensureProgress(eventId);
  const event = (await prisma.event.findUnique({ where: { id: eventId } }))!;

  const base: ParticipantView = {
    status: event.status,
    phase: event.phase,
    currentRound: event.currentRound,
    totalRounds: event.totalRounds,
    phaseEndsAtMs: null,
    serverNowMs: Date.now(),
    participant: { name: participant.name },
    assignment: null,
    note: "",
  };

  if (event.status === "DRAFT" || event.status === "LOBBY")
    return { ...base, note: "You're checked in. Waiting for the host to start the event…" };
  if (event.status === "FINISHED") return { ...base, note: "That's a wrap — thanks for coming!" };

  const proj = projectClock({
    roundStartedAtMs: event.roundStartedAt!.getTime(),
    nowMs: Date.now(),
    roundSeconds: event.roundSeconds,
    breakSeconds: event.breakSeconds,
    currentRound: event.currentRound,
    totalRounds: event.totalRounds,
  });
  base.phaseEndsAtMs = proj.phaseEndsAtMs;

  if (proj.phase === "BREAK") return { ...base, note: "Break — your next date starts in a moment." };

  const pairing = await prisma.pairing.findFirst({
    where: { round: { eventId, index: proj.round }, OR: [{ aId: participant.id }, { bId: participant.id }] },
    include: { a: true, b: true },
  });

  if (!pairing || (pairing.aId === participant.id && !pairing.bId))
    return { ...base, note: "You're sitting out this round — hang tight, more dates coming." };
  if (!pairing.roomUrl) return { ...base, note: "Getting your date ready…" };

  const isA = pairing.aId === participant.id;
  const partner = isA ? pairing.b : pairing.a;
  return {
    ...base,
    assignment: {
      roomUrl: pairing.roomUrl,
      token: (isA ? pairing.aToken : pairing.bToken) ?? "",
      partnerName: partner?.name ?? "your date",
    },
    note: `Round ${proj.round + 1} of ${event.totalRounds}`,
  };
}

export async function getHostView(eventId: string) {
  await ensureProgress(eventId);
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: { participants: true, _count: { select: { rounds: true } } },
  });
  if (!event) throw new Error("Event not found");

  let currentPairings: { a: string; b: string }[] = [];
  let sittingOut: string[] = [];
  if (event.status === "RUNNING" && event.phase === "DATE") {
    const pairings = await prisma.pairing.findMany({
      where: { round: { eventId, index: event.currentRound } },
      include: { a: true, b: true },
    });
    currentPairings = pairings.filter((p) => p.bId).map((p) => ({ a: p.a.name, b: p.b!.name }));
    sittingOut = pairings.filter((p) => !p.bId).map((p) => p.a.name);
  }

  return {
    id: event.id,
    name: event.name,
    status: event.status,
    phase: event.phase,
    currentRound: event.currentRound,
    totalRounds: event.totalRounds,
    roundSeconds: event.roundSeconds,
    breakSeconds: event.breakSeconds,
    serverNowMs: Date.now(),
    participantCount: event.participants.length,
    roundsLoaded: event._count.rounds,
    currentPairings,
    sittingOut,
  };
}
