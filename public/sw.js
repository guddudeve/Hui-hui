// Project Delta service worker — offline shell + static asset safety net.
// Strategy: network-first for everything (correctness in dev), with the cache
// as an offline fallback. App navigations fall back to the cached shell ("/"),
// so an installed PWA still boots without a connection.
// Cache namespace tracks the deployed app version (static/version.txt, kept
// in sync with package.json). Bumping the version on a deploy orphans the old
// caches; activate() then deletes everything that doesn't match — so clients
// pick up the new shell instead of a stale offline snapshot. The fetch falls
// back to 'v1' so the SW still installs cleanly while fully offline.
const FALLBACK_VERSION = 'v1'
let VERSION = `delta-${FALLBACK_VERSION}`
let SHELL_CACHE = `${VERSION}-shell`
let RUNTIME_CACHE = `${VERSION}-runtime`

const SHELL_ASSETS = ['/', '/manifest.webmanifest', '/icon.svg', '/icon-maskable.svg']

// Resolves the deployed version — SW-initiated fetches bypass our own fetch
// handler, so this is a plain network read with a cached-copy fallback.
async function resolveVersion() {
  try {
    const res = await fetch('/version.txt', { cache: 'no-store' })
    if (res.ok) {
      const v = (await res.text()).trim()
      if (v) {
        VERSION = `delta-${v}`
        SHELL_CACHE = `${VERSION}-shell`
        RUNTIME_CACHE = `${VERSION}-runtime`
      }
    }
  } catch {
    const cached = await caches.match('/version.txt').catch(() => undefined)
    if (cached) {
      const v = (await cached.text()).trim()
      if (v) {
        VERSION = `delta-${v}`
        SHELL_CACHE = `${VERSION}-shell`
        RUNTIME_CACHE = `${VERSION}-runtime`
      }
    }
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    resolveVersion()
      .catch(() => {})
      .then(() => caches.open(SHELL_CACHE))
      .then((cache) =>
        cache.addAll(SHELL_ASSETS).then(() => cache.put('/version.txt', new Response(VERSION, { headers: { 'Content-Type': 'text/plain' } })))
      )
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  // Never intercept dev HMR or API traffic.
  if (url.pathname.startsWith('/api/') || url.pathname.includes('webpack-hmr')) return

  // App navigations: network first, cached shell when offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone()
          caches.open(SHELL_CACHE).then((c) => c.put('/', copy)).catch(() => {})
          return res
        })
        .catch(() => caches.match('/'))
    )
    return
  }

  // Everything else: network first, cache fallback, populate cache on success.
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone()
          caches.open(RUNTIME_CACHE).then((c) => c.put(req, copy)).catch(() => {})
        }
        return res
      })
      .catch(() =>
        caches.match(req).then((cached) => cached ?? caches.match('/'))
      )
  )
})
