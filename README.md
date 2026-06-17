# SpeedDate — virtual speed-dating platform

A web app that runs live, timed 1:1 video "speed dates" and rotates participants
through multiple partners automatically. Inspired by DateNight AI.

## What it does

Two ways to run an event:

- **Planned event** — upload a participant list (Excel), the app generates the
  dating pairs (man↔woman, matched by nearest age, up to 5 dates each, no
  repeats), and each person gets a personal **access code**. They join one event
  link, enter their code, and the host starts the rotation.
- **Instant event** — share one join link, people self-join with just a name, the
  host **shuffles** them into random pairs and starts. Good for quick/ad-hoc runs.

During an event everyone is rotated through their scheduled partners on a shared
countdown. Participants can **leave** a date (e.g. if uncomfortable) and rejoin or
move on; if they drop and reopen the link they resume. The host can **end the
event for everyone** at any time.

## How it works (built so far)

- **Restart-proof clock** — event state lives in Postgres; the current round/phase
  is *derived* from a stored anchor, so a server restart doesn't lose the event.
- **Age-proximity matcher** (planned) and **random shuffle** (instant), both
  producing the same round/pairing structure the runtime plays.
- **Video** via Daily.co — a private room + per-person token is provisioned per
  pair per round; clients auto leave/join each round.
- **Email-gated access** — planned participants enter via a personal access code;
  instant participants self-join by name.
- Host console: upload, generate/shuffle, preview pairings, see access codes,
  start, and end. CSV export of the schedule. (Emailing invites = next step.)

## Tech stack

Next.js (App Router) + TypeScript · Postgres + Prisma · Daily.co (`@daily-co/daily-js`)
· SheetJS (xlsx upload).

## Prerequisites

- Node.js 18+
- A Postgres database (free: https://neon.tech)
- A Daily.co API key (https://dashboard.daily.co/developers) — only needed for the
  live video, not for setup/matching.

## Setup & run

1. Install dependencies:
   ```bash
   npm install
   ```
2. Create a **`.env`** file in the project root (Prisma reads `.env`, not
   `.env.local`):
   ```
   DATABASE_URL="postgresql://USER:PASSWORD@HOST/DB?sslmode=require"
   DAILY_API_KEY="your_daily_key"
   # optional — short rounds for local testing (production: 420 / 60)
   ROUND_SECONDS=30
   BREAK_SECONDS=8
   ```
   Use Neon's **direct** (non-pooled) connection string for `DATABASE_URL`.
3. Create the database tables:
   ```bash
   npx prisma migrate dev
   ```
4. Run the app:
   ```bash
   npm run dev
   ```
   Open http://localhost:3000.

## Try it

- **Planned:** Create a Planned event → "+8 sample people" (or upload an Excel with
  columns `name, email, age, gender`) → **Generate** → copy a person's access code
  → open the join link in another window, enter the code → **Start event**.
- **Instant:** Create an Instant event → copy the join link → open it in 2–3 windows
  and enter names → **Shuffle** → **Start event**.

Open participant links in separate browser windows (normal + incognito) and allow
camera/mic. Use **End event for everyone** to stop.

## Project structure

```
prisma/schema.prisma     data model (Event, Participant, Round, Pairing, RoundState)
prisma/seed.ts           sample event seeder (npm run db:seed)
src/lib/
  clock.ts               pure, restart-proof round/phase projection
  eventEngine.ts         runtime: start, advance, Daily provisioning, participant view
  eventAdmin.ts          planned setup: import, generate, preview, export
  eventModes.ts          instant shuffle + join (by code / by name) + event info
  ageMatcher.ts          age-proximity cross-gender matcher
  scheduler.ts           round-robin (used by instant shuffle)
  daily.ts               Daily REST (rooms + tokens)
src/app/                 pages (landing, host console, join, participant room) + API routes
src/components/          EventRoom, HostSetup, InstantPanel, Countdown
```

## Not built yet / next steps

- Emailing the join link + access code (the "Send invites" button is a placeholder).
- Post-event "who would you see again" feedback + mutual-match.
- Load testing and scaling for ~300 concurrent participants.

## Notes

- `.env` and `.env.local` are gitignored — keep your DB URL and Daily key out of git.
- Commit `prisma/migrations/` so the schema rebuilds on any machine.
