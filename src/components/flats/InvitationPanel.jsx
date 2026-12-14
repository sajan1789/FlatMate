import { useState } from 'react'
import { Link2, MessageCircle, Plus } from 'lucide-react'
import Alert from '../common/Alert'
import Badge from '../common/Badge'
import Button from '../common/Button'
import Card, { CardBody, CardHeader } from '../common/Card'
import ConfirmDialog from '../common/ConfirmDialog'
import CopyButton from '../common/CopyButton'
import EmptyState from '../common/EmptyState'
import Input from '../common/Input'
import Spinner from '../common/Spinner'
import { useFlat } from '../../hooks/useFlat'
import { useCreateInvitation, useInvitations, useRevokeInvitation } from '../../hooks/useFlats'
import { friendlyApiError } from '../../utils/apiErrors'
import { timeUntil } from '../../utils/format'
import { formatInviteCode, invitationStatus, inviteLink } from '../../utils/inviteCode'

const DAYS = [1, 7, 14, 30]

/** Admin-only: create, share and revoke invitation links. */
export default function InvitationPanel() {
  const { activeFlat } = useFlat()
  const flatId = activeFlat.id
  const invitations = useInvitations(flatId)
  const create = useCreateInvitation()
  const revoke = useRevokeInvitation()
  const [days, setDays] = useState(7)
  const [maxUses, setMaxUses] = useState('')
  const [maxUsesError, setMaxUsesError] = useState(null)
  const [toRevoke, setToRevoke] = useState(null)

  const active = (invitations.data ?? []).filter((inv) => invitationStatus(inv) === 'active')

  const submit = (event) => {
    event.preventDefault()
    const trimmed = maxUses.trim()
    if (trimmed && (!/^\d+$/.test(trimmed) || Number(trimmed) < 1 || Number(trimmed) > 100)) {
      setMaxUsesError('Enter a whole number from 1 to 100, or leave blank')
      return
    }
    setMaxUsesError(null)
    create.mutate({ flatId, days, maxUses: trimmed ? Number(trimmed) : null })
  }

  return (
    <Card>
      <CardHeader title="Invite flatmates" description="Anyone with a valid link can join. Only admins can create or revoke links." />
      <CardBody className="space-y-5">
        <form onSubmit={submit} noValidate className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="sm:w-44">
            <label htmlFor="invite-days" className="mb-1.5 block text-sm font-medium text-slate-700">Valid for</label>
            <select id="invite-days" value={days} onChange={(e) => setDays(Number(e.target.value))}
              className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100 sm:h-10">
              {DAYS.map((d) => <option key={d} value={d}>{d === 1 ? '1 day' : `${d} days`}</option>)}
            </select>
          </div>
          <Input className="sm:w-44" label="Max uses" inputMode="numeric" placeholder="Unlimited" value={maxUses}
            onChange={(e) => { setMaxUses(e.target.value); setMaxUsesError(null) }} error={maxUsesError} />
          <Button type="submit" icon={Plus} loading={create.isPending} className="sm:mb-px">Create link</Button>
        </form>
        {create.isError && <Alert variant="error">{friendlyApiError(create.error)}</Alert>}

        {invitations.isLoading && <Spinner label="Loading invitations" />}
        {invitations.isError && <Alert variant="error">{friendlyApiError(invitations.error)}</Alert>}
        {invitations.isSuccess && active.length === 0 && (
          <EmptyState className="py-6" icon={Link2} title="No active invitations" description="Create a link and send it to your flatmates." />
        )}

        <ul className="space-y-3">
          {active.map((inv) => {
            const link = inviteLink(inv.code, window.location.origin)
            const message = `Join our flat on FlatMate: ${link}`
            return (
              <li key={inv.id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <code className="rounded-lg bg-slate-100 px-2.5 py-1 text-sm font-semibold tracking-wider text-slate-800">{formatInviteCode(inv.code)}</code>
                  <Badge tone="green">Expires {timeUntil(inv.expires_at)}</Badge>
                  <Badge>{inv.use_count} of {inv.max_uses ?? '∞'} used</Badge>
                </div>
                <p className="mt-2 truncate text-xs text-slate-500">{link}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <CopyButton text={link} label="Copy link" />
                  <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
                    <Button variant="secondary" size="sm" icon={MessageCircle}>WhatsApp</Button>
                  </a>
                  <Button variant="ghost" size="sm" onClick={() => setToRevoke(inv)}>Revoke</Button>
                </div>
              </li>
            )
          })}
        </ul>
      </CardBody>

      <ConfirmDialog
        open={Boolean(toRevoke)}
        title="Revoke this invitation?"
        message="The link stops working immediately. People who already joined stay in the flat."
        confirmLabel="Revoke"
        danger
        loading={revoke.isPending}
        error={revoke.isError ? friendlyApiError(revoke.error) : null}
        onCancel={() => { setToRevoke(null); revoke.reset() }}
        onConfirm={() => revoke.mutate({ flatId, invitationId: toRevoke.id }, { onSuccess: () => setToRevoke(null) })}
      />
    </Card>
  )
}
