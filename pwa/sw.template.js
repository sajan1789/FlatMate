/*
 * FlatMate service worker. Generated into dist/sw.js at build time (see vite.config.js): the placeholders below
 * are replaced with the list of build files and a version.
 *
 * What it does:  keeps the app's own code (HTML shell, JS, CSS, icons) so the installed app opens fast and can
 *                show its offline screen without a network.
 * What it never does:  touch anything that is not a same-origin GET. Supabase (data, sign-in, storage, realtime)
 *                and every API call go straight to the network, so no financial data, token or private response
 *                is ever stored by the worker, and no write can be faked while offline.
 */
const VERSION = '__VERSION__'
const CACHE = `flatmate-shell-${VERSION}`
const PRECACHE = __PRECACHE__
const SHELL = '/index.html'

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      // One missing file must not block the install; it will simply be fetched from the network later.
      Promise.all(PRECACHE.map((url) => cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined))),
    ),
  )
})

// A new version waits until the user taps "Reload" in the app (so an open form is never wiped without warning).
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('flatmate-shell-') && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return // writes always go to the network
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return // Supabase, Cloudflare, anything external: untouched

  // Page loads: the network first (always the newest version); the cached shell only when offline.
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match(SHELL).then((hit) => hit ?? Response.error())))
    return
  }

  // Fingerprinted build files and icons never change for a given URL: cache first.
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/') || url.pathname === '/favicon.svg') {
    event.respondWith(
      caches.match(request).then((hit) => hit ?? fetch(request).then((response) => {
        if (response.ok) { const copy = response.clone(); caches.open(CACHE).then((cache) => cache.put(request, copy)) }
        return response
      })),
    )
  }
  // Everything else (including /sw.js itself and the manifest) is not intercepted.
})
