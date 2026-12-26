// KrikBuzz Live — Service Worker
// Caches app shell for offline scorecard access

const CACHE = "krikbuzz-v1";
const APP_SHELL = [
  "/",
  "/index.html",
  "/manifest.json",
];

// Install — cache app shell
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

// Activate — delete old caches
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Fetch strategy:
// - API requests: network-first, fall through to network error (no stale API data)
// - Static assets: cache-first
// - Navigation: network-first, fall back to cached index.html
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // Skip non-GET and WebSocket upgrade requests
  if (event.request.method !== "GET") return;
  if (url.pathname.startsWith("/ws")) return;

  // API — always network, never serve stale
  if (url.pathname.startsWith("/api")) return;

  // Static assets (JS, CSS, images) — cache-first
  if (url.pathname.match(/\.(js|css|svg|png|ico|woff2?)$/)) {
    event.respondWith(
      caches.match(event.request).then(
        (cached) => cached || fetch(event.request).then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE).then((c) => c.put(event.request, clone));
          }
          return res;
        })
      )
    );
    return;
  }

  // Navigation (HTML) — network-first, offline fallback to index.html
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res.ok) {
          const clone = res.clone();
          caches.open(CACHE).then((c) => c.put(event.request, clone));
        }
        return res;
      })
      .catch(() => caches.match("/index.html").then((r) => r || new Response("Offline", { status: 503 })))
  );
});
