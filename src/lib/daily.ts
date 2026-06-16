// Server-side Daily REST helpers.
// Docs: https://docs.daily.co/reference/rest-api
//
// The API key is read from process.env.DAILY_API_KEY and is NEVER sent to the
// browser. Clients only ever receive a room URL + a short-lived meeting token.

const DAILY_API = "https://api.daily.co/v1";

function apiKey(): string {
  const key = process.env.DAILY_API_KEY;
  if (!key) {
    throw new Error(
      "DAILY_API_KEY is not set. Copy .env.local.example to .env.local and add your key."
    );
  }
  return key;
}

async function dailyFetch(path: string, body: unknown) {
  const res = await fetch(`${DAILY_API}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Daily API ${path} failed (${res.status}): ${text}`);
  }
  return res.json();
}

/**
 * Create a private room that auto-expires shortly after the round ends.
 * Returns { name, url }.
 */
export async function createRoom(name: string, expEpochSeconds: number) {
  const data = await dailyFetch("/rooms", {
    name,
    privacy: "private",
    properties: {
      exp: expEpochSeconds,
      enable_prejoin_ui: false,
      enable_chat: true,
      start_video_off: false,
      start_audio_off: false,
      eject_at_room_exp: true,
    },
  });
  return { name: data.name as string, url: data.url as string };
}

/**
 * Mint a meeting token that lets one named participant into one private room
 * until the room expires.
 */
export async function createMeetingToken(
  roomName: string,
  userName: string,
  expEpochSeconds: number
): Promise<string> {
  const data = await dailyFetch("/meeting-tokens", {
    properties: {
      room_name: roomName,
      user_name: userName,
      exp: expEpochSeconds,
      is_owner: false,
    },
  });
  return data.token as string;
}
