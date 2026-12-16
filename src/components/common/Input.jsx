import { useId } from 'react'
import { cn } from '../../utils/cn'

/** Labelled text input with hint and error text wired up for screen readers. */
export default function Input({ label, error, hint, icon: Icon, endSlot, className, labelClassName, id, ...props }) {
  const autoId = useId()
  const inputId = id ?? autoId
  const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined
  return (
    <div className={className}>
      {label && <label htmlFor={inputId} className={cn('mb-1.5 block text-sm font-medium text-slate-700', labelClassName)}>{label}</label>}
      <div className="relative">
        {Icon && <Icon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />}
        <input
          id={inputId}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={cn(
            'h-11 w-full rounded-xl border bg-white px-3.5 text-slate-900 shadow-sm transition-colors placeholder:text-slate-400 focus:outline-none focus:ring-2 sm:h-10',
            Icon && 'pl-10',
            endSlot && 'pr-11',
            error ? 'border-red-400 focus:ring-red-200' : 'border-slate-300 focus:border-brand-500 focus:ring-brand-100',
          )}
          {...props}
        />
        {endSlot && <div className="absolute inset-y-0 right-1 flex items-center">{endSlot}</div>}
      </div>
      {error ? <p id={`${inputId}-error`} role="alert" className="mt-1.5 text-sm text-red-600">{error}</p>
        : hint ? <p id={`${inputId}-hint`} className="mt-1.5 text-sm text-slate-500">{hint}</p> : null}
    </div>
  )
}
