import Badge from '../common/Badge'
import { categoryMeta } from '../../utils/categories'
import { formatDay } from '../../utils/format'
import { formatINR } from '../../utils/money'
import { participates, shareOf } from '../../utils/expenseForm'
import { personName, summarizePeople } from '../../utils/people'

/**
 * One expense row. Shows the TOTAL and, separately, the viewer's own SHARE, so
 * "what the flat spent" is never confused with "what I owe for it".
 */
export default function ExpenseCard({ expense, people, meId, showAddedBy = false, onClick }) {
  const { icon: Icon, label } = categoryMeta(expense.category)
  const involved = participates(expense, meId)
  const addedByOther = showAddedBy && expense.createdBy !== expense.paidBy

  return (
    <button type="button" onClick={onClick} className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 active:bg-slate-100 sm:px-5 sm:py-3.5">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600" title={label}>
        <Icon className="size-5" aria-hidden />
      </span>
      {/* Two aligned rows: what + total, then who/when + your share. Text truncates instead of wrapping on phones. */}
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-3">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate text-sm font-semibold text-slate-900">{expense.title}</span>
            <span className="hidden shrink-0 sm:inline-flex"><Badge>{label}</Badge></span>
            <span className="sr-only sm:hidden">, {label}</span>
          </span>
          <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-900">{formatINR(expense.amountPaise)}</span>
        </span>
        <span className="mt-0.5 flex items-baseline justify-between gap-3 text-xs">
          <span className="truncate text-slate-500">
            {formatDay(expense.expenseDate)} · Paid by {personName(people, expense.paidBy, meId)}
            {addedByOther && ` · added by ${personName(people, expense.createdBy, meId)}`}
          </span>
          {involved
            ? <span className="shrink-0 font-medium tabular-nums text-brand-700">Your share {formatINR(shareOf(expense, meId))}</span>
            : <span className="shrink-0 text-slate-500">Not involved</span>}
        </span>
        <span className="mt-0.5 block truncate text-xs text-slate-500">
          Shared by {summarizePeople(people, expense.shares.map((s) => s.userId), meId)}
        </span>
      </span>
    </button>
  )
}
