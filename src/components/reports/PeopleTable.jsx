import { formatINR } from '../../utils/money'
import { personName } from '../../utils/people'

/**
 * Per person: what they paid out vs. what they consumed (their shares) in the period.
 * "Paid − share" is positive when someone covered more than their part.
 */
export default function PeopleTable({ people, directory, meId }) {
  if (people.length === 0) return <p className="py-6 text-center text-sm text-slate-500">No spending in this period.</p>
  const max = Math.max(1, ...people.flatMap((p) => [p.paidPaise, p.sharePaise]))
  return (
    <ul className="space-y-4">
      {people.map((p) => {
        const diff = p.paidPaise - p.sharePaise
        return (
          <li key={p.userId} data-testid="people-row">
            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate font-medium text-slate-800">{personName(directory, p.userId, meId)}</span>
              <span className={`shrink-0 text-xs tabular-nums ${diff > 0 ? 'text-emerald-700' : diff < 0 ? 'text-red-700' : 'text-slate-500'}`}>
                {diff === 0 ? 'Paid exactly their share' : `Paid ${formatINR(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than their share`}
              </span>
            </div>
            {[['Paid', p.paidPaise, 'bg-slate-300'], ['Share', p.sharePaise, 'bg-brand-600']].map(([label, value, color]) => (
              <div key={label} className="mb-1 flex items-center gap-2 text-xs">
                <span className="w-10 shrink-0 text-slate-500">{label}</span>
                <div className="h-2 flex-1 rounded-full bg-slate-100"><div className={`h-2 rounded-full ${color}`} style={{ width: `${Math.max(value > 0 ? 2 : 0, (value / max) * 100)}%` }} /></div>
                <span className="w-24 shrink-0 text-right tabular-nums text-slate-700">{formatINR(value)}</span>
              </div>
            ))}
          </li>
        )
      })}
    </ul>
  )
}
