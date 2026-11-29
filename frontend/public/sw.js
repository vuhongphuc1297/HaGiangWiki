/* global APP_SHELL_ASSETS, APP_SHELL_VERSION */
importScripts('/sw-assets.js');

const cachePrefix = 'hagiangwiki-shell-';
const cacheName = cachePrefix + APP_SHELL_VERSION;
const shellAssets = new Set(APP_SHELL_ASSETS);

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(APP_SHELL_ASSETS.map((path) => new Request(path, { cache: 'reload', credentials: 'omit' })));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith(cachePrefix) && name !== cacheName).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname === '/api' || url.pathname.startsWith('/api/')) return;
  // Serve the HTML and hashed assets from the same release, including for deep links.
  const path = request.mode === 'navigate' ? '/index.html' : url.pathname;
  if (!shellAssets.has(path)) return;
  event.respondWith(caches.open(cacheName).then(async (cache) => await cache.match(path) ?? fetch(request)));
});
