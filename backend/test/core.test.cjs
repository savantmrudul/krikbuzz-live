const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { WebSocket } = require("ws");
const { computeScorecard, getRunBucket } = require("../dist/lib/scorecard");

test("scorecard counts legal balls and extras separately", () => {
  const base = { innings: 1, over: 0, batsmanName: "A", bowlerName: "B", wicket: false };
  const score = computeScorecard([
    { ...base, seq: 1, ball: 1, runs: 4, extras: 0 },
    { ...base, seq: 2, ball: 2, runs: 0, extras: 1, extraType: "wide" },
    { ...base, seq: 3, ball: 2, runs: 0, extras: 1, extraType: "no-ball" },
    { ...base, seq: 4, ball: 2, runs: 0, extras: 0, wicket: true, wicketPlayer: "A" }
  ])["1"];
  assert.equal(score.runs, 6);
  assert.equal(score.wickets, 1);
  assert.equal(score.legalBalls, 2);
  assert.equal(score.runRate, 18);
  assert.equal(score.batsmen.A.runs, 4);
  assert.equal(score.batsmen.A.isOut, true);
  assert.deepEqual([0, 5, 6, 10, 11].map(getRunBucket), ["0-5", "0-5", "6-10", "6-10", "11+"]);
});

test("replay precedes live events and fan-out reaches 50 sockets", async () => {
  const rows = Array.from({ length: 1200 }, (_, i) => ({ seq: i + 1, matchId: "demo" }));
  let first = true;
  const prismaPath = require.resolve("../dist/lib/prisma");
  require.cache[prismaPath] = {
    id: prismaPath, filename: prismaPath, loaded: true,
    exports: { prisma: { ball: { findMany: async ({ where, take }) => {
      const page = rows.filter(b => b.seq > where.seq.gt).slice(0, take);
      if (first) { first = false; await new Promise(resolve => setTimeout(resolve, 25)); }
      return page;
    } } } }
  };
  const hub = require("../dist/ws/hub");
  const server = http.createServer();
  const wss = hub.initWebSocket(server);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const url = "ws://127.0.0.1:" + server.address().port + "/ws?matchId=demo&since=";
  const sockets = [];
  try {
    const received = [];
    const replay = new Promise((resolve, reject) => {
      const s = new WebSocket(url + "0"); sockets.push(s);
      s.on("error", reject);
      s.on("message", raw => {
        const msg = JSON.parse(raw);
        if (msg.type === "ball") received.push(msg.seq);
        if (msg.type === "connected") resolve();
      });
      s.on("open", () => {
        setTimeout(() => {
          rows.push({ seq: 1201, matchId: "demo" });
          hub.emitBall("demo", { type: "ball", seq: 1201 });
        }, 5);
      });
    });
    await replay;
    await new Promise(resolve => setTimeout(resolve, 30));
    assert.deepEqual(received, Array.from({ length: 1201 }, (_, i) => i + 1));
    const arrivals = [];
    const clients = Array.from({ length: 50 }, () => new Promise((resolve, reject) => {
      const s = new WebSocket(url + "1201"); sockets.push(s);
      s.on("error", reject);
      s.on("message", raw => {
        const msg = JSON.parse(raw);
        if (msg.type === "connected") resolve(s);
        if (msg.type === "ball" && msg.seq === 1202) arrivals.push(Date.now());
      });
    }));
    await Promise.all(clients);
    hub.emitBall("demo", { type: "ball", seq: 1202 });
    const deadline = Date.now() + 2000;
    while (arrivals.length < 50 && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal(arrivals.length, 50);
    assert.ok(Math.max(...arrivals) - Math.min(...arrivals) < 1000);
  } finally {
    sockets.forEach(s => s.terminate());
    await new Promise(resolve => wss.close(resolve));
    await new Promise(resolve => server.close(resolve));
  }
});
