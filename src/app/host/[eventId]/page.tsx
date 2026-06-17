"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import Countdown from "@/components/Countdown";
import HostSetup from "@/components/HostSetup";
import InstantPanel from "@/components/InstantPanel";

type HostView = {
  name: string;
  status: "DRAFT" | "LOBBY" | "RUNNING" | "FINISHED";
  phase: "LOBBY" | "DATE" | "BREAK" | "FINISHED";
  currentRound: number;
  totalRounds: number;
  roundSeconds: number;
  breakSeconds: number;
  serverNowMs: number;
  participantCount: number;
  roundsLoaded: number;
  currentPairings: { a: string; b: string }[];
  sittingOut: string[];
};

export default function HostPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const [data, setData] = useState<HostView | null>(null);
  const [mode, setMode] = useState<"PLANNED" | "INSTANT" | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch(`/api/events/${eventId}/info`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => !d.error && setMode(d.mode))
      .catch(() => {});
  }, [eventId]);

  useEffect(() => {
    let alive = true;
    const poll = async () => {
      try {
        const d = await fetch(`/api/events/${eventId}/host`, { cache: "no-store" }).then((r) => r.json());
        if (alive && !d.error) setData(d as HostView);
      } catch {
        /* retry */
      }
    };
    poll();
    const t = setInterval(poll, 1500);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [eventId]);

  async function start() {
    setBusy(true);
    try {
      const res = await fetch(`/api/events/${eventId}/start`, { method: "POST" });
      const d = await res.json();
      if (!res.ok) alert(d.error || "Could not start.");
    } finally {
      setBusy(false);
    }
  }

  async function endEvent() {
    if (!confirm("End the event for everyone now? This drops all active dates.")) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/events/${eventId}/end`, { method: "POST" });
      const d = await res.json();
      if (!res.ok) alert(d.error || "Could not end.");
    } finally {
      setBusy(false);
    }
  }

  const notStarted = data?.status === "DRAFT" || data?.status === "LOBBY";
  const canStart = notStarted && (data?.participantCount ?? 0) >= 2 && (data?.roundsLoaded ?? 0) >= 1;

  return (
    <div className="wrap">
      <div className="brand">
        Speed<span>Date</span> · host console
      </div>

      <div className="card">
        <div className="row">
          <div>
            <h1 style={{ marginBottom: 4 }}>{data?.name ?? "Event"}</h1>
            <span className="pill">
              {mode ? `${mode.toLowerCase()} · ` : ""}id {eventId} · {data?.status ?? "…"}
              {data?.status === "RUNNING" ? ` · ${data.phase} · round ${Math.max(data.currentRound + 1, 0)}/${data.totalRounds}` : ""}
            </span>
          </div>
          <div className="spacer" />
          {data?.status === "RUNNING" && data.phase === "DATE" && (
            <div style={{ textAlign: "right" }}>
              <div className="muted" style={{ fontSize: 13 }}>Round ends in</div>
              <Countdown phaseEndsAt={data.serverNowMs + data.roundSeconds * 1000} serverNow={data.serverNowMs} />
            </div>
          )}
        </div>

        <div className="people" style={{ marginTop: 14 }}>
          <div className="person">👥 {data?.participantCount ?? 0} participants</div>
          <div className="person">🔁 {data?.roundsLoaded ?? 0} rounds</div>
          <div className="person">⏱ {data?.roundSeconds ?? "—"}s date · {data?.breakSeconds ?? "—"}s break</div>
        </div>

        {notStarted && (
          <div className="row" style={{ marginTop: 16 }}>
            <button className="btn" disabled={!canStart || busy} onClick={start}>
              {busy ? "…" : "▶ Start event now"}
            </button>
            {(data?.participantCount ?? 0) < 2 && <span className="muted">Add participants first.</span>}
            {(data?.roundsLoaded ?? 0) < 1 && <span className="muted">Generate / shuffle the pairs first.</span>}
          </div>
        )}

        {data?.status === "RUNNING" && (
          <div className="row" style={{ marginTop: 16 }}>
            <button className="btn" style={{ background: "#c0392b" }} disabled={busy} onClick={endEvent}>
              ■ End event for everyone
            </button>
            <span className="muted" style={{ fontSize: 13 }}>Immediately ends all dates and closes the event.</span>
          </div>
        )}
      </div>

      {mode === "INSTANT" ? (
        <InstantPanel eventId={eventId} started={!notStarted} />
      ) : (
        <HostSetup eventId={eventId} started={!notStarted} />
      )}

      {data?.status === "RUNNING" && data.phase === "DATE" && (
        <div className="card">
          <h2>Live · round {data.currentRound + 1}</h2>
          <div className="grid">
            {data.currentPairings.map((p, i) => (
              <div className="pair" key={i}>{p.a} <span className="muted">×</span> {p.b}</div>
            ))}
          </div>
          {data.sittingOut.length > 0 && (
            <p className="muted" style={{ marginTop: 10 }}>Sitting out: <b>{data.sittingOut.join(", ")}</b></p>
          )}
        </div>
      )}

      {data?.status === "FINISHED" && (
        <div className="card">
          <h2>Event finished 🎉</h2>
          <p className="muted">All rounds complete.</p>
        </div>
      )}
    </div>
  );
}
