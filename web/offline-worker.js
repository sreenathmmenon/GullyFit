// The server supplies the release manifest. Never cache accounts, API replies or athlete data.
const cacheName = 'gf-training-' + bundle.revision
const files = new Set(bundle.files)
// Only the active worker knows the exact release that finished installing.
async function valid(path, response) {
  if (!response || response.status !== 200) return false
  const digest = await crypto.subtle.digest('SHA-256', await response.arrayBuffer())
  return (
    Array.from(new Uint8Array(digest), (x) => x.toString(16).padStart(2, '0')).join('') ===
    bundle.integrity[path]
  )
}
async function download(cache, path) {
  const result = await fetch(path, { cache: 'reload', credentials: 'omit', redirect: 'error' })
  if (!(await valid(path, result.clone()))) throw Error('Training file did not match the release')
  await cache.put(path, result)
}
async function inspectFiles(mode, port) {
  const cache = await caches.open(cacheName)
  const present = new Set((await cache.keys()).map((r) => r.url))
  const todo = bundle.files.slice()
  let done = 0,
    missing = 0,
    damaged = 0,
    repaired = 0
  const report = () => ({
    total: bundle.files.length,
    size: bundle.size,
    revision: bundle.revision,
    done,
    missing,
    damaged,
    repaired,
  })
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      while (todo.length) {
        const path = todo.shift()
        const found = present.has(new URL(path, location.origin).href)
        let good = found
        if (found && mode !== 'quick') {
          try {
            good = await valid(path, await cache.match(path))
          } catch {
            good = false
          }
        }
        if (!good && mode === 'repair') {
          try {
            await download(cache, path)
            good = true
            repaired++
          } catch {}
        }
        if (!good) found ? damaged++ : missing++
        done++
        if (mode !== 'quick' && done % 20 === 0) port.postMessage({ ...report(), running: true })
      }
    }),
  )
  port.postMessage(report())
}
self.addEventListener('message', (event) => {
  const port = event.ports[0],
    mode = event.data?.mode
  if (
    !port ||
    event.data?.type !== 'gf-training-files' ||
    !['quick', 'verify', 'repair'].includes(mode)
  )
    return
  event.waitUntil(inspectFiles(mode, port).catch(() => port.postMessage({ error: true })))
})

self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName)
      const todo = bundle.files.slice()
      try {
        await Promise.all(
          Array.from({ length: 4 }, async () => {
            while (todo.length) {
              const path = todo.shift()
              await download(cache, path)
            }
          }),
        )
      } catch (e) {
        todo.length = 0
        await caches.delete(cacheName)
        throw e
      }
      await self.skipWaiting()
    })(),
  ),
)
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (k.startsWith('gf-training-') && k !== cacheName) await caches.delete(k)
      await self.clients.claim()
    })(),
  ),
)
async function partial(response, range) {
  const data = await response.arrayBuffer()
  const length = data.byteLength
  const m = /^bytes=(\d*)-(\d*)$/.exec(range)
  const start = m?.[1] ? Number(m[1]) : Math.max(0, length - Number(m?.[2] || 0))
  const end = m?.[1] && m[2] ? Math.min(Number(m[2]), length - 1) : length - 1
  if (!m || start >= length || start > end)
    return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + length } })
  return new Response(data.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': response.headers.get('Content-Type'),
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes',
      'Content-Range': 'bytes ' + start + '-' + end + '/' + length,
    },
  })
}
self.addEventListener('fetch', (event) => {
  const req = event.request,
    u = new URL(req.url)
  if (req.method !== 'GET' || u.origin !== location.origin || u.search) return
  const path = u.pathname === '/' ? '/index.html' : u.pathname
  if (!files.has(path)) return
  event.respondWith(
    (async () => {
      // A new app build can update the running page immediately on the next online visit.
      if (
        navigator.onLine !== false &&
        (path === '/index.html' || /[.](?:js|mjs|css|json|html)$/.test(path))
      ) {
        try {
          const live = await fetch(req, { signal: AbortSignal.timeout(2000) })
          if (live.ok) return live
        } catch {}
      }
      const cached = await (await caches.open(cacheName)).match(path)
      if (!cached) return fetch(req)
      return req.headers.has('Range') ? partial(cached, req.headers.get('Range')) : cached
    })(),
  )
})
