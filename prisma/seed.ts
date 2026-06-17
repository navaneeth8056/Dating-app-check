import { PrismaClient } from "@prisma/client";
import { randomUUID } from "crypto";
import { generateAgeMatchedRounds, type MatchParticipant } from "../src/lib/ageMatcher";

// Seeds a ready-to-run event so you can test the runtime + the age-proximity /
// cross-gender matcher before the upload UI exists.

const prisma = new PrismaClient();

const PEOPLE: { name: string; age: number; gender: string }[] = [
  { name: "Aanya", age: 24, gender: "female" },
  { name: "Rohan", age: 26, gender: "male" },
  { name: "Meera", age: 29, gender: "female" },
  { name: "Vikram", age: 31, gender: "male" },
  { name: "Sara", age: 23, gender: "female" },
  { name: "Arjun", age: 27, gender: "male" },
];

async function main() {
  const ROUND_SECONDS = Number(process.env.ROUND_SECONDS ?? 30);
  const BREAK_SECONDS = Number(process.env.BREAK_SECONDS ?? 8);

  const event = await prisma.event.create({
    data: { name: "Seed Test Event", status: "LOBBY", roundSeconds: ROUND_SECONDS, breakSeconds: BREAK_SECONDS },
  });

  const created = [];
  for (const person of PEOPLE) {
    const p = await prisma.participant.create({
      data: {
        eventId: event.id,
        name: person.name,
        email: `${person.name.toLowerCase()}@example.com`,
        age: person.age,
        gender: person.gender,
        accessToken: randomUUID().replace(/-/g, ""),
      },
    });
    created.push(p);
  }

  const matchInput: MatchParticipant[] = created.map((p) => ({ id: p.id, age: p.age ?? 0, gender: p.gender ?? "" }));
  const schedule = generateAgeMatchedRounds(matchInput, 5);

  for (const round of schedule) {
    const r = await prisma.round.create({ data: { eventId: event.id, index: round.index } });
    for (const pair of round.pairings) {
      await prisma.pairing.create({ data: { roundId: r.id, aId: pair.aId, bId: pair.bId } });
    }
    for (const sid of round.sittingOutIds) {
      await prisma.pairing.create({ data: { roundId: r.id, aId: sid, bId: null } });
    }
  }

  await prisma.event.update({ where: { id: event.id }, data: { totalRounds: schedule.length } });

  const base = process.env.APP_BASE_URL ?? "http://localhost:3000";
  console.log("\nSeeded event:", event.name, " rounds:", schedule.length, " people:", created.length);
  console.log("Host console: " + base + "/host/" + event.id + "\n");
  console.log("Participant links:");
  for (const p of created) {
    console.log("  " + p.name + " (" + p.age + ", " + p.gender + ")  " + base + "/e/" + p.accessToken);
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
