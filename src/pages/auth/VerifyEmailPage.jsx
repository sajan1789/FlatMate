import { useMutation } from '@tanstack/react-query'
import { MailCheck } from 'lucide-react'
import Alert from '../../components/common/Alert'
import Button from '../../components/common/Button'
import { useAuth } from '../../hooks/useAuth'
import { CAPTCHA_MESSAGE, useCaptcha } from '../../hooks/useCaptcha'
import { useCooldown } from '../../hooks/useCooldown'
import * as authService from '../../services/authService'
import { friendlyAuthError } from '../../utils/authErrors'

/** Shown by ProtectedRoute if a signed-in account somehow has an unverified email. */
export default function VerifyEmailPage() {
  const { user, signOut } = useAuth()
  const cooldown = useCooldown(60)
  const captcha = useCaptcha()
  const resend = useMutation({
    mutationFn: (captchaToken) => authService.resendConfirmation({ email: user.email, captchaToken }),
    onSuccess: cooldown.start,
    onSettled: captcha.reset,
  })

  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-[var(--radius-card)] border border-slate-200/70 bg-white p-8 text-center shadow-card">
        <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600"><MailCheck className="size-7" aria-hidden /></div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Verify your email</h1>
        <p className="mt-2 text-sm text-slate-500">Open the link we sent to <span className="font-medium text-slate-700">{user?.email}</span> to unlock your account.</p>
        {resend.isSuccess && <Alert variant="success" className="mt-4 text-left">Verification email sent.</Alert>}
        {resend.isError && <Alert variant="error" className="mt-4 text-left">{friendlyAuthError(resend.error)}</Alert>}
        {captcha.widget && <div className="mt-4">{captcha.widget}</div>}
        <Button className="mt-5 w-full" onClick={() => resend.mutate(captcha.token)} loading={resend.isPending} disabled={cooldown.active || captcha.pending} title={captcha.pending ? CAPTCHA_MESSAGE : undefined}>
          {cooldown.active ? `Resend in ${cooldown.remaining}s` : 'Resend verification email'}
        </Button>
        <Button variant="ghost" className="mt-2 w-full" onClick={() => signOut().catch(() => {})}>Sign out</Button>
      </div>
    </div>
  )
}
