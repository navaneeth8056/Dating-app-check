"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function Home() {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [joinId, setJoinId] = useState("");

  async function createEvent() {
    setCreating(true);
    try {
      const res = await fetch("/api/events", { method: "POST" });
      const data = await res.json();
      router.push(`/host/${data.id}`);
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="wrap">
      <div className="brand">
        Speed<span>Date</span> · rotation prototype
      </div>

      <div className="card">
        <h1>Timed 1:1 video rotation</h1>
        <p className="muted">
          A working slice of the event runtime: a host starts an event, participants
          join a lobby, and the server rotates everyone through timed one-on-one
          Daily video rooms — automatically leaving and joining each round, with no
          repeated pairings.
        </p>
        <div className="row" style={{ marginTop: 16 }}>
          <button className="btn" onClick={createEvent} disabled={creating}>
            {creating ? "Creating…" : "Host a new event"}
          </button>
          <span className="muted">You'll get a shareable join link for testers.</span>
        </div>
      </div>

      <div className="card">
        <h2>Join an existing event</h2>
        <p className="muted">Enter the event code your host shared with you.</p>
        <div className="row">
          <input
            className="field"
            placeholder="event code (e.g. a1b2c3)"
            value={joinId}
            onChange={(e) => setJoinId(e.target.value.trim())}
            style={{ maxWidth: 260 }}
          />
          <button
            className="btn secondary"
            disabled={!joinId}
            onClick={() => router.push(`/join/${joinId}`)}
          >
            Go to lobby
          </button>
        </div>
      </div>

      <p className="muted" style={{ marginTop: 24, fontSize: 13 }}>
        To test the rotation you need at least 2 participants. Open the join link in
        two different browsers (or one normal + one incognito window), join with two
        names, then hit <b>Start event</b> on the host screen.
      </p>
    </div>
  );
}
