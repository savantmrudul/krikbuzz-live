# KrikBuzz Live architecture

## Components

~~~mermaid
flowchart LR
  Browser[React and Vite browser] -->|HTTP API| API[Express API]
  Browser <-->|WebSocket| Hub[Match WebSocket hub]
  Simulator[3-second simulator] --> DB[(PostgreSQL via Prisma)]
  API <--> DB
  Simulator --> Hub
  Hub -->|Replay query| DB
  Simulator --> AI[AI provider]
  API --> AI
~~~

## Data model

User stores a bcrypt password hash and a server-assigned FAN or ADMIN role. JWTs carry the user ID and role. Match records track the current innings and cycle. Ball stores a match-wide increasing sequence, cycle, innings, over, legal ball position, extras, wicket and commentary. Prediction is unique per user, match, cycle, innings and zero-based over. Chat belongs to a user and match.

## Reconnect and replay

The browser retains the last received sequence and sends it as since when reconnecting. The hub registers the socket, buffers live events, and reads stored balls in ascending sequence in pages of 500. It sends the replay before flushing buffered events, dropping duplicate balls by sequence. The simulator persists each ball before broadcasting. Cycles preserve history and keep sequence numbers increasing when the demo restarts.

## Scoring and predictions

Wides and no-balls contribute extras without advancing legal balls. Overs are displayed as completed overs plus legal balls in the current over. Run rate divides runs by legal balls divided by six. Predictions lock when the first delivery of the specified over exists. Exact buckets score 10 points, adjacent buckets score 3, and other buckets score zero. Leaderboards aggregate stored prediction scores.

## AI and grounding

Commentary generation runs asynchronously after a ball is stored and broadcast. A deterministic line is available immediately and remains when the provider fails. Ask the Match gives the model a set of fact IDs derived from the stored scorecard. The server returns the selected stored fact, or a refusal for an unknown ID. Provider failure uses a small set of recognized question patterns. Chat moderation checks obvious abuse locally and uses the provider for additional classification. Provider errors currently fail open after the local check.

## Scaling and trade-offs

With REDIS_URL configured, every instance subscribes to Redis pub/sub and forwards events to its local sockets. A renewable per-match lease elects one simulator owner. The owner checks its lease before writing and the database unique sequence constraint provides an additional collision guard. Chat limits use atomic Redis counters. Without Redis, the app runs in single-instance mode. Redis pub/sub is at-most-once, so a lost connection or sequence gap triggers a database replay. At 100,000 fans, connection memory, network egress and synchronous fan-out remain bottlenecks. Add database pooling, shard channels by match, and load-test chat and provider quotas. Redis lease checks are not a database fencing token, so a long process pause during a write remains a failover risk.

PostgreSQL stores the full delivery history. Long-running demos need retention planning and bounded client views. A single process keeps replay ordering and deployment simple. The test suite exercises the hub with a mocked store and real local WebSockets.
