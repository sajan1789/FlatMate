import { cn } from '../../utils/cn'

const TONES = {
  brand: 'from-brand-50 to-brand-100 text-brand-600 ring-brand-50/70',
  good: 'from-emerald-50 to-emerald-100 text-emerald-600 ring-emerald-50/70',
}

export default function EmptyState({ icon: Icon, title, description, action, className, tone = 'brand' }) {
  return (
    <div className={cn('flex flex-col items-center px-6 py-10 text-center sm:py-12', className)}>
      {Icon && (
        <div className={cn('mb-4 flex size-14 items-center justify-center rounded-2xl bg-gradient-to-br ring-8', TONES[tone])}>
          <Icon className="size-7" aria-hidden />
        </div>
      )}
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
