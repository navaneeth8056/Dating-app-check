"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type AdminParticipant = {
  id: string;
  name: string;
  age: number | null;
  gender: string | null;
  accessCode: string | null;
  link: string;
  dates: string[];
};
type Schedule = {
  rounds: { index: number; pairs: { a: string; aAge: number; b: string; bAge: number; gap: number }[]; sittingOut: string[] }[];
  totalPairs: number;
  avgAgeGap: number;
};

// PLANNED-mode setup: upload list, generate pairs, preview, share the join link,
// and see each person's access code. (Email sending is a later step.)
export default function HostSetup({ eventId, started }: { eventId: string; started: boolean }) {
  const [participants, setParticipants] = useState<AdminParticipant[]>([]);
  const [schedule, setSchedule] = useState<Schedule | null>(null);
  const [rounds, setRounds] = useState(5);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [joinUrl, setJoinUrl] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setJoinUrl(`${window.location.origin}/join/${eventId}`);
  }, [eventId]);

  const refresh = useCallback(async () => {
    try {
      const [p, s] = await Promise.all([
        fetch(`/api/events/${eventId}/participants`, { cache: "no-store" }).then((r) => r.json()),
        fetch(`/api/events/${eventId}/schedule`, { cache: "no-store" }).then((r) => r.json()),
      ]);
      if (Array.isArray(p)) setParticipants(p);
      if (s && !s.error) setSchedule(s);
    } catch {
      /* transient network error — retry next tick */
    }
  }, [eventId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function post(path: string, body?: object) {
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch(`/api/events/${eventId}/${path}`, {
        method: "POST",
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const d = await res.json();
      setMsg(res.ok ? JSON.stringify(d) : `Error: ${d.error}`);
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function upload() {
    const file = fileRef.current?.files?.[0];
    if (!file) return;
    setBusy(true);
    setMsg("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(`/api/events/${eventId}/participants/upload`, { method: "POST", body: fd });
      const d = await res.json();
      setMsg(
        res.ok
          ? `Imported ${d.created}${d.skipped ? `, skipped ${d.skipped} dup` : ""}${d.errors?.length ? ` · ${d.errors.length} row error(s): ${d.errors.slice(0, 3).join("; ")}` : ""}`
          : `Upload failed: ${d.error}`
      );
      await refresh();
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <>
      {!started && (
        <div className="card">
          <h2>1 · Participants</h2>
          <p className="muted" style={{ fontSize: 13 }}>
            Excel columns <span className="code">name, email, age, gender</span> (+ optional phone / extra
            columns, stored). Or add sample people to test.
          </p>
          <div className="row">
            <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="field" style={{ maxWidth: 300, paddingTop: 9 }} />
            <button className="btn" disabled={busy} onClick={upload}>Upload</button>
            <button className="btn secondary" disabled={busy} onClick={() => post("participants/sample", { n: 8 })}>
              + 8 sample people
            </button>
          </div>

          <h2 style={{ marginTop: 20 }}>2 · Generate pairs</h2>
          <p className="muted" style={{ fontSize: 13 }}>
            Man↔woman, matched by nearest age, no repeats. Each person gets up to <b>{rounds}</b> dates.
          </p>
          <div className="row">
            <label className="muted" style={{ fontSize: 13 }}>Dates per person</label>
            <input className="field" type="number" min={1} max={20} value={rounds}
              onChange={(e) => setRounds(Math.max(1, Math.min(20, Number(e.target.value) || 5)))}
              style={{ maxWidth: 90 }} />
            <button className="btn" disabled={busy || participants.length < 2} onClick={() => post("generate", { rounds })}>
              Generate rotation
            </button>
            {(schedule?.totalPairs ?? 0) > 0 && (
              <a className="btn secondary" href={`/api/events/${eventId}/export`}>⬇ Export CSV</a>
            )}
          </div>
          {msg && <p style={{ marginTop: 12, fontSize: 13 }}>{msg}</p>}
        </div>
      )}

      {schedule && schedule.totalPairs > 0 && (
        <div className="card">
          <h2>Rotation preview</h2>
          <p className="muted" style={{ fontSize: 13 }}>
            {schedule.rounds.length} rounds · {schedule.totalPairs} dates · avg age gap <b>{schedule.avgAgeGap}</b> yrs
          </p>
          {schedule.rounds.map((r) => (
            <div key={r.index} style={{ marginTop: 10 }}>
              <div className="muted" style={{ fontSize: 13, marginBottom: 4 }}>
                Round {r.index + 1}{r.sittingOut.length ? ` · sitting out: ${r.sittingOut.join(", ")}` : ""}
              </div>
              <div className="grid">
                {r.pairs.map((p, i) => (
                  <div className="pair" key={i}>
                    {p.a} ({p.aAge}) <span className="muted">×</span> {p.b} ({p.bAge})
                    <span className="muted" style={{ fontSize: 12 }}> · Δ{p.gap}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {participants.length > 0 && (
        <div className="card">
          <div className="row">
            <h2 style={{ margin: 0 }}>Participants &amp; access codes <span className="muted" style={{ fontWeight: 400 }}>({participants.length})</span></h2>
            <div className="spacer" />
            <button className="btn secondary" disabled title="Email delivery is the next step">Send invites (soon)</button>
          </div>
          <p className="muted" style={{ fontSize: 13 }}>
            Everyone joins at <span className="code">{joinUrl}</span> and enters their personal code below.
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
            {participants.map((p) => (
              <div key={p.id} className="pair" style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <b style={{ minWidth: 110 }}>{p.name}</b>
                <span className="code">{p.accessCode ?? "—"}</span>
                <span className="muted" style={{ fontSize: 12 }}>{p.age ?? "?"} · {p.gender ?? "?"}</span>
                <span className="muted" style={{ fontSize: 12, flex: 1 }}>dates: {p.dates.length ? p.dates.join(", ") : "—"}</span>
                <button className="btn secondary" style={{ padding: "6px 12px" }} onClick={() => navigator.clipboard.writeText(p.accessCode ?? "")}>
                  Copy code
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
