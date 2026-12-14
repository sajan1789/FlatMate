/**
 * Decides what a protected page should do. Pure so it can be unit-tested.
 *   loading -> still restoring the session, show a spinner (never flash the login page)
 *   login   -> no session, send to /login
 *   verify  -> signed in but email not verified yet
 *   allow   -> render the page
 */
export function resolveGuard({ loading, session }) {
  if (loading) return 'loading'
  if (!session) return 'login'
  if (!session.user?.email_confirmed_at) return 'verify'
  return 'allow'
}

/** Where to go after signing in: back to the page that required login, else home. */
export function postLoginPath(location) {
  const from = location?.state?.from
  const path = from?.pathname
  // Only same-app absolute paths; never an external or protocol-relative URL.
  if (typeof path === 'string' && path.startsWith('/') && !path.startsWith('//') && !path.startsWith('/login')) {
    return `${path}${from.search ?? ''}`
  }
  return '/'
}
