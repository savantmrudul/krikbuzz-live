const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
process.env.JWT_SECRET = "test-only-secret-with-at-least-32-characters";
delete process.env.GROQ_API_KEY;
delete process.env.GEMINI_API_KEY;
const users = [], predictions = [], chats = [];
const match = { id: "demo", currentCycle: 0, title: "Demo", team1: "A", team2: "B" };
const prismaPath = require.resolve("../dist/lib/prisma");
require.cache[prismaPath] = { id: prismaPath, filename: prismaPath, loaded: true, exports: { prisma: {
  user: {
    findUnique: async ({ where }) => users.find(u => where.email ? u.email === where.email : u.id === where.id) || null,
    create: async ({ data }) => { const u = { id: "u" + (users.length + 1), ...data }; users.push(u); return u; }
  },
  match: { findUnique: async ({ where }) => where.id === "demo" ? match : null },
  ball: { findFirst: async ({ where }) => where.over === 0 ? { seq: 1 } : null, findMany: async () => [] },
  prediction: {
    findUnique: async ({ where }) => {
      const k = where.userId_matchId_cycle_innings_over;
      return predictions.find(p => Object.keys(k).every(key => p[key] === k[key])) || null;
    },
    create: async ({ data }) => { const p = { id: "p" + predictions.length, ...data }; predictions.push(p); return p; }
  },
  chat: { create: async ({ data }) => { const c = { id: "c" + chats.length, createdAt: new Date(), ...data }; chats.push(c); return c; } }
} } };
const express = require("express");
const app = express();
app.use(express.json());
app.use("/api/auth", require("../dist/routes/auth").default);
app.use("/api/matches", require("../dist/routes/matches").default);
app.use("/api/matches/:id/predictions", require("../dist/routes/predictions").default);
app.use("/api/matches/:id/chat", require("../dist/routes/chat").default);
app.use("/api/matches/:id/ask", require("../dist/routes/ask").default);

test("auth, role enforcement, predictions and moderation contracts", async () => {
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  const post = async (path, body, token) => {
    const r = await fetch(base + path, { method: "POST", headers: {
      "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {})
    }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  };
  try {
    const signup = await post("/api/auth/signup", { email: "fan@example.com", password: "StrongPassword123!", name: "Fan", role: "ADMIN" });
    assert.equal(signup.status, 201);
    assert.equal(signup.body.user.role, "FAN");
    const login = await post("/api/auth/login", { email: "fan@example.com", password: "StrongPassword123!" });
    assert.equal(login.status, 200);
    const token = login.body.token;
    assert.equal((await post("/api/matches/demo/simulate", {}, token)).status, 403);
    assert.equal((await post("/api/matches/demo/predictions", { innings: 1, over: 0, bucket: "0-5" }, token)).status, 409);
    const prediction = { innings: 1, over: 1, bucket: "6-10" };
    assert.equal((await post("/api/matches/demo/predictions", prediction, token)).status, 201);
    assert.equal((await post("/api/matches/demo/predictions", prediction, token)).status, 409);
    assert.equal((await post("/api/matches/demo/chat", { text: "you are an idiot" }, token)).status, 422);
    for (let i = 0; i < 5; i++) assert.equal((await post("/api/matches/demo/chat", { text: "Great shot " + i }, token)).status, 201);
    assert.equal((await post("/api/matches/demo/chat", { text: "One more" }, token)).status, 429);
    const answer = await post("/api/matches/demo/ask", { question: "What is the wind speed?" }, token);
    assert.equal(answer.status, 200);
    assert.match(answer.body.answer, /don't have/i);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
