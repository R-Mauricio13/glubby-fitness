/*
 * Service worker for the web app (filled in by scripts/build-site.mjs).
 *
 * 1. The phone database (expo-sqlite on web) needs SharedArrayBuffer, which browsers allow only on a
 *    "cross-origin isolated" page. GitHub Pages can't send the two headers that does it, so this adds them to every
 *    response. Safari doesn't know COEP `credentialless`, so it's `require-corp`; images from other sites (Supabase
 *    Storage) are then fetched in CORS mode, which Supabase allows, and marked as fine to embed.
 * 2. It keeps the whole app in a cache, so it opens with no signal and starts fast.
 */
const VERSION = 'adb8b287e7e3';
const FILES = ["_expo/static/js/web/[handle]-a6439fb36de7c276785cf01d79fd1d7c.js","_expo/static/js/web/[id]-347cd5c2e3322568188859b4b53d5203.js","_expo/static/js/web/[id]-4d5303f55fd7278726e97c33abb62568.js","_expo/static/js/web/[id]-6c0acf01da3dfbe662cf8ee728b5e417.js","_expo/static/js/web/[id]-815df5e64b2afa1373db38df4b9898c9.js","_expo/static/js/web/[id]-94fc2ac69b8c42ce312291f027e5b1c4.js","_expo/static/js/web/__common-1f65df803eafefce5043000355bcaa64.js","_expo/static/js/web/__expo-metro-runtime-a75cbb0a3bb0b930e7b6db73a09a7b53.js","_expo/static/js/web/_layout-57ff9d108b64d09c8c62f3c4adae3393.js","_expo/static/js/web/_layout-cef7459b19b8df11d1fc63848e4172a8.js","_expo/static/js/web/account-c8b0f08665bb28c4589293c1e9e0e3e3.js","_expo/static/js/web/auth-bf88fd46be5cd9b77a4ffaa88272d215.js","_expo/static/js/web/edit-home-f7d0abbaefeedebde73f4757b72eb7ba.js","_expo/static/js/web/entry-2ca6c1d21b85be369e6d290b6035b0fc.js","_expo/static/js/web/feed-d57da7ff5654ac21e66a8827771e2a49.js","_expo/static/js/web/index-4d8f7f4cc25e035d6fb4a318d100d1ac.js","_expo/static/js/web/people-f6f10fb81bc0547764c85a530127f373.js","_expo/static/js/web/profile-62ae1c5a4830eb1c2a009107182a2b22.js","_expo/static/js/web/progress-32b815180e816a3764cccdae65ab6b92.js","_expo/static/js/web/review-653686615c9f0abbb581034107ed9b69.js","_expo/static/js/web/train-ff28d9a8c640d46d7f7035a674c43db7.js","_expo/static/js/web/worker-6665c8bcd9e744a28a25103606076464.js","_expo/static/js/web/workout-030907309b1453d7433d4933aa7ba847.js","apple-touch-icon.png","assets/node_modules/expo-router/assets/arrow_down.017bc6ba3fc25503e5eb5e53826d48a8.png","assets/node_modules/expo-router/assets/error.d1ea1496f9057eb392d5bbf3732a61b7.png","assets/node_modules/expo-router/assets/file.19eeb73b9593a38f8e9f418337fc7d10.png","assets/node_modules/expo-router/assets/forward.d8b800c443b8972542883e0b9de2bdc6.png","assets/node_modules/expo-router/assets/pkg.ab19f4cbc543357183a20571f68380a3.png","assets/node_modules/expo-router/assets/react-navigation/elements/back-icon-mask.0a328cd9c1afd0afe8e3b1ec5165b1b4.png","assets/node_modules/expo-router/assets/react-navigation/elements/back-icon.35ba0eaec5a4f5ed12ca16fabeae451d.png","assets/node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55.png","assets/node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@2x.png","assets/node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@3x.png","assets/node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@4x.png","assets/node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7.png","assets/node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@2x.png","assets/node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@3x.png","assets/node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@4x.png","assets/node_modules/expo-router/assets/react-navigation/elements/search-icon.286d67d3f74808a60a78d3ebf1a5fb57.png","assets/node_modules/expo-router/assets/sitemap.412dd9275b6b48ad28f5e3d81bb1f626.png","assets/node_modules/expo-router/assets/unmatched.20e71bdf79e3a97bf55fd9e164041578.png","assets/node_modules/expo-sqlite/web/wa-sqlite/wa-sqlite.5e61fe84c4a4f49e0b1a33661b45c791.wasm","favicon.ico","icon-192.png","icon-512.png","index.html","manifest.webmanifest"]; // relative to this file's folder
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
