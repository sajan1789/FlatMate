import { useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, CheckCircle2, CloudOff, Scale } from 'lucide-react'
import Alert from '../../components/common/Alert'
import Button from '../../components/common/Button'
import Card, { CardHeader } from '../../components/common/Card'
import EmptyState from '../../components/common/EmptyState'
import PageHeader from '../../components/common/PageHeader'
import Spinner from '../../components/common/Spinner'
import ReverseModal from '../../components/balances/ReverseModal'
import SettleModal from '../../components/balances/SettleModal'
import { MyPairs, OtherPairs } from '../../components/balances/PairList'
import SettlementHistory from '../../components/balances/SettlementHistory'
import StatCard from '../../components/dashboard/StatCard'
import { useAuth } from '../../hooks/useAuth'
import { useFlat } from '../../hooks/useFlat'
import { usePeople } from '../../hooks/useFlats'
import { usePairBalances, useRecordSettlement, useReverseSettlement } from '../../hooks/useSettlements'
import { friendlyApiError } from '../../utils/apiErrors'
import { formatINR } from '../../utils/money'
import { partitionPairs } from '../../utils/settlement'

export default function BalancesPage() {
  const { user } = useAuth()
  const { activeFlatId, isAdmin } = useFlat()
  const pairsQuery = usePairBalances(activeFlatId)
  const people = usePeople(activeFlatId).data ?? {}
  const record = useRecordSettlement()
  const reverse = useReverseSettlement()
  const [settling, setSettling] = useState(null)
  const [reversing, setReversing] = useState(null)
  const [saved, setSaved] = useState(null)

  const { mine, others } = partitionPairs(pairsQuery.data ?? [], user.id)
  const owe = mine.filter((p) => p.iOwe).reduce((sum, p) => sum + p.amountPaise, 0)
  const owed = mine.filter((p) => !p.iOwe).reduce((sum, p) => sum + p.amountPaise, 0)
  const net = owed - owe
  const nameOf = (id) => (id === user.id ? 'You' : people[id]?.name ?? 'Former member')

  const close = () => { setSettling(null); record.reset() }
  const closeReverse = () => { setReversing(null); reverse.reset() }
  const confirmReverse = ({ settlementId, reason, idempotencyKey }) =>
    reverse.mutate({ flatId: activeFlatId, settlementId, reason, idempotencyKey }, {
      onSuccess: () => { setSaved(`Payment of ${formatINR(reversing.amountPaise)} reversed. It counts as unpaid again.`); closeReverse() },
    })
  const submit = ({ args, idempotencyKey }) =>
    record.mutate({ flatId: activeFlatId, args, idempotencyKey }, {
      onSuccess: () => {
        setSaved(`Payment of ${formatINR(args.p_amount_paise)} ${settling.iOwe ? `to ${nameOf(settling.to)}` : `from ${nameOf(settling.from)}`} recorded.`)
        close()
      },
    })

  return (
    <>
      <PageHeader title="Balances" description="Who owes whom in your flat, netted between each pair of people." />
      {saved && <Alert variant="success" className="mb-4">{saved}</Alert>}
      {pairsQuery.isLoading && <Spinner label="Loading balances" />}
      {pairsQuery.isError && (
        <Card><EmptyState icon={CloudOff} title="Couldn’t load balances" description={friendlyApiError(pairsQuery.error)} action={<Button onClick={() => pairsQuery.refetch()}>Retry</Button>} /></Card>
      )}
      {pairsQuery.isSuccess && (
        <div className="grid grid-cols-1 gap-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <StatCard icon={ArrowUpRight} label="You owe" value={formatINR(owe)} tone={owe > 0 ? 'bad' : 'neutral'} />
            <StatCard icon={ArrowDownLeft} label="You are owed" value={formatINR(owed)} tone={owed > 0 ? 'good' : 'neutral'} />
            <StatCard icon={Scale} label="Net balance" value={`${net > 0 ? '+' : net < 0 ? '−' : ''}${formatINR(Math.abs(net))}`} tone={net > 0 ? 'good' : net < 0 ? 'bad' : 'neutral'}
              hint={net > 0 ? 'You are owed overall' : net < 0 ? 'You owe overall' : 'All settled'} />
          </div>

          <Card className="overflow-hidden">
            <CardHeader title="Your balances" description="Settle up in full or part. Each payment is recorded permanently." />
            {mine.length === 0
              ? <EmptyState icon={CheckCircle2} title="You’re all settled" description="Nobody owes you and you owe nobody." />
              : <MyPairs pairs={mine} people={people} onSettle={setSettling} />}
          </Card>

          {others.length > 0 && (
            <Card className="overflow-hidden">
              <CardHeader title="Between other flatmates" description="For your information; only they can settle these." />
              <OtherPairs pairs={others} people={people} />
            </Card>
          )}

          <Card className="overflow-hidden">
            <CardHeader title="Payment history" description="Newest first. Payments can’t be edited or deleted, only reversed." />
            <SettlementHistory flatId={activeFlatId} people={people} meId={user.id} isAdmin={isAdmin} onReverse={setReversing} />
          </Card>
        </div>
      )}

      {reversing && (
        <ReverseModal key={reversing.id} settlement={reversing} nameOf={nameOf} onClose={closeReverse} onConfirm={confirmReverse}
          submitting={reverse.isPending} error={reverse.isError ? friendlyApiError(reverse.error) : null} />
      )}
      {settling && (
        <SettleModal key={`${settling.from}-${settling.to}`} pair={settling} nameOf={nameOf} payee={people[settling.to]}
          onClose={close} onSubmit={submit} submitting={record.isPending}
          serverError={record.isError ? friendlyApiError(record.error) : null} />
      )}
    </>
  )
}
