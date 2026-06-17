// Pure helpers that turn a flat list of pairings into:
//  - a per-participant "your dates" list (ordered partner first names) for email
//  - a CSV export of the whole schedule
//
// Kept pure (plain inputs, string/array outputs) so they're unit-testable.

export type FlatPerson = { id: string; name: string; age: number };
export type FlatPairing = {
  roundIndex: number;
  a: FlatPerson;
  b: FlatPerson | null; // null = `a` sits out this round
};

export function firstName(full: string): string {
  return full.trim().split(/\s+/)[0] || full.trim();
}

/**
 * For each participant, the ordered list of the first names of the people they
 * are scheduled to date (round 1..N). This is what the email step will insert.
 */
export function computeParticipantDates(
  pairings: FlatPairing[],
  participants: { id: string; name: string }[]
): { id: string; name: string; dates: string[] }[] {
  const byId = new Map(participants.map((p) => [p.id, { id: p.id, name: p.name, dates: [] as { round: number; name: string }[] }]));

  for (const p of pairings) {
    if (!p.b) continue; // sit-out
    byId.get(p.a.id)?.dates.push({ round: p.roundIndex, name: firstName(p.b.name) });
    byId.get(p.b.id)?.dates.push({ round: p.roundIndex, name: firstName(p.a.name) });
  }

  return [...byId.values()].map((row) => ({
    id: row.id,
    name: row.name,
    dates: row.dates.sort((x, y) => x.round - y.round).map((d) => d.name),
  }));
}

function csvCell(v: string | number): string {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * CSV of the full schedule, one row per date, plus sit-out rows.
 */
export function buildPairingCsv(pairings: FlatPairing[]): string {
  const header = ["round", "person_a", "age_a", "person_b", "age_b", "age_gap"];
  const lines = [header.join(",")];

  const sorted = [...pairings].sort((x, y) => x.roundIndex - y.roundIndex);
  for (const p of sorted) {
    if (p.b) {
      lines.push(
        [
          p.roundIndex + 1,
          csvCell(p.a.name),
          p.a.age,
          csvCell(p.b.name),
          p.b.age,
          Math.abs(p.a.age - p.b.age),
        ].join(",")
      );
    } else {
      lines.push([p.roundIndex + 1, csvCell(p.a.name), p.a.age, "(sitting out)", "", ""].join(","));
    }
  }
  return lines.join("\n");
}
