import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { LinkIcon } from 'lucide-react'
import Alert from '../../components/common/Alert'
import Button from '../../components/common/Button'
import PasswordInput from '../../components/common/PasswordInput'
import Spinner from '../../components/common/Spinner'
import { useAuth } from '../../hooks/useAuth'
import * as authService from '../../services/authService'
import { friendlyAuthError } from '../../utils/authErrors'
import { readAuthUrlError } from '../../utils/authUrl'
import { hasErrors, validatePassword, validatePasswordMatch } from '../../utils/validation'
import AuthHeading from './AuthHeading'

/**
 * Opened from the reset email. Supabase exchanges the link's one-time code for a
 * short-lived session while the app starts; `loading` stays true until that is done.
 * No session afterwards means the link was invalid, expired or already used.
 */
export default function ResetPasswordPage() {
  const { session, loading, signOut } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ password: '', confirm: '' })
  const [errors, setErrors] = useState({})
  const [urlError] = useState(() => readAuthUrlError())

  const reset = useMutation({
    mutationFn: async (password) => {
      await authService.updatePassword(password)
      // Revoke every session (including other devices) once the password changes.
      await signOut({ everywhere: true })
    },
    onSuccess: () =>
      navigate('/login', { replace: true, state: { message: 'Password updated. Sign in with your new password.' } }),
  })

  const set = (field) => (event) => {
    setForm((f) => ({ ...f, [field]: event.target.value }))
    setErrors((e) => ({ ...e, [field]: null }))
  }
  const submit = (event) => {
    event.preventDefault()
    const next = { password: validatePassword(form.password), confirm: validatePasswordMatch(form.password, form.confirm) }
    setErrors(next)
    if (!hasErrors(next)) reset.mutate(form.password)
  }

  if (loading) return <Spinner label="Verifying your link" />

  // While finishing (we sign out right after updating), keep the page steady instead of flashing "expired".
  if (!session && !reset.isPending && !reset.isSuccess) {
    return (
      <div className="text-center">
        <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600"><LinkIcon className="size-7" aria-hidden /></div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Link expired or invalid</h1>
        <p className="mt-2 text-sm text-slate-500">{urlError?.description ?? 'This password reset link is invalid or has already been used.'}</p>
        <Link to="/forgot-password"><Button className="mt-5 w-full">Request a new link</Button></Link>
        <Link to="/login" className="mt-4 block text-sm font-medium text-brand-600 hover:text-brand-700">Back to sign in</Link>
      </div>
    )
  }

  return (
    <>
      <AuthHeading title="Set a new password" subtitle="Choose a strong password you don’t use elsewhere." />
      <form onSubmit={submit} noValidate className="space-y-4">
        {reset.isError && <Alert variant="error">{friendlyAuthError(reset.error)}</Alert>}
        <PasswordInput label="New password" autoComplete="new-password" value={form.password} onChange={set('password')} error={errors.password} hint="At least 8 characters, with letters and numbers." />
        <PasswordInput label="Confirm new password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} error={errors.confirm} />
        <Button type="submit" size="lg" className="w-full" loading={reset.isPending}>Update password</Button>
      </form>
    </>
  )
}
