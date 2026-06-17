# SpeedDate — event runtime (DB-backed)

Virtual speed-dating event system: upload participants + a preset pairing
allocation, email each person a private link, and run a synchronized rotation of
timed 1:1 Daily video dates on a **restart-proof clock**.

> Status: **Step 1 (durable foundation) complete.** Uploads, email delivery, and
> the polished no-show/leave UX are Steps 2–4. See `PLAN.md`.

## Architecture

- **Next.js (App Router) + TypeScript** — UI, API routes, engine.
- **Postgres + Prisma** — all state of record (`prisma/schema.prisma`).
- **Daily REST + daily-js** — per-pair private rooms and tokens.
- **Derived clock** — the DB stores only an anchor (`currentRound` +
  `roundStartedAt`); `src/lib/clock.ts` projects the true round/phase from it, so
  state survives restarts and is consistent across instances. Round advancement
  and Daily-room provisioning are made idempotent with Postgres advisory locks
  (`src/lib/eventEngine.ts`).

Identity is the **access token** in each participant's URL (`/e/<token>`) — only
uploaded participants can enter.

## Setup

1. **Install**

   ```bash
   npm install
   ```

2. **Provide a Postgres database.** Easiest free option: create a project at
   [neon.tech](https://neon.tech) and copy the connection string.

   ```bash
   cp .env.local.example .env.local
   ```

   Edit `.env.local` and set:
   - `DATABASE_URL` — your Postgres connection string
   - `DAILY_API_KEY` — from <https://dashboard.daily.co/developers>
   - (optional) `ROUND_SECONDS` / `BREAK_SECONDS` — short for testing (e.g. 30 / 8)

3. **Create the database tables**

   ```bash
   npx prisma migrate dev --name init
   ```

4. **Seed a test event** (creates participants + a preset allocation and prints
   everyone's private links)

   ```bash
   npm run db:seed
   ```

5. **Run**

   ```bash
   npm run dev
   ```

## Trying the rotation

1. The seed output prints a **host console** URL and one **participant link per
   person**. Open the host console in one tab.
2. Open 2–3 of the participant links in separate browser windows (normal +
   incognito, etc.). Allow camera/mic.
3. On the host console, click **Start event**.
4. Each window joins its preset partner with a countdown; after the break they
   auto-rotate to the next round's partner. Try the **Leave this date** button,
   and try closing/reopening a participant link to confirm it resumes.

## What's verified vs. what needs your DB

- **Verified in isolation:** the round-robin scheduler and the derived clock
  (including restart/fast-forward) have unit tests that pass.
- **Needs your Postgres + Daily key to exercise end-to-end:** migrations, the
  engine's DB reads/writes, and live Daily rooms. Run the steps above to do a
  full local pass.

## Project layout

```
prisma/
  schema.prisma     Event, Participant, Round, Pairing, RoundState
  seed.ts           sample event + participants + allocation
src/lib/
  db.ts             Prisma client singleton
  clock.ts          pure, tested clock projection
  eventEngine.ts    DB-backed engine: start, ensureProgress, provisioning, views
  daily.ts          Daily REST (rooms + tokens)
  scheduler.ts      round-robin generator (used by the seed; real events upload pairs)
src/app/
  page.tsx                  organizer landing (create event)
  host/[eventId]/page.tsx   host console + live monitor
  e/[token]/page.tsx        participant surface (token-gated)
  api/events/...            create / start / host
  api/p/[token]/state       token-gated participant view
src/components/
  EventRoom.tsx     Daily frame + reconcile to server assignment + leave/rejoin
  Countdown.tsx     clock-skew-corrected countdown
```

## Next steps (see PLAN.md)
Step 2: admin uploads (participants.xlsx + allocation.xlsx). Step 3: email-gated
link delivery. Step 4: runtime hardening (server-side presence for the partner
"hasn't joined" screen, durable skip, host controls, throttled provisioning).
Step 5: load test + pilot.
```
