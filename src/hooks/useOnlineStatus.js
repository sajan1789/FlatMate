import { useSyncExternalStore } from 'react'

const subscribe = (callback) => {
  window.addEventListener('online', callback)
  window.addEventListener('offline', callback)
  return () => { window.removeEventListener('online', callback); window.removeEventListener('offline', callback) }
}

/** True while the browser believes it has a connection. (A weak signal: real requests still report their own failures.) */
export const useOnlineStatus = () => useSyncExternalStore(subscribe, () => navigator.onLine, () => true)
