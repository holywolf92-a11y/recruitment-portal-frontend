/*
 * Falisha Jobs service worker: makes falishajobs.com installable as an app and lets the
 * app shell open without a connection. Deliberately small:
 *  - Page loads: network first (so every deploy shows up at once), cached page when offline.
 *  - Built files under /assets/ and /icons/ (hashed names): cache first.
 *  - Everything else (API, Supabase, WhatsApp links, uploads): never touched.
 *  - Staff WhatsApp alerts: shows the push notification; a tap opens that chat.
 */
const CACHE = 'falisha-shell-v2';
const SHELL = ['/', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png'];
const MAX_ASSETS = 80;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

async function trimCache(cache) {
  const keys = await cache.keys();
  const extra = keys.length - MAX_ASSETS;
  for (let i = 0; i < extra; i++) await cache.delete(keys[i]);
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put('/', copy));
          }
          return response;
        })
        .catch(() => caches.match('/')),
    );
    return;
  }

  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE).then((cache) => cache.put(request, copy).then(() => trimCache(cache)));
            }
            return response;
          }),
      ),
    );
  }
});

// ── Staff WhatsApp alerts ────────────────────────────────────────────────────
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'New WhatsApp message';
  // A dot on the app icon until the inbox is opened (the inbox then shows the real count).
  const badge =
    self.navigator && typeof self.navigator.setAppBadge === 'function'
      ? self.navigator.setAppBadge().catch(() => {})
      : Promise.resolve();
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, {
        body: data.body || '',
        icon: '/icons/icon-192.png',
        badge: '/icons/badge-96.png',
        tag: data.tag || 'falisha-whatsapp',
        renotify: true,
        data: { url: data.url || '/staff/whatsapp' },
      }),
      badge,
    ]),
  );
});

// Inbox pages: /staff/whatsapp, /admin/whatsapp, /management/whatsapp.
const INBOX_PATH = /^\/(staff|admin|management)\/whatsapp\/?$/;

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || '/staff/whatsapp', self.location.origin);
  const conversationId = target.searchParams.get('c');
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (windows) => {
      const open = windows.find((w) => new URL(w.url).origin === self.location.origin);
      if (open) {
        await open.focus();
        // Inbox already open: switch to the chat in place instead of reloading the app.
        if (conversationId && INBOX_PATH.test(new URL(open.url).pathname)) {
          open.postMessage({ type: 'open-chat', conversationId });
          return undefined;
        }
        if ('navigate' in open) return open.navigate(target.href).catch(() => self.clients.openWindow(target.href));
        return undefined;
      }
      return self.clients.openWindow(target.href);
    }),
  );
});
