import { categoryMeta } from '../../utils/categories'
import { formatINR } from '../../utils/money'

/** Spending by category as sorted horizontal bars with direct labels. */
export default function CategoryBars({ categories }) {
  const rows = [...categories].sort((a, b) => b.totalPaise - a.totalPaise)
  const max = rows[0]?.totalPaise || 1
  if (rows.length === 0) return <p className="py-6 text-center text-sm text-slate-500">No categories yet.</p>
  return (
    <ul className="space-y-3">
      {rows.map((row) => {
        const { label, icon: Icon } = categoryMeta(row.category)
        return (
          <li key={row.category}>
            <div className="mb-1 flex items-center justify-between gap-3 text-sm">
              <span className="flex items-center gap-2 font-medium text-slate-700"><Icon className="size-4 text-slate-400" aria-hidden />{label}</span>
              <span className="tabular-nums text-slate-900">{formatINR(row.totalPaise)}</span>
            </div>
            <div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-brand-600" style={{ width: `${Math.max(2, (row.totalPaise / max) * 100)}%` }} /></div>
          </li>
        )
      })}
    </ul>
  )
}
