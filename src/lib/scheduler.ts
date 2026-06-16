import type { Round } from "./types";

/**
 * Round-robin schedule via the "circle method".
 *
 * Guarantees that, over (n-1) rounds, every participant meets every other
 * participant exactly once and no pair ever repeats. Each round is a perfect
 * matching of the group (at most one person sits out, when the headcount is odd).
 *
 * This is the *rotation* problem only. A real event would first build the set of
 * allowed pairings from the compatibility-matching step and then schedule within
 * that constraint graph (a harder optimization). Here we simply rotate everyone
 * through everyone, which is what you want to demo the runtime.
 */
export function generateSchedule(participantIds: string[], maxRounds: number): Round[] {
  const ids: (string | null)[] = [...participantIds];

  // Odd number of people -> add a phantom "bye" slot.
  if (ids.length % 2 === 1) ids.push(null);

  const n = ids.length;
  if (n < 2) return [];

  const totalRounds = Math.min(maxRounds, n - 1);
  const rounds: Round[] = [];

  // Working array we rotate each round (first element stays fixed).
  let arr = [...ids];

  for (let r = 0; r < totalRounds; r++) {
    const pairings: Round["pairings"] = [];
    let sittingOutId: string | null = null;

    for (let i = 0; i < n / 2; i++) {
      const a = arr[i];
      const b = arr[n - 1 - i];
      if (a === null || b === null) {
        sittingOutId = a === null ? b : a;
        continue;
      }
      pairings.push({ aId: a, bId: b });
    }

    rounds.push({ index: r, pairings, sittingOutId });

    // Rotate: keep arr[0] fixed, move the rest clockwise by one.
    const fixed = arr[0];
    const rest = arr.slice(1);
    rest.unshift(rest.pop()!);
    arr = [fixed, ...rest];
  }

  return rounds;
}
