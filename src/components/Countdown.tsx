"use client";

import { useEffect, useState } from "react";

/**
 * Renders a mm:ss countdown to `phaseEndsAt` (epoch ms), correcting for any
 * skew between the server clock (`serverNow`) and the local clock.
 */
export default function Countdown({
  phaseEndsAt,
  serverNow,
}: {
  phaseEndsAt: number | null;
  serverNow: number;
}) {
  const [remaining, setRemaining] = useState(0);

  useEffect(() => {
    if (!phaseEndsAt) {
      setRemaining(0);
      return;
    }
    const offset = serverNow - Date.now(); // add to local clock to approximate server time
    const tick = () => {
      const now = Date.now() + offset;
      setRemaining(Math.max(0, Math.ceil((phaseEndsAt - now) / 1000)));
    };
    tick();
    const t = setInterval(tick, 250);
    return () => clearInterval(t);
  }, [phaseEndsAt, serverNow]);

  if (!phaseEndsAt) return <span className="countdown muted">—:—</span>;

  const m = Math.floor(remaining / 60);
  const s = remaining % 60;
  const label = `${m}:${s.toString().padStart(2, "0")}`;
  return (
    <span className={`countdown${remaining <= 10 ? " warn" : ""}`}>{label}</span>
  );
}
