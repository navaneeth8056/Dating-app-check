"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function Home() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [hostId, setHostId] = useState("");

  async function createEvent(mode: "PLANNED" | "INSTANT") {
    setBusy(true);
    try {
      const res = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, mode }),
      });
      const data = await res.json();
      router.push(`/host/${data.id}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="wrap">
      <div className="brand">
        Speed<span>Date</span> · organizer
      </div>

      <div className="card">
        <h1>Create an event</h1>
        <div className="row" style={{ marginTop: 12 }}>
          <input
            className="field"
            placeholder="Event name (e.g. Vegan Date Night)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            style={{ maxWidth: 320 }}
          />
        </div>
        <div className="row" style={{ marginTop: 8 }}>
          <button className="btn" disabled={busy} onClick={() => createEvent("PLANNED")}>
            Planned event
          </button>
          <button className="btn secondary" disabled={busy} onClick={() => createEvent("INSTANT")}>
            Instant event
          </button>
        </div>
        <p className="muted" style={{ marginTop: 10, fontSize: 13 }}>
          <b>Planned:</b> upload a list → generate pairs → people join with a personal access code.
          <br />
          <b>Instant:</b> share one link → people self-join → you shuffle &amp; start.
        </p>
      </div>

      <div className="card">
        <h2>Open an existing host console</h2>
        <div className="row">
          <input
            className="field"
            placeholder="event id"
            value={hostId}
            onChange={(e) => setHostId(e.target.value.trim())}
            style={{ maxWidth: 320 }}
          />
          <button className="btn secondary" disabled={!hostId} onClick={() => router.push(`/host/${hostId}`)}>
            Open
          </button>
        </div>
      </div>
    </div>
  );
}
