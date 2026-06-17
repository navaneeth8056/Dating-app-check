"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import EventRoom from "@/components/EventRoom";

type Info = { name: string; mode: "PLANNED" | "INSTANT"; status: string };

export default function JoinPage() {
  const params = useParams<{ eventId: string }>();
  const eventId = params.eventId;

  const [info, setInfo] = useState<Info | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const saved = sessionStorage.getItem(`sd-token-${eventId}`);
    if (saved) setToken(saved);
    fetch(`/api/events/${eventId}/info`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => !d.error && setInfo(d as Info))
      .catch(() => {});
  }, [eventId]);

  async function join() {
    setBusy(true);
    setError("");
    try {
      const payload = info?.mode === "INSTANT" ? { name: value } : { code: value };
      const res = await fetch(`/api/events/${eventId}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not join.");
        return;
      }
      sessionStorage.setItem(`sd-token-${eventId}`, data.token);
      setToken(data.token);
    } catch {
      setError("Network error — is the server running?");
    } finally {
      setBusy(false);
    }
  }

  if (token) {
    return (
      <div className="wrap">
        <div className="brand">
          Speed<span>Date</span>
        </div>
        <EventRoom token={token} />
      </div>
    );
  }

  const isInstant = info?.mode === "INSTANT";
  return (
    <div className="wrap">
      <div className="brand">
        Speed<span>Date</span>
      </div>
      <div className="card" style={{ maxWidth: 460 }}>
        <h1>{info?.name ?? "Join the event"}</h1>
        <p className="muted">
          {isInstant ? "Enter your name to join the lobby." : "Enter the access code from your invite."}
        </p>
        <input
          className="field"
          placeholder={isInstant ? "Your name" : "Access code (e.g. K7P2QX)"}
          value={value}
          onChange={(e) => setValue(isInstant ? e.target.value : e.target.value.toUpperCase())}
          onKeyDown={(e) => e.key === "Enter" && value.trim() && join()}
        />
        {error && <p style={{ color: "var(--accent)", fontSize: 14 }}>{error}</p>}
        <button className="btn" style={{ marginTop: 8 }} disabled={busy || !value.trim()} onClick={join}>
          {busy ? "Joining…" : "Join"}
        </button>
      </div>
    </div>
  );
}
