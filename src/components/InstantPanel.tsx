"use client";

import { useCallback, useEffect, useState } from "react";

type Person = { id: string; name: string; dates: string[] };
type Schedule = {
  rounds: { index: number; pairs: { a: string; b: string }[]; sittingOut: string[] }[];
  totalPairs: number;
};

// Instant-mode host UI: share one link, watch the lobby fill, shuffle, then the
// page's Start button begins the rotation.
export default function InstantPanel({ eventId, started }: { eventId: string; started: boolean }) {
  const [people, setPeople] = useState<Person[]>([]);
  const [schedule, setSchedule] = useState<Schedule | null>(null);
  const [joinUrl, setJoinUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setJoinUrl(`${window.location.origin}/join/${eventId}`);
  }, [eventId]);

  const refresh = useCallback(async () => {
    try {
      const [p, s] = await Promise.all([
        fetch(`/api/events/${eventId}/participants`, { cache: "no-store" }).then((r) => r.json()),
        fetch(`/api/events/${eventId}/schedule`, { cache: "no-store" }).then((r) => r.json()),
      ]);
      if (Array.isArray(p)) setPeople(p);
      if (s && !s.error) setSchedule(s);
    } catch {
      /* transient network error — retry next tick */
    }
  }, [eventId]);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 2000);
    return () => clearInterval(t);
  }, [refresh]);

  async function shuffle() {
    setBusy(true);
    try {
      await fetch(`/api/events/${eventId}/shuffle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rounds: 5 }),
      });
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  function copy() {
    navigator.clipboard.writeText(joinUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  return (
    <>
      {!started && (
        <div className="card">
          <h2>1 · Share the join link</h2>
          <p className="muted" style={{ fontSize: 13 }}>Anyone with this link can enter their name and join the lobby.</p>
          <div className="row">
            <input className="field" readOnly value={joinUrl} style={{ maxWidth: 420 }} />
            <button className="btn secondary" onClick={copy}>{copied ? "Copied!" : "Copy link"}</button>
          </div>

          <h2 style={{ marginTop: 20 }}>2 · Shuffle into pairs</h2>
          <p className="muted" style={{ fontSize: 13 }}>Random pairings, up to 5 dates each, no repeats. Re-shuffle any time before you start.</p>
          <button className="btn" disabled={busy || people.length < 2} onClick={shuffle}>
            {busy ? "Shuffling…" : "Shuffle"}
          </button>
          {people.length < 2 && <span className="muted" style={{ marginLeft: 10 }}>Waiting for people to join…</span>}
        </div>
      )}

      <div className="card">
        <h2>In the lobby <span className="muted" style={{ fontWeight: 400 }}>({people.length})</span></h2>
        {people.length ? (
          <div className="people">
            {people.map((p) => (
              <div className="person" key={p.id}>{p.name}</div>
            ))}
          </div>
        ) : (
          <p className="muted">No one has joined yet.</p>
        )}
      </div>

      {schedule && schedule.totalPairs > 0 && (
        <div className="card">
          <h2>Shuffled pairings</h2>
          {schedule.rounds.map((r) => (
            <div key={r.index} style={{ marginTop: 10 }}>
              <div className="muted" style={{ fontSize: 13, marginBottom: 4 }}>
                Round {r.index + 1}{r.sittingOut.length ? ` · sitting out: ${r.sittingOut.join(", ")}` : ""}
              </div>
              <div className="grid">
                {r.pairs.map((p, i) => (
                  <div className="pair" key={i}>{p.a} <span className="muted">×</span> {p.b}</div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
