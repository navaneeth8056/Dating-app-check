// Age-proximity, cross-gender rotation matcher.
//
// Criterion (per product decision): pairs are man↔woman only, chosen by nearest
// age, with no hard age cap. Equal ages are shuffled so the grouping isn't
// deterministic. No pair repeats across rounds; up to `maxRounds` rounds.
//
// This is a pure function — no DB, no side effects — so it's easy to test. Its
// output is turned into Round/Pairing rows by the caller (upload/generate step).

export type MatchParticipant = {
  id: string;
  age: number;
  gender: string;
};

export type MatchRound = {
  index: number;
  pairings: { aId: string; bId: string }[];
  sittingOutIds: string[];
};

type Side = "A" | "B";

/**
 * Normalize free-text gender into two sides.
 * female/woman -> "B", male/man -> "A". Unknown values fall back to "A" so the
 * matcher still runs; the generate step should surface unmatched/odd genders.
 */
export function genderSide(raw: string): Side {
  const g = (raw ?? "").trim().toLowerCase();
  if (g.startsWith("f") || g.startsWith("w")) return "B"; // female / woman
  return "A"; // male / man / unknown
}

// Deterministic-ish PRNG so a given seed reproduces the same shuffle.
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pairKey(x: string, y: string): string {
  return x < y ? `${x}|${y}` : `${y}|${x}`;
}

/**
 * Sort a side by age ascending, shuffling runs of equal age using `rng` so the
 * within-age-group order is random (not input order).
 */
function ageSortedShuffledEqual(people: MatchParticipant[], rng: () => number): MatchParticipant[] {
  const sorted = [...people].sort((a, b) => a.age - b.age);
  const out: MatchParticipant[] = [];
  let i = 0;
  while (i < sorted.length) {
    let j = i + 1;
    while (j < sorted.length && sorted[j].age === sorted[i].age) j++;
    const run = sorted.slice(i, j);
    for (let k = run.length - 1; k > 0; k--) {
      const r = Math.floor(rng() * (k + 1));
      [run[k], run[r]] = [run[r], run[k]];
    }
    out.push(...run);
    i = j;
  }
  return out;
}

export function generateAgeMatchedRounds(
  participants: MatchParticipant[],
  maxRounds: number,
  seed = 1
): MatchRound[] {
  const rng = mulberry32(seed);

  const sideA = ageSortedShuffledEqual(
    participants.filter((p) => genderSide(p.gender) === "A"),
    rng
  );
  const sideB = ageSortedShuffledEqual(
    participants.filter((p) => genderSide(p.gender) === "B"),
    rng
  );

  const ageOf = new Map(participants.map((p) => [p.id, p.age]));
  const used = new Set<string>();
  const rounds: MatchRound[] = [];

  for (let r = 0; r < maxRounds; r++) {
    const matched = new Set<string>();
    const pairings: { aId: string; bId: string }[] = [];

    // Walk everyone in age order; pair each unmatched person with the nearest
    // available opposite-side partner they haven't met yet.
    const everyone = [...sideA, ...sideB].sort((a, b) => a.age - b.age);

    for (const p of everyone) {
      if (matched.has(p.id)) continue;
      const opposite = genderSide(p.gender) === "A" ? sideB : sideA;

      let best: MatchParticipant | null = null;
      let bestGap = Infinity;
      for (const q of opposite) {
        if (matched.has(q.id)) continue;
        if (used.has(pairKey(p.id, q.id))) continue;
        const gap = Math.abs((ageOf.get(p.id) ?? 0) - (ageOf.get(q.id) ?? 0));
        if (gap < bestGap) {
          bestGap = gap;
          best = q;
          if (gap === 0) break; // can't do better
        }
      }

      if (best) {
        matched.add(p.id);
        matched.add(best.id);
        used.add(pairKey(p.id, best.id));
        // Keep A as aId, B as bId for consistency.
        const aId = genderSide(p.gender) === "A" ? p.id : best.id;
        const bId = genderSide(p.gender) === "A" ? best.id : p.id;
        pairings.push({ aId, bId });
      }
    }

    const sittingOutIds = participants
      .filter((p) => !matched.has(p.id))
      .map((p) => p.id);

    // Stop early if a round produced no new pairs (everyone has met everyone
    // possible on the opposite side).
    if (pairings.length === 0) break;

    rounds.push({ index: rounds.length, pairings, sittingOutIds });
  }

  return rounds;
}
