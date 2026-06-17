# Build plan → 300-person event (upload-driven, email-gated)

**Target:** one live virtual speed-dating event, ~300 participants, **< 3 weeks**.

### Model (revised)
Participants are collected externally and handed over as an **Excel list** (name,
email, **age**, gender, + any extra details). The app **generates the rotation
itself** by age proximity, emails each participant a **private gated link**, and
runs the rotation live with robust no-show / leave / reconnect handling.

### Matching rule (decided)
- **Pairs are man↔woman only**, chosen by **nearest age**; **no hard age cap**
  (always give people a date even if the nearest is a bit far). Equal ages are
  shuffled so grouping isn't deterministic. No pair repeats across rounds.
- Implemented + unit-tested in `src/lib/ageMatcher.ts`. For 150/150 it produces 7
  rounds, ~149 pairs/round, average age gap < 1 year.
- All other uploaded details are **stored only** (Participant.details), not matched on.

### Out of scope for this event
- Questionnaire collection (done externally).
- In-app payment / Razorpay (registration external).
- Uploading preset pairs — superseded; the app generates the rotation.

### Assumed defaults (say the word to change)
- **"Connect with next person" = next *scheduled* partner.** On leave/drop the
  person waits on a holding screen and joins their next preset partner at the next
  round. Keeps all pairs globally in sync (no live floater re-matching).
- **Access = unique secret link only** (token in the emailed URL). Structured so
  email-OTP can be added later.
- **No payment.**

### Recommended but deferred — flag if you want it in
Post-event **feedback + mutual-match detection + intro delivery**. Without it the
event runs but there's no "who do you want to see again" follow-up, which is the
actual dating payoff. Can be handled externally for v1.

---

## Data formats (prepare your files to match)

**participants.xlsx** — one row per person (the only upload)
| column   | required | notes                                         |
|----------|----------|-----------------------------------------------|
| name     | yes      | display name shown to dates                   |
| email    | yes      | unique; the access credential                 |
| age      | yes      | integer; drives the age-proximity matching    |
| gender   | yes      | male/female; drives cross-gender pairing      |
| phone    | optional | backup contact                                |
| *any other columns* | optional | stored in `Participant.details` for future use |

Validation on upload: email present + unique, age is a number, gender resolvable.
After upload, the **Generate rotation** action runs the matcher and shows a preview
(pairs per round, age gaps, who sits out) before the event starts. No pairing
sheet is uploaded — the app builds it.

---

## Confirmed stack
- **Database:** Postgres + **Prisma** (typed client, migrations, DB-enforced
  integrity — the right guardrails for a team that isn't a DB specialist).
- **Realtime:** **Socket.IO** websockets, replacing the prototype's 1s polling.
- **Round clock:** recoverable from the DB after any restart (no in-memory timer).
- **Hosting:** deferred. Everything reads one `DATABASE_URL` env var, so the app
  runs locally now and points at any Postgres (Neon / Supabase / Render / local)
  once you choose a host. The build does not block on this.

## Prisma schema sketch (Step 1 deliverable)
```
Event       id, name, status[DRAFT|LOBBY|RUNNING|FINISHED], totalRounds,
            roundSeconds, breakSeconds, currentRound, phase, roundStartedAt
Participant id, eventId→Event, name, email, gender?, seeking?, phone?,
            accessToken (unique)          @@unique([eventId, email])
Round       id, eventId→Event, index      @@unique([eventId, index])
Pairing     id, roundId→Round, aId→Participant, bId→Participant?(sit-out),
            roomName?, roomUrl?, aToken?, bToken?
RoundState  id, participantId, roundIndex, status[WAITING|IN_ROOM|LEFT|SKIPPED],
            lastSeenAt                     // drives no-show, leave, reconnection
```
DB-enforced rules that kill bug classes for free: unique email per event, unique
round index, pairings must reference real participants.

---

## Build order (next steps)

### Step 1 — Durable foundation
- Neon Postgres + Prisma schema: `Event`, `Participant` (incl. `accessToken`),
  `Round`, `Pairing` (room name/url per pair), `Attendance`/session state, and
  event runtime fields (`status`, `currentRound`, `roundStartedAt`).
- Port the event manager off the in-memory `Map`/`setTimeout` to DB-backed state
  with a recoverable clock.
- Deploy to the persistent server; wire secrets.
- Replace polling with Socket.IO + reconnection.

### Step 2 — Admin console + upload + generate
- Protected admin area.
- Create event (round count, round/break durations).
- Upload **participants.xlsx** (SheetJS) → create participants (age, gender,
  details) + unique tokens.
- **Generate rotation** → run `ageMatcher` → build rounds/pairings, with a preview
  (pairs/round, age gaps, sit-outs) and a re-generate option before commit.

### Step 3 — Email-gated access + link delivery
- Per-participant private link (token).
- Send personalized emails (Resend/SendGrid) with link + event time + calendar
  invite. Resend ability for stragglers.
- Link resolves to that participant; unknown/invalid tokens are rejected.

### Step 4 — Event runtime (upgraded rotation)
- Synchronized rounds from the uploaded allocation; per-pair Daily room + tokens.
- **No-show:** "Your partner hasn't joined yet" screen; round timer keeps running
  and ends in sync with everyone.
- **Leave button** (for abusive/uncomfortable situations): exits the room
  immediately.
- **Leave / network drop → reopen same link:** choose **rejoin same partner** or
  **skip to next round** (holding screen until the next round begins).
- **Host console:** start / pause / extend / skip a round; live monitor of who's
  in, no-shows, and drops.
- Throttled provisioning of up to ~150 rooms per round during the break.

### Step 5 — Scale, pilot, ops (the go/no-go)
- Load test to 300 (simulate clients + 150 rooms/round); fix bottlenecks; confirm
  Daily concurrent-participant cap and room-creation rate limits.
- **Pilot with 20–40 real people — hard go/no-go gate.**
- Admin monitoring, attendance export, support runbook, full dry run.

---

## External lead-time items — start now (not code)
1. **Daily capacity:** confirm plan covers 300 concurrent + room-create rate
   limits; upgrade if needed.
2. **Email domain auth (SPF/DKIM/DMARC):** so 300 link emails don't hit spam.
3. **Pilot group** of 20–40 lined up.
