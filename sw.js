const CACHE_PREFIX = 'namiplayer-shell-';
const CACHE_NAME = CACHE_PREFIX + 'v1';
const APP_URL = new URL('./', self.location.href).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    try { await cache.add(new Request(APP_URL, {cache: 'reload'})); } catch (_) {}
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const fresh = await fetch(req, {cache: 'no-store'});
        if (fresh && fresh.ok) await cache.put(APP_URL, fresh.clone());
        return fresh;
      } catch (_) {
        return (await cache.match(req)) || (await cache.match(APP_URL)) || Response.error();
      }
    })());
    return;
  }
  // Cache only small same-origin static resources. Ignore media, blob URLs and large files.
  if (req.destination === 'video' || req.destination === 'audio' || req.destination === 'document') return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(req);
    const network = fetch(req).then(response => {
      if (response && response.ok && response.type === 'basic') cache.put(req, response.clone());
      return response;
    }).catch(() => cached);
    return cached || await network;
  })());
});
