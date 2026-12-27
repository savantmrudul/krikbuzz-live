# KrikBuzz Live

A mobile-first cricket match centre with a continuously running demo, ball-by-ball replay, predictions, leaderboards, fan chat and grounded match questions.

## Run locally

Use Node.js 22.12 or newer and PostgreSQL.

~~~sh
npm run install:all
cp backend/.env.example backend/.env
# Set DATABASE_URL, a random JWT_SECRET, and GROQ_API_KEY or GEMINI_API_KEY.
npm run db:push
npm run seed
npm run dev:backend
~~~

In a second terminal, run npm run dev:frontend and open http://localhost:5173. The Vite proxy forwards API and WebSocket traffic to port 4000. On Windows PowerShell, use Copy-Item backend/.env.example backend/.env.

For a single production-style server, run npm run build and npm start. The server serves the built frontend and API from the same origin.

## Test accounts

Local seed accounts are fan@krikbuzz.live / Fan@123456 and admin@krikbuzz.live / Admin@123456. In production, set NODE_ENV=production. The admin is seeded only when ADMIN_SEED_PASSWORD is set. Use a private password and never publish it. The fan account is for demonstration only.

## Tests

~~~sh
npm test --prefix backend
npm run build
~~~

The tests use a mocked database and real local HTTP and WebSocket connections. They cover auth roles, prediction locking and duplicates, moderation, rate limits, score calculation, ordered replay and 50-client fan-out. Run a separate live check against your own deployment before submitting. The audit.mjs script creates a test account and chat messages on the target server.

## API

- GET /api/health
- POST /api/auth/signup with email, password and name
- POST /api/auth/login with email and password
- GET /api/matches
- GET /api/matches/:id/balls?since=0
- WebSocket /ws?matchId=demo&since=0
- POST /api/matches/:id/predictions with innings, over and bucket
- GET /api/matches/:id/leaderboard
- GET and POST /api/matches/:id/chat with text for POST
- POST /api/matches/:id/ask with question
- POST /api/matches/:id/simulate with admin bearer token

Over numbers in the API start at zero. Authenticated requests use Authorization: Bearer <token>.

## Deployment

Connect the public repository to Railway. The root railway.json builds both applications and starts the server. Set DATABASE_URL, JWT_SECRET, NODE_ENV=production, PORT if required, and one working AI provider key. Keep secrets in Railway variables. Use a persistent PostgreSQL database.

For a new database, initialize the schema with npm run db:push before starting the service. For an existing database from the original schema, back it up and apply backend/prisma/upgrades/001_cycles.sql with psql before deploying this revision. The SQL preserves existing balls and predictions. Do not run the upgrade against an unrelated schema.

Seed accounts deliberately with npm run seed against the intended database. Set ADMIN_SEED_PASSWORD privately if an admin is needed. Verify /api/health, /match/demo, login, AI provider access, and reconnect in an incognito window. Keep the service running until 31 January.

## AI usage log

The original project documented Kiro with Claude for initial implementation. Codex reviewed and revised replay ordering, cycle storage, reconnect handling, grounded answers, tests and deployment documentation. Runtime AI uses the configured Groq or Gemini provider for commentary, moderation and fact selection. Provider failures use deterministic commentary and limited question fallbacks. Moderation falls back to local checks.

## Submission summary

KrikBuzz Live provides a live cricket scorecard, ball feed, predictions, chat and grounded match questions.
React and Express connect through WebSockets and PostgreSQL, with asynchronous AI commentary and ordered replay.
Next I would add Redis-backed fan-out and shared rate limits, then load-test multiple instances.
