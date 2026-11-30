// Sankalp Dham service worker: makes the app installable and keeps the
// basic screens (logo, icons, styles) available on a weak connection.
// Data (donations, expenses) is always fetched live, never cached.
const CACHE = "sankalpdham-v4";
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

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  // Static files: cache first. Pages: network first, fall back to cache when offline.
  const isDev = self.location.hostname === "localhost" || self.location.hostname === "127.0.0.1";
  const isStatic = (!isDev && url.pathname.startsWith("/_next/static/")) || url.pathname.startsWith("/brand/");
  if (isStatic) {
    event.respondWith(
      caches.match(request).then((hit) => hit || fetch(request).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(request, copy));
        return res;
      })),
    );
    return;
  }
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match(request).then((hit) => hit || Response.error())));
  }
});
