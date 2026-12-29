/* DreamStory: versioned, scope-limited caches. */
const SHELL_CACHE = 'dreamstory-shell-v1.2.1';
const MEDIA_CACHE = 'dreamstory-media-v1.2.1';
const VERSION = '1.2.1';
const MAX_MEDIA_ENTRIES = 120;
const SHELL_ASSETS = [
  './', './index.html',
  ...['manifest.json','css/style.css','js/version.js','js/storage.js','js/voice.js',
    'js/player.js','js/app.js','data/stories.json','data/characters.json',
    'icons/icon-192.png','icons/icon-512.png'].map(p => './'+p+'?v='+VERSION)
];
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    await cache.addAll(SHELL_ASSETS.map(p => new Request(new URL(p,self.registration.scope),{cache:'reload'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => /^dreamstory-(shell|media)-v[\d.]+$/.test(k)
      && k !== SHELL_CACHE && k !== MEDIA_CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});
async function trimMediaCache(cache) {
  const keys = await cache.keys();
  await Promise.all(keys.slice(0,Math.max(0,keys.length-MAX_MEDIA_ENTRIES)).map(k=>cache.delete(k)));
}
// Return an RFC 9110 single byte range only from an intact cached 200 response.
async function cachedRange(request, cache) {
  const wholeRequest = new Request(request.url, {cache:'no-cache'});
  const match = /^bytes=(\d*)-(\d*)$/i.exec(request.headers.get('Range') || '');
  if (!match || (!match[1] && !match[2]) || request.headers.has('If-Range')) return fetch(request);
  let full = await cache.match(wholeRequest);
  if (!full) {
    try {
      full = await fetch(wholeRequest);
      if (full.status !== 200) return fetch(request);
      try { await cache.put(wholeRequest,full.clone()); await trimMediaCache(cache); } catch (_) {}
    } catch (_) { return fetch(request); }
  }
  if (full.status !== 200) return fetch(request);
  const bytes = await full.arrayBuffer(), n = bytes.byteLength;
  let start = match[1] ? Number(match[1]) : Math.max(0,n-Number(match[2]));
  let end = match[1] && match[2] ? Math.min(n-1,Number(match[2])) : n-1;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= n || start > end)
    return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+n,'Accept-Ranges':'bytes'}});
  return new Response(bytes.slice(start,end+1),{status:206,headers:{
    'Content-Type':full.headers.get('Content-Type') || 'audio/mpeg',
    'Content-Range':`bytes ${start}-${end}/${n}`,
    'Content-Length':String(end-start+1),'Accept-Ranges':'bytes'
  }});
}
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;
  const media = /\.(webp|mp3|png)$/i.test(url.pathname);
  if (request.headers.has('Range')) {
    if (/\.mp3$/i.test(url.pathname)) event.respondWith(caches.open(MEDIA_CACHE).then(c=>cachedRange(request,c)));
    return;
  }
  if (media) {
    event.respondWith((async ()=>{
      const cache = await caches.open(MEDIA_CACHE);
      const old = await cache.match(request);
      if (old) return old;
      const response = await fetch(request);
      if (response.status === 200) {
        try { await cache.put(request,response.clone()); await trimMediaCache(cache); } catch (_) {}
      }
      return response;
    })());
    return;
  }
  event.respondWith((async ()=>{
    const cache = await caches.open(SHELL_CACHE);
    try {
      const response = await fetch(request,{cache:'no-cache'});
      if (response.status === 200) { try {await cache.put(request,response.clone());} catch (_) {} }
      return response;
    } catch(error) {
      return (await cache.match(request)) || (request.mode==='navigate' && await cache.match('./index.html')) || Response.error();
    }
  })());
});
