import { Link, Navigate } from 'react-router-dom'
import { MailX } from 'lucide-react'
import Button from '../../components/common/Button'
import Spinner from '../../components/common/Spinner'
import { useAuth } from '../../hooks/useAuth'
import { readAuthUrlError } from '../../utils/authUrl'

/**
 * Landing page for the email-verification link. Supabase exchanges the one-time
 * code for a session during app start; once `loading` ends we either have a
 * session (verified, continue into the app) or the link failed.
 */
export default function AuthCallbackPage() {
  const { session, loading } = useAuth()
  const urlError = readAuthUrlError()

  if (loading) return <Spinner label="Verifying your email" />
  if (session && !urlError) return <Navigate to="/" replace />

  return (
    <div className="text-center">
      <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600"><MailX className="size-7" aria-hidden /></div>
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">We couldn’t verify that link</h1>
      <p className="mt-2 text-sm text-slate-500">
        {urlError?.description ?? 'The link may have expired, or it was opened in a different browser than the one you signed up in.'}{' '}
        Your email may already be verified, so try signing in.
      </p>
      <Link to="/login"><Button className="mt-5 w-full">Go to sign in</Button></Link>
      <Link to="/register" className="mt-4 block text-sm font-medium text-brand-600 hover:text-brand-700">Create a new account</Link>
    </div>
  )
}
