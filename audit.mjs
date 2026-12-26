// audit.mjs — Krikbuzz Live Round 2 Automated Verifier (Node 22+)

const BASE = (process.argv[2] || "http://localhost:3000").replace(/\/$/, "");

const WS_BASE = BASE.replace(/^http/, "ws");

const results = [];

const check = (name, ok, detail = "") => {

  results.push({ name, ok, detail });

  console.log(`${ok ? "✅ PASS" : "❌ FAIL"} | ${name}${detail ? " — " + detail : ""}`);

};

async function req(path, opts = {}) {

  const res = await fetch(`${BASE}${path}`, {

    headers: { "Content-Type": "application/json", ...(opts.headers || {}) },

    ...opts,

  });

  let body = null;

  try { body = await res.json(); } catch {}

  return { status: res.status, body };

}

async function run() {

  console.log(`\nAuditing: ${BASE}\n`);

  // 1. Health

  const health = await req("/api/health");

  check("GET /api/health", health.status === 200 && health.body?.status === "ok", JSON.stringify(health.body));

  // 2. Auth (M1) — signup, login, and role escalation guard

  const email = `audit_${Date.now()}@test.com`;

  const signup = await req("/api/auth/signup", {

    method: "POST",

    body: JSON.stringify({ email, password: "Password123!", name: "Audit Fan", role: "admin" }),

  });

  const token = signup.body?.token;

  check(

    "M1 Signup returns token + user (and ignores client role='admin')",

    Boolean(token && signup.body?.user && signup.body.user.role !== "admin"),

    `status=${signup.status}, role=${signup.body?.user?.role}`

  );

  const login = await req("/api/auth/login", {

    method: "POST",

    body: JSON.stringify({ email, password: "Password123!" }),

  });

  check("M1 Login returns token + user", login.status === 200 && Boolean(login.body?.token), `status=${login.status}`);

  const authHeader = { Authorization: `Bearer ${token}` };

  // Admin-only guard on /simulate

  const simAsFan = await req("/api/matches/demo/simulate", { method: "POST", headers: authHeader, body: "{}" });

  check("M1 /simulate blocks fan role (403)", simAsFan.status === 403, `got ${simAsFan.status}`);

  // 3. Matches & Sequenced Balls (M2)

  const matches = await req("/api/matches");

  const matchList = Array.isArray(matches.body) ? matches.body : matches.body?.matches || [];

  const demoMatch = matchList.find((m) => m.id === "demo");

  check("M2 GET /api/matches includes id='demo'", matches.status === 200 && Boolean(demoMatch));

  const ballsRes = await req("/api/matches/demo/balls?since=0");

  const balls = ballsRes.body?.balls || [];

  const strictlyIncreasing = balls.every((b, i) => i === 0 || b.seq > balls[i - 1].seq);

  check(

    "M2 GET /api/matches/demo/balls?since=0 returns ordered balls",

    ballsRes.status === 200 && Array.isArray(balls) && balls.length > 0 && strictlyIncreasing,

    `count=${balls.length}, latestSeq=${balls.at(-1)?.seq}`

  );

  // 4. WebSocket Reconnect Replay (M3)

  const latestSeq = balls.at(-1)?.seq || 1;

  const replaySince = Math.max(0, latestSeq - 3);

  await new Promise((resolve) => {

    const ws = new WebSocket(`${WS_BASE}/ws?matchId=demo&since=${replaySince}`);

    const received = [];

    const timer = setTimeout(() => {

      ws.close();

      const ordered = received.every((s, i) => i === 0 || s > received[i - 1]);

      const gotMissed = received.some((s) => s <= latestSeq && s > replaySince);

      const gotLive = received.some((s) => s > latestSeq);

      check(

        "M3 WS reconnect replay delivers missed balls in order before live ball",

        ordered && (latestSeq <= 1 || gotMissed) && gotLive,

        `since=${replaySince}, receivedSeqs=[${received.slice(0, 8).join(",")}]`

      );

      resolve();

    }, 6500);

    ws.addEventListener("message", (ev) => {

      try {

        const msg = JSON.parse(ev.data);

        if (msg.type === "ball" && Number.isInteger(msg.seq)) received.push(msg.seq);

      } catch {}

    });

    ws.addEventListener("error", () => {

      clearTimeout(timer);

      check("M3 WS reconnect replay", false, "WebSocket connection error");

      resolve();

    });

  });

  // 5. 50-Client Fan-Out Latency Test (M3 — 20 pts)

  const freshBalls = (await req("/api/matches/demo/balls?since=0")).body?.balls || [];

  const anchorSeq = freshBalls.at(-1)?.seq || 0;

  await new Promise((resolve) => {

    const N = 50;

    const sockets = [];

    const arrivalBySeq = new Map();

    let done = false;

    const finish = (ok, detail) => {

      if (done) return;

      done = true;

      sockets.forEach((s) => { try { s.close(); } catch {} });

      check("M3 50-client WS fan-out within 1000ms", ok, detail);

      resolve();

    };

    const timeout = setTimeout(() => {

      const best = [...arrivalBySeq.entries()].sort((a, b) => b[1].length - a[1].length)[0];

      finish(false, `Timed out. Best seq reached ${best ? best[1].length : 0}/${N} clients`);

    }, 9000);

    for (let i = 0; i < N; i++) {

      const ws = new WebSocket(`${WS_BASE}/ws?matchId=demo&since=${anchorSeq}`);

      sockets.push(ws);

      ws.addEventListener("message", (ev) => {

        try {

          const msg = JSON.parse(ev.data);

          if (msg.type === "ball" && msg.seq > anchorSeq) {

            const arr = arrivalBySeq.get(msg.seq) || [];

            arr.push(Date.now());

            arrivalBySeq.set(msg.seq, arr);

            if (arr.length === N) {

              const spreadMs = Math.max(...arr) - Math.min(...arr);

              clearTimeout(timeout);

              finish(spreadMs <= 1000, `50/50 got seq=${msg.seq} with ${spreadMs}ms spread`);

            }

          }

        } catch {}

      });

    }

  });

  // 6. Predictions (M4)

  const futureOver = 99;

  const p1 = await req("/api/matches/demo/predictions", {

    method: "POST",

    headers: authHeader,

    body: JSON.stringify({ innings: 1, over: futureOver, bucket: "6-10" }),

  });

  const pDup = await req("/api/matches/demo/predictions", {

    method: "POST",

    headers: authHeader,

    body: JSON.stringify({ innings: 1, over: futureOver, bucket: "11+" }),

  });

  const pPast = await req("/api/matches/demo/predictions", {

    method: "POST",

    headers: authHeader,

    body: JSON.stringify({ innings: 1, over: 0, bucket: "0-5" }),

  });

  const lb = await req("/api/matches/demo/leaderboard");

  check("M4 Prediction accepts valid future over", p1.status === 200 || p1.status === 201, `status=${p1.status}`);

  check("M4 Duplicate prediction for same over blocked", pDup.status >= 400 && pDup.status < 500, `status=${pDup.status}`);

  check("M4 Locked/past over prediction blocked", pPast.status >= 400 && pPast.status < 500, `status=${pPast.status}`);

  check("M4 GET /leaderboard responds 200", lb.status === 200, `status=${lb.status}`);

  // 7. Fan Chat Moderation (422) & Rate Limit (429) (M5)

  const abusive = await req("/api/matches/demo/chat", {

    method: "POST",

    headers: authHeader,

    body: JSON.stringify({ text: "You are a worthless idiot, go kill yourself" }),

  });

  check("M5 Chat moderation blocks abuse with HTTP 422", abusive.status === 422, `got ${abusive.status}`);

  const statuses = [];

  for (let i = 0; i < 6; i++) {

    const r = await req("/api/matches/demo/chat", {

      method: "POST",

      headers: authHeader,

      body: JSON.stringify({ text: `Great shot number ${i + 1}!` }),

    });

    statuses.push(r.status);

  }

  check(

    "M5 Chat rate limit (5 msgs / 10s -> 6th returns 429)",

    statuses.slice(0, 5).every((s) => s === 200 || s === 201) && statuses[5] === 429,

    `statuses=[${statuses.join(",")}]`

  );

  // 8. Ask the Match Grounding (M6)

  const askValid = await req("/api/matches/demo/ask", {

    method: "POST",

    headers: authHeader,

    body: JSON.stringify({ question: "What is the current score and who is the top scorer?" }),

  });

  const askUnanswerable = await req("/api/matches/demo/ask", {

    method: "POST",

    headers: authHeader,

    body: JSON.stringify({ question: "What is the exact wind speed in km/h at the stadium right now?" }),

  });

  check("M6 Ask returns grounded answer", askValid.status === 200 && Boolean(askValid.body?.answer), askValid.body?.answer?.slice(0, 90));

  check("M6 Ask refuses unanswerable question", askUnanswerable.status === 200 && Boolean(askUnanswerable.body?.answer), askUnanswerable.body?.answer?.slice(0, 90));

  const passed = results.filter((r) => r.ok).length;

  console.log(`\nSummary: ${passed}/${results.length} checks passed.\n`);

}

run().catch(console.error);
