import Avatar from '../common/Avatar'
import Button from '../common/Button'
import { cn } from '../../utils/cn'
import { basisPointsToPercentString } from '../../utils/split'
import { deselectAll, fillEqualPercentages, selectAll, toggleParticipant } from '../../utils/expenseForm'
import { formatINR } from '../../utils/money'

const UNIT = { custom: '₹', percentage: '%', shares: '×' }

function Summary({ type, summary, total }) {
  if (type === 'custom' && summary.remainingPaise != null) {
    const left = summary.remainingPaise
    return (
      <p className={cn('text-sm', left === 0 ? 'text-emerald-700' : left < 0 ? 'text-red-600' : 'text-slate-600')}>
        {formatINR(summary.enteredPaise)} of {formatINR(total)} entered ·{' '}
        <strong>{left === 0 ? 'fully assigned' : left > 0 ? `${formatINR(left)} left` : `${formatINR(-left)} over`}</strong>
      </p>
    )
  }
  if (type === 'percentage') {
    const left = summary.remainingBps
    return (
      <p className={cn('text-sm', left === 0 ? 'text-emerald-700' : left < 0 ? 'text-red-600' : 'text-slate-600')}>
        {basisPointsToPercentString(summary.enteredBps)}% of 100% ·{' '}
        <strong>{left === 0 ? 'fully assigned' : left > 0 ? `${basisPointsToPercentString(left)}% left` : `${basisPointsToPercentString(-left)}% over`}</strong>
      </p>
    )
  }
  if (type === 'shares') return <p className="text-sm text-slate-600">{summary.units} {summary.units === 1 ? 'share' : 'shares'} in total</p>
  return null
}

/**
 * "Split between": who shares this expense, each person's input for the chosen
 * split type, and their calculated share. People who are not ticked owe nothing.
 */
export default function ParticipantSelector({ members, meId, form, onChange, preview, totalPaise, error }) {
  const memberIds = members.map((m) => m.userId)
  const selected = new Set(form.participantIds)
  const type = form.splitType
  const needsValue = type !== 'equal'

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-slate-700">
          Split between <span className="ml-1 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700" aria-live="polite">{selected.size} of {members.length} selected</span>
        </p>
        <div className="flex gap-1">
          <Button variant="ghost" size="sm" onClick={() => onChange(selectAll(form, memberIds))}>Select all</Button>
          <Button variant="ghost" size="sm" onClick={() => onChange(deselectAll(form))}>Deselect all</Button>
        </div>
      </div>

      <ul className={cn('divide-y divide-slate-100 rounded-xl border bg-white', error ? 'border-red-300' : 'border-slate-200')}>
        {members.map((member) => {
          const isSelected = selected.has(member.userId)
          const share = preview.shares?.[member.userId]
          const label = member.userId === meId ? `${member.name} (you)` : member.name
          return (
            <li key={member.userId} className={cn('flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5', !isSelected && 'bg-slate-50/60')}>
              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-1">
                <input type="checkbox" checked={isSelected} onChange={() => onChange(toggleParticipant(form, member.userId, memberIds))}
                  className="size-5 shrink-0 rounded border-slate-300 accent-brand-600" />
                <Avatar name={member.name} src={member.avatarUrl} size="sm" />
                <span className={cn('truncate text-sm font-medium', isSelected ? 'text-slate-900' : 'text-slate-500')}>{label}</span>
              </label>

              {isSelected && needsValue && (
                <div className="flex items-center gap-1.5">
                  <span className="text-sm text-slate-400" aria-hidden>{UNIT[type]}</span>
                  <input
                    aria-label={`${member.name}: ${type === 'custom' ? 'amount in rupees' : type === 'percentage' ? 'percentage' : 'number of shares'}`}
                    inputMode="decimal"
                    value={form.values[member.userId] ?? ''}
                    onChange={(e) => onChange({ ...form, values: { ...form.values, [member.userId]: e.target.value } })}
                    placeholder={type === 'custom' ? '0.00' : type === 'percentage' ? '0' : '1'}
                    className="h-10 w-24 rounded-lg border border-slate-300 bg-white px-2.5 text-right shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                  />
                </div>
              )}
              <p className={cn('w-24 text-right text-sm tabular-nums', isSelected && share != null ? 'font-semibold text-slate-900' : 'text-slate-400')} aria-label={`${member.name}'s share`}>
                {isSelected ? (share != null ? formatINR(share) : '—') : 'Not involved'}
              </p>
            </li>
          )
        })}
      </ul>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          {error ? <p role="alert" className="text-sm text-red-600">{error}</p>
            : preview.status === 'invalid' ? <p role="alert" className="text-sm text-red-600">{preview.message}</p>
              : <Summary type={type} summary={preview.summary} total={totalPaise} />}
          {type === 'equal' && preview.status === 'ok' && (
            <p className="text-sm text-slate-500">Rounding paise are shared out so the total is exact.</p>
          )}
        </div>
        {type === 'percentage' && form.participantIds.length > 0 && (
          <Button variant="secondary" size="sm" onClick={() => onChange(fillEqualPercentages(form))}>Split percentages equally</Button>
        )}
      </div>
    </div>
  )
}
