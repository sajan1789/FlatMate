/**
 * Keeps "where to go after signing in" across the trip to Google and back (e.g. an invite link /join/abc).
 * Only same-app paths are ever stored or returned, never an external or protocol-relative URL.
 */
const KEY = 'flatmate.returnPath'

export const isSafeAppPath = (path) =>
  typeof path === 'string' && path.startsWith('/') && !path.startsWith('//') && !path.startsWith('/\\') &&
  !/^\/(login|register|auth\/)/.test(path)

export function rememberReturnPath(from, storage = globalThis.sessionStorage) {
  try {
    const path = from ? `${from.pathname ?? ''}${from.search ?? ''}` : null
    if (isSafeAppPath(path)) storage?.setItem(KEY, path)
    else storage?.removeItem(KEY)
  } catch { /* storage blocked: just go home afterwards */ }
}

/** Returns the stored path once (then forgets it), or '/'. */
export function takeReturnPath(storage = globalThis.sessionStorage) {
  try {
    const path = storage?.getItem(KEY)
    storage?.removeItem(KEY)
    return isSafeAppPath(path) ? path : '/'
  } catch { return '/' }
}
