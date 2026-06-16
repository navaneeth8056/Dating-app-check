"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import EventRoom from "@/components/EventRoom";

export default function JoinPage() {
  const params = useParams<{ eventId: string }>();
  const eventId = params.eventId;

  const [participantId, setParticipantId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Re-use an existing identity for this event if the tab was reloaded.
  useEffect(() => {
    const saved = sessionStorage.getItem(`sd-pid-${eventId}`);
    if (saved) setParticipantId(saved);
  }, [eventId]);

  async function join() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/events/${eventId}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not join the event.");
        return;
      }
      sessionStorage.setItem(`sd-pid-${eventId}`, data.participantId);
      setParticipantId(data.participantId);
    } catch {
      setError("Network error — is the dev server running?");
    } finally {
      setBusy(false);
    }
  }

  if (participantId) {
    return (
      <div className="wrap">
        <div className="brand">
          Speed<span>Date</span>
        </div>
        <EventRoom eventId={eventId} participantId={participantId} />
      </div>
    );
  }

  return (
    <div className="wrap">
      <div className="brand">
        Speed<span>Date</span>
      </div>
      <div className="card" style={{ maxWidth: 460 }}>
        <h1>Join the event</h1>
        <p className="muted">
          Event code <span className="code">{eventId}</span>. Enter a display name —
          your dates will see this.
        </p>
        <input
          className="field"
          placeholder="Your name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && name.trim() && join()}
        />
        {error && (
          <p style={{ color: "var(--accent)", fontSize: 14 }}>{error}</p>
        )}
        <button
          className="btn"
          style={{ marginTop: 8 }}
          disabled={busy || !name.trim()}
          onClick={join}
        >
          {busy ? "Joining…" : "Enter lobby"}
        </button>
      </div>
    </div>
  );
}
