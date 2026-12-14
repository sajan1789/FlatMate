import { ArrowRight } from 'lucide-react'
import Avatar from '../common/Avatar'
import Button from '../common/Button'
import { formatINR } from '../../utils/money'

/** Your own debts, each with a Settle up action. */
export function MyPairs({ pairs, people, onSettle }) {
  return (
    <ul className="divide-y divide-slate-100">
      {pairs.map((pair) => {
        const person = people[pair.other]
        const name = person?.name ?? 'Former member'
        return (
          <li key={pair.other} className="flex items-center gap-3 px-4 py-3.5 sm:px-5" data-testid="my-pair">
            <Avatar name={name} src={person?.avatarUrl} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-900">{name}</p>
              <p className={`text-sm tabular-nums ${pair.iOwe ? 'text-red-700' : 'text-emerald-700'}`}>
                {pair.iOwe ? `You owe ${name} ` : `${name} owes you `}
                <span className="font-semibold">{formatINR(pair.amountPaise)}</span>
              </p>
            </div>
            <Button size="sm" variant={pair.iOwe ? 'primary' : 'secondary'} onClick={() => onSettle(pair)} disabled={person?.status !== 'active'}>
              {pair.iOwe ? 'Settle up' : 'Record payment'}
            </Button>
          </li>
        )
      })}
    </ul>
  )
}

/** Debts between other flatmates (read-only). */
export function OtherPairs({ pairs, people }) {
  return (
    <ul className="divide-y divide-slate-100">
      {pairs.map((pair) => (
        <li key={`${pair.from}-${pair.to}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm sm:px-5">
          <span className="flex min-w-0 items-center gap-2 text-slate-700">
            <span className="truncate font-medium">{people[pair.from]?.name ?? 'Former member'}</span>
            <ArrowRight className="size-4 shrink-0 text-slate-400" aria-label="owes" />
            <span className="truncate font-medium">{people[pair.to]?.name ?? 'Former member'}</span>
          </span>
          <span className="shrink-0 font-semibold tabular-nums text-slate-900">{formatINR(pair.amountPaise)}</span>
        </li>
      ))}
    </ul>
  )
}
