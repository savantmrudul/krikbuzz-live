const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");

test("M7 caches the app shell and built assets and serves navigation offline", async () => {
  const handlers = {};
  const entries = new Map();
  const deleted = [];
  const cache = {
    addAll: async urls => urls.forEach(url => entries.set(url, {
      text: async () => '<script src="/assets/app.js"></script><link href="/assets/app.css">'
    })),
    match: async key => entries.get(key),
    put: async () => {}
  };
  const context = {
    URL, Response,
    self: {
      location: { origin: "https://example.test" },
      addEventListener: (name, fn) => { handlers[name] = fn; },
      skipWaiting: async () => {}, clients: { claim: async () => {} }
    },
    caches: {
      open: async () => cache, match: async key => entries.get(key),
      keys: async () => ["krikbuzz-old", "other-app"], delete: async key => deleted.push(key)
    },
    fetch: async () => { throw Error("offline"); }
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../public/sw.js"), "utf8"), context);
  let work;
  handlers.install({ waitUntil: p => { work = p; } }); await work;
  assert.ok(entries.has("/assets/app.js"));
  assert.ok(entries.has("/assets/app.css"));
  handlers.activate({ waitUntil: p => { work = p; } }); await work;
  assert.deepEqual(deleted, ["krikbuzz-old"]);
  handlers.fetch({
    request: { method: "GET", mode: "navigate", url: "https://example.test/match/demo" },
    respondWith: p => { work = p; }
  });
  assert.equal(await work, entries.get("/index.html"));
});
