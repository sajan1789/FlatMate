import Card from '../common/Card'

const TONES = { neutral: 'text-slate-900', good: 'text-emerald-700', bad: 'text-red-700' }

/** One headline number with a label and a plain-language hint. */
export default function StatCard({ icon: Icon, label, value, hint, tone = 'neutral', className = '' }) {
  return (
    <Card className={`p-4 sm:p-5 ${className}`}>
      <div className="flex items-center gap-2 text-sm font-medium text-slate-500">
        {Icon && <Icon className="size-4" aria-hidden />}
        <span>{label}</span>
      </div>
      <p className={`mt-2 text-2xl font-semibold tabular-nums ${TONES[tone]}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </Card>
  )
}
