import { useId, useState } from 'react'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import Button from '../common/Button'
import Input from '../common/Input'
import Select from '../common/Select'
import { CATEGORIES } from '../../utils/categories'
import { cn } from '../../utils/cn'
import { EMPTY_FILTERS } from './filters'

/**
 * Search + category, payer and date-range filters.
 * Large screens: everything in one row (as before). Phones and tablets: the search box and a "Filters" button;
 * the other filters open on demand, so the list of expenses is visible straight away.
 */
export default function ExpenseFilters({ filters, onChange, members = [], meId }) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const set = (field) => (event) => onChange({ ...filters, [field]: event.target.value })
  const active = Boolean(filters.search || filters.category || filters.paidBy || filters.from || filters.to)
  const count = [filters.category, filters.paidBy, filters.from, filters.to].filter(Boolean).length
  const badRange = Boolean(filters.from && filters.to && filters.from > filters.to)

  return (
    <div className="mb-4 rounded-[var(--radius-card)] border border-slate-200/70 bg-white p-3 shadow-card sm:p-4">
      <div className="grid gap-3 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto] lg:items-end">
        <div className="flex items-end gap-2 lg:contents">
          <Input className="min-w-0 flex-1" labelClassName="max-lg:sr-only" label="Search" type="search" icon={Search} placeholder="Search titles…"
            value={filters.search} onChange={set('search')} maxLength={100} enterKeyHint="search" />
          <Button variant="secondary" className="relative h-11 lg:hidden" icon={SlidersHorizontal} aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((o) => !o)}>
            Filters
            {count > 0 && <span className="ml-0.5 rounded-full bg-brand-600 px-1.5 text-xs font-semibold text-white" aria-label={`${count} active`}>{count}</span>}
          </Button>
        </div>
        <div id={panelId} className={cn('grid grid-cols-2 gap-3 lg:contents', !open && 'max-lg:hidden')}>
          <Select label="Category" value={filters.category} onChange={set('category')}
            options={[{ value: '', label: 'All categories' }, ...CATEGORIES.map((c) => ({ value: c.value, label: c.label }))]} />
          <Select label="Paid by" value={filters.paidBy} onChange={set('paidBy')}
            options={[{ value: '', label: 'Anyone' }, ...members.map((m) => ({ value: m.userId, label: m.userId === meId ? `${m.name} (you)` : m.name }))]} />
          <Input label="From" type="date" value={filters.from} onChange={set('from')} max={filters.to || undefined} />
          <Input label="To" type="date" value={filters.to} onChange={set('to')} min={filters.from || undefined} />
          <Button variant="ghost" icon={X} className="col-span-2 lg:col-span-1" onClick={() => onChange(EMPTY_FILTERS)} disabled={!active}>Clear filters</Button>
        </div>
      </div>
      {badRange && <p role="alert" className="mt-2 text-sm text-red-600">The “From” date must be on or before the “To” date.</p>}
    </div>
  )
}
