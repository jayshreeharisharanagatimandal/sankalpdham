// Sankalp Dham service worker.
// - Makes the app installable (Chrome "Install app", Android/iPhone home screen).
// - Updates itself: pages always come from the network first, so a new version
//   of the site shows up the next time the app is opened. Code files have new
//   names on every release, and logos/photos refresh quietly in the background.
// - Data (donations, expenses) is never cached here; it is always live.
const CACHE = "sankalpdham-v5";
const PRECACHE = ["/brand/app-logo-192.png", "/brand/app-logo-512.png", "/brand/logo-color.png", "/brand/darshan.jpg"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function fromCacheThenRefresh(request) {
  return caches.open(CACHE).then((cache) =>
    cache.match(request).then((hit) => {
      const refresh = fetch(request)
        .then((res) => {
          if (res.ok) cache.put(request, res.clone());
          return res;
        })
        .catch(() => hit);
      return hit || refresh;
    }),
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  const isDev = self.location.hostname === "localhost" || self.location.hostname === "127.0.0.1";

  // Code files: their names change on every release, so a cached copy is always correct.
  if (!isDev && url.pathname.startsWith("/_next/static/")) {
    event.respondWith(caches.match(request).then((hit) => hit || fetch(request).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(request, copy));
      return res;
    })));
    return;
  }
  // Logos and photos: show instantly, refresh in the background.
  if (url.pathname.startsWith("/brand/")) {
    event.respondWith(fromCacheThenRefresh(request));
    return;
  }
  // Pages: always try the network first (this is what keeps the app up to date).
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match(request).then((hit) => hit || Response.error())));
  }
});
