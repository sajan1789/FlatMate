import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Alert from '../common/Alert'
import { isSupabaseConfigured } from '../../lib/supabaseClient'
import * as authService from '../../services/authService'
import { friendlyAuthError } from '../../utils/authErrors'
import { rememberReturnPath } from '../../utils/returnPath'

/** Google's standard multi-colour "G" (used as Google's sign-in branding asks). */
function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" className="size-5 shrink-0" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}

/**
 * "Continue with Google" plus an "or" divider, for the sign-in and sign-up pages.
 * Shows only when Google is switched on in Supabase (Authentication, Sign In / Providers), so the
 * button never appears before it works. `from` = where to go afterwards (e.g. an invite link).
 */
export default function GoogleSignIn({ from, dividerText = 'or use your email' }) {
  const providers = useQuery({
    queryKey: ['auth-providers'],
    queryFn: authService.getAuthProviders,
    enabled: isSupabaseConfigured,
    staleTime: 10 * 60 * 1000,
    retry: false,
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  if (!providers.data?.google) return null

  const start = async () => {
    setError(null)
    setBusy(true)
    rememberReturnPath(from)
    try {
      await authService.signInWithGoogle() // the browser now leaves for Google
    } catch (e) {
      setBusy(false)
      setError(friendlyAuthError(e))
    }
  }

  return (
    <div className="mb-5">
      {error && <Alert variant="error" className="mb-3">{error}</Alert>}
      <button
        type="button" onClick={start} disabled={busy}
        className="flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white px-4 text-base font-semibold text-slate-800 shadow-sm transition-colors hover:bg-slate-50 active:bg-slate-100 disabled:opacity-60 sm:text-sm"
      >
        {busy ? <span className="size-5 animate-spin rounded-full border-2 border-slate-300 border-t-slate-700" aria-hidden /> : <GoogleLogo />}
        {busy ? 'Opening Google…' : 'Continue with Google'}
      </button>
      <div className="mt-5 flex items-center gap-3 text-xs text-slate-500" role="separator">
        <span className="h-px flex-1 bg-slate-200" />{dividerText}<span className="h-px flex-1 bg-slate-200" />
      </div>
    </div>
  )
}
