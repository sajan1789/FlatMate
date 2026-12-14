import { useId } from 'react'
import { cn } from '../../utils/cn'

/** Native select styled like Input. options: [{ value, label }] */
export default function Select({ label, error, options, className, id, ...props }) {
  const autoId = useId()
  const selectId = id ?? autoId
  return (
    <div className={className}>
      {label && <label htmlFor={selectId} className="mb-1.5 block text-sm font-medium text-slate-700">{label}</label>}
      <select
        id={selectId}
        aria-invalid={Boolean(error)}
        className={cn(
          'h-11 w-full rounded-xl border bg-white px-3 shadow-sm transition-colors focus:outline-none focus:ring-2 sm:h-10',
          error ? 'border-red-400 focus:ring-red-200' : 'border-slate-300 focus:border-brand-500 focus:ring-brand-100',
        )}
        {...props}
      >
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
      {error && <p role="alert" className="mt-1.5 text-sm text-red-600">{error}</p>}
    </div>
  )
}
