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
import StatCard from '../../components/dashboard/StatCard'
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
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <StatCard icon={ArrowUpRight} label="You owe" value={formatINR(owe)} tone={owe > 0 ? 'bad' : 'neutral'} />
            <StatCard icon={ArrowDownLeft} label="You are owed" value={formatINR(owed)} tone={owed > 0 ? 'good' : 'neutral'} />
            <StatCard className="col-span-2 sm:col-span-1" icon={Scale} label="Net balance" value={`${net > 0 ? '+' : net < 0 ? '−' : ''}${formatINR(Math.abs(net))}`} tone={net > 0 ? 'good' : net < 0 ? 'bad' : 'neutral'}
              hint={net > 0 ? 'You are owed overall' : net < 0 ? 'You owe overall' : 'All settled'} />
          </div>

          <MyBalancesSummary flatId={activeFlatId} variant="balances" />

          {others.length > 0 && (
            <Card className="overflow-hidden">
              <CardHeader title="Between other flatmates" description="For your information. They pay each other outside the app." />
              <OtherPairs pairs={others} people={people} />
            </Card>
          )}

          <Card className="overflow-hidden">
            <CardHeader title="Confirmed payments" description="Newest first. Each was confirmed by the person who received the money. A mistake can be undone by them (or a flat admin); the record stays." />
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
