import { ArrowRight } from 'lucide-react'
import { formatINR } from '../../utils/money'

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
