import { useState } from 'react'
import { MoreVertical, ShieldCheck, ShieldOff, UserMinus, LogOut } from 'lucide-react'
import Avatar from '../common/Avatar'
import Badge from '../common/Badge'
import Card, { CardHeader } from '../common/Card'
import ConfirmDialog from '../common/ConfirmDialog'
import EmptyState from '../common/EmptyState'
import Menu from '../common/Menu'
import Spinner from '../common/Spinner'
import Button from '../common/Button'
import { useAuth } from '../../hooks/useAuth'
import { useFlat } from '../../hooks/useFlat'
import { useBalances, useLeaveFlat, useMembers, useRemoveMember, useSetMemberRole } from '../../hooks/useFlats'
import { friendlyApiError } from '../../utils/apiErrors'
import { countAdmins, memberActions } from '../../utils/flatRules'
import { formatINR } from '../../utils/money'
import { Users } from 'lucide-react'

function BalanceChip({ paise }) {
  if (paise === undefined) return null
  if (paise === 0) return <Badge>Settled</Badge>
  return paise > 0 ? <Badge tone="green">Gets {formatINR(paise)}</Badge> : <Badge tone="red">Owes {formatINR(-paise)}</Badge>
}

export default function MemberList() {
  const { user } = useAuth()
  const { activeFlat, isAdmin } = useFlat()
  const flatId = activeFlat.id
  const members = useMembers(flatId)
  const balances = useBalances(flatId)
  const leave = useLeaveFlat()
  const remove = useRemoveMember()
  const setRole = useSetMemberRole()
  const [pending, setPending] = useState(null) // { kind, member }

  const list = members.data ?? []
  const adminCount = countAdmins(list)
  const mutation = { leave, remove, promote: setRole, demote: setRole }[pending?.kind]

  const close = () => { setPending(null); leave.reset(); remove.reset(); setRole.reset() }
  const confirm = () => {
    const { kind, member } = pending
    const done = { onSuccess: close }
    if (kind === 'leave') leave.mutate(flatId, done)
    if (kind === 'remove') remove.mutate({ flatId, userId: member.userId }, done)
    if (kind === 'promote') setRole.mutate({ flatId, userId: member.userId, role: 'admin' }, done)
    if (kind === 'demote') setRole.mutate({ flatId, userId: member.userId, role: 'member' }, done)
  }

  const copy = {
    leave: { title: `Leave ${activeFlat.name}?`, label: 'Leave flat', danger: true,
      text: 'You will lose access to this flat’s expenses and balances. What you paid and shared stays in the history, and you can rejoin later with a new invitation.' },
    remove: { title: `Remove ${pending?.member.name}?`, label: 'Remove', danger: true,
      text: 'They will lose access to this flat. Their past expenses stay in the history (read-only).' },
    promote: { title: `Make ${pending?.member.name} an admin?`, label: 'Make admin', danger: false,
      text: 'Admins can invite and remove members, and edit or delete any expense in the flat.' },
    demote: { title: `Make ${pending?.member.name} a regular member?`, label: 'Make member', danger: false,
      text: 'They will no longer be able to invite or remove members.' },
  }[pending?.kind] ?? {}

  return (
    <Card>
      <CardHeader title="Members" description={list.length ? `${list.length} in this flat` : undefined} />
      {members.isLoading && <Spinner label="Loading members" />}
      {members.isError && (
        <EmptyState icon={Users} title="Couldn’t load members" description={friendlyApiError(members.error)}
          action={<Button onClick={() => members.refetch()}>Retry</Button>} />
      )}
      <ul className="divide-y divide-slate-100">
        {list.map((member) => {
          const balance = balances.data?.[member.userId]
          const actions = memberActions({ viewerId: user.id, viewerIsAdmin: isAdmin, member, balancePaise: balance ?? 0, adminCount })
          const isSelf = member.userId === user.id
          const items = [
            actions.canPromote && { label: 'Make admin', icon: ShieldCheck, onClick: () => setPending({ kind: 'promote', member }) },
            member.role === 'admin' && isAdmin && !isSelf && { label: 'Make regular member', icon: ShieldOff, disabled: !actions.canDemote,
              hint: actions.canDemote ? undefined : 'A flat needs at least one admin', onClick: () => setPending({ kind: 'demote', member }) },
            isAdmin && !isSelf && { label: 'Remove from flat', icon: UserMinus, danger: true, disabled: !actions.canRemove,
              hint: actions.removeReason ?? undefined, onClick: () => setPending({ kind: 'remove', member }) },
            isSelf && { label: 'Leave flat', icon: LogOut, danger: true, disabled: !actions.canLeave,
              hint: actions.leaveReason ?? undefined, onClick: () => setPending({ kind: 'leave', member }) },
          ].filter(Boolean)

          return (
            <li key={member.userId} className="flex items-center gap-3 px-5 py-3.5">
              <Avatar name={member.name} src={member.avatarUrl} />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium text-slate-900">
                  <span className="truncate">{member.name}</span>
                  {isSelf && <Badge tone="slate">You</Badge>}
                  {member.role === 'admin' && <Badge tone="brand">Admin</Badge>}
                </p>
                <p className="truncate text-xs text-slate-500">{member.email}</p>
              </div>
              <BalanceChip paise={balance} />
              {items.length > 0 && (
                <Menu items={items} trigger={({ props }) => (
                  <button type="button" {...props} aria-label={`Actions for ${member.name}`}
                    className="flex size-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600">
                    <MoreVertical className="size-5" aria-hidden />
                  </button>
                )} />
              )}
            </li>
          )
        })}
      </ul>

      <ConfirmDialog
        open={Boolean(pending)}
        title={copy.title}
        message={copy.text}
        confirmLabel={copy.label}
        danger={copy.danger}
        loading={mutation?.isPending}
        error={mutation?.isError ? friendlyApiError(mutation.error) : null}
        onConfirm={confirm}
        onCancel={close}
      />
    </Card>
  )
}
