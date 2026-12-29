import { Wallet } from 'lucide-react'
import Avatar from '../common/Avatar'
import { categoryMeta } from '../../utils/categories'
import { cn } from '../../utils/cn'
import { participates, shareOf } from '../../utils/expenseForm'
import { formatDay } from '../../utils/format'
import { formatINR } from '../../utils/money'
import { personName, summarizePeople } from '../../utils/people'

const MAX_FACES = 4

/** A person's avatar (photo or initials). Former members keep a neutral "?"-style initials avatar. */
function Face({ people, userId, meId, size = 'xs', className }) {
  const person = people[userId]
  const name = personName(people, userId, meId)
  return (
    <span title={name} className={cn('inline-flex shrink-0 rounded-full', className)}>
      <Avatar name={person?.name ?? name} src={person?.avatarUrl} size={size} />
    </span>
  )
}

/**
 * One expense on Flat Activity. Creator, payer and sharers are shown separately because they can be
 * different people: who ADDED it (big avatar), who PAID (chip), and who SHARES it (small avatars).
 * The total and, separately, your own share. Display only: every figure comes from the expense as loaded.
 */
export default function ActivityExpenseCard({ expense, people, meId, isNew = false, onClick }) {
  const { icon: Icon, label, tone } = categoryMeta(expense.category)
  const involved = participates(expense, meId)
  // You first, then the others in a stable order.
  const sharers = expense.shares.map((s) => s.userId).sort((a, b) => (a === meId ? -1 : b === meId ? 1 : 0))
  const extra = sharers.length - MAX_FACES
  const creator = personName(people, expense.createdBy, meId)
  const payer = personName(people, expense.paidBy, meId)

  return (
    <button type="button" onClick={onClick} data-testid="activity-card" data-new={isNew || undefined}
      className={cn(
        'relative flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50 active:bg-slate-100 sm:px-5',
        isNew && 'bg-brand-50/60',
      )}>
      {isNew && <span aria-hidden className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-brand-500" />}
      {/* who added it, with the category as a small badge */}
      <span className="relative mt-0.5 shrink-0" data-testid="creator">
        <Face people={people} userId={expense.createdBy} meId={meId} size="md" />
        <span className={cn('absolute -bottom-1 -right-1.5 flex size-5 items-center justify-center rounded-full ring-2 ring-white', tone)} title={label}>
          <Icon className="size-3" aria-hidden />
        </span>
      </span>

      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-3">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-sm font-semibold text-slate-900">{expense.title}</span>
            {isNew && <span className="shrink-0 rounded-full bg-brand-600 px-1.5 py-0.5 text-[10px] font-bold uppercase leading-none tracking-wide text-white" data-testid="new-pill">New</span>}
          </span>
          <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-900">{formatINR(expense.amountPaise)}</span>
        </span>
        {/* who added it | your share, always under the total */}
        <span className="mt-0.5 flex items-baseline justify-between gap-3 text-xs">
          <span className="min-w-0 truncate text-slate-500">
            Added by <span className="font-medium text-slate-700">{creator}</span><span className="sr-only">, {label}</span>
          </span>
          {involved
            ? <span className="shrink-0 font-semibold tabular-nums text-brand-700" data-testid="my-share">Your share {formatINR(shareOf(expense, meId))}</span>
            : <span className="shrink-0 text-slate-500" data-testid="my-share">Not involved</span>}
        </span>

        {/* who paid | the expense date */}
        <span className="mt-2 flex items-center justify-between gap-3">
          <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full bg-slate-100 py-0.5 pl-0.5 pr-2.5 text-xs text-slate-700" data-testid="payer">
            <Face people={people} userId={expense.paidBy} meId={meId} />
            <Wallet className="size-3.5 shrink-0 text-slate-500" aria-hidden />
            <span className="truncate">Paid by <span className="font-semibold">{payer}</span></span>
          </span>
          <span className="shrink-0 text-xs tabular-nums text-slate-500" data-testid="expense-date">{formatDay(expense.expenseDate)}</span>
        </span>

        <span className="mt-1.5 flex min-w-0 items-center gap-2" data-testid="sharers">
          <span className="flex shrink-0 -space-x-1" aria-hidden>
            {sharers.slice(0, MAX_FACES).map((id) => <Face key={id} people={people} userId={id} meId={meId} className="ring-2 ring-white" />)}
            {extra > 0 && <span className="flex size-6 items-center justify-center rounded-full bg-slate-200 text-[10px] font-semibold text-slate-600 ring-2 ring-white">+{extra}</span>}
          </span>
          <span className="min-w-0 truncate text-xs text-slate-500">Shared by {summarizePeople(people, sharers, meId)}</span>
        </span>
      </span>
    </button>
  )
}
