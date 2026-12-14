import { useState } from 'react'
import { AtSign, UserRound } from 'lucide-react'
import Alert from '../common/Alert'
import Button from '../common/Button'
import Card, { CardBody, CardHeader } from '../common/Card'
import Input from '../common/Input'
import { useAuth } from '../../hooks/useAuth'
import { useUpdateProfile } from '../../hooks/useProfile'
import { hasErrors, validateFullName, validateUpiId } from '../../utils/validation'

/** Mounted only once the profile has loaded, so initial state can come straight from it. */
export default function ProfileForm({ profile }) {
  const { user } = useAuth()
  const update = useUpdateProfile()
  const [form, setForm] = useState({ fullName: profile.full_name, upiId: profile.upi_id ?? '' })
  const [errors, setErrors] = useState({})

  const dirty = form.fullName.trim() !== profile.full_name || form.upiId.trim() !== (profile.upi_id ?? '')

  const set = (field) => (event) => {
    update.reset()
    setForm((f) => ({ ...f, [field]: event.target.value }))
    setErrors((e) => ({ ...e, [field]: null }))
  }
  const submit = (event) => {
    event.preventDefault()
    const next = { fullName: validateFullName(form.fullName), upiId: validateUpiId(form.upiId) }
    setErrors(next)
    if (!hasErrors(next)) update.mutate(form)
  }

  return (
    <Card>
      <CardHeader title="Profile" description="How you appear to your flatmates." />
      <CardBody>
        <form onSubmit={submit} noValidate className="max-w-md space-y-4">
          {update.isSuccess && <Alert variant="success">Profile saved.</Alert>}
          {update.isError && <Alert variant="error">We couldn’t save your profile. Please try again.</Alert>}
          <Input label="Full name" icon={UserRound} autoComplete="name" value={form.fullName} onChange={set('fullName')} error={errors.fullName} maxLength={80} />
          <Input label="Email" icon={AtSign} value={user?.email ?? ''} disabled readOnly hint="Your sign-in email can’t be changed here." />
          <Input label="UPI ID (optional)" value={form.upiId} onChange={set('upiId')} error={errors.upiId} placeholder="name@bank" hint="Shown to flatmates so they can pay you." autoCapitalize="none" />
          <Button type="submit" loading={update.isPending} disabled={!dirty}>Save changes</Button>
        </form>
      </CardBody>
    </Card>
  )
}
