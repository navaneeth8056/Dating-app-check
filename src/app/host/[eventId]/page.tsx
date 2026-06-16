"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import Countdown from "@/components/Countdown";

type HostView = {
  id: string;
  status: "lobby" | "running" | "finished";
  phase: "lobby" | "date" | "break" | "finished";
  currentRound: number;
  totalRounds: number;
  phaseEndsAt: number | null;
  serverNow: number;
  config: { roundSeconds: number; breakSeconds: number; maxRounds: number };
  participants: { id: string; name: string }[];
  currentPairings: { a: string; b: string }[];
  sittingOut: string | null;
  error?: string;
};

export default function HostPage() {
  const params = useParams<{ eventId: string }>();
  const eventId = params.eventId;

  const [data, setData] = useState<HostView | null>(null);
  const [joinUrl, setJoinUrl] = useState("");
  const [starting, setStarting] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setJoinUrl(`${window.location.origin}/join/${eventId}`);
  }, [eventId]);

  useEffect(() => {
    let alive = true;
    const poll = async () => {
      try {
        const res = await fetch(`/api/events/${eventId}/host`, { cache: "no-store" });
        const d = await res.json();
        if (alive && !d.error) setData(d as HostView);
      } catch {
        /* retry next tick */
      }
    };
    poll();
    const t = setInterval(poll, 1000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [eventId]);

  async function start() {
    setStarting(true);
    try {
      const res = await fetch(`/api/events/${eventId}/start`, { method: "POST" });
      const d = await res.json();
      if (!res.ok) alert(d.error || "Could not start the event.");
    } finally {
      setStarting(false);
    }
  }

  function copyLink() {
    navigator.clipboard.writeText(joinUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  const canStart =
    data?.status === "lobby" && (data?.participants.length ?? 0) >= 2 && !starting;

  return (
    <div className="wrap">
      <div className="brand">
        Speed<span>Date</span> · host console
      </div>

      <div className="card">
        <div className="row">
          <div>
            <h1 style={{ marginBottom: 4 }}>Event {eventId}</h1>
            <span className="pill">
              {data?.status ?? "…"}
              {data && data.status === "running"
                ? ` · ${data.phase} · round ${Math.max(data.currentRound + 1, 0)}/${data.totalRounds}`
                : ""}
            </span>
          </div>
          <div className="spacer" />
          {data?.status === "running" && (
            <div style={{ textAlign: "right" }}>
              <div className="muted" style={{ fontSize: 13 }}>
                {data.phase === "date" ? "Round ends in" : "Next change"}
              </div>
              <Countdown phaseEndsAt={data.phaseEndsAt} serverNow={data.serverNow} />
            </div>
          )}
        </div>

        {data?.status === "lobby" && (
          <>
            <p className="muted" style={{ marginTop: 16 }}>
              Share this link with testers. Open it in two browsers to simulate two
              daters.
            </p>
            <div className="row">
              <input className="field" readOnly value={joinUrl} style={{ maxWidth: 420 }} />
              <button className="btn secondary" onClick={copyLink}>
                {copied ? "Copied!" : "Copy link"}
              </button>
            </div>
            <p className="muted" style={{ marginTop: 8, fontSize: 13 }}>
              Round {data.config.roundSeconds}s · break {data.config.breakSeconds}s ·
              up to {data.config.maxRounds} rounds (set in <span className="code">.env.local</span>).
            </p>
          </>
        )}
      </div>

      <div className="card">
        <h2>
          Participants{" "}
          <span className="muted" style={{ fontWeight: 400 }}>
            ({data?.participants.length ?? 0})
          </span>
        </h2>
        {data && data.participants.length > 0 ? (
          <div className="people">
            {data.participants.map((p) => (
              <div className="person" key={p.id}>
                {p.name}
              </div>
            ))}
          </div>
        ) : (
          <p className="muted">No one has joined yet.</p>
        )}

        {data?.status === "lobby" && (
          <div className="row" style={{ marginTop: 16 }}>
            <button className="btn" disabled={!canStart} onClick={start}>
              {starting ? "Starting…" : "Start event"}
            </button>
            {(data?.participants.length ?? 0) < 2 && (
              <span className="muted">Need at least 2 participants.</span>
            )}
          </div>
        )}
      </div>

      {data?.status === "running" && data.phase === "date" && (
        <div className="card">
          <h2>Live pairings · round {data.currentRound + 1}</h2>
          <div className="grid">
            {data.currentPairings.map((p, i) => (
              <div className="pair" key={i}>
                {p.a} <span className="muted">×</span> {p.b}
              </div>
            ))}
          </div>
          {data.sittingOut && (
            <p className="muted" style={{ marginTop: 10 }}>
              Sitting out this round: <b>{data.sittingOut}</b>
            </p>
          )}
        </div>
      )}

      {data?.status === "finished" && (
        <div className="card">
          <h2>Event finished 🎉</h2>
          <p className="muted">
            All rounds complete. In the full product this is where the post-event
            feedback form and mutual-match detection kick in.
          </p>
        </div>
      )}
    </div>
  );
}
