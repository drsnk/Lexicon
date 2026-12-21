const CACHE_NAME = 'app-cache-96d3b58';

const GOOGLE_FONTS_CSS =
  'https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=Source+Serif+4:ital,wght@0,400;0,600;1,400&display=swap';

const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon.svg',
  './apple-touch-icon.png',
  './pwa-192x192.png',
  './pwa-512x512.png',
  './pwa-maskable-512x512.png',
  GOOGLE_FONTS_CSS,
];

// External font origins cached dynamically on first fetch so fonts stay available offline.
const CACHEABLE_EXTERNAL_ORIGINS = new Set([
  'https://fonts.googleapis.com',
  'https://fonts.gstatic.com',
]);

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await Promise.allSettled(
        ASSETS.map(async (url) => {
          try {
            const isExternal = /^https?:\/\//.test(url);
            const request = isExternal
              ? new Request(url, { mode: 'cors', credentials: 'omit' })
              : new Request(url, { cache: 'reload' });
            const response = await fetch(request);
            if (response && (response.ok || response.type === 'opaque')) {
              await cache.put(url, response);
            }
          } catch {
            // Skip individual asset failures (e.g., offline font CDN) so install still succeeds.
          }
        })
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
          return undefined;
        })
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const isSameOrigin = url.origin === self.location.origin;
  const isExternalFont = CACHEABLE_EXTERNAL_ORIGINS.has(url.origin);
  if (!isSameOrigin && !isExternalFont) return;

  event.respondWith(
    (async () => {
      const isNav = request.mode === 'navigate';
      const cached = await caches.match(request, isNav ? { ignoreSearch: true } : undefined);
      if (cached) {
        return cached;
      }

      try {
        const networkResponse = await fetch(request);
        if (
          networkResponse &&
          (networkResponse.ok || (isExternalFont && networkResponse.type === 'opaque'))
        ) {
          const cache = await caches.open(CACHE_NAME);
          cache.put(request, networkResponse.clone()).catch(() => {});
        }
        return networkResponse;
      } catch (err) {
        if (isNav) {
          const fallback =
            (await caches.match('./index.html', { ignoreSearch: true })) ||
            (await caches.match('./', { ignoreSearch: true }));
          if (fallback) return fallback;
        }
        throw err;
      }
    })()
  );
});
