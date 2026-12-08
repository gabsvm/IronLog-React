// `scripts/generate-sw-precache.mjs` stamps this on production builds. Keeping
// the source placeholder makes local development deterministic too.
const CACHE_NAME = 'gainslab-pro-__BUILD_ID__';

const CRITICAL_PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.json',
  /* __BUILD_CRITICAL_URLS__ */
];

// Best-effort at install (one retry, then left to the runtime cache).
const LAZY_PRECACHE_URLS = [
  /* __BUILD_LAZY_URLS__ */
];

const OPTIONAL_PRECACHE_URLS = [
  '/offline.html',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
  '/favicon-32.png',
  '/favicon-16.png',
  '/assets/branding/mevra-icon.png',
  '/assets/branding/mevra-lockup.png',
];

const MAX_CACHE_ENTRIES = 120;

// Precached shell assets must survive runtime trimming: deleting them would
// break offline screens that were available right after install.
const PRECACHED_URLS = new Set([...CRITICAL_PRECACHE_URLS, ...LAZY_PRECACHE_URLS, ...OPTIONAL_PRECACHE_URLS]);

const isPrecachedRequest = (request) => {
  try {
    const url = new URL(request.url, self.location.origin);
    return PRECACHED_URLS.has(url.pathname) || PRECACHED_URLS.has(request.url);
  } catch (_) {
    return false;
  }
};

const trimCache = async (cache, maxItems) => {
  try {
    const keys = await cache.keys();
    if (keys.length <= maxItems) return;
    let overflow = keys.length - maxItems;
    for (const req of keys) {
      if (overflow <= 0) break;
      if (isPrecachedRequest(req)) continue;
      await cache.delete(req);
      overflow -= 1;
    }
  } catch (_) {}
};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      try {
        await cache.addAll(CRITICAL_PRECACHE_URLS);
      } catch (error) {
        console.error('[SW] Critical precache failed:', error);
        throw error;
      }

      // Lazy chunks never fail the install: one retry, then they are left
      // for the runtime stale-while-revalidate cache on first use.
      await Promise.allSettled(
        LAZY_PRECACHE_URLS.map(async (url) => {
          try {
            await cache.add(url);
          } catch (firstError) {
            try {
              await cache.add(url);
            } catch (secondError) {
              console.warn('[SW] Lazy asset skipped (left to runtime cache):', url, secondError);
            }
          }
        })
      );

      await Promise.allSettled(
        OPTIONAL_PRECACHE_URLS.map(async (url) => {
          try {
            await cache.add(url);
          } catch (err) {
            console.warn('[SW] Optional asset skipped:', url, err);
          }
        })
      );
    })
  );
});

// S3: files shared to the installed PWA (manifest share_target, POST
// multipart) wait here until the app consumes them (utils/sharedCsv.ts).
// Kept across SW updates: activate never deletes this cache.
const SHARE_CACHE = 'gainslab-share-v1';
const SHARE_KEY = '/__shared-csv__';
const SHARE_TARGET_PATH = '/share-target';
const SHARE_MAX_BYTES = 10 * 1024 * 1024;

const handleShareTarget = async (request) => {
  try {
    const form = await request.formData();
    const file = form.get('file');
    if (file && typeof file.text === 'function' && (file.size || 0) <= SHARE_MAX_BYTES) {
      const text = await file.text();
      const cache = await caches.open(SHARE_CACHE);
      await cache.put(
        SHARE_KEY,
        new Response(JSON.stringify({ name: file.name || 'shared.csv', text, receivedAt: Date.now() }), {
          headers: { 'Content-Type': 'application/json' },
        })
      );
      return Response.redirect(new URL('/?action=import-csv', self.location.origin).href, 303);
    }
  } catch (_) {
    // Fall through: open the app normally, nothing to import.
  }
  return Response.redirect(new URL('/?action=import-csv&error=share', self.location.origin).href, 303);
};

self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      self.clients.claim(),
      caches.keys().then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (key !== CACHE_NAME && key !== SHARE_CACHE) {
              return caches.delete(key);
            }
            return Promise.resolve(false);
          })
        )
      ),
    ])
  );
});

