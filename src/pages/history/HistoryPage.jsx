import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, ChevronLeft, ChevronRight, CloudOff, HandCoins, Lock, Receipt, Scale } from 'lucide-react'
import Badge from '../../components/common/Badge'
import Button from '../../components/common/Button'
import Card, { CardHeader } from '../../components/common/Card'
import EmptyState from '../../components/common/EmptyState'
import PageHeader from '../../components/common/PageHeader'
import Select from '../../components/common/Select'
import Skeleton from '../../components/common/Skeleton'
import ExpenseCard from '../../components/expenses/ExpenseCard'
import { useAuth } from '../../hooks/useAuth'
import { useExpenseList, useFirstExpenseDate } from '../../hooks/useExpenses'
import { useFlat } from '../../hooks/useFlat'
import { usePeople } from '../../hooks/useFlats'
import { useReport } from '../../hooks/useReport'
import { usePairBalancesAt, useSettlementsInRange } from '../../hooks/useSettlements'
import { friendlyApiError } from '../../utils/apiErrors'
import { cn } from '../../utils/cn'
import { GRACE_DAYS, cycleFor, cyclesBetween, earliestOpenDate, openingDate } from '../../utils/cycle'
import { todayISO } from '../../utils/expenseForm'
import { formatDay } from '../../utils/format'
import { formatINR } from '../../utils/money'
import { personName } from '../../utils/people'
import { addDays } from '../../utils/reportRange'
import { methodLabel } from '../../utils/settlement'

/** Who owed whom at a moment, for the whole flat. Rows involving you are highlighted. */
function PairTable({ query, people, meId, empty, testid }) {
  if (query.isLoading) return <div className="space-y-2 p-4"><Skeleton className="h-5 w-2/3" /><Skeleton className="h-5 w-1/2" /></div>
  if (query.isError) return <p className="p-4 text-sm text-red-600">{friendlyApiError(query.error)}</p>
  if (!query.data?.length) return <p className="p-4 text-sm text-slate-500" data-testid={testid}>{empty}</p>
  return (
    <ul className="divide-y divide-slate-100" data-testid={testid}>
      {query.data.map((p) => {
        const mine = p.from === meId || p.to === meId
        return (
          <li key={`${p.from}-${p.to}`} className={cn('flex items-center justify-between gap-3 px-4 py-2.5 text-sm sm:px-5', mine && 'bg-brand-50/40')}>
            <span className="flex min-w-0 items-center gap-2 text-slate-700">
              <span className={cn('truncate', p.from === meId ? 'font-semibold text-rose-700' : 'font-medium')}>{personName(people, p.from, meId)}</span>
              <ArrowRight className="size-4 shrink-0 text-slate-400" aria-label="owed" />
              <span className={cn('truncate', p.to === meId ? 'font-semibold text-emerald-700' : 'font-medium')}>{personName(people, p.to, meId)}</span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-slate-900">{formatINR(p.amountPaise)}</span>
          </li>
        )
      })}
    </ul>
  )
}

/**
 * Cycle-by-cycle history (8th → 7th): what was owed at the start, what was spent and paid during the cycle,
 * and what was owed at the end (carried into the next cycle). Everything is read from the same ledger, limited by date,
 * and closed cycles are locked in the database, so their figures stay as they were.
 */
