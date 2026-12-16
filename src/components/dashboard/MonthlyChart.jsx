import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { BarChart3, Table2 } from 'lucide-react'
import { compactINR, formatBucket } from '../../utils/format'
import { formatINR } from '../../utils/money'

const FLAT = '#cbd5e1' // slate-300: context
const MINE = '#2563eb' // brand blue: the viewer's own share

function Legend() {
  return (
    <ul className="flex flex-wrap gap-4 text-xs text-slate-600">
      <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: FLAT }} />Flat total</li>
      <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: MINE }} />Your share</li>
    </ul>
  )
}

function ChartTooltip({ active, payload, label, granularity }) {
  if (!active || !payload?.length) return null
  const row = payload[0].payload
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-card">
      <p className="mb-1 font-semibold text-slate-900">{formatBucket(label, granularity, { long: true })}</p>
      <p className="text-slate-600">Flat total: <span className="font-medium tabular-nums text-slate-900">{formatINR(row.totalPaise)}</span></p>
      <p className="text-slate-600">Your share: <span className="font-medium tabular-nums text-brand-700">{formatINR(row.myShareTotalPaise)}</span></p>
    </div>
  )
}

/** Spending per bucket (month or day): flat total vs the viewer's share, with a table alternative. */
export default function MonthlyChart({ months, granularity = 'month', unit = 'months' }) {
  const [view, setView] = useState('chart')
  const empty = months.every((m) => m.totalPaise === 0)

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <Legend />
        <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs" role="group" aria-label="View">
          {[['chart', BarChart3, 'Chart'], ['table', Table2, 'Table']].map(([key, Icon, text]) => (
            <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)}
              className={`flex min-h-9 items-center gap-1 rounded-md px-3 py-1 font-medium sm:min-h-0 sm:px-2.5 ${view === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-700'}`}>
              <Icon className="size-3.5" aria-hidden />{text}
            </button>
          ))}
        </div>
      </div>

      {empty ? (
        <p className="py-10 text-center text-sm text-slate-500">{unit === 'months' ? `No spending recorded in the last ${months.length} months.` : 'No spending recorded in this period.'}</p>
      ) : view === 'chart' ? (
        <div className="h-64" role="img" aria-label="Monthly flat spending compared with your share">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={months} barGap={2} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#e2e8f0" strokeDasharray="3 3" />
              <XAxis dataKey="month" tickFormatter={(m) => formatBucket(m, granularity)} minTickGap={16} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
              <YAxis tickFormatter={compactINR} tickLine={false} axisLine={false} width={56} tick={{ fontSize: 12, fill: '#64748b' }} />
              <Tooltip content={<ChartTooltip granularity={granularity} />} cursor={{ fill: '#f1f5f9' }} />
              <Bar dataKey="totalPaise" name="Flat total" fill={FLAT} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
              <Bar dataKey="myShareTotalPaise" name="Your share" fill={MINE} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-slate-500"><th className="py-1.5 font-medium">{granularity === 'day' ? 'Day' : 'Month'}</th><th className="py-1.5 text-right font-medium">Flat total</th><th className="py-1.5 text-right font-medium">Your share</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {months.map((m) => (
              <tr key={m.month}><td className="py-1.5">{formatBucket(m.month, granularity, { long: true })}</td><td className="py-1.5 text-right tabular-nums">{formatINR(m.totalPaise)}</td><td className="py-1.5 text-right tabular-nums">{formatINR(m.myShareTotalPaise)}</td></tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
