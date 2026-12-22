/*
 * Service worker for the web app (filled in by scripts/build-site.mjs).
 *
 * 1. The phone database (expo-sqlite on web) needs SharedArrayBuffer, which browsers allow only on a
 *    "cross-origin isolated" page. GitHub Pages can't send the two headers that does it, so this adds them to every
 *    response. Safari doesn't know COEP `credentialless`, so it's `require-corp`; images from other sites (Supabase
 *    Storage) are then fetched in CORS mode, which Supabase allows, and marked as fine to embed.
 * 2. It keeps the whole app in a cache, so it opens with no signal and starts fast.
 */
const VERSION = 'df170c38d92b';
const FILES = ["_expo/static/js/web/[handle]-c87e11e94187f2799156fdab90955975.js","_expo/static/js/web/[id]-54bfc8182de3d7dc88584f9af0b44d33.js","_expo/static/js/web/[id]-6a019b5e4e9ae1793bdb68731e9ae8ba.js","_expo/static/js/web/[id]-d44ab8a04f349ce1977d418bc1607486.js","_expo/static/js/web/__common-68c3faa49f26bffbf7096009d4cb49d5.js","_expo/static/js/web/__expo-metro-runtime-a75cbb0a3bb0b930e7b6db73a09a7b53.js","_expo/static/js/web/_layout-49c3128bbea3bf81c65157a773023fa0.js","_expo/static/js/web/_layout-984916a52b4ee5a06ca5dcc421b12742.js","_expo/static/js/web/account-ed95de80c4ee476692bc6b4ce22cf8b4.js","_expo/static/js/web/auth-f55b1240cb1c240fce141bacf1cfb4e4.js","_expo/static/js/web/edit-home-c5e771f27117ff7080003ae91153730f.js","_expo/static/js/web/entry-43f14ccca88a70dffb14d931367df774.js","_expo/static/js/web/feed-efdbadd4580a0db9699443a51f7d5324.js","_expo/static/js/web/index-61ce8e7480e875336feee9abfe9141a8.js","_expo/static/js/web/people-d449798237ddf8d90d8c1fc136b178f5.js","_expo/static/js/web/profile-2c37f3b0f98766e41b69e63dfa38dc3b.js","_expo/static/js/web/progress-d8035b4a4706724f0136d27c88719819.js","_expo/static/js/web/review-5b40e536feb2a83bf5ec2b0a64f88a21.js","_expo/static/js/web/train-e2b26c81ce2cfc9187cf0efff6aad019.js","_expo/static/js/web/worker-071ff64b07958cee3f1e2cd3df991dc6.js","_expo/static/js/web/workout-c37577a980652afce6a877dbd4893c17.js","apple-touch-icon.png","assets/node_modules/expo-router/assets/arrow_down.017bc6ba3fc25503e5eb5e53826d48a8.png","assets/node_modules/expo-router/assets/error.d1ea1496f9057eb392d5bbf3732a61b7.png","assets/node_modules/expo-router/assets/file.19eeb73b9593a38f8e9f418337fc7d10.png","assets/node_modules/expo-router/assets/forward.d8b800c443b8972542883e0b9de2bdc6.png","assets/node_modules/expo-router/assets/pkg.ab19f4cbc543357183a20571f68380a3.png","assets/node_modules/expo-router/assets/react-navigation/elements/back-icon-mask.0a328cd9c1afd0afe8e3b1ec5165b1b4.png","assets/node_modules/expo-router/assets/react-navigation/elements/back-icon.35ba0eaec5a4f5ed12ca16fabeae451d.png","assets/node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55.png","assets/node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@2x.png","assets/node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@3x.png","assets/node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@4x.png","assets/node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7.png","assets/node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@2x.png","assets/node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@3x.png","assets/node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@4x.png","assets/node_modules/expo-router/assets/react-navigation/elements/search-icon.286d67d3f74808a60a78d3ebf1a5fb57.png","assets/node_modules/expo-router/assets/sitemap.412dd9275b6b48ad28f5e3d81bb1f626.png","assets/node_modules/expo-router/assets/unmatched.20e71bdf79e3a97bf55fd9e164041578.png","assets/node_modules/expo-sqlite/web/wa-sqlite/wa-sqlite.5e61fe84c4a4f49e0b1a33661b45c791.wasm","favicon.ico","icon-192.png","icon-512.png","index.html","manifest.webmanifest"]; // relative to this file's folder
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
