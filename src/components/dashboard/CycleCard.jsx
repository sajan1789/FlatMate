import { ArrowRight, CalendarRange } from 'lucide-react'
import { Link } from 'react-router-dom'
import Card from '../common/Card'
import Skeleton from '../common/Skeleton'
import { addDays } from '../../utils/reportRange'
import { cycleProgress } from '../../utils/cycle'
import { formatDay } from '../../utils/format'
import { formatINR } from '../../utils/money'

/** The current monthly cycle (8th → 7th): dates, how far through it we are, and what was spent in it. */
export default function CycleCard({ cycle, today, report }) {
  const { day, daysLeft } = cycleProgress(cycle, today)
  const r = report.data
  return (
    <Card className="flex h-full flex-col p-4 sm:p-5" data-testid="cycle-card">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-medium text-slate-600">
            <span className="flex size-7 items-center justify-center rounded-lg bg-brand-50 text-brand-600"><CalendarRange className="size-4" aria-hidden /></span>
            This cycle
          </p>
          <h2 className="mt-2 text-lg font-semibold tracking-tight text-slate-900" data-testid="cycle-label">{cycle.label}</h2>
          <p className="text-xs text-slate-500">
            Day {day} of {cycle.days} · {daysLeft === 0 ? 'last day' : `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`} · next cycle starts {formatDay(addDays(cycle.end, 1))}
          </p>
        </div>
        <Link to="/history" className="-mr-2 -mt-1 inline-flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-medium text-brand-700 hover:bg-brand-50">
          History <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>

      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label="Days through this cycle"
        aria-valuemin={1} aria-valuemax={cycle.days} aria-valuenow={day} aria-valuetext={`Day ${day} of ${cycle.days}`}>
        <div className="h-full rounded-full bg-brand-500" style={{ width: `${(day / cycle.days) * 100}%` }} />
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-slate-50 p-3">
          <dt className="text-xs font-medium text-slate-500">Flat spent</dt>
          <dd className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900 sm:text-xl" data-testid="cycle-total">
            {r ? formatINR(r.totalPaise) : report.isError ? '—' : <Skeleton className="mt-1 h-6 w-24" />}
          </dd>
          {r && <dd className="text-xs text-slate-500">{r.expenseCount} {r.expenseCount === 1 ? 'expense' : 'expenses'}</dd>}
        </div>
        <div className="rounded-xl bg-slate-50 p-3">
          <dt className="text-xs font-medium text-slate-500">Your share</dt>
          <dd className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900 sm:text-xl" data-testid="cycle-share">
            {r ? formatINR(r.myShareTotalPaise) : report.isError ? '—' : <Skeleton className="mt-1 h-6 w-20" />}
          </dd>
          {r && <dd className="text-xs text-slate-500">what you consumed</dd>}
        </div>
      </dl>
      {report.isError && <p className="mt-2 text-xs text-red-600">Couldn’t load this cycle’s totals.</p>}
    </Card>
  )
}
