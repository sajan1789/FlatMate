import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import Alert from '../common/Alert'
import Button from '../common/Button'
import Card, { CardBody, CardHeader } from '../common/Card'
import PasswordInput from '../common/PasswordInput'
import { useAuth } from '../../hooks/useAuth'
import * as authService from '../../services/authService'
import { friendlyAuthError } from '../../utils/authErrors'
import { hasErrors, validatePassword, validatePasswordMatch } from '../../utils/validation'

const EMPTY = { password: '', confirm: '' }

export default function ChangePasswordForm() {
  const { session } = useAuth()
  // People who joined with Google have no password yet; setting one is optional and adds email sign-in too.
  const providers = session?.user?.app_metadata?.providers ?? []
  const googleOnly = providers.includes('google') && !providers.includes('email')
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const change = useMutation({ mutationFn: authService.updatePassword, onSuccess: () => setForm(EMPTY) })

  const set = (field) => (event) => {
    change.reset()
    setForm((f) => ({ ...f, [field]: event.target.value }))
    setErrors((e) => ({ ...e, [field]: null }))
  }
  const submit = (event) => {
    event.preventDefault()
    const next = { password: validatePassword(form.password), confirm: validatePasswordMatch(form.password, form.confirm) }
    setErrors(next)
    if (!hasErrors(next)) change.mutate(form.password)
  }

  return (
    <Card>
      <CardHeader title="Password" description={googleOnly
        ? 'You sign in with Google. Optionally set a password to also sign in with your email address.'
        : 'Change the password you use to sign in.'} />
      <CardBody>
        <form onSubmit={submit} noValidate className="max-w-md space-y-4">
          {change.isSuccess && <Alert variant="success">{googleOnly ? 'Password set. You can now also sign in with your email.' : 'Password updated.'}</Alert>}
          {change.isError && <Alert variant="error">{friendlyAuthError(change.error)}</Alert>}
          <PasswordInput label="New password" autoComplete="new-password" value={form.password} onChange={set('password')} error={errors.password} hint="At least 8 characters, with letters and numbers." />
          <PasswordInput label="Confirm new password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} error={errors.confirm} />
          <Button type="submit" loading={change.isPending}>{googleOnly ? 'Set password' : 'Update password'}</Button>
        </form>
      </CardBody>
    </Card>
  )
}
