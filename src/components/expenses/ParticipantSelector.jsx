import { Check } from 'lucide-react'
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
        {formatINR(summary.enteredPaise)} of {formatINR(total)} ·{' '}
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

/** Equal split: everyone's share is the same (give or take a paisa of rounding), so one line says it. Display only. */
function EqualSummary({ preview, count }) {
  if (count === 0) return null
  if (preview.status !== 'ok') return <p className="text-sm text-slate-600">Split equally between <strong className="font-semibold text-slate-900">{count}</strong> {count === 1 ? 'person' : 'people'}</p>
  const values = Object.values(preview.shares)
  const min = Math.min(...values)
  const max = Math.max(...values)
  return (
    <p className="text-sm text-slate-600" data-testid="equal-summary">
      <strong className="font-semibold tabular-nums text-slate-900">{min === max ? formatINR(min) : `${formatINR(min)}–${formatINR(max)}`}</strong> each
      {' '}<span className="text-slate-500">· {values.length} {values.length === 1 ? 'person' : 'people'}</span>
      {min !== max && <span className="text-slate-500 max-sm:hidden"> · rounding paise shared out so the total is exact</span>}
    </p>
  )
}

/**
 * "Split between": who shares this expense and, for Amounts/Percent/Shares, each person's input.
 * People who are not ticked owe nothing. Equal split uses one-tap chips; the other methods need a row per person.
 */
