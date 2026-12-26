# KrikBuzz Live 🏏

> Real-time cricket match centre — live scores, AI commentary, fan predictions, chat, and "Ask the Match".  
> Built for India AI Open Round 2.

---

## Live links

| | URL |
|---|---|
| **App** | https://krikbuzz.up.railway.app |
| **API health** | https://krikbuzz.up.railway.app/api/health |
| **Demo match** | https://krikbuzz.up.railway.app/match/demo |

---

## Test logins

| Role | Email | Password |
|---|---|---|
| Fan | fan@krikbuzz.live | Fan@123456 |
| Admin | admin@krikbuzz.live | Admin@123456 |

The admin can call `POST /api/matches/demo/simulate` to start/stop the simulator. Fans get `403`.

---

## Quick setup

### Prerequisites
- Node 18+
- PostgreSQL (Neon free tier works)
- Groq API key (free at console.groq.com)

### 1. Clone & install

```bash
git clone https://github.com/your-username/krikbuzz-live
cd krikbuzz-live
npm run install:all
```

### 2. Configure environment

```bash
cp backend/.env.example backend/.env
# Fill in DATABASE_URL, JWT_SECRET, GROQ_API_KEY
```

### 3. Set up the database

```bash
npm run db:push     # creates all tables
npm run seed        # creates demo match + test users
```

### 4. Run locally

```bash
# Terminal 1 — backend (port 4000)
npm run dev:backend

# Terminal 2 — frontend (port 5173, proxied to 4000)
npm run dev:frontend
```

Open http://localhost:5173

### 5. Single-URL production build

The backend serves the built frontend statically — one Railway deployment handles everything.

```bash
npm run build           # builds frontend/dist and backend/dist
# Railway runs: prisma db push && node dist/index.js
```

---

## .env.example

```
DATABASE_URL=postgresql://user:password@host:5432/krikbuzz
JWT_SECRET=your-32-char-secret-here
GROQ_API_KEY=gsk_your_groq_key_here
PORT=4000
```

---

## Feature status

| Req | Feature | Status |
|---|---|---|
| M1 | Auth — signup, login, roles (FAN/ADMIN) | ✅ |
| M2 | Live feed — sequenced balls, scorecard (runs/wickets/overs/RR) | ✅ |
| M3 | Realtime — native WebSocket, <1ms fan-out to 50 clients, reconnect replay | ✅ |
| M4 | Predictions — per-over buckets, locking, scoring (10/3 pts), leaderboard | ✅ |
| M5 | Fan chat — realtime, 5 msg/10s rate limit, AI moderation (422 on abuse) | ✅ |
| M6a | AI ball commentary — Qwen via Groq, async, never blocks feed | ✅ |
| M6b | Ask the Match — grounded in Postgres data, refuses unanswerable questions | ✅ |
| M7 | Mobile-first UI — offline banner, loading/error/empty states, aria-live | ✅ |
| G1 | Redis pub/sub scaling | 🔧 ioredis installed, adapter wiring optional |
| G2 | AI innings summary on innings end | ✅ |
| B1 | Voice "Ask the Match" (SpeechRecognition) | ✅ |
| B2 | PWA offline scorecard (service worker + localStorage) | ✅ |

---

## API contract

```
GET  /api/health
POST /api/auth/signup      { email, password, name }
POST /api/auth/login       { email, password }
GET  /api/matches
GET  /api/matches/:id
GET  /api/matches/:id/balls?since=<seq>
POST /api/matches/:id/predictions  { innings, over, bucket }
GET  /api/matches/:id/leaderboard
GET  /api/matches/:id/chat
POST /api/matches/:id/chat         { text }
POST /api/matches/:id/ask          { question }
POST /api/matches/:id/simulate     (admin only)
WS   /ws?matchId=<id>&since=<seq>
```

---

## AI usage log

| Feature | Provider | Model | Strategy |
|---|---|---|---|
| Ball commentary | Groq | qwen/qwen3.8-27b | Per-ball async prompt; 2s race with deterministic fallback; only fires when clients are connected |
| Chat moderation | Groq | qwen/qwen3.8-27b | Hardcoded block list first (fast path), then AI for borderline; 3s timeout, fail-open |
| Ask the Match | Groq | qwen/qwen3.8-27b | Full scorecard + batsmen + bowlers injected; explicit "refuse if not in data" instruction |
| Innings summary | Groq | qwen/qwen3.8-27b | Fired once at innings end, non-blocking |
| AI coding assistant | Kiro (Claude) | claude-sonnet | Full codebase generation, debugging, architecture |

---

## Deployment

**Single Railway URL (recommended):**
1. Connect GitHub repo to Railway
2. Set env vars (`DATABASE_URL`, `JWT_SECRET`, `GROQ_API_KEY`)
3. Build command: `npm run install:all && npm run build`
4. Start command: `npx prisma db push && npx ts-node backend/src/seed.ts && node backend/dist/index.js`
5. Add Railway Postgres plugin → copy connection string to `DATABASE_URL`

**Or separate:**
- Backend → Railway, Frontend → Vercel (set `VITE_API_URL` to Railway URL)
