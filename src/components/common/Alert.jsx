import { CheckCircle2, CircleAlert, Info, TriangleAlert } from 'lucide-react'
import { cn } from '../../utils/cn'

const styles = {
  error: { box: 'bg-red-50 text-red-800 ring-red-200', icon: CircleAlert },
  success: { box: 'bg-emerald-50 text-emerald-800 ring-emerald-200', icon: CheckCircle2 },
  warning: { box: 'bg-amber-50 text-amber-900 ring-amber-200', icon: TriangleAlert },
  info: { box: 'bg-brand-50 text-brand-900 ring-brand-200', icon: Info },
}

/** Inline message. Errors are announced immediately by screen readers; others politely. */
export default function Alert({ variant = 'info', title, children, className }) {
  const { box, icon: Icon } = styles[variant]
  return (
    <div role={variant === 'error' ? 'alert' : 'status'} className={cn('flex gap-3 rounded-xl p-3.5 text-sm ring-1 ring-inset', box, className)}>
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div className="min-w-0">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className={title ? 'mt-0.5' : undefined}>{children}</div>}
      </div>
    </div>
  )
}
