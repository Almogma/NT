// Pages come from the network first so data stays current, and from the cache offline.
// Built assets have hashed names, so a cached copy is always the right one.
importScripts("./push.js");

// The build fills these in. See vite.config.ts.
const GAME = "nt-__GAME__-";
const CACHE = `${GAME}__BUILD__`;
const FILES = ["__FILES__"].flat();

self.addEventListener("install", (event) => {
  event.waitUntil(fill());
});

/** Hashed files that an earlier build already brought are copied, and only the new ones are loaded. */
async function fill() {
  const cache = await caches.open(CACHE);
  const missing = [];
  await Promise.all(FILES.map(async (file) => {
    const known = file.includes("assets/") && (await caches.match(file));
    if (known) await cache.put(file, known);
    else missing.push(file);
  }));
  await cache.addAll(["./", "./theme.js", "./icon.svg", ...missing]);
}

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Each game has a service worker of its own on this address, and leaves the others' caches alone.
      // A name without a game is from before there was more than one.
      const mine = (key) => key.startsWith(GAME) || /^nt-[0-9a-f]{12}$/.test(key);
      for (const key of await caches.keys()) if (mine(key) && key !== CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "activate") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method === "POST" && origin === location.origin && pathname.endsWith("/share")) return event.respondWith(share(request));
  // Live data is never cached: an old price must not pass for a current one.
  if (request.method !== "GET" || origin !== location.origin || pathname.startsWith("/api/")) return;
  const hashed = pathname.includes("/assets/");
  event.respondWith(hashed ? cacheFirst(request) : networkFirst(request));
});

/** A post shared from another app. It goes on after the #, which never reaches a server. */
async function share(request) {
  const form = await request.formData();
  const next = new URLSearchParams({ add: "1" });
  for (const key of ["title", "text", "url"]) if (typeof form.get(key) === "string" && form.get(key)) next.set(key, form.get(key));
  return Response.redirect(`./#/feed?${next}`, 303);
}

async function cacheFirst(request) {
  return (await caches.match(request, { ignoreVary: true })) ?? store(request, await fetch(request));
}

async function networkFirst(request) {
  try {
    return await store(request, await fetch(request, { signal: AbortSignal.timeout(5000) }));
  } catch (error) {
    const cached = await caches.match(request, { ignoreSearch: true, ignoreVary: true });
    if (cached) return cached;
    if (request.mode === "navigate") return caches.match("./");
    throw error;
  }
}

async function store(request, response) {
  if (response.ok) {
    const cache = await caches.open(CACHE);
    await cache.put(request, response.clone());
  }
  return response;
}
