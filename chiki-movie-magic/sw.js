// ChikiMovieMagic offline: everything the app needs is kept in this browser, so it opens and exports with no internet.
// The app page is checked online first (so updates still arrive), and falls back to the saved copy when there's no connection.
const CACHE = 'cmm-offline-1';
const CDN = 'https://cdn.jsdelivr.net/npm/';
const PROFILES = CDN + '@webxr-input-profiles/assets@1.0/dist/profiles/';
const CORE = [
  './',
  '../updated.js',
  '../turn-config.js',
  './capworker.js',
  CDN + 'three@0.170.0/build/three.module.js',
  CDN + 'three@0.170.0/examples/jsm/controls/OrbitControls.js',
  CDN + 'three@0.170.0/examples/jsm/controls/TransformControls.js',
  CDN + 'three@0.170.0/examples/jsm/exporters/GLTFExporter.js',
  CDN + 'three@0.170.0/examples/jsm/loaders/GLTFLoader.js',
  CDN + 'three@0.170.0/examples/jsm/utils/BufferGeometryUtils.js',
  CDN + 'three@0.170.0/examples/jsm/webxr/XRControllerModelFactory.js',
  CDN + 'three@0.170.0/examples/jsm/libs/motion-controllers.module.js',
  CDN + 'mp4-muxer@5.2.2/build/mp4-muxer.mjs',
  CDN + 'webm-muxer@5.1.4/build/webm-muxer.mjs',
  CDN + 'meshoptimizer@0.22.0/meshopt_simplifier.module.js',
  CDN + 'peerjs@1.5.4/dist/peerjs.min.js',
  PROFILES + 'profilesList.json',
  PROFILES + 'meta-quest-touch-plus/profile.json',
  PROFILES + 'meta-quest-touch-plus/left.glb',
  PROFILES + 'meta-quest-touch-plus/right.glb',
  PROFILES + 'generic-trigger/profile.json',
  PROFILES + 'generic-trigger/left.glb',
  PROFILES + 'generic-trigger/right.glb',
];
const abs = u => new URL(u, self.registration.scope).href;
const isApp = res => res.text().then(t => t.includes('const VERSION'));   // a wifi sign-in page is not the app: never save it over the app

async function fill(){   // fetch whatever isn't saved yet; a miss is fine, it's tried again next time
  const c = await caches.open(CACHE);
  await Promise.all(CORE.map(async u => {
    const url = abs(u); if (await c.match(url, {ignoreSearch:true, ignoreVary:true})) return;
    try { const r = await fetch(url, {cache:'no-cache'}); if (r.ok && !r.redirected && (u !== './' || await isApp(r.clone()))) await c.put(url, r); } catch (e) {}
  }));
}
async function status(){
  const c = await caches.open(CACHE); let have = 0;
  for (const u of CORE) if (await c.match(abs(u), {ignoreSearch:true, ignoreVary:true})) have++;
  return {have, total: CORE.length};
}

self.addEventListener('install', e => { e.waitUntil(fill()); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('cmm-offline-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim(); })()); });
self.addEventListener('message', e => {
  const port = e.ports && e.ports[0]; if (!port) return;
  if (e.data === 'fill') fill().then(status).then(s => port.postMessage(s));
  else if (e.data === 'status') status().then(s => port.postMessage(s));
});

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url), scope = self.registration.scope;
  // the app page: online first (with a short wait), the saved copy when offline or on a wifi sign-in page
  if (req.mode === 'navigate' && req.url.startsWith(scope)){
    e.respondWith((async () => {
      const c = await caches.open(CACHE), key = abs('./'), saved = await c.match(key);
      const net = fetch(req, {cache:'no-cache'}).then(async r => {
        if (r.ok && !r.redirected && await isApp(r.clone())){ await c.put(key, r.clone()); return r; }
        return saved || r;
      }).catch(() => saved || Response.error());
      if (!saved) return net;
      return Promise.race([net, new Promise(res => setTimeout(() => res(saved), 4000))]);   // slow transit wifi: don't wait more than 4 s
    })());
    return;
  }
  // the launcher scripts next door: online first, saved copy when offline
  if (url.origin === location.origin && /\/(updated|turn-config|capworker)\.js$/.test(url.pathname)){
    e.respondWith(fetch(req).then(r => { if (r.ok) caches.open(CACHE).then(c => c.put(req, r.clone())); return r; }).catch(() => caches.match(req, {ignoreSearch:true, ignoreVary:true}).then(r => r || Response.error())));
    return;
  }
  // the brush pictures in the Doodle menu: online first, the saved copy when offline
  if (url.origin === location.origin && /\/brushes\/[\w-]+\.jpg$/.test(url.pathname)){
    e.respondWith(fetch(req).then(r => { if (r.ok){ const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return r; }).catch(() => caches.match(req, {ignoreSearch:true, ignoreVary:true}).then(r => r || Response.error())));
    return;
  }
  // three.js, the video muxers, controller models: versioned, never change, so the saved copy is used first
  if (req.url.startsWith(CDN)){
    e.respondWith(caches.match(req.url, {ignoreSearch:true, ignoreVary:true}).then(hit => hit || fetch(req).then(r => {
      if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req.url, cp)); }
      return r; })));
  }
});
