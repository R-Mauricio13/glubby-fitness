/*
 * Service worker for the web app (filled in by scripts/build-site.mjs).
 *
 * 1. The phone database (expo-sqlite on web) needs SharedArrayBuffer, which browsers allow only on a
 *    "cross-origin isolated" page. GitHub Pages can't send the two headers that does it, so this adds them to every
 *    response. Safari doesn't know COEP `credentialless`, so it's `require-corp`; images from other sites (Supabase
 *    Storage) are then fetched in CORS mode, which Supabase allows, and marked as fine to embed.
 * 2. It keeps the whole app in a cache, so it opens with no signal and starts fast.
 */
const VERSION = '__VERSION__';
const FILES = __FILES__; // relative to this file's folder
const PREFIX = 'glubby-app-';
const CACHE = PREFIX + VERSION;
const scope = new URL('./', self.location.href).href;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(scope + f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

// Keep the version before this one too: a page still open on it may load one of its pieces later.
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    // caches.keys() lists caches in the order they were made.
    const old = (await caches.keys()).filter(n => n.startsWith(PREFIX) && n !== CACHE);
    await Promise.all(old.slice(0, -1).map(n => caches.delete(n)));
    await self.clients.claim();
  })());
});

function isolate(res, crossOrigin) {
  if (res.status === 0) return res; // opaque: nothing to add
  const h = new Headers(res.headers);
  h.set('Cross-Origin-Embedder-Policy', 'require-corp');
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  h.set('Cross-Origin-Resource-Policy', crossOrigin ? 'cross-origin' : 'same-origin');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

async function fromCache(req) {
  for (const name of [CACHE, ...(await caches.keys()).filter(n => n.startsWith(PREFIX)).reverse()]) {
    const hit = await (await caches.open(name)).match(req);
    if (hit) return hit;
  }
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin !== self.location.origin) {
    // Images and other embeds from Supabase: ask in CORS mode so require-corp lets them in.
    if (req.mode !== 'no-cors') return;
    e.respondWith(fetch(new Request(req.url, { mode: 'cors', credentials: 'omit' })).then(r => isolate(r, true)).catch(() => fetch(req)));
    return;
  }
  if (!req.url.startsWith(scope)) return;

  e.respondWith((async () => {
    // Every page of the app is the same index.html; the router picks the screen from the address.
    if (req.mode === 'navigate') {
      const page = await fromCache(scope + 'index.html');
      if (page) return isolate(page);
      return isolate(await fetch(req));
    }
    const hit = await fromCache(req);
    if (hit) return isolate(hit);
    const res = await fetch(req);
    return isolate(res);
  })());
});
