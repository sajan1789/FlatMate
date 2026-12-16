import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { Mail, MailCheck, UserRound } from 'lucide-react'
import GoogleSignIn from '../../components/auth/GoogleSignIn'
import Alert from '../../components/common/Alert'
import Button from '../../components/common/Button'
import Input from '../../components/common/Input'
import PasswordInput from '../../components/common/PasswordInput'
import { CAPTCHA_MESSAGE, useCaptcha } from '../../hooks/useCaptcha'
import { useCooldown } from '../../hooks/useCooldown'
import * as authService from '../../services/authService'
import { friendlyAuthError } from '../../utils/authErrors'
import { hasErrors, validateEmail, validateFullName, validatePassword, validatePasswordMatch } from '../../utils/validation'
import AuthHeading from './AuthHeading'

const EMPTY = { fullName: '', email: '', password: '', confirm: '' }

export default function RegisterPage() {
  const location = useLocation()
  const fromState = location.state?.from ? { from: location.state.from } : undefined
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [resent, setResent] = useState(false)
  const cooldown = useCooldown(60)

  // On success with email confirmation OFF the session starts and PublicOnlyRoute redirects into the app.
  const captcha = useCaptcha()
  const register = useMutation({ mutationFn: authService.signUp, onSuccess: () => cooldown.start(), onSettled: captcha.reset })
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
    const next = {
      fullName: validateFullName(form.fullName),
      email: validateEmail(form.email),
      password: validatePassword(form.password),
      confirm: validatePasswordMatch(form.password, form.confirm),
    }
    setErrors(next)
    if (!hasErrors(next) && !captcha.pending) register.mutate({ ...form, captchaToken: captcha.token })
  }

  // Confirmation required: tell the user to check email. The wording is the same whether or not the
  // address already has an account, so the form cannot be used to discover who is registered.
  if (register.isSuccess && register.data.needsEmailConfirmation) {
    return (
      <div className="text-center">
        <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600"><MailCheck className="size-7" aria-hidden /></div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Check your email</h1>
        <p className="mt-2 text-sm text-slate-500">
          We sent a link to <span className="font-medium text-slate-700">{form.email.trim()}</span>. Open it to verify your address and finish signing up.
        </p>
        {resent && <Alert variant="success" className="mt-4 text-left">Another email is on its way.</Alert>}
        {resend.isError && <Alert variant="error" className="mt-4 text-left">{friendlyAuthError(resend.error)}</Alert>}
        {captcha.widget && <div className="mt-4">{captcha.widget}</div>}
        <Button variant="secondary" className="mt-5 w-full" onClick={() => resend.mutate(captcha.token)} loading={resend.isPending} disabled={cooldown.active || captcha.pending}>
          {cooldown.active ? `Resend in ${cooldown.remaining}s` : 'Resend email'}
        </Button>
        <p className="mt-5 text-sm text-slate-500">
          Already registered? <Link to="/login" state={{ email: form.email }} className="font-medium text-brand-600 hover:text-brand-700">Sign in</Link>{' '}
          or <Link to="/forgot-password" state={{ email: form.email }} className="font-medium text-brand-600 hover:text-brand-700">reset your password</Link>.
        </p>
      </div>
    )
  }

  const alreadyExists = register.isError && ['user_already_exists', 'email_exists'].includes(register.error.code)

  return (
    <>
      <AuthHeading title="Create your account" subtitle="Start splitting expenses with your flatmates." />
      <GoogleSignIn from={fromState?.from} dividerText="or sign up with email" />
      <form onSubmit={submit} noValidate className="space-y-4">
        {register.isError && (
          <Alert variant="error">
            {friendlyAuthError(register.error)}
            {alreadyExists && (
              <> <Link to="/login" state={{ email: form.email }} className="font-medium underline">Sign in</Link> or{' '}
                <Link to="/forgot-password" state={{ email: form.email }} className="font-medium underline">reset your password</Link>.</>
            )}
          </Alert>
        )}
        <Input label="Full name" autoComplete="name" icon={UserRound} value={form.fullName} onChange={set('fullName')} error={errors.fullName} placeholder="Asha Kumar" maxLength={80} />
        <Input label="Email" type="email" autoComplete="email" inputMode="email" icon={Mail} value={form.email} onChange={set('email')} error={errors.email} placeholder="you@example.com" />
        <PasswordInput label="Password" autoComplete="new-password" value={form.password} onChange={set('password')} error={errors.password} hint="At least 8 characters, with letters and numbers." />
        <PasswordInput label="Confirm password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} error={errors.confirm} />
        {captcha.widget}
        <Button type="submit" size="lg" className="w-full" loading={register.isPending} disabled={captcha.pending} title={captcha.pending ? CAPTCHA_MESSAGE : undefined}>Create account</Button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-500">
        Already have an account? <Link to="/login" state={fromState} className="inline-block py-2.5 font-medium text-brand-600 hover:text-brand-700">Sign in</Link>
      </p>
    </>
  )
}
