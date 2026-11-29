// Service worker: guarda TODOS los archivos de la app para que funcione sin conexión.
// Al publicar una versión nueva, cambia CACHE_VERSION (y APP_VERSION en js/version.js).

const CACHE_VERSION = '0.0.1';
const CACHE = `rumbo-a-casa-${CACHE_VERSION}`;

const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './js/app.js',
  './js/version.js',
  './js/domain/money.js',
  './js/domain/dates.js',
  './js/domain/ledger.js',
  './js/domain/budget.js',
  './js/domain/recurring.js',
  './js/domain/housing.js',
  './js/domain/readiness.js',
  './js/domain/selfcheck.js',
  './js/data/params.js',
  './js/data/fixtures.js',
  './js/storage/db.js',
  './js/storage/backup.js',
  './js/ui/dom.js',
  './js/ui/compute.js',
  './js/ui/views.js',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  // Descarga íntegra: si falla un solo archivo, la versión no se instala.
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    // Solo borra cachés de código antiguas; los datos (IndexedDB) no se tocan nunca.
    await Promise.all(keys.filter((k) => k.startsWith('rumbo-a-casa-') && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
  if (event.data?.type === 'STATUS') {
    event.waitUntil((async () => {
      const cache = await caches.open(CACHE);
      const present = await Promise.all(ASSETS.map((u) => cache.match(u)));
      const complete = present.every(Boolean);
      event.source?.postMessage({ type: 'STATUS', complete, version: CACHE_VERSION });
    })());
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // la app no hace peticiones externas
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (req.mode === 'navigate') {
      return (await cache.match('./index.html')) ?? fetch(req);
    }
    const hit = await cache.match(req, { ignoreSearch: true });
    return hit ?? fetch(req);
  })());
});