const isFirebaseRequest = (url) =>
  url.hostname.includes('firebaseio.com') ||
  url.hostname.includes('googleapis.com') ||
  url.hostname.includes('firestore.googleapis.com') ||
  url.hostname.includes('identitytoolkit');

const shouldCacheResponse = (response) =>
  response &&
  response.status === 200 &&
  (response.type === 'basic' || response.type === 'cors' || response.type === 'opaque');

// ignoreVary on Request-object matches: same-origin assets are byte-identical
// regardless of Origin; without it a `Vary: Origin` response cached at
// install (no-cors, no Origin header) never matches runtime CORS-mode
// module requests (which send Origin), breaking offline boot.
const shellHandler = async (request, event) => {
  const cache = await caches.open(CACHE_NAME);
  const cached =
    (await cache.match(request, { ignoreSearch: true, ignoreVary: true })) ||
    (await cache.match('/index.html')) ||
    (await cache.match('/'));

  const networkPromise = fetch(request)
    .then((res) => {
      if (shouldCacheResponse(res)) {
        cache.put('/index.html', res.clone());
      }
      return res;
    })
    .catch(() => null);

  if (cached) {
    // Keep the worker alive until the background revalidation settles.
    if (event && typeof event.waitUntil === 'function') {
      event.waitUntil(networkPromise);
    }
    return cached;
  }

  let timeoutId;
  const timeoutPromise = new Promise((resolve) => {
    timeoutId = setTimeout(() => resolve(null), 3000);
  });

  const networkResponse = await Promise.race([networkPromise, timeoutPromise]);
  if (timeoutId) clearTimeout(timeoutId);

  if (networkResponse) {
    return networkResponse;
  }

  const fallback = (await cache.match('/offline.html')) || (await cache.match('/index.html'));
  return fallback || new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
};

const isImmutableHashedAsset = (pathname) =>
  /^\/assets\/.+-[A-Za-z0-9_-]{8,}\.(?:js|css|woff2?)$/i.test(pathname);

const cacheFirstImmutable = async (request) => {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request, { ignoreVary: true });
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (shouldCacheResponse(response)) {
      cache.put(request, response.clone()).then(() => trimCache(cache, MAX_CACHE_ENTRIES));
    }
    return response;
  } catch (_) {
    return new Response('', { status: 504 });
  }
};

const staleWhileRevalidate = async (request, event) => {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request, { ignoreVary: true });

  const networkPromise = fetch(request)
    .then((response) => {
      if (shouldCacheResponse(response)) {
        cache.put(request, response.clone()).then(() => trimCache(cache, MAX_CACHE_ENTRIES));
      }
      return response;
    })
    .catch(() => null);

  if (cached) {
    // Keep the worker alive until the background revalidation settles.
    if (event && typeof event.waitUntil === 'function') {
      event.waitUntil(networkPromise);
    }
    return cached;
  }

  const networkResponse = await networkPromise;
  return networkResponse || new Response('', { status: 504 });
};

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (
    request.method === 'POST' &&
    url.origin === self.location.origin &&
    url.pathname === SHARE_TARGET_PATH
  ) {
    event.respondWith(handleShareTarget(request));
    return;
  }

  if (
    request.method !== 'GET' ||
    url.pathname.startsWith('/api') ||
    isFirebaseRequest(url)
  ) {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(shellHandler(request, event));
    return;
  }

  const isSameOriginStatic =
    url.origin === self.location.origin &&
    (url.pathname.startsWith('/assets/') ||
     /\.(png|svg|webp|ico|json|woff2?|css|js)$/i.test(url.pathname));

  if (isSameOriginStatic) {
    if (isImmutableHashedAsset(url.pathname)) {
      event.respondWith(cacheFirstImmutable(request));
    } else {
      event.respondWith(staleWhileRevalidate(request, event));
    }
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const targetUrl = event.notification.data?.url || '/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      const existing = clientList.find((client) => client.url.includes(targetUrl) && 'focus' in client);
      if (existing) return existing.focus();
      return clients.openWindow(targetUrl);
    })
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
