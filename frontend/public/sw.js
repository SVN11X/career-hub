// Keeps the last data the owner loaded, so the installed app can be read without signal.
// Only the hosted app registers this file. Nothing here ever saves a change.
const SHELL = "shell-v1";
const DATA = "data-v1";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(names.filter((n) => n !== SHELL && n !== DATA).map((n) => caches.delete(n))),
      )
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(request, cacheName, key) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(key, response.clone());
    return response;
  } catch (error) {
    const saved = await cache.match(key);
    if (saved) return saved;
    throw error;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(SHELL);
  const saved = await cache.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/auth/")) return;
  // CV files are large and private, so the phone keeps no copy.
  if (url.pathname.startsWith("/api/cvs/files/")) return;
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(networkFirst(request, DATA, request));
  } else if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, SHELL, "/"));
  } else if (url.pathname.startsWith("/assets/")) {
    // The build puts a hash in these names, so a saved copy never goes stale.
    event.respondWith(cacheFirst(request));
  } else {
    event.respondWith(networkFirst(request, SHELL, request));
  }
});
