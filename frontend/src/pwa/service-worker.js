/* global BUILD_VERSION */
// Only code, fonts and explicitly listed app artwork may enter Cache Storage.
// Documents, RSC payloads, API/media gateways and mutations are never stored.
const PREFIX = "jahan-bastan-pwa-";
const CACHE = PREFIX + BUILD_VERSION;
const OFFLINE = "/pwa/offline.html";
const SHELL = [OFFLINE, "/pwa/icon-192.png", "/pwa/icon-512.png", "/pwa/icon-maskable-512.png", "/pwa/apple-touch-icon.png"];
const LIMIT = 100;

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL.map((url) => new Request(url, { cache: "reload", credentials: "omit" })));
    // A waiting worker is activated only after the visitor explicitly agrees,
    // or naturally once every tab using the old worker has closed.
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const own = (await caches.keys()).filter((key) => key.startsWith(PREFIX)).sort().reverse();
    // Keep two previous releases for tabs still loading their hashed chunks.
    await Promise.all(own.filter((key) => key !== CACHE).slice(2).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "ACTIVATE_UPDATE") event.waitUntil(self.skipWaiting());
});

function isStaticAsset(url) {
  return !url.search && (SHELL.includes(url.pathname) ||
    (url.pathname.startsWith("/_next/static/") && /\.(?:js|css|woff2?)$/.test(url.pathname)));
}

async function cachedAsset(request) {
  const current = await caches.open(CACHE);
  const found = await current.match(request);
  if (found) return found;
  // Reuse only content-addressed Next assets from older app releases.
  if (new URL(request.url).pathname.startsWith("/_next/static/")) {
    for (const key of (await caches.keys()).filter((name) => name.startsWith(PREFIX) && name !== CACHE)) {
      const hit = await (await caches.open(key)).match(request);
      if (hit) return hit;
    }
  }
  const response = await fetch(request);
  if (response.ok && !response.redirected && response.type === "basic" &&
      !/no-store|private/i.test(response.headers.get("cache-control") || "")) {
    try {
      await current.put(request, response.clone());
      const keys = await current.keys();
      const removable = keys.filter((key) => !SHELL.includes(new URL(key.url).pathname));
      await Promise.all(removable.slice(0, Math.max(0, keys.length - LIMIT)).map((key) => current.delete(key)));
    } catch { /* Storage limits must never break a successful network request. */ }
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (/^\/(?:api|backend-gateway|admin-gateway)(?:\/|$)/.test(url.pathname)) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(new Request(request, { cache: "no-store" })).catch(async () => {
      const fallback = await (await caches.open(CACHE)).match(OFFLINE);
      return fallback || new Response("اتصال اینترنت برقرار نیست. لطفاً دوباره تلاش کنید.", {
        status: 503, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
      });
    }));
  } else if (isStaticAsset(url)) {
    event.respondWith(cachedAsset(request));
  }
});
