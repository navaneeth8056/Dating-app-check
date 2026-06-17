import { randomUUID } from "crypto";
import { prisma } from "./db";
import { generateSchedule } from "./scheduler";

/**
 * Mode-specific operations.
 *  - PLANNED: people join with a personal access code (assigned at import).
 *  - INSTANT: people self-join with just a name; the host shuffles them into
 *    random pairings, then starts.
 * The live rotation runtime (eventEngine.ts) is shared by both.
 */

// Unambiguous alphabet (no 0/O/1/I) for human-typed access codes.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function genCode(len = 6): string {
  let s = "";
  for (let i = 0; i < len; i++) s += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  return s;
}

function newToken(): string {
  return randomUUID().replace(/-/g, "");
}

export async function getEventInfo(eventId: string) {
  const e = await prisma.event.findUnique({ where: { id: eventId } });
  if (!e) throw new Error("Event not found");
  return { id: e.id, name: e.name, mode: e.mode, status: e.status };
}

/** INSTANT self-join: create a participant from a name, return their token. */
export async function joinInstant(eventId: string, name: string) {
  const e = await prisma.event.findUnique({ where: { id: eventId } });
  if (!e) throw new Error("Event not found");
  if (e.mode !== "INSTANT") throw new Error("This event isn't open for self-join");
  if (e.status === "RUNNING" || e.status === "FINISHED") throw new Error("The event has already started");

  const p = await prisma.participant.create({
    data: { eventId, name: name.trim() || "Guest", accessToken: newToken() },
  });
  return { token: p.accessToken, name: p.name };
}

/** PLANNED join: resolve a personal access code to that participant's token. */
export async function joinByCode(eventId: string, code: string) {
  const c = code.trim().toUpperCase();
  if (!c) throw new Error("Enter your access code");
  const p = await prisma.participant.findFirst({ where: { eventId, accessCode: c } });
  if (!p) throw new Error("Invalid access code for this event");
  return { token: p.accessToken, name: p.name };
}

/** INSTANT shuffle: random pairings (no repeats), `rounds` dates per person. */
export async function shuffleInstant(eventId: string, rounds = 5) {
  const e = await prisma.event.findUnique({ where: { id: eventId } });
  if (!e) throw new Error("Event not found");
  if (e.mode !== "INSTANT") throw new Error("Shuffle is only for instant events");
  if (e.status === "RUNNING" || e.status === "FINISHED") throw new Error("The event has already started");

  const participants = await prisma.participant.findMany({ where: { eventId } });
  if (participants.length < 2) throw new Error("Need at least 2 participants");

  // Random order, then round-robin so everyone meets distinct people, no repeats.
  const ids = participants.map((p) => p.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  const schedule = generateSchedule(ids, rounds);

  await prisma.round.deleteMany({ where: { eventId } });
  for (const round of schedule) {
    const r = await prisma.round.create({ data: { eventId, index: round.index } });
    for (const pair of round.pairings) {
      await prisma.pairing.create({ data: { roundId: r.id, aId: pair.aId, bId: pair.bId } });
    }
    if (round.sittingOutId) {
      await prisma.pairing.create({ data: { roundId: r.id, aId: round.sittingOutId, bId: null } });
    }
  }

  await prisma.event.update({
    where: { id: eventId },
    data: { totalRounds: schedule.length, status: "LOBBY" },
  });

  return { rounds: schedule.length, participants: participants.length };
}
