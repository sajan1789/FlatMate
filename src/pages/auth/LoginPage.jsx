import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { Mail } from 'lucide-react'
import GoogleSignIn from '../../components/auth/GoogleSignIn'
import Alert from '../../components/common/Alert'
import Button from '../../components/common/Button'
import Input from '../../components/common/Input'
import PasswordInput from '../../components/common/PasswordInput'
import { useAuth } from '../../hooks/useAuth'
import { CAPTCHA_MESSAGE, useCaptcha } from '../../hooks/useCaptcha'
import { useCooldown } from '../../hooks/useCooldown'
import { postLoginPath } from '../../routes/guard'
import * as authService from '../../services/authService'
import { friendlyAuthError, isEmailNotConfirmed } from '../../utils/authErrors'
import { hasErrors, validateEmail } from '../../utils/validation'
import AuthHeading from './AuthHeading'

export default function LoginPage() {
  const { sessionExpired, dismissExpired } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [form, setForm] = useState({ email: location.state?.email ?? '', password: '' })
  const [errors, setErrors] = useState({})
  const [resent, setResent] = useState(false)
  const cooldown = useCooldown(60)

  const captcha = useCaptcha()
  const login = useMutation({
    mutationFn: authService.signIn,
    onSettled: captcha.reset,
    onSuccess: () => {
      dismissExpired()
      navigate(postLoginPath(location), { replace: true })
    },
  })
  const resend = useMutation({
    mutationFn: (captchaToken) => authService.resendConfirmation({ email: form.email, captchaToken }),
    onSuccess: () => { setResent(true); cooldown.start() },
    onSettled: captcha.reset,
  })

  const set = (field) => (event) => {
    setForm((f) => ({ ...f, [field]: event.target.value }))
    setErrors((e) => ({ ...e, [field]: null }))
  }

  const submit = (event) => {
    event.preventDefault()
    const next = { email: validateEmail(form.email), password: form.password ? null : 'Password is required' }
    setErrors(next)
    if (hasErrors(next) || captcha.pending) return
    setResent(false)
    login.mutate({ ...form, captchaToken: captcha.token })
  }

  const notice = location.state?.message
  const unverified = login.isError && isEmailNotConfirmed(login.error)

  return (
    <>
      <AuthHeading title="Welcome back" subtitle="Sign in to your FlatMate account." />
      <GoogleSignIn from={location.state?.from} />
      <form onSubmit={submit} noValidate className="space-y-4">
        {sessionExpired && <Alert variant="warning" title="Your session expired">Please sign in again to continue.</Alert>}
        {notice && !login.isError && <Alert variant="success">{notice}</Alert>}
        {login.isError && <Alert variant="error">{friendlyAuthError(login.error)}</Alert>}

        <Input label="Email" type="email" autoComplete="email" inputMode="email" icon={Mail} value={form.email} onChange={set('email')} error={errors.email} placeholder="you@example.com" />
        <div>
          <PasswordInput label="Password" autoComplete="current-password" value={form.password} onChange={set('password')} error={errors.password} placeholder="Your password" />
          <div className="mt-1 text-right">
            <Link to="/forgot-password" state={{ email: form.email }} className="inline-block py-2.5 text-sm font-medium text-brand-600 hover:text-brand-700">Forgot password?</Link>
          </div>
        </div>

        {captcha.widget}
        <Button type="submit" size="lg" className="w-full" loading={login.isPending} disabled={captcha.pending} title={captcha.pending ? CAPTCHA_MESSAGE : undefined}>Sign in</Button>

        {unverified && (
          <div className="rounded-xl bg-slate-50 p-3.5 text-sm text-slate-600">
            {resent ? <p role="status">Verification email sent. Check your inbox.</p> : <p>Didn’t get the email?</p>}
            {resend.isError && <p role="alert" className="mt-1 text-red-600">{friendlyAuthError(resend.error)}</p>}
            <Button variant="secondary" size="sm" className="mt-2" onClick={() => resend.mutate(captcha.token)} loading={resend.isPending} disabled={cooldown.active || captcha.pending}>
              {cooldown.active ? `Resend in ${cooldown.remaining}s` : 'Resend verification email'}
            </Button>
          </div>
        )}
      </form>
      <p className="mt-6 text-center text-sm text-slate-500">
        New to FlatMate? <Link to="/register" state={location.state?.from ? { from: location.state.from } : undefined} className="inline-block py-2.5 font-medium text-brand-600 hover:text-brand-700">Create an account</Link>
      </p>
    </>
  )
}
