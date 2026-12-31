const CACHE = 'recall-' + new URL(location).searchParams.get('v')
const ROOT = new URL('./', location).pathname
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE)
  const res = await fetch(ROOT, { cache: 'reload' })
  const html = await res.clone().text()
  await c.put(ROOT, res)
  await c.addAll([...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(m => m[1]))
  await self.skipWaiting()
})()))
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('recall-') && k !== CACHE) await caches.delete(k)
  await clients.claim()
})()))
// кешируются только свои файлы, ответы Supabase не кешируются
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(ROOT)) return
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => caches.match(ROOT)))
  else e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request)))
})
