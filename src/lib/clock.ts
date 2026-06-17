// Pure, side-effect-free projection of the event clock.
//
// The DB stores only an anchor: `currentRound` and `roundStartedAt` (when that
// round's DATE phase began). From that plus the round/break durations we can
// always derive the true current round and phase — so the event survives a
// server restart, and any number of clients/instances compute the same state.

export type Phase = "DATE" | "BREAK" | "FINISHED";

export type ClockInput = {
  roundStartedAtMs: number; // anchor: start of `currentRound` DATE phase
  nowMs: number;
  roundSeconds: number;
  breakSeconds: number;
  currentRound: number; // last persisted round index (>= 0)
  totalRounds: number;
};

export type ClockResult = {
  round: number; // the round that should be live now
  phase: Phase;
  phaseEndsAtMs: number | null; // when the current phase ends (null when FINISHED)
  // Anchor for `round` — persist this as roundStartedAt when `round` advanced.
  roundStartedAtMs: number;
  // Round whose Daily rooms should be provisioned now (during a break), or null.
  roundToProvision: number | null;
};

/**
 * Project the authoritative clock forward from the stored anchor.
 *
 * Walks whole round+break cycles until it lands in the cycle that contains
 * `nowMs`. Handles the server being asleep for several rounds (it advances
 * multiple cycles in one call).
 */
export function projectClock(input: ClockInput): ClockResult {
  const { nowMs, roundSeconds, breakSeconds, totalRounds } = input;
  const roundMs = roundSeconds * 1000;
  const breakMs = breakSeconds * 1000;
  const cycleMs = roundMs + breakMs;

  let round = input.currentRound;
  let startMs = input.roundStartedAtMs;

  // Guard against bad input.
  if (totalRounds <= 0) {
    return { round: 0, phase: "FINISHED", phaseEndsAtMs: null, roundStartedAtMs: startMs, roundToProvision: null };
  }

  // Walk forward cycle by cycle.
  // Bounded by totalRounds iterations.
  for (let guard = 0; guard <= totalRounds + 1; guard++) {
    const elapsed = nowMs - startMs;

    if (elapsed < roundMs) {
      // Inside this round's DATE phase.
      return {
        round,
        phase: "DATE",
        phaseEndsAtMs: startMs + roundMs,
        roundStartedAtMs: startMs,
        roundToProvision: null, // this round is already live/provisioned
      };
    }

    if (elapsed < cycleMs) {
      // In the BREAK after `round`.
      const isLast = round + 1 >= totalRounds;
      return {
        round,
        phase: "BREAK",
        phaseEndsAtMs: startMs + cycleMs,
        roundStartedAtMs: startMs,
        // Pre-provision the next round during the break (unless this was the last).
        roundToProvision: isLast ? null : round + 1,
      };
    }

    // Past this whole cycle — advance to the next round.
    if (round + 1 >= totalRounds) {
      return {
        round: totalRounds - 1,
        phase: "FINISHED",
        phaseEndsAtMs: null,
        roundStartedAtMs: startMs,
        roundToProvision: null,
      };
    }
    round += 1;
    startMs += cycleMs;
  }

  // Unreachable in practice; safe fallback.
  return {
    round: totalRounds - 1,
    phase: "FINISHED",
    phaseEndsAtMs: null,
    roundStartedAtMs: startMs,
    roundToProvision: null,
  };
}
