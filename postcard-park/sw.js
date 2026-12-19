// Postcard Park was renamed Sanuk Site: this replaces the old offline helper, clears its copy and sends open pages to the new address.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('pcp-offline-')) await caches.delete(k);
  await self.registration.unregister();
  for (const c of await self.clients.matchAll({type:'window'})) c.navigate(new URL('../sanuk-site/', self.registration.scope).href);
})()));
