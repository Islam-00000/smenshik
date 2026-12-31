const CACHE_NAME = 'smenshik-web-v9';
const ASSETS = [
  './',
  './index.html',
  './smena-ui.css?v=9',
  './smena-ui.js?v=9',
  './shift-engine.js?v=9',
  './app-screen-219.webp',
  './2-2.html',
  './sutki-troe.html',
  './vahta.html',
  './nochnye-smeny.html',
  './kalendar-norma.html',
  './privacy.html',
  './rustore-qr.svg',
  './favicon.png',
  './icon-192.png',
  './icon-512.png',
  './manifest.webmanifest'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith('smenshik-web-') && k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return res;
      })
      .catch(async () => {
        const cache = await caches.open(CACHE_NAME);
        const exact = await cache.match(event.request);
        if (exact) return exact;
        const u = new URL(event.request.url);
        if (event.request.mode === 'navigate' && u.origin === self.location.origin) {
          const clean = new URL(u.pathname, self.location.origin);
          const fallback = await cache.match(clean.href);
          if (fallback) return fallback;
        }
        return Response.error();
      })
  );
});
