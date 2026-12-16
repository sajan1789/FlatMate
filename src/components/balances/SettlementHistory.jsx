import { ArrowRight, CloudOff, HandCoins, Undo2 } from 'lucide-react'
import Badge from '../common/Badge'
import Button from '../common/Button'
import EmptyState from '../common/EmptyState'
import Spinner from '../common/Spinner'
import { useSettlementList } from '../../hooks/useSettlements'
import { friendlyApiError } from '../../utils/apiErrors'
import { formatDay } from '../../utils/format'
import { formatINR } from '../../utils/money'
import { personName } from '../../utils/people'
import { canReverse, methodLabel, reversedIds } from '../../utils/settlement'

/** Read-only history of payments between flatmates (payments are immutable). */
export default function SettlementHistory({ flatId, people, meId, isAdmin, onReverse }) {
  const query = useSettlementList(flatId)
  const rows = query.data?.pages.flat() ?? []
  const reversed = reversedIds(rows)
  if (query.isLoading) return <Spinner label="Loading payments" />
  if (query.isError) return <EmptyState icon={CloudOff} title="Couldn’t load payments" description={friendlyApiError(query.error)} action={<Button onClick={() => query.refetch()}>Retry</Button>} />
  if (rows.length === 0) return <EmptyState icon={HandCoins} title="No payments confirmed yet" description="When a flatmate pays you outside the app, tap “Received?” next to their name to confirm it." />
  return (
    <>
      <ul className="divide-y divide-slate-100">
        {rows.map((s) => {
          const isReversal = Boolean(s.reversesId)
          const wasReversed = reversed.has(s.id)
          return (
            <li key={s.id} className="flex items-start justify-between gap-3 px-4 py-3.5 sm:px-5" data-testid="settlement-row">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-slate-900">
                  <span className={wasReversed ? 'text-slate-500 line-through' : undefined}>{personName(people, s.paidBy, meId)}</span>
                  <ArrowRight className="size-4 text-slate-400" aria-label="paid" />
                  <span className={wasReversed ? 'text-slate-500 line-through' : undefined}>{personName(people, s.paidTo, meId)}</span>
                  {isReversal && <Badge tone="red">Undo</Badge>}
                  {wasReversed && <Badge tone="slate">Undone</Badge>}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {formatDay(s.settledOn)} · {methodLabel(s.method)}
                  {isReversal ? ' · undoes an earlier confirmation' : s.createdBy === s.paidTo ? ` · confirmed by ${personName(people, s.createdBy, meId)}` : ` · recorded by ${personName(people, s.createdBy, meId)}`}
                  {isReversal && s.createdBy && ` · by ${personName(people, s.createdBy, meId)}`}
                </p>
                {s.notes && <p className="mt-0.5 truncate text-xs text-slate-500">“{s.notes}”</p>}
                {canReverse(s, { meId, isAdmin, people, reversed }) && (
                  <button type="button" onClick={() => onReverse(s)} className="-ml-2 mt-1 inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-600 hover:bg-red-50 hover:text-red-700 sm:min-h-8">
                    <Undo2 className="size-3.5" aria-hidden />Undo
                  </button>
                )}
              </div>
              <Badge tone={isReversal ? 'red' : 'green'} className={`shrink-0 tabular-nums ${wasReversed ? 'line-through opacity-60' : ''}`}>{formatINR(s.amountPaise)}</Badge>
            </li>
          )
        })}
      </ul>
      {query.hasNextPage && (
        <div className="border-t border-slate-100 p-3 text-center">
          <Button variant="secondary" onClick={() => query.fetchNextPage()} loading={query.isFetchingNextPage}>Load more</Button>
        </div>
      )}
    </>
  )
}
