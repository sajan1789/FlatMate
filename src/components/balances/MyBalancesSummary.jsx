import { ArrowDownLeft, ArrowRight, ArrowUpRight, CheckCircle2, CloudOff } from 'lucide-react'
import { Link } from 'react-router-dom'
import Avatar from '../common/Avatar'
import Button from '../common/Button'
import Card, { CardHeader } from '../common/Card'
import EmptyState from '../common/EmptyState'
import { CardSkeleton } from '../common/Skeleton'
import { useAuth } from '../../hooks/useAuth'
import { usePeople } from '../../hooks/useFlats'
import { usePairBalances } from '../../hooks/useSettlements'
import { friendlyApiError } from '../../utils/apiErrors'
import { formatINR } from '../../utils/money'
import { mineTotals, partitionPairs } from '../../utils/settlement'

function Group({ title, icon: Icon, tone, total, pairs, people, verb }) {
  if (pairs.length === 0) return null
  const colour = tone === 'bad' ? 'text-red-700' : 'text-emerald-700'
  const chip = tone === 'bad' ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'
  return (
    <div data-testid={tone === 'bad' ? 'owe-group' : 'owed-group'}>
      <div className="flex items-center justify-between gap-3 bg-slate-50 px-4 py-2.5 sm:px-5">
        <h3 className={`flex items-center gap-2 text-sm font-semibold ${colour}`}>
          <span className={`flex size-6 items-center justify-center rounded-full ${chip}`}><Icon className="size-3.5" aria-hidden /></span>
          {title}
        </h3>
        <span className={`text-sm font-semibold tabular-nums ${colour}`}>{formatINR(total)}</span>
      </div>
      <ul className="divide-y divide-slate-100">
        {pairs.map((pair) => {
          const name = people[pair.other]?.name ?? 'Former member'
          return (
            <li key={pair.other} className="flex items-center gap-3 px-4 py-3 sm:px-5" data-testid="dash-pair">
              <Avatar name={name} src={people[pair.other]?.avatarUrl} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-900">{name}</p>
                <p className="text-xs text-slate-500">{verb(name)}</p>
              </div>
              <span className={`shrink-0 text-base font-semibold tabular-nums ${colour}`}>{formatINR(pair.amountPaise)}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/**
 * Read-only "My balances" for the Dashboard. It reads the same pair balances as the Balances page
 * (usePairBalances + partitionPairs + mineTotals), so the two can never disagree.
 * There is deliberately no settle action here: settling happens on the Balances page.
 */
export default function MyBalancesSummary({ flatId }) {
  const { user } = useAuth()
  const pairs = usePairBalances(flatId)
  const people = usePeople(flatId).data ?? {}
  const { mine } = partitionPairs(pairs.data ?? [], user.id)
  const { owe, owed } = mineTotals(mine)
  const iOwe = mine.filter((p) => p.iOwe)
  const theyOwe = mine.filter((p) => !p.iOwe)

  return (
    <Card className="overflow-hidden" aria-labelledby="my-balances-title">
      <CardHeader title={<span id="my-balances-title">My balances</span>} description="Who you need to pay, and who needs to pay you."
        action={<Link to="/balances" className="inline-flex h-9 shrink-0 items-center gap-1 text-sm font-medium text-brand-700 hover:underline">Details <ArrowRight className="size-4" aria-hidden /></Link>} />
      {pairs.isLoading && <div role="status" aria-label="Loading balances"><CardSkeleton rows={2} /></div>}
      {pairs.isError && (
        <EmptyState icon={CloudOff} title="Couldn’t load balances" description={friendlyApiError(pairs.error)} action={<Button onClick={() => pairs.refetch()}>Retry</Button>} />
      )}
      {pairs.isSuccess && mine.length === 0 && (
        <EmptyState icon={CheckCircle2} title="You’re all settled" description="Nobody owes you and you owe nobody." />
      )}
      {pairs.isSuccess && mine.length > 0 && (
        <div className="divide-y divide-slate-100">
          <Group title="You owe" icon={ArrowUpRight} tone="bad" total={owe} pairs={iOwe} people={people} verb={(n) => `You need to pay ${n}`} />
          <Group title="You are owed" icon={ArrowDownLeft} tone="good" total={owed} pairs={theyOwe} people={people} verb={(n) => `${n} needs to pay you`} />
        </div>
      )}
    </Card>
  )
}
