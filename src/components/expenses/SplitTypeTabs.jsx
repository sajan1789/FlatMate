import { cn } from '../../utils/cn'

const OPTIONS = [
  { value: 'equal', label: 'Equally' },
  { value: 'custom', label: 'Amounts' },
  { value: 'percentage', label: 'Percent' },
  { value: 'shares', label: 'Shares' },
]

/** Segmented control for the split method. */
export default function SplitTypeTabs({ value, onChange }) {
  return (
    <div role="radiogroup" aria-label="Split method" className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1">
      {OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            'h-9 rounded-lg text-sm font-medium transition-colors',
            value === option.value ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600 hover:text-slate-900',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
