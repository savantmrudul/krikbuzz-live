const test = require("node:test");
const assert = require("node:assert/strict");
const { fork } = require("node:child_process");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { WebSocket } = require("ws");

test("Redis fans out across instances and transfers the simulator lease after a crash", {
  skip: !process.env.REDIS_TEST_URL, timeout: 45000
}, async () => {
  const prefix = "krikbuzz-test-" + randomUUID();
  const workers = [];
  const sockets = [];
  function worker() {
    const child = fork(path.join(__dirname, "fixtures/redis-worker.cjs"), [], {
      env: { ...process.env, REDIS_URL: process.env.REDIS_TEST_URL, REDIS_PREFIX: prefix, SIM_LEASE_MS: "10000" },
      stdio: ["ignore", "pipe", "pipe", "ipc"], windowsHide: true
    });
    child.events = [];
    child.on("message", m => child.events.push(m));
    child.stderr.on("data", b => process.stderr.write(b));
    workers.push(child);
    return child;
  }
  async function waitFor(fn, ms = 15000) {
    const until = Date.now() + ms;
    while (Date.now() < until) {
      const result = fn();
      if (result) return result;
      await new Promise(r => setTimeout(r, 50));
    }
    throw Error("Timed out waiting for Redis test event");
  }
  try {
    const a = worker(), b = worker();
    const ready = w => w.events.find(e => e.type === "ready");
    await waitFor(() => ready(a) && ready(b));
    const owner = await waitFor(() => workers.find(w => w.events.some(e => e.type === "started")));
    assert.equal(workers.filter(w => w.events.some(e => e.type === "started")).length, 1);
    const messages = [[], []];
    for (const [i, w] of workers.entries()) {
      const ws = new WebSocket("ws://127.0.0.1:" + ready(w).port + "/ws?matchId=demo&since=0");
      sockets.push(ws);
      ws.on("message", raw => messages[i].push(JSON.parse(raw)));
    }
    await waitFor(() => messages.every(m => m.some(x => x.type === "connected")));
    a.send({ type: "emit", payload: { type: "ball", seq: 1 } });
    await waitFor(() => messages.every(m => m.some(x => x.type === "ball" && x.seq === 1)));
    for (let i = 0; i < 6; i++) {
      const w = i % 2 ? a : b;
      w.send({ type: "slot" });
      await waitFor(() => workers.reduce((n, child) => n + child.events.filter(e => e.type === "slot").length, 0) === i + 1);
    }
    const slots = workers.flatMap(w => w.events.filter(e => e.type === "slot"));
    assert.equal(slots.filter(e => e.result.allowed).length, 5);
    const survivor = owner === a ? b : a;
    owner.kill();
    await waitFor(() => survivor.events.some(e => e.type === "started"), 25000);
    assert.equal(survivor.events.filter(e => e.type === "started").length, 1);
  } finally {
    sockets.forEach(s => s.terminate());
    workers.forEach(w => { if (w.connected) w.send({ type: "shutdown" }); });
    await new Promise(r => setTimeout(r, 300));
    workers.forEach(w => { if (!w.killed && w.exitCode === null) w.kill(); });
    // Delete only keys belonging to this test.
    const Redis = require("ioredis");
    const redis = new Redis(process.env.REDIS_TEST_URL, { lazyConnect: true });
    try {
      await redis.connect();
      const keys = await redis.keys(prefix + ":*");
      if (keys.length) await redis.del(...keys);
    } finally { redis.disconnect(); }
  }
});
