const CACHE = 'flow-boards-shell-v1.0.0-build.52-4'
const SHELL = ['./', './index.html', './manifest.webmanifest', './favicon.svg', './icon-192.png', './icon-512.png']
const SHELL_PATHS = SHELL.map((path) => new URL(path, self.location.origin).pathname)

async function cacheShell() {
  const cache = await caches.open(CACHE)
  const indexResponse = await fetch('./index.html', { cache: 'reload' })
  const html = await indexResponse.clone().text()
  await cache.put('./index.html', indexResponse)
  const assets = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)]
    .map((match) => new URL(match[1], self.location.origin).href)
  await cache.addAll([...new Set([...SHELL, ...assets])])
}

self.addEventListener('install', (event) => {
  event.waitUntil(cacheShell().then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()))
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/downloads/')) return

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then((response) => {
      if (response.ok) {
        const copy = response.clone()
        caches.open(CACHE).then((cache) => cache.put('./index.html', copy))
      }
      return response
    }).catch(() => caches.match('./index.html').then((response) => response || caches.match('./'))))
    return
  }

  if (url.pathname.startsWith('/assets/') || SHELL_PATHS.includes(url.pathname)) {
    event.respondWith((async () => {
      const cached = await caches.match(url.href)
      if (cached) return cached
      try {
        const response = await fetch(request)
        if (response.ok) { const copy = response.clone(); caches.open(CACHE).then((cache) => cache.put(request, copy)) }
        return response
      } catch {
        return new Response('Offline resource unavailable', { status: 503, statusText: 'Offline' })
      }
    })())
  }
})
