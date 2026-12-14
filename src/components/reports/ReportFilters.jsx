import Input from '../common/Input'
import Select from '../common/Select'
import { CATEGORIES } from '../../utils/categories'
import { PRESETS } from '../../utils/reportRange'

/** Period, category and payer filters for the report. */
export default function ReportFilters({ preset, onPreset, custom, onCustom, category, onCategory, paidBy, onPaidBy, members, meId, rangeError }) {
  return (
    <div className="mb-6 rounded-[var(--radius-card)] border border-slate-200/70 bg-white p-4 shadow-card">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Select label="Period" value={preset} onChange={(e) => onPreset(e.target.value)} options={PRESETS.map((p) => ({ value: p.key, label: p.label }))} />
        <Select label="Category" value={category} onChange={(e) => onCategory(e.target.value)}
          options={[{ value: '', label: 'All categories' }, ...CATEGORIES.map((c) => ({ value: c.value, label: c.label }))]} />
        <Select label="Paid by" value={paidBy} onChange={(e) => onPaidBy(e.target.value)}
          options={[{ value: '', label: 'Anyone' }, ...members.map((m) => ({ value: m.userId, label: m.userId === meId ? `${m.name} (you)` : m.name }))]} />
        {preset === 'custom' && <div className="hidden lg:block" />}
        {preset === 'custom' && (
          <>
            <Input label="From" type="date" value={custom.from} onChange={(e) => onCustom({ ...custom, from: e.target.value })} max={custom.to || undefined} />
            <Input label="To" type="date" value={custom.to} onChange={(e) => onCustom({ ...custom, to: e.target.value })} min={custom.from || undefined} />
          </>
        )}
      </div>
      {rangeError && <p role="alert" className="mt-2 text-sm text-red-600">{rangeError}</p>}
    </div>
  )
}
