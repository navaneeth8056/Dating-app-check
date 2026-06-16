// Shared types for the speed-dating rotation prototype.

export type Participant = {
  id: string;
  name: string;
  joinedAt: number;
};

// A single 1:1 pairing within a round.
export type Pairing = {
  aId: string;
  bId: string;
  // Daily room info, populated lazily when the round actually begins.
  roomName?: string;
  roomUrl?: string;
  // Per-participant Daily meeting tokens.
  tokens?: Record<string, string>; // participantId -> token
};

export type Round = {
  index: number;
  pairings: Pairing[];
  sittingOutId: string | null; // participant with a "bye" this round (odd headcount)
};

export type EventPhase = "lobby" | "date" | "break" | "finished";

export type SpeedEvent = {
  id: string;
  createdAt: number;
  status: "lobby" | "running" | "finished";
  phase: EventPhase;
  participants: Participant[];
  rounds: Round[];
  currentRound: number; // -1 while in lobby
  phaseEndsAt: number | null; // epoch ms when the current date/break phase ends
  config: {
    roundSeconds: number;
    breakSeconds: number;
    maxRounds: number;
  };
};

// What a single participant's client needs to render right now.
export type ParticipantView = {
  status: SpeedEvent["status"];
  phase: EventPhase;
  currentRound: number;
  totalRounds: number;
  phaseEndsAt: number | null;
  serverNow: number;
  // The room to be in right now, or null (lobby / break / sitting out / finished).
  assignment: {
    roomUrl: string;
    token: string;
    partnerName: string;
  } | null;
  // Human-readable note for the banner ("Break", "Sitting out this round", etc.)
  note: string;
};
