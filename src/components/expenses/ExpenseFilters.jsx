import { Search, X } from 'lucide-react'
import Button from '../common/Button'
import Input from '../common/Input'
import Select from '../common/Select'
import { CATEGORIES } from '../../utils/categories'
import { EMPTY_FILTERS } from './filters'


/** Category + date-range filters in one row. */
export default function ExpenseFilters({ filters, onChange, members = [], meId }) {
  const set = (field) => (event) => onChange({ ...filters, [field]: event.target.value })
  const active = Boolean(filters.search || filters.category || filters.paidBy || filters.from || filters.to)
  const badRange = Boolean(filters.from && filters.to && filters.from > filters.to)

  return (
    <div className="mb-4 rounded-[var(--radius-card)] border border-slate-200/70 bg-white p-4 shadow-card">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto] lg:items-end">
        <Input label="Search" type="search" icon={Search} placeholder="Title contains…" value={filters.search} onChange={set('search')} maxLength={100} />
        <Select label="Category" value={filters.category} onChange={set('category')}
          options={[{ value: '', label: 'All categories' }, ...CATEGORIES.map((c) => ({ value: c.value, label: c.label }))]} />
        <Select label="Paid by" value={filters.paidBy} onChange={set('paidBy')}
          options={[{ value: '', label: 'Anyone' }, ...members.map((m) => ({ value: m.userId, label: m.userId === meId ? `${m.name} (you)` : m.name }))]} />
        <Input label="From" type="date" value={filters.from} onChange={set('from')} max={filters.to || undefined} />
        <Input label="To" type="date" value={filters.to} onChange={set('to')} min={filters.from || undefined} />
        <Button variant="ghost" icon={X} onClick={() => onChange(EMPTY_FILTERS)} disabled={!active}>Clear</Button>
      </div>
      {badRange && <p role="alert" className="mt-2 text-sm text-red-600">The “From” date must be on or before the “To” date.</p>}
    </div>
  )
}
