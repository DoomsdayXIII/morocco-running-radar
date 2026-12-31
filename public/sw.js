const CACHE = 'mrr-v1'
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE)
    const html = await (await fetch('./index.html', { cache: 'no-store' })).text()
    const assets = [...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map(m => m[1])
    await c.addAll(['./', './index.html', ...assets])
    await self.skipWaiting()
  })())
})
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k)
  await self.clients.claim()
})()))
// Network first for pages, cache first for hashed assets. Other origins are untouched.
self.addEventListener('fetch', e => {
  const r = e.request, url = new URL(r.url)
  if (r.method !== 'GET' || url.origin !== location.origin) return
  e.respondWith((async () => {
    const cache = await caches.open(CACHE)
    if (url.pathname.includes('/assets/')) { const hit = await cache.match(r); if (hit) return hit }
    try {
      const res = await fetch(r)
      if (res.ok) await cache.put(r, res.clone())
      return res
    } catch {
      return (await cache.match(r)) || (r.mode === 'navigate' && await cache.match('./index.html')) || Response.error()
    }
  })())
})
self.addEventListener('push', e => {
  let d = { title: 'Running Radar', body: 'There is news on your radar.', url: './' }
  try { d = { ...d, ...e.data.json() } } catch {}
  e.waitUntil(self.registration.showNotification(d.title, { body: d.body, icon: './icon-192.png', data: d.url }))
})
self.addEventListener('notificationclick', e => {
  e.notification.close()
  const url = new URL(e.notification.data || './', self.registration.scope).href
  e.waitUntil((async () => {
    const [w] = await self.clients.matchAll({ type: 'window' })
    if (w) { await w.navigate(url).catch(() => {}); return w.focus() }
    return self.clients.openWindow(url)
  })())
})
