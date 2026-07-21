/*
 * Service worker de Hampiq — habilita la instalación como app y que el "shell"
 * (HTML/JS/CSS) cargue sin conexión. NO cachea nunca las respuestas de /api
 * (datos clínicos / PHI): la validación de emergencia y el historial siguen
 * exigiendo red, como debe ser. Las peticiones a terceros (fuentes) no se tocan.
 */
const CACHE = 'hampiq-shell-v1'
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/favicon.svg', '/icon-192.png', '/icon-512.png']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return       // terceros (fuentes, etc.): dejar pasar
  if (url.pathname.startsWith('/api/')) return           // nunca cachear datos clínicos

  // Navegaciones: red primero; si no hay conexión, servir el shell cacheado.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match('/index.html').then((r) => r || caches.match('/'))),
    )
    return
  }

  // Estáticos (JS/CSS/imágenes): cache primero y refresco en segundo plano.
  event.respondWith(
    caches.match(request).then((cached) => {
      const fromNetwork = fetch(request)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone()
            caches.open(CACHE).then((c) => c.put(request, copy))
          }
          return res
        })
        .catch(() => cached)
      return cached || fromNetwork
    }),
  )
})
