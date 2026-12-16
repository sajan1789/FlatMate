import { categoryMeta } from '../../utils/categories'
import { formatINR } from '../../utils/money'

/** Spending by category as sorted horizontal bars with direct labels and each category's share of the total. */
export default function CategoryBars({ categories, limit }) {
  const sorted = [...categories].sort((a, b) => b.totalPaise - a.totalPaise)
  const rows = limit ? sorted.slice(0, limit) : sorted
  const max = rows[0]?.totalPaise || 1
  const total = sorted.reduce((sum, row) => sum + row.totalPaise, 0) || 1
  if (rows.length === 0) return <p className="py-6 text-center text-sm text-slate-500">No spending yet. Categories appear once expenses are added.</p>
  return (
    <ul className="space-y-3.5">
      {rows.map((row) => {
        const { label, icon: Icon } = categoryMeta(row.category)
        return (
          <li key={row.category} className="flex items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><Icon className="size-4" aria-hidden /></span>
            <div className="min-w-0 flex-1">
              <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
                <span className="truncate font-medium text-slate-700">{label}</span>
                <span className="shrink-0 tabular-nums text-slate-900">
                  <span className="mr-1.5 text-xs text-slate-500">{Math.round((row.totalPaise / total) * 100)}%</span>{formatINR(row.totalPaise)}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-brand-600" style={{ width: `${Math.max(3, (row.totalPaise / max) * 100)}%` }} />
              </div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
