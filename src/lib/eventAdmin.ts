import { prisma } from "./db";
import { generateAgeMatchedRounds, type MatchParticipant } from "./ageMatcher";
import { computeParticipantDates, buildPairingCsv, type FlatPairing } from "./pairingViews";
import { genCode } from "./eventModes";
import type { NewParticipant } from "./participantImport";

/**
 * Setup / organizer operations for PLANNED events: import participants (assigning
 * a personal access code), generate the rotation, preview, per-person date lists,
 * and CSV export. Instant-mode ops live in `eventModes.ts`; the runtime in
 * `eventEngine.ts`.
 */

function newToken(): string {
  // Token used internally for state polling after the person joins with their code.
  return (
    Math.random().toString(36).slice(2) +
    Math.random().toString(36).slice(2) +
    Date.now().toString(36)
  );
}

async function assertEditable(eventId: string) {
  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) throw new Error("Event not found");
  if (event.status === "RUNNING" || event.status === "FINISHED") {
    throw new Error("Event already started — can't change participants or pairings");
  }
  return event;
}

/** Insert uploaded participants, skipping emails already in the event. */
export async function importParticipants(eventId: string, list: NewParticipant[]) {
  await assertEditable(eventId);

  const existing = await prisma.participant.findMany({ where: { eventId }, select: { email: true } });
  const have = new Set(existing.filter((e) => e.email).map((e) => e.email!.toLowerCase()));

  let created = 0;
  let skipped = 0;
  for (const p of list) {
    if (have.has(p.email.toLowerCase())) {
      skipped++;
      continue;
    }
    have.add(p.email.toLowerCase());
    await prisma.participant.create({
      data: {
        eventId,
        name: p.name,
        email: p.email,
        age: p.age,
        gender: p.gender,
        phone: p.phone,
        details: (p.details ?? {}) as object,
        accessCode: genCode(),
        accessToken: newToken(),
      },
    });
    created++;
  }
  return { created, skipped, total: created + existing.length };
}

/** Testing helper: add N random, age/gender-varied participants (with codes). */
export async function addSampleParticipants(eventId: string, n: number) {
  await assertEditable(eventId);
  const first = ["Aanya", "Rohan", "Meera", "Vikram", "Sara", "Arjun", "Diya", "Kabir", "Isha", "Neel", "Tara", "Veer"];
  let created = 0;
  for (let i = 0; i < n; i++) {
    const gender = i % 2 === 0 ? "male" : "female";
    await prisma.participant.create({
      data: {
        eventId,
        name: `${first[i % first.length]}${i}`,
        email: `test_${Date.now()}_${i}@example.com`,
        age: 22 + Math.floor(Math.random() * 18),
        gender,
        details: {},
        accessCode: genCode(),
        accessToken: newToken(),
      },
    });
    created++;
  }
  return { created };
}

/** Build (or rebuild) the rotation. `rounds` = dates per person (default 5). */
export async function generateRotation(eventId: string, rounds = 5) {
  await assertEditable(eventId);

  const participants = await prisma.participant.findMany({ where: { eventId } });
  if (participants.length < 2) throw new Error("Need at least 2 participants");

  const matchInput: MatchParticipant[] = participants.map((p) => ({
    id: p.id,
    age: p.age ?? 0,
    gender: p.gender ?? "",
  }));
  const schedule = generateAgeMatchedRounds(matchInput, rounds);

  await prisma.round.deleteMany({ where: { eventId } });
  for (const round of schedule) {
    const r = await prisma.round.create({ data: { eventId, index: round.index } });
    for (const pair of round.pairings) {
      await prisma.pairing.create({ data: { roundId: r.id, aId: pair.aId, bId: pair.bId } });
    }
    for (const sid of round.sittingOutIds) {
      await prisma.pairing.create({ data: { roundId: r.id, aId: sid, bId: null } });
    }
  }

  await prisma.event.update({
    where: { id: eventId },
    data: { totalRounds: schedule.length, status: "LOBBY" },
  });

  return { rounds: schedule.length, participants: participants.length };
}

async function getFlatPairings(eventId: string): Promise<FlatPairing[]> {
  const rounds = await prisma.round.findMany({
    where: { eventId },
    orderBy: { index: "asc" },
    include: { pairings: { include: { a: true, b: true } } },
  });
  const flat: FlatPairing[] = [];
  for (const r of rounds) {
    for (const p of r.pairings) {
      flat.push({
        roundIndex: r.index,
        a: { id: p.a.id, name: p.a.name, age: p.a.age ?? 0 },
        b: p.b ? { id: p.b.id, name: p.b.name, age: p.b.age ?? 0 } : null,
      });
    }
  }
  return flat;
}

export async function getSchedulePreview(eventId: string) {
  const flat = await getFlatPairings(eventId);
  const byRound = new Map<number, { a: string; aAge: number; b: string; bAge: number; gap: number }[]>();
  const sitouts = new Map<number, string[]>();

  for (const p of flat) {
    if (p.b) {
      const arr = byRound.get(p.roundIndex) ?? [];
      arr.push({ a: p.a.name, aAge: p.a.age, b: p.b.name, bAge: p.b.age, gap: Math.abs(p.a.age - p.b.age) });
      byRound.set(p.roundIndex, arr);
    } else {
      const arr = sitouts.get(p.roundIndex) ?? [];
      arr.push(p.a.name);
      sitouts.set(p.roundIndex, arr);
    }
  }

  const allGaps = flat.filter((p) => p.b).map((p) => Math.abs(p.a.age - p.b!.age));
  const avgGap = allGaps.length ? allGaps.reduce((s, g) => s + g, 0) / allGaps.length : 0;

  const rounds = [...byRound.keys()].sort((a, b) => a - b).map((idx) => ({
    index: idx,
    pairs: byRound.get(idx) ?? [],
    sittingOut: sitouts.get(idx) ?? [],
  }));

  return { rounds, totalPairs: allGaps.length, avgAgeGap: Number(avgGap.toFixed(2)) };
}

export async function getParticipantsAdmin(eventId: string, baseUrl: string) {
  const participants = await prisma.participant.findMany({ where: { eventId }, orderBy: { name: "asc" } });
  const flat = await getFlatPairings(eventId);
  const dates = computeParticipantDates(flat, participants.map((p) => ({ id: p.id, name: p.name })));
  const dateMap = new Map(dates.map((d) => [d.id, d.dates]));

  return participants.map((p) => ({
    id: p.id,
    name: p.name,
    email: p.email,
    age: p.age,
    gender: p.gender,
    accessCode: p.accessCode,
    // Internal post-join link; planned participants normally enter via /join + code.
    link: `${baseUrl}/e/${p.accessToken}`,
    dates: dateMap.get(p.id) ?? [],
  }));
}

export async function exportPairingsCsv(eventId: string): Promise<string> {
  const flat = await getFlatPairings(eventId);
  return buildPairingCsv(flat);
}
