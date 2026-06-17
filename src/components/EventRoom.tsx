"use client";

import { useEffect, useRef, useState } from "react";
import type { DailyCall } from "@daily-co/daily-js";
import type { ParticipantView } from "@/lib/eventEngine";
import Countdown from "./Countdown";

/**
 * Participant in-event surface, keyed on the access token in the URL.
 * - Polls the token-gated state endpoint for the current assignment.
 * - Owns one Daily call frame and reconciles it to the server assignment.
 * - Leave drops the current date locally; on round change the choice resets so
 *   the participant auto-joins their next scheduled partner.
 */
export default function EventRoom({ token }: { token: string }) {
  const [view, setView] = useState<ParticipantView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [leftByChoice, setLeftByChoice] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const callRef = useRef<DailyCall | null>(null);
  const joinedUrlRef = useRef<string | null>(null);
  const [frameReady, setFrameReady] = useState(false);
  const lastRoundRef = useRef<number>(-99);

  useEffect(() => {
    let alive = true;
    const poll = async () => {
      try {
        const res = await fetch(`/api/p/${token}/state`, { cache: "no-store" });
        const data = await res.json();
        if (!alive) return;
        if (data.error) setError(data.error);
        else {
          setError(null);
          setView(data as ParticipantView);
        }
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
  }, [token]);

  useEffect(() => {
    if (!view) return;
    if (view.currentRound !== lastRoundRef.current) {
      lastRoundRef.current = view.currentRound;
      setLeftByChoice(false);
    }
  }, [view]);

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

  const targetUrl = !leftByChoice ? view?.assignment?.roomUrl ?? null : null;
  const targetToken = !leftByChoice ? view?.assignment?.token ?? null : null;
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
        console.error("Daily reconcile error:", e);
      }
    })();
  }, [targetUrl, targetToken, frameReady]);

  if (error) {
    return (
      <div className="card" style={{ maxWidth: 460 }}>
        <h2>Link not valid</h2>
        <p className="muted">{error} If you think this is a mistake, contact the organizer.</p>
      </div>
    );
  }

  const inDate = Boolean(view?.assignment) && !leftByChoice;
  const canLeave = Boolean(view?.assignment) && !leftByChoice;

  return (
    <div className="card">
      <div className="banner">
        <div>
          <div className="muted" style={{ fontSize: 13 }}>
            {view?.participant?.name ? `Hi ${view.participant.name}` : "Welcome"}
          </div>
          <div style={{ fontSize: 18, fontWeight: 700 }}>
            {inDate && view?.assignment ? `💞 ${view.assignment.partnerName}` : view?.note ?? "Connecting…"}
          </div>
        </div>
        <div className="spacer" />
        <div style={{ textAlign: "right" }}>
          <div className="muted" style={{ fontSize: 13 }}>
            {view?.phase === "DATE" ? "Date ends in" : "Next change"}
          </div>
          <Countdown phaseEndsAt={view?.phaseEndsAtMs ?? null} serverNow={view?.serverNowMs ?? Date.now()} />
        </div>
      </div>

      <div className="videoStage">
        <div ref={stageRef} style={{ width: "100%", height: "100%" }} />

        {!inDate && (
          <div className="overlay">
            {view?.status === "FINISHED" ? (
              <>
                <div className="big">🎉</div>
                <h2>That's a wrap!</h2>
                <p className="muted">{view.note}</p>
              </>
            ) : leftByChoice ? (
              <>
                <div className="big">👋</div>
                <h2>You left this date</h2>
                <div className="row" style={{ justifyContent: "center" }}>
                  {view?.assignment && (
                    <button className="btn secondary" onClick={() => setLeftByChoice(false)}>
                      Rejoin this date
                    </button>
                  )}
                  <span className="muted">Otherwise you'll join your next date automatically.</span>
                </div>
              </>
            ) : view?.phase === "BREAK" ? (
              <>
                <div className="big">⏳</div>
                <h2>{view.note}</h2>
                <p className="muted">Stay put — your next date loads automatically.</p>
              </>
            ) : (
              <>
                <div className="big">⌛</div>
                <h2>{view?.note ?? "Connecting…"}</h2>
              </>
            )}
          </div>
        )}
      </div>

      <div className="row" style={{ marginTop: 12 }}>
        {canLeave && (
          <button className="btn secondary" onClick={() => setLeftByChoice(true)}>
            Leave this date
          </button>
        )}
        {view?.status === "RUNNING" && (
          <span className="muted" style={{ fontSize: 13 }}>
            Round {Math.max(view.currentRound + 1, 0)} of {view.totalRounds} · you're rotated automatically.
          </span>
        )}
      </div>
    </div>
  );
}
