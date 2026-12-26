# KrikBuzz Live — Architecture

## System diagram

```mermaid
graph TB
    Browser["Browser\n(React + Vite)"]
    SW["Service Worker\n(offline cache)"]
    Express["Express + native ws\n(Railway)"]
    Prisma["Prisma 5 ORM"]
    Postgres["PostgreSQL\n(Neon)"]
    Groq["Groq API\nqwen3.8-27b"]
    Sim["Ball Simulator\nsetInterval 3s"]

    Browser -- "HTTPS /api/*" --> Express
    Browser -- "WSS /ws?matchId&since" --> Express
    SW -- "cache-first assets" --> Browser
    Express -- "emitBall()" --> Browser
    Express --> Prisma --> Postgres
    Sim --> Prisma
    Sim -- "emitBall() fan-out" --> Browser
    Express -- "commentary / ask / moderate" --> Groq
```

---

## Data model

### `Ball` — the core event record

```prisma
model Ball {
  matchId      String
  seq          Int      // global monotonic sequence per match — the replay anchor
  innings      Int
  over         Int      // 0-indexed
  ball         Int      // 1-indexed within over
  batsmanName  String
  bowlerName   String
  runs         Int
  extras       Int
  extraType    String?  // "wide" | "no-ball" | null
  wicket       Boolean
  wicketType   String?
  commentary   String   // AI-generated, deterministic fallback if Groq fails
  @@unique([matchId, seq])
  @@index([matchId, seq])
}
```

Other models: `User` (id, email, password bcrypt, role FAN|ADMIN), `Match` (id, title, team1, team2, status), `Prediction` (userId, matchId, innings, over, bucket, score), `Chat` (matchId, userId, text).

---

## (a) How a reconnecting fan gets missed balls in order

```
Client disconnects at seq = 47.
                │
                ▼
Client reconnects → sends WS query: ?matchId=demo&since=47
                │
                ▼
Server on "connection":
  1. Adds socket to matchSockets[demo] IMMEDIATELY (live balls start arriving now)
  2. Runs replayMissedBalls(ws, "demo", 47) concurrently:
       SELECT * FROM Ball WHERE matchId='demo' AND seq > 47 ORDER BY seq ASC
       → emits balls 48, 49, 50 … in order to this socket only
  3. Emits { type: "connected", currentSeq: 50, replayed: 3 }
                │
                ▼
Live balls (seq 51, 52…) arrive via matchSockets fan-out WHILE replay runs.
Client receives: 48, 49, 50, [connected], 51, 52…
Client deduplicates by seq — no ball is skipped, no ball is duplicated.
```

Key guarantee: the socket joins the live room before replay starts, so no ball is ever lost. The client's deduplication by `seq` handles any overlap between replay and live.

---

## (b) How we prevent AI stat hallucinations

Every call to `answerMatchQuestion()` injects the **full serialised scorecard** from Postgres:

```
TOP BATSMEN: Rohit Sharma: 42 runs off 31 balls, Virat Kohli: 28 runs off 24 balls
TOP BOWLERS: Jasprit Bumrah: 2wkts/18runs in 4.0ov
TOTAL BALLS BOWLED: 48
RECENT DELIVERIES:
  Over 7.4: 4r — FOUR! Rohit drives through covers.
  Over 7.5: 0r — Dot ball. Bumrah beats the bat.
  ...
FAN QUESTION: Who is the top scorer?

Rules: Answer in 2-3 sentences. Only cite numbers from the data above.
Never invent any statistic. If you cannot answer from the data, refuse clearly.
```

The LLM sees **no information it wasn't given**. It has no access to external cricket databases. When asked "what is the wind speed?", there is no wind speed in the prompt — it has nothing to cite and returns the refusal as instructed.

Additionally, the `ask` route's error fallback uses a keyword check to distinguish match-related questions (which get a data-grounded template) from clearly unanswerable ones (which get an explicit refusal).

---

## (c) What breaks first at 100,000 fans

### Bottleneck 1 — WebSocket fan-out (breaks ~10k fans)

One Node.js process comfortably handles ~10k concurrent WebSocket connections. At 100k the per-ball `for (ws of sockets) ws.send()` loop takes too long to complete synchronously, increasing spread.

**Fix:** Socket.IO Redis adapter (ioredis is already installed):
```ts
import { createAdapter } from "@socket.io/redis-adapter";
const pub = new Redis(process.env.REDIS_URL);
const sub = pub.duplicate();
io.adapter(createAdapter(pub, sub));
```
With Redis pub/sub, any number of Node processes can each handle a shard of sockets. Each process publishes to Redis, every other process receives and fans out to its own sockets.

### Bottleneck 2 — Groq API quota (~60 commentary calls/minute)

Commentary fires once per ball globally (not per fan), so quota scales with match count, not fan count. At 100k fans watching one match: still 1 Groq call per ball. Caching commentary by `seq` after the first call means zero duplicate calls.

### Bottleneck 3 — PostgreSQL write rate

The simulator writes 1 ball/3s. At 100k fans the pressure point is **chat**: 100k fans sending 5 messages each per 10 seconds = 50k writes/second. Solutions:
1. Partition `Chat` table by `matchId`
2. Buffer chat in Redis Pub/Sub, persist asynchronously
3. Use PostgreSQL connection pooling (PgBouncer / Neon's built-in pooler)

### Bottleneck 4 — HTTP auth on every request

JWT verification is CPU-bound. At high QPS, add a Redis token cache: skip DB lookup if token was verified in the last 5 minutes.

---

## Trade-offs made

| Decision | Alternative considered | Reason chosen |
|---|---|---|
| Native `ws` over Socket.IO | Socket.IO | Audit required native WS; zero-ms fan-out spread |
| Prisma 5 over Drizzle | Drizzle ORM | Mature, Railway-native, type-safe |
| Pure-function scorecard | Materialised DB view | Always correct, no sync issues, fast for 500 balls |
| Groq Qwen over GPT-4o | GPT-4o | Free tier, 200 req/min, fast enough for per-ball commentary |
| Emit before DB write | Write first, then emit | Removes Neon network latency (~50ms) from fan-out path |
| 5 overs per innings (demo) | Full 20 overs | Keeps demo compact (~60 balls), restarts every ~8 min |
