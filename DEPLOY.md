# Deploying the prototype for cross-device testing

## ⚠️ Read this first: not Vercel (yet)

This prototype keeps the event state and the round clock **in server memory**
(`src/lib/eventManager.ts` — an in-memory `Map` + `setTimeout`).

Vercel runs Next.js routes as **stateless serverless functions**:

- Requests hit different instances, so memory isn't shared → host and participant
  end up on different lambdas → "event not found".
- `setTimeout` stops when the function returns → rounds never advance.

So deploy to a host that runs **one persistent Node process**: **Railway** or
**Render** (instructions below). When we later move state to Postgres + Redis,
Vercel becomes a fine target — see the last section.

---

## Step 1 — Delete the partial `node_modules`

Earlier install attempts may have left a partial `node_modules/` in this folder.
Delete it so the cloud build starts clean (it's git-ignored anyway):

```bash
# from the project folder
rm -rf node_modules        # macOS/Linux
# or on Windows PowerShell:
Remove-Item -Recurse -Force node_modules
```

## Step 2 — Push to GitHub

```bash
cd "path/to/Dating app Dhaval"

git init
git add .
git commit -m "Speed-dating rotation prototype"

# Create an empty repo on github.com first (no README), then:
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

`.gitignore` already excludes `node_modules`, `.next`, and `.env.local`, so your
Daily key is **not** committed. Good.

## Free options (Railway's free tier is gone)

Railway now requires a paid plan, so use one of these instead.

### Option A — Cloudflare Tunnel (free, no signup, best for testing) ⭐

Because the app runs as a single process, the simplest way to test across devices
is to run it on your own machine and expose it with a tunnel. State + the round
timer work perfectly (one local server), and there's nothing to deploy.

```bash
# terminal 1 — run the app (with your .env.local in place)
npm install
npm run dev

# terminal 2 — expose localhost over HTTPS
# install cloudflared first: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/
cloudflared tunnel --url http://localhost:3000
```

It prints a public `https://<random>.trycloudflare.com` URL. Open that on your
phone and other devices. HTTPS is included, which Daily needs for camera access.
Your laptop must stay awake while testing.

> `ngrok http 3000` does the same thing but now needs a free account + authtoken.

### Option B — Render (free hosted) — see Step 3 below.

---

## Step 3 — Deploy on Render (free hosted)

1. Go to <https://render.com> → **New** → **Web Service** → connect your GitHub
   repo.
2. Settings:
   - **Language / Environment:** Node
   - **Build command:** `npm install && npm run build`
   - **Start command:** `npm start`
   - **Instance type:** **Free** (512 MB, single instance — perfect for the
     in-memory state).
3. **Environment → Add Environment Variable:**
   - `DAILY_API_KEY` = your Daily key
   - `ROUND_SECONDS` = `45` (optional; good length for real testing)
   - `BREAK_SECONDS` = `10` (optional)
   - `MAX_ROUNDS` = `7` (optional)
4. Create the service and wait for the build. Use the `https://<name>.onrender.com`
   URL it gives you.

> **Two things to know about Render Free:**
> - It **spins down after ~15 min idle** and cold-starts in 30–60s. Hit the URL
>   once to wake it *before* you start an event so participants don't time out.
> - Keep it to **one instance** — the in-memory state assumes a single server.
>   (Render Free is single-instance by default, so you're fine.)

## Step 4 — Test across devices

1. On your laptop, open the deployed URL → **Host a new event**.
2. **Copy the join link** and send it to your phone / another laptop (or open it in
   another browser). Join with different names on each device.
3. Back on the host screen, hit **Start event**.
4. Each device should be placed into a shared Daily room with a countdown, then
   auto-rotate to the next date after the break. Allow camera/mic on each device.

You need **at least 2 participants**; add a 3rd/4th to see real rotation and the
"sitting out" case.

---

## Making it Vercel-ready later (the real architecture)

When you want Vercel (or any multi-instance host), move the three pieces of shared
state out of process memory:

1. **Event + participant + schedule state → Postgres** (or Upstash Redis for the
   prototype). API routes read/write there instead of the in-memory `Map`.
2. **Round clock → derive lazily, don't rely on `setTimeout`.** Store
   `eventStartedAt` and compute the current round/phase from elapsed time on each
   request. Provision the next round's Daily rooms with a scheduled job
   (Vercel Cron, QStash, or a small worker) rather than an in-process timer.
3. **Per-round room provisioning → a durable job/queue** so exactly one worker
   creates the rooms, even with many instances.

That's the same logic you have now, just with the store and the timer swapped for
durable infrastructure. Happy to do that refactor when you're ready.
