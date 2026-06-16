# SpeedDate — rotation runtime prototype

A working slice of the hardest part of a virtual speed-dating product: the
**event runtime** that rotates participants through timed one-on-one video dates
automatically, using [Daily.co](https://daily.co) for the video.

This is intentionally focused. It does **not** include payments, the
compatibility-matching questionnaire, accounts, or the feedback form — those are
straightforward by comparison. What it proves out is the risky core: a server
that authoritatively drives a round clock and moves every participant into the
right 1:1 Daily room each round, with no repeated pairings.

## What it does

- **Host** creates an event and shares a join link.
- **Participants** join a lobby with a display name.
- On **Start**, the server builds a round-robin schedule (everyone meets everyone
  once, nobody repeats; one person sits out per round if the headcount is odd).
- Each round, the server provisions a **private Daily room per pair** and mints a
  short-lived **meeting token** per participant.
- Clients automatically **leave the old room and join the new one** each round,
  with a live countdown. Between rounds there's a short break.
- After the last round the event ends.

## Tech

- **Next.js (App Router) + TypeScript** — UI, API routes, and the in-memory event
  engine in one app.
- **@daily-co/daily-js** — the prebuilt call frame on the client.
- **Daily REST API** — room + meeting-token creation, server-side only.

The event state and round clock live in memory and are driven by `setTimeout`
(see `src/lib/eventManager.ts`). That keeps the prototype to a single command. For
production this moves to Postgres + Redis with a durable queue driving round
transitions across multiple instances — but the logic shape stays the same.

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Add your Daily key:

   ```bash
   cp .env.local.example .env.local
   ```

   Then edit `.env.local` and set `DAILY_API_KEY` to your key from
   <https://dashboard.daily.co/developers>. (Optionally shorten `ROUND_SECONDS`
   and `BREAK_SECONDS` for faster testing — defaults are 30s / 8s.)

3. Run it:

   ```bash
   npm run dev
   ```

   Open <http://localhost:3000>.

## Trying the rotation

You need at least **2 participants**, so:

1. On the home page, click **Host a new event** → you land on the host console.
2. **Copy the join link** and open it in two separate browser windows (e.g. one
   normal + one incognito, or two different browsers).
3. Join with two different names. They'll appear in the host's participant list.
4. Back on the host console, click **Start event**.
5. Watch both participant windows: each gets placed into a shared Daily room with
   a countdown. When the round ends, after a short break they're moved to the next
   date. Add a 3rd or 4th window to see real rotation and the "sitting out" case.

> Allow camera/mic permission in each window. Each browser window is treated as a
> separate dater.

## Project layout

```
src/
  lib/
    types.ts          shared types
    scheduler.ts      round-robin (circle method) pairing schedule
    daily.ts          Daily REST helpers (rooms + meeting tokens)
    eventManager.ts   in-memory state + authoritative round timer
  app/
    page.tsx                      landing (host / join)
    host/[eventId]/page.tsx       host console + live monitor
    join/[eventId]/page.tsx       participant lobby + room
    api/events/...                REST endpoints
  components/
    EventRoom.tsx     Daily call frame + auto leave/join each round
    Countdown.tsx     clock-skew-corrected countdown
```

## Where this goes next

1. **Matching** — build the compatibility-scoring step that decides *who is even
   allowed to be paired*, then schedule rounds within that constraint graph
   (a harder optimization than plain round-robin).
2. **Payments** — Razorpay Orders + Checkout, webhook-verified registration.
3. **Persistence** — move the in-memory engine to Postgres + Redis; drive round
   transitions with a durable queue so it survives restarts and scales past one
   server instance.
4. **Post-event** — feedback form, mutual-match detection, intro emails.
```
