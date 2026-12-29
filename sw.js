/**
 * DreamStory Service Worker
 * - Precaches only the lightweight app shell (fast initial load).
 * - Lazily caches played story images/audio on demand with a bounded cache size
 *   so 50-story expansion never bloats device storage.
 */
const SHELL_CACHE = 'dreamstory-shell-v1.1.1';
const MEDIA_CACHE = 'dreamstory-media-v1.1.1';
const MAX_MEDIA_ENTRIES = 120;

const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json?v=1.1.1',
  './css/style.css?v=1.1.1',
  './js/storage.js?v=1.1.1',
  './js/voice.js?v=1.1.1',
  './js/player.js?v=1.1.1',
  './js/app.js?v=1.1.1',
  './data/stories.json?v=1.1.1',
  './data/characters.json?v=1.1.1',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => /^dreamstory-(shell|media)-/.test(key) && key !== SHELL_CACHE && key !== MEDIA_CACHE)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

async function trimMediaCache(cache) {
  const keys = await cache.keys();
  if (keys.length > MAX_MEDIA_ENTRIES) {
    const removeCount = keys.length - MAX_MEDIA_ENTRIES;
    for (let i = 0; i < removeCount; i++) {
      await cache.delete(keys[i]);
    }
  }
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;

  const isMedia = /\.(webp|mp3|png)$/i.test(url.pathname);
  // Byte-range MP3 requests must reach the server rather than receive a cached full response.
  if (event.request.headers.has('Range')) return;
  if (isMedia) {
    // Cache-first for immutable story illustrations & audio
    event.respondWith(
      caches.open(MEDIA_CACHE).then(async (cache) => {
        const cached = await cache.match(event.request);
        if (cached) return cached;
        const response = await fetch(event.request);
        if (response && response.status === 200) {
          cache.put(event.request, response.clone()).then(() => trimMediaCache(cache));
        }
        return response;
      })
    );
    return;
  }

  // Network-first with cache fallback for HTML/JS/CSS/JSON
  event.respondWith(
    fetch(event.request, { cache: 'no-cache' })
      .then((response) => {
        if (response && response.status === 200) {
          const clone = response.clone();
          caches.open(SHELL_CACHE).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
