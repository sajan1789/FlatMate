/**
 * Supabase reports failed email links (expired, already used) in the URL, either
 * as ?error=...&error_code=... or in the #hash. Returns { code, description } or null.
 */
export function readAuthUrlError(location = window.location) {
  const params = new URLSearchParams(location.search)
  const hash = new URLSearchParams(String(location.hash ?? '').replace(/^#/, ''))
  const error = params.get('error') ?? hash.get('error')
  const code = params.get('error_code') ?? hash.get('error_code')
  if (!error && !code) return null
  return {
    code: code ?? error,
    description: params.get('error_description') ?? hash.get('error_description') ?? 'This link is invalid or has expired.',
  }
}