export default function ParticipantSelector({ members, meId, form, onChange, preview, totalPaise, error }) {
  const memberIds = members.map((m) => m.userId)
  const selected = new Set(form.participantIds)
  const type = form.splitType
  const needsValue = type !== 'equal'
  const allSelected = selected.size === members.length
  const nameOf = (member) => (member.userId === meId ? `${member.name} (you)` : member.name)
  // Chips show first names to stay compact; the full name is used whenever two people share a first name.
  const first = (name) => String(name ?? '').trim().split(/\s+/)[0] || name
  const firstCounts = members.reduce((acc, m) => ({ ...acc, [first(m.name)]: (acc[first(m.name)] ?? 0) + 1 }), {})
  const chipName = (member) => {
    const short = firstCounts[first(member.name)] > 1 ? member.name : first(member.name)
    return member.userId === meId ? `${short} (you)` : short
  }

  return (
    <div>
      {!needsValue ? (
        <fieldset>
          <legend className="sr-only">People who share this expense</legend>
          <div className={cn('flex flex-wrap gap-2 rounded-xl', error && 'ring-2 ring-red-300 ring-offset-2')}>
            {members.map((member) => {
              const isSelected = selected.has(member.userId)
              const share = isSelected && preview.status === 'ok' ? preview.shares?.[member.userId] : undefined
              return (
                <label key={member.userId} className="relative min-w-0 max-w-full cursor-pointer">
                  <input type="checkbox" checked={isSelected} onChange={() => onChange(toggleParticipant(form, member.userId, memberIds))} className="peer sr-only" />
                  <span className={cn(
                    'flex h-12 min-w-0 items-center gap-2 rounded-2xl border py-1 pl-1.5 pr-3 transition-all',
                    'peer-focus-visible:ring-2 peer-focus-visible:ring-brand-500 peer-focus-visible:ring-offset-1',
                    isSelected ? 'border-brand-500 bg-brand-50 shadow-sm' : 'border-dashed border-slate-300 bg-white active:bg-slate-50',
                  )}>
                    <span className="relative shrink-0">
                      <Avatar name={member.name} src={member.avatarUrl} size="sm" className={cn('transition-opacity', !isSelected && 'opacity-40 grayscale')} />
                      <span className={cn(
                        'absolute -bottom-1 -right-1.5 flex size-4 items-center justify-center rounded-full ring-2 ring-white transition-colors',
                        isSelected ? 'bg-brand-600 text-white' : 'bg-slate-200 text-transparent',
                      )}><Check className="size-2.5" strokeWidth={3.5} aria-hidden /></span>
                    </span>
                    <span className="flex min-w-0 flex-col leading-tight">
                      <span className={cn('truncate text-sm font-medium', isSelected ? 'text-slate-900' : 'text-slate-500')} title={nameOf(member)}>{chipName(member)}</span>
                      <span className="sr-only">{member.userId === meId ? '' : `, ${member.name}`}</span>
                      <span className={cn('text-xs tabular-nums', isSelected ? 'font-semibold text-brand-700' : 'text-slate-400')} aria-hidden>
                        {isSelected ? (share != null ? formatINR(share) : 'Included') : 'Not in'}
                      </span>
                    </span>
                  </span>
                </label>
              )
            })}
          </div>
        </fieldset>
      ) : (
        <ul className={cn('divide-y divide-slate-100 rounded-xl border bg-white', error ? 'border-red-300' : 'border-slate-200')}>
          {members.map((member) => {
            const isSelected = selected.has(member.userId)
            const share = preview.shares?.[member.userId]
            return (
              <li key={member.userId} className={cn('flex min-h-12 items-center gap-2 px-3 py-1 sm:gap-3', !isSelected && 'bg-slate-50/60')}>
                <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                  <input type="checkbox" checked={isSelected} onChange={() => onChange(toggleParticipant(form, member.userId, memberIds))}
                    className="size-5 shrink-0 rounded border-slate-300 accent-brand-600" />
                  <Avatar name={member.name} src={member.avatarUrl} size="sm" className="hidden min-[380px]:inline-flex" />
                  <span className={cn('truncate text-sm font-medium', isSelected ? 'text-slate-900' : 'text-slate-500')}>{nameOf(member)}</span>
                </label>
                {isSelected && (
                  <div className="flex shrink-0 items-center gap-1">
                    <span className="text-sm text-slate-500" aria-hidden>{UNIT[type]}</span>
                    <input
                      aria-label={`${member.name}: ${type === 'custom' ? 'amount in rupees' : type === 'percentage' ? 'percentage' : 'number of shares'}`}
                      inputMode="decimal" enterKeyHint="done" autoComplete="off"
                      value={form.values[member.userId] ?? ''}
                      onChange={(e) => onChange({ ...form, values: { ...form.values, [member.userId]: e.target.value } })}
                      placeholder={type === 'custom' ? '0.00' : type === 'percentage' ? '0' : '1'}
                      className="h-10 w-20 rounded-lg border border-slate-300 bg-white px-2 text-right shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100 sm:w-24"
                    />
                  </div>
                )}
                <p className={cn('w-[4.75rem] shrink-0 text-right text-sm tabular-nums sm:w-24', isSelected && share != null ? 'font-semibold text-slate-900' : 'text-slate-500')} aria-label={`${member.name}'s share`}>
                  {isSelected ? (share != null ? formatINR(share) : '—') : 'Not in'}
                </p>
              </li>
            )
          })}
        </ul>
      )}

      <div className="mt-1.5 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="sr-only" aria-live="polite">{selected.size} of {members.length} people selected</p>
          {error ? <p role="alert" className="text-sm text-red-600">{error}</p>
            : preview.status === 'invalid' ? <p role="alert" className="text-sm text-red-600">{preview.message}</p>
              : needsValue ? <Summary type={type} summary={preview.summary} total={totalPaise} /> : <EqualSummary preview={preview} count={selected.size} />}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {type === 'percentage' && form.participantIds.length > 0 && (
            <Button variant="secondary" size="sm" onClick={() => onChange(fillEqualPercentages(form))}>Even %</Button>
          )}
          <Button variant="ghost" size="sm" className="-mr-2" onClick={() => onChange(allSelected ? deselectAll(form) : selectAll(form, memberIds))}>
            {allSelected ? 'Clear all' : 'Select all'}
          </Button>
        </div>
      </div>
    </div>
  )
}
