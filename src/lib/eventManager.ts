import { generateSchedule } from "./scheduler";
import { createRoom, createMeetingToken } from "./daily";
import type { ParticipantView, Round, SpeedEvent } from "./types";

/**
 * In-memory, single-process event store + authoritative timer loop.
 *
 * This is deliberately simple for the prototype: state lives in module memory
 * and the round clock is driven by setTimeout in the Node server process.
 * For production you'd move this to Postgres + Redis with a durable job/queue
 * driving the round transitions across instances. The shape of the logic,
 * however, is exactly what you'd keep.
 */

type Store = {
  events: Map<string, SpeedEvent>;
  timers: Map<string, ReturnType<typeof setTimeout>>;
};

// Survive Next.js dev hot-reloads by stashing the store on globalThis.
const g = globalThis as unknown as { __speedStore?: Store };
const store: Store =
  g.__speedStore ?? (g.__speedStore = { events: new Map(), timers: new Map() });

function genId(len = 8): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let s = "";
  for (let i = 0; i < len; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

function nameOf(event: SpeedEvent, id: string): string {
  return event.participants.find((p) => p.id === id)?.name ?? "Mystery date";
}

function clearTimer(eventId: string) {
  const t = store.timers.get(eventId);
  if (t) {
    clearTimeout(t);
    store.timers.delete(eventId);
  }
}

function scheduleNext(eventId: string, ms: number, fn: () => void) {
  clearTimer(eventId);
  store.timers.set(
    eventId,
    setTimeout(() => {
      store.timers.delete(eventId);
      fn();
    }, ms)
  );
}

// ---------- public API ----------

export function createEvent(overrides?: Partial<SpeedEvent["config"]>): SpeedEvent {
  const config = {
    roundSeconds: Number(process.env.ROUND_SECONDS ?? 30),
    breakSeconds: Number(process.env.BREAK_SECONDS ?? 8),
    maxRounds: Number(process.env.MAX_ROUNDS ?? 7),
    ...overrides,
  };

  const event: SpeedEvent = {
    id: genId(6),
    createdAt: Date.now(),
    status: "lobby",
    phase: "lobby",
    participants: [],
    rounds: [],
    currentRound: -1,
    phaseEndsAt: null,
    config,
  };
  store.events.set(event.id, event);
  return event;
}

export function getEvent(id: string): SpeedEvent | undefined {
  return store.events.get(id);
}

export function addParticipant(eventId: string, name: string) {
  const event = store.events.get(eventId);
  if (!event) throw new Error("Event not found");
  if (event.status !== "lobby") throw new Error("Event already started");

  const participant = { id: genId(8), name: name.trim() || "Anonymous", joinedAt: Date.now() };
  event.participants.push(participant);
  return participant;
}

export async function startEvent(eventId: string) {
  const event = store.events.get(eventId);
  if (!event) throw new Error("Event not found");
  if (event.status !== "lobby") return event;
  if (event.participants.length < 2) throw new Error("Need at least 2 participants");

  event.rounds = generateSchedule(
    event.participants.map((p) => p.id),
    event.config.maxRounds
  );
  event.status = "running";
  event.phase = "break"; // "preparing" state until round 0 rooms are ready
  event.phaseEndsAt = null;

  // Kick off round 0 (don't await — let it provision in the background).
  void beginRound(event.id, 0);
  return event;
}

async function provisionRound(event: SpeedEvent, round: Round) {
  const expSeconds = Math.floor((Date.now() + (event.config.roundSeconds + 60) * 1000) / 1000);

  for (let idx = 0; idx < round.pairings.length; idx++) {
    const pairing = round.pairings[idx];
    const roomName = `sd-${event.id}-r${round.index}-${idx}-${genId(4)}`;
    const room = await createRoom(roomName, expSeconds);
    pairing.roomName = room.name;
    pairing.roomUrl = room.url;

    const [tokenA, tokenB] = await Promise.all([
      createMeetingToken(room.name, nameOf(event, pairing.aId), expSeconds),
      createMeetingToken(room.name, nameOf(event, pairing.bId), expSeconds),
    ]);
    pairing.tokens = { [pairing.aId]: tokenA, [pairing.bId]: tokenB };
  }
}

async function beginRound(eventId: string, index: number) {
  const event = store.events.get(eventId);
  if (!event || event.status !== "running") return;

  event.currentRound = index;
  event.phase = "break"; // show "getting your date ready" while rooms provision
  event.phaseEndsAt = null;

  try {
    await provisionRound(event, event.rounds[index]);
  } catch (err) {
    console.error(`Failed to provision round ${index} for event ${eventId}:`, err);
    // Surface the failure by ending the event rather than hanging.
    finishEvent(eventId);
    return;
  }

  // Rooms ready -> start the date clock.
  event.phase = "date";
  event.phaseEndsAt = Date.now() + event.config.roundSeconds * 1000;
  scheduleNext(eventId, event.config.roundSeconds * 1000, () => endRound(eventId, index));
}

function endRound(eventId: string, index: number) {
  const event = store.events.get(eventId);
  if (!event || event.status !== "running") return;

  const isLast = index + 1 >= event.rounds.length;
  if (isLast) {
    finishEvent(eventId);
    return;
  }

  event.phase = "break";
  event.phaseEndsAt = Date.now() + event.config.breakSeconds * 1000;
  scheduleNext(eventId, event.config.breakSeconds * 1000, () => beginRound(eventId, index + 1));
}

function finishEvent(eventId: string) {
  const event = store.events.get(eventId);
  if (!event) return;
  clearTimer(eventId);
  event.status = "finished";
  event.phase = "finished";
  event.phaseEndsAt = null;
}

export function getParticipantView(eventId: string, participantId: string): ParticipantView {
  const event = store.events.get(eventId);
  if (!event) throw new Error("Event not found");

  const base: ParticipantView = {
    status: event.status,
    phase: event.phase,
    currentRound: event.currentRound,
    totalRounds: event.rounds.length,
    phaseEndsAt: event.phaseEndsAt,
    serverNow: Date.now(),
    assignment: null,
    note: "",
  };

  if (event.status === "lobby") {
    return { ...base, note: "Waiting for the host to start the event…" };
  }
  if (event.status === "finished") {
    return { ...base, note: "That's a wrap — thanks for dating! Fill out your feedback form." };
  }

  if (event.phase === "break") {
    return {
      ...base,
      note:
        event.currentRound < 1
          ? "Getting your first date ready…"
          : "Break — your next date starts in a moment",
    };
  }

  // phase === "date"
  const round = event.rounds[event.currentRound];
  if (!round) return { ...base, note: "Getting your date ready…" };

  if (round.sittingOutId === participantId) {
    return { ...base, note: "You're sitting out this round — grab some water! 💧" };
  }

  const pairing = round.pairings.find(
    (p) => p.aId === participantId || p.bId === participantId
  );
  if (!pairing || !pairing.roomUrl || !pairing.tokens) {
    return { ...base, note: "Getting your date ready…" };
  }

  const partnerId = pairing.aId === participantId ? pairing.bId : pairing.aId;
  return {
    ...base,
    assignment: {
      roomUrl: pairing.roomUrl,
      token: pairing.tokens[participantId],
      partnerName: nameOf(event, partnerId),
    },
    note: `Round ${event.currentRound + 1} of ${event.rounds.length}`,
  };
}

// Host-facing snapshot (names instead of raw ids, no tokens).
export function getHostView(eventId: string) {
  const event = store.events.get(eventId);
  if (!event) throw new Error("Event not found");

  return {
    id: event.id,
    status: event.status,
    phase: event.phase,
    currentRound: event.currentRound,
    totalRounds: event.rounds.length,
    phaseEndsAt: event.phaseEndsAt,
    serverNow: Date.now(),
    config: event.config,
    participants: event.participants.map((p) => ({ id: p.id, name: p.name })),
    currentPairings:
      event.phase === "date" && event.rounds[event.currentRound]
        ? event.rounds[event.currentRound].pairings.map((p) => ({
            a: nameOf(event, p.aId),
            b: nameOf(event, p.bId),
          }))
        : [],
    sittingOut:
      event.phase === "date" && event.rounds[event.currentRound]?.sittingOutId
        ? nameOf(event, event.rounds[event.currentRound].sittingOutId as string)
        : null,
  };
}
