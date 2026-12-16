import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { ArrowLeft, Mail, MailCheck } from 'lucide-react'
import Alert from '../../components/common/Alert'
import Button from '../../components/common/Button'
import Input from '../../components/common/Input'
import { CAPTCHA_MESSAGE, useCaptcha } from '../../hooks/useCaptcha'
import { useCooldown } from '../../hooks/useCooldown'
import * as authService from '../../services/authService'
import { friendlyAuthError } from '../../utils/authErrors'
import { validateEmail } from '../../utils/validation'
import AuthHeading from './AuthHeading'

export default function ForgotPasswordPage() {
  const location = useLocation()
  const [email, setEmail] = useState(location.state?.email ?? '')
  const [error, setError] = useState(null)
  const cooldown = useCooldown(60)
  const captcha = useCaptcha()
  const request = useMutation({ mutationFn: authService.requestPasswordReset, onSuccess: () => cooldown.start(), onSettled: captcha.reset })

  const submit = (event) => {
    event.preventDefault()
    const problem = validateEmail(email)
    setError(problem)
    if (!problem && !captcha.pending) request.mutate({ email, captchaToken: captcha.token })
  }

  const back = (
    <Link to="/login" className="mt-4 flex min-h-11 items-center justify-center gap-1.5 text-sm font-medium text-brand-600 hover:text-brand-700">
      <ArrowLeft className="size-4" aria-hidden /> Back to sign in
    </Link>
  )

  if (request.isSuccess) {
    return (
      <div className="text-center">
        <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600"><MailCheck className="size-7" aria-hidden /></div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Check your email</h1>
        {/* Same message whether or not the address has an account. */}
        <p className="mt-2 text-sm text-slate-500">
          If an account exists for <span className="font-medium text-slate-700">{email.trim()}</span>, a link to reset your password is on its way. It expires after a short time.
        </p>
        <Button variant="secondary" className="mt-5 w-full" onClick={() => request.mutate({ email, captchaToken: captcha.token })} loading={request.isPending} disabled={cooldown.active || captcha.pending}>
          {cooldown.active ? `Resend in ${cooldown.remaining}s` : 'Send again'}
        </Button>
        {captcha.widget && <div className="mt-4">{captcha.widget}</div>}
        {back}
      </div>
    )
  }

  return (
    <>
      <AuthHeading title="Forgot your password?" subtitle="Enter your email and we’ll send you a reset link." />
      <form onSubmit={submit} noValidate className="space-y-4">
        {request.isError && <Alert variant="error">{friendlyAuthError(request.error)}</Alert>}
        <Input label="Email" type="email" autoComplete="email" inputMode="email" icon={Mail} value={email} onChange={(e) => { setEmail(e.target.value); setError(null) }} error={error} placeholder="you@example.com" />
        {captcha.widget}
        <Button type="submit" size="lg" className="w-full" loading={request.isPending} disabled={captcha.pending} title={captcha.pending ? CAPTCHA_MESSAGE : undefined}>Send reset link</Button>
      </form>
      {back}
    </>
  )
}
