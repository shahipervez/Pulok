/* Makes the website an installable app that opens fast and still opens without internet.
   - pages: always the newest from the network; the saved copy only when there is no connection
   - /assets/ files have a content hash in the name, so a saved copy is never out of date
   - /api/, /admin/ and /media/ are never saved: personal data stays on the server */
const VERSION = "sh-v1";
const SHELL = "/?app=1";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll([SHELL, "/icon-192.png", "/manifest.json"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

async function trim(cache, max) {
  const keys = (await cache.keys()).filter((r) => new URL(r.url).pathname.startsWith("/assets/"));
  await Promise.all(keys.slice(0, Math.max(0, keys.length - max)).map((k) => cache.delete(k)));
}

self.addEventListener("fetch", (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  if (/^\/(api|admin|media|static)(\/|$)/.test(url.pathname)) return;

  if (request.mode === "navigate") {
    e.respondWith(fetch(request).then((r) => {
      if (r.ok && (r.headers.get("content-type") || "").includes("text/html")) {
        const copy = r.clone();
        e.waitUntil(caches.open(VERSION).then((c) => c.put(SHELL, copy)));
      }
      return r;
    }).catch(async () => (await caches.match(SHELL)) || Response.error()));
    return;
  }

  if (url.pathname.startsWith("/assets/") || (url.pathname.startsWith("/voice/") && url.pathname.endsWith(".mp3"))) {
    e.respondWith(caches.match(request).then((hit) => hit || fetch(request).then((r) => {
      if (r.status === 200) {
        const copy = r.clone();
        e.waitUntil(caches.open(VERSION).then((c) => c.put(request, copy).then(() => trim(c, 120))));
      }
      return r;
    })));
  }
});
