"use client";

import { useEffect, useRef, useState } from "react";
import type { DailyCall } from "@daily-co/daily-js";
import type { ParticipantView } from "@/lib/types";
import Countdown from "./Countdown";

/**
 * The participant's in-event surface.
 *
 * Responsibilities:
 *  - Poll the server for "where should I be right now" (ParticipantView).
 *  - Own a single Daily call frame for the whole event.
 *  - When the server assigns a new room, leave the old one and join the new one.
 *  - When there's no assignment (lobby / break / sitting out / finished), leave
 *    and show a status overlay.
 */
export default function EventRoom({
  eventId,
  participantId,
}: {
  eventId: string;
  participantId: string;
}) {
  const [view, setView] = useState<ParticipantView | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const callRef = useRef<DailyCall | null>(null);
  const joinedUrlRef = useRef<string | null>(null);
  const [frameReady, setFrameReady] = useState(false);

  // 1) Poll the server for this participant's current assignment.
  useEffect(() => {
    let alive = true;
    const poll = async () => {
      try {
        const res = await fetch(
          `/api/events/${eventId}/state?participantId=${participantId}`,
          { cache: "no-store" }
        );
        const data = await res.json();
        if (alive && !data.error) setView(data as ParticipantView);
      } catch {
        /* transient network error — next tick will retry */
      }
    };
    poll();
    const t = setInterval(poll, 1000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [eventId, participantId]);

  // 2) Create exactly one Daily call frame for the lifetime of this component.
  useEffect(() => {
    let destroyed = false;
    (async () => {
      const DailyIframe = (await import("@daily-co/daily-js")).default;
      if (destroyed || !stageRef.current || callRef.current) return;
      const frame = DailyIframe.createFrame(stageRef.current, {
        showLeaveButton: false,
        showFullscreenButton: true,
        iframeStyle: { width: "100%", height: "100%", border: "0" },
      });
      callRef.current = frame;
      setFrameReady(true);
    })();

    return () => {
      destroyed = true;
      const f = callRef.current;
      callRef.current = null;
      joinedUrlRef.current = null;
      setFrameReady(false);
      if (f) f.destroy().catch(() => {});
    };
  }, []);

  // 3) Reconcile the call frame with the server's assignment.
  const targetUrl = view?.assignment?.roomUrl ?? null;
  const targetToken = view?.assignment?.token ?? null;
  useEffect(() => {
    const frame = callRef.current;
    if (!frame || !frameReady) return;

    (async () => {
      try {
        if (targetUrl && targetToken) {
          if (joinedUrlRef.current !== targetUrl) {
            if (joinedUrlRef.current) await frame.leave();
            joinedUrlRef.current = targetUrl;
            await frame.join({ url: targetUrl, token: targetToken });
          }
        } else if (joinedUrlRef.current) {
          joinedUrlRef.current = null;
          await frame.leave();
        }
      } catch (e) {
        console.error("Daily move error:", e);
      }
    })();
  }, [targetUrl, targetToken, frameReady]);

  const inDate = Boolean(view?.assignment);

  return (
    <div className="card">
      <div className="banner">
        <div>
          <div className="muted" style={{ fontSize: 13 }}>
            {view?.status === "running" && view.phase === "date"
              ? `Now dating`
              : "Status"}
          </div>
          <div style={{ fontSize: 18, fontWeight: 700 }}>
            {view?.assignment ? `💞 ${view.assignment.partnerName}` : view?.note ?? "Connecting…"}
          </div>
        </div>
        <div className="spacer" />
        <div style={{ textAlign: "right" }}>
          <div className="muted" style={{ fontSize: 13 }}>
            {view?.phase === "date" ? "Date ends in" : "Next change"}
          </div>
          <Countdown
            phaseEndsAt={view?.phaseEndsAt ?? null}
            serverNow={view?.serverNow ?? Date.now()}
          />
        </div>
      </div>

      <div className="videoStage">
        {/* Daily mounts its iframe into this element */}
        <div ref={stageRef} style={{ width: "100%", height: "100%" }} />

        {!inDate && (
          <div className="overlay">
            {view?.status === "finished" ? (
              <>
                <div className="big">🎉</div>
                <h2>That's a wrap!</h2>
                <p className="muted">{view.note}</p>
              </>
            ) : view?.phase === "break" ? (
              <>
                <div className="big">⏳</div>
                <h2>{view.note}</h2>
                <p className="muted">Stay put — your next date loads automatically.</p>
              </>
            ) : (
              <>
                <div className="big">⌛</div>
                <h2>{view?.note ?? "Connecting…"}</h2>
                {view?.status === "lobby" && (
                  <p className="muted">Keep this tab open. You'll be placed automatically.</p>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {view?.status === "running" && (
        <p className="muted" style={{ marginTop: 12, fontSize: 13 }}>
          Round {Math.max(view.currentRound + 1, 0)} of {view.totalRounds} · the
          platform rotates you automatically — no need to refresh.
        </p>
      )}
    </div>
  );
}
