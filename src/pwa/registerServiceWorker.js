/**
 * Registers the service worker in production builds only (never in `npm run dev`).
 * When a newer version has been downloaded it announces `flatmate:update-ready`; the app shows a
 * "Reload" prompt and the new version takes over only after the user agrees.
 */
export const UPDATE_EVENT = 'flatmate:update-ready'
let waitingWorker = null

export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').then((registration) => {
      const announce = (worker) => { waitingWorker = worker; window.dispatchEvent(new Event(UPDATE_EVENT)) }
      // A version that finished downloading before this page loaded:
      if (registration.waiting && navigator.serviceWorker.controller) announce(registration.waiting)
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) announce(worker)
        })
      })
      // An installed app can stay open for days: look for a new version whenever it comes back to the foreground.
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') registration.update().catch(() => {}) })
    }).catch(() => { /* the app works without the worker */ })
  })
}

export const hasWaitingUpdate = () => Boolean(waitingWorker)

/** Activates the downloaded version and reloads once it has taken over. */
export function applyUpdate() {
  if (!waitingWorker) return
  navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true })
  waitingWorker.postMessage('SKIP_WAITING')
}
