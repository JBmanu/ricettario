/* Rete prima, copia salvata se la rete manca o è lenta: in cucina le ricette si aprono anche offline. */
const CACHE = 'ricettario-v1';
const PHOTOS = 'ricettario-foto-v1';
const WAIT = 3000;
importScripts('/sw-files.js'); // SHELL: elenco dei file, generato da `npm run build`

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => Promise.allSettled(self.SHELL.map((u) => c.add(u)))));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== PHOTOS).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/cdn-cgi/')) return;
  if (/^\/api\/recipes\/[^/]+\/photo$/.test(url.pathname)) e.respondWith(photo(request));
  else if (!url.pathname.startsWith('/api/') || url.pathname === '/api/data') e.respondWith(networkFirst(e, request));
});

const storable = (r) => r.ok && r.type === 'basic' && !r.redirected;

async function networkFirst(e, request) {
  const cache = await caches.open(CACHE);
  const key = request.mode === 'navigate' ? '/' : request.url;
  const net = fetch(request).then(async (r) => { if (storable(r)) await cache.put(key, r.clone()); return r; });
  e.waitUntil(net.catch(() => {}));
  const saved = await cache.match(key);
  if (!saved) return net;
  const fallback = () => {
    const h = new Headers(saved.headers);
    h.set('x-from-cache', '1');
    return new Response(saved.body, { status: 200, headers: h });
  };
  let timer;
  const slow = new Promise((ok) => { timer = setTimeout(() => ok(fallback()), WAIT); });
  return Promise.race([net.catch(fallback), slow]).finally(() => clearTimeout(timer));
}

async function photo(request) {
  const cache = await caches.open(PHOTOS);
  const saved = await cache.match(request);
  if (saved) return saved;
  const r = await fetch(request);
  if (storable(r)) {
    await cache.put(request, r.clone());
    const keys = await cache.keys();
    if (keys.length > 400) await Promise.all(keys.slice(0, keys.length - 400).map((k) => cache.delete(k)));
  }
  return r;
}
