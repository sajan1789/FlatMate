import { useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, CalendarRange, CloudOff, Scale } from 'lucide-react'
import { Link } from 'react-router-dom'
import Alert from '../../components/common/Alert'
import Button from '../../components/common/Button'
import Card, { CardHeader } from '../../components/common/Card'
import EmptyState from '../../components/common/EmptyState'
import PageHeader from '../../components/common/PageHeader'
import { StatsSkeleton } from '../../components/common/Skeleton'
import MyBalancesSummary from '../../components/balances/MyBalancesSummary'
import { OtherPairs } from '../../components/balances/PairList'
import ReverseModal from '../../components/balances/ReverseModal'
import SettlementHistory from '../../components/balances/SettlementHistory'
import { useAuth } from '../../hooks/useAuth'
import { useFlat } from '../../hooks/useFlat'
import { usePeople } from '../../hooks/useFlats'
import { usePairBalances, useReverseSettlement } from '../../hooks/useSettlements'
import { friendlyApiError } from '../../utils/apiErrors'
import { cycleFor } from '../../utils/cycle'
import { todayISO } from '../../utils/expenseForm'
import { formatINR } from '../../utils/money'
import { mineTotals, partitionPairs } from '../../utils/settlement'

/**
 * Who owes whom, in detail. Balances are a running total across all cycles, so anything unpaid carries forward.
 * There is no Settle Up: people pay outside the app and the receiver confirms it ("Received?").
 */
export default function BalancesPage() {
  const { user } = useAuth()
  const { activeFlatId, isAdmin } = useFlat()
  const pairsQuery = usePairBalances(activeFlatId)
  const people = usePeople(activeFlatId).data ?? {}
  const reverse = useReverseSettlement()
  const [reversing, setReversing] = useState(null)
  const [saved, setSaved] = useState(null)
  const cycle = cycleFor(todayISO())

  const { mine, others } = partitionPairs(pairsQuery.data ?? [], user.id)
  const { owe, owed, net } = mineTotals(mine)
  const nameOf = (id) => (id === user.id ? 'You' : people[id]?.name ?? 'Former member')

  const closeReverse = () => { setReversing(null); reverse.reset() }
  const confirmReverse = ({ settlementId, reason, idempotencyKey }) =>
    reverse.mutate({ flatId: activeFlatId, settlementId, reason, idempotencyKey }, {
      onSuccess: () => { setSaved(`The ${formatINR(reversing.amountPaise)} confirmation was undone. It counts as unpaid again.`); closeReverse() },
    })

  return (
    <>
      <PageHeader title="Balances" description="Who owes whom, including anything unpaid from earlier cycles." />
      <p className="-mt-2 mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600 sm:-mt-3 sm:mb-6">
        <CalendarRange className="size-4 text-brand-600" aria-hidden />Current cycle <strong className="font-semibold text-slate-900">{cycle.label}</strong>
        <Link to="/history" className="-my-2 inline-block py-2.5 font-medium text-brand-700 hover:underline">Past cycles</Link>
      </p>
      {saved && <Alert variant="success" className="mb-4">{saved}</Alert>}
      {pairsQuery.isLoading && <StatsSkeleton count={3} />}
      {pairsQuery.isError && (
        <Card><EmptyState icon={CloudOff} title="Couldn’t load balances" description={friendlyApiError(pairsQuery.error)} action={<Button onClick={() => pairsQuery.refetch()}>Retry</Button>} /></Card>
      )}
      {pairsQuery.isSuccess && (
        <div className="grid grid-cols-1 gap-4 sm:gap-6">
          {/* One summary: the per-person detail (and these totals per group) follows right below. */}
          <Card className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-4 sm:p-5" data-testid="balance-summary">
            <div>
              <p className="flex items-center gap-2 text-sm font-medium text-slate-600"><Scale className="size-4 text-brand-600" aria-hidden />Net balance</p>
              <p className={`mt-1 text-2xl font-semibold tabular-nums ${net > 0 ? 'text-emerald-700' : net < 0 ? 'text-red-700' : 'text-slate-900'}`}>
                {`${net > 0 ? '+' : net < 0 ? '−' : ''}${formatINR(Math.abs(net))}`}
              </p>
              <p className="text-xs text-slate-500">{net > 0 ? 'You are owed overall' : net < 0 ? 'You owe overall' : 'All settled'}</p>
            </div>
            <dl className="flex gap-5 text-sm">
              <div><dt className="flex items-center gap-1 text-slate-500"><ArrowUpRight className="size-3.5" aria-hidden />You owe</dt><dd className="font-semibold tabular-nums text-red-700">{formatINR(owe)}</dd></div>
              <div><dt className="flex items-center gap-1 text-slate-500"><ArrowDownLeft className="size-3.5" aria-hidden />You are owed</dt><dd className="font-semibold tabular-nums text-emerald-700">{formatINR(owed)}</dd></div>
            </dl>
          </Card>

          <MyBalancesSummary flatId={activeFlatId} variant="balances" />

          {others.length > 0 && (
            <Card className="overflow-hidden">
              <CardHeader title="Between other flatmates" description="For your information. They pay each other outside the app." />
              <OtherPairs pairs={others} people={people} />
            </Card>
          )}

          <Card className="overflow-hidden">
            <CardHeader title="Confirmed payments" description="Newest first. Only the person who received a payment (or an admin) can undo it." />
            <SettlementHistory flatId={activeFlatId} people={people} meId={user.id} isAdmin={isAdmin} onReverse={setReversing} />
          </Card>
        </div>
      )}

      {reversing && (
        <ReverseModal key={reversing.id} settlement={reversing} nameOf={nameOf} onClose={closeReverse} onConfirm={confirmReverse}
          submitting={reverse.isPending} error={reverse.isError ? friendlyApiError(reverse.error) : null} />
      )}
    </>
  )
}