export default function HistoryPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { activeFlat, activeFlatId } = useFlat()
  const today = todayISO()
  const current = cycleFor(today)
  const first = useFirstExpenseDate(activeFlatId)
  const createdOn = activeFlat?.createdAt ? activeFlat.createdAt.slice(0, 10) : today
  const earliest = [createdOn, first.data ?? today, today].sort()[0]
  const cycles = cyclesBetween(earliest, today)
  const [key, setKey] = useState(current.key)
  const index = Math.max(0, cycles.findIndex((c) => c.key === key))
  const cycle = cycles[index] ?? current
  const isCurrent = cycle.key === current.key
  const locked = cycle.end < earliestOpenDate(today)

  const people = usePeople(activeFlatId).data ?? {}
  const report = useReport({ flatId: activeFlatId, from: cycle.start, to: cycle.end })
  const opening = usePairBalancesAt(activeFlatId, openingDate(cycle))
  const closing = usePairBalancesAt(activeFlatId, cycle.end)
  const payments = useSettlementsInRange(activeFlatId, cycle.start, cycle.end)
  const expenses = useExpenseList({ flatId: activeFlatId, scope: 'all', userId: user.id, filters: { from: cycle.start, to: cycle.end } })
  const rows = expenses.data?.pages.flat() ?? []
  const r = report.data

  return (
    <>
      <PageHeader title="Monthly history" description="Each cycle runs from the 8th to the 7th. Unpaid amounts carry into the next cycle." />

      <Card className="mb-4 p-3 sm:mb-6 sm:p-4">
        <div className="flex items-end gap-2">
          <Button variant="secondary" className="h-11 px-3 sm:h-10" aria-label="Older cycle" onClick={() => setKey(cycles[index + 1].key)} disabled={index >= cycles.length - 1}>
            <ChevronLeft className="size-5" aria-hidden />
          </Button>
          <Select className="min-w-0 flex-1" label="Cycle" value={cycle.key} onChange={(e) => setKey(e.target.value)}
            options={cycles.map((c) => ({ value: c.key, label: c.label }))} />
          <Button variant="secondary" className="h-11 px-3 sm:h-10" aria-label="Newer cycle" onClick={() => setKey(cycles[index - 1].key)} disabled={index === 0}>
            <ChevronRight className="size-5" aria-hidden />
          </Button>
        </div>
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-600">
          {isCurrent ? <Badge tone="brand">Current cycle · figures so far</Badge>
            : locked ? <Badge><Lock className="mr-1 inline size-3" aria-hidden />Closed · can’t be changed</Badge>
              : <Badge tone="amber">Closed · corrections allowed until {formatDay(addDays(current.start, GRACE_DAYS - 1))}</Badge>}
          <span>{formatDay(cycle.start)} – {formatDay(cycle.end)}</span>
        </p>
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
        <div className="grid grid-cols-2 gap-3 lg:col-span-2">
          <Card className="p-4 sm:p-5">
            <p className="text-sm font-medium text-slate-600">Flat spent</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900 sm:text-2xl" data-testid="history-total">{r ? formatINR(r.totalPaise) : report.isError ? '—' : <Skeleton className="h-7 w-28" />}</p>
            {r && <p className="text-xs text-slate-500">{r.expenseCount} {r.expenseCount === 1 ? 'expense' : 'expenses'}</p>}
          </Card>
          <Card className="p-4 sm:p-5">
            <p className="text-sm font-medium text-slate-600">Your share</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900 sm:text-2xl">{r ? formatINR(r.myShareTotalPaise) : report.isError ? '—' : <Skeleton className="h-7 w-24" />}</p>
            {r && <p className="text-xs text-slate-500">what you consumed</p>}
          </Card>
        </div>

        <Card className="overflow-hidden">
          <CardHeader title="Opening balances" description={`Owed on ${formatDay(openingDate(cycle))}, before this cycle began (carried in).`} />
          <PairTable query={opening} people={people} meId={user.id} empty="Nothing was owed: everyone started this cycle settled." testid="opening" />
        </Card>
        <Card className="overflow-hidden">
          <CardHeader title={isCurrent ? 'Balances so far' : 'Closing balances'}
            description={isCurrent ? 'Owed now. Anything unpaid on the 7th carries into the next cycle.' : `Owed on ${formatDay(cycle.end)}: carried into the next cycle.`} />
          <PairTable query={closing} people={people} meId={user.id} empty={isCurrent ? 'Nobody owes anyone right now.' : 'Everyone was settled: nothing carried forward.'} testid="closing" />
        </Card>

        <Card className="overflow-hidden lg:col-span-2">
          <CardHeader title="Payments confirmed in this cycle" description="Money paid outside the app and confirmed by the person who received it." />
          {payments.isLoading ? <div className="p-4"><Skeleton className="h-5 w-1/2" /></div>
            : payments.isError ? <p className="p-4 text-sm text-red-600">{friendlyApiError(payments.error)}</p>
              : payments.data.length === 0 ? <p className="p-4 text-sm text-slate-500" data-testid="cycle-payments">No payments were confirmed in this cycle.</p>
                : (
                  <ul className="divide-y divide-slate-100" data-testid="cycle-payments">
                    {payments.data.map((s) => (
                      <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm sm:px-5">
                        <span className="min-w-0">
                          <span className="flex items-center gap-2 font-medium text-slate-800">
                            <span className="truncate">{personName(people, s.paidBy, user.id)}</span><ArrowRight className="size-4 shrink-0 text-slate-400" aria-label="paid" />
                            <span className="truncate">{personName(people, s.paidTo, user.id)}</span>
                            {s.reversesId && <Badge tone="red">Undo</Badge>}
                          </span>
                          <span className="block text-xs text-slate-500">{formatDay(s.settledOn)} · {methodLabel(s.method)}</span>
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums text-slate-900">{formatINR(s.amountPaise)}</span>
                      </li>
                    ))}
                  </ul>
                )}
        </Card>

        <Card className="overflow-hidden lg:col-span-2">
          <CardHeader title="Expenses in this cycle" description="Newest first." />
          {expenses.isLoading ? <div className="p-4"><Skeleton className="h-5 w-2/3" /></div>
            : expenses.isError ? <EmptyState icon={CloudOff} title="Couldn’t load expenses" description={friendlyApiError(expenses.error)} action={<Button onClick={() => expenses.refetch()}>Retry</Button>} />
              : rows.length === 0 ? <EmptyState icon={Receipt} title="No expenses in this cycle" description={isCurrent ? 'Expenses you add from the 8th to the 7th appear here.' : 'Nothing was spent in this cycle.'} />
                : (
                  <>
                    <ul className="divide-y divide-slate-100 border-t border-slate-100" data-testid="cycle-expenses">
                      {rows.map((e) => <li key={e.id}><ExpenseCard expense={e} people={people} meId={user.id} onClick={() => navigate('/activity', { state: { open: e.id } })} /></li>)}
                    </ul>
                    {expenses.hasNextPage && (
                      <div className="border-t border-slate-100 p-3 text-center">
                        <Button variant="secondary" onClick={() => expenses.fetchNextPage()} loading={expenses.isFetchingNextPage}>Load more</Button>
                      </div>
                    )}
                  </>
                )}
        </Card>

        <Card className="p-4 text-sm text-slate-600 lg:col-span-2 sm:p-5">
          <p className="flex items-start gap-2"><Scale className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />
            Closing balances = opening balances + this cycle’s shared expenses − payments confirmed in it. Nothing is ever reset to zero:
            an amount stays owed until the person who receives it confirms the payment.</p>
          <p className="mt-2 flex items-start gap-2"><HandCoins className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />
            To confirm money you received, use “Received?” on the Dashboard or the Balances page.</p>
        </Card>
      </div>
    </>
  )
}
