import { Home } from 'lucide-react'
import { cn } from '../../utils/cn'

export default function Logo({ className }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <span className="flex size-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
        <Home className="size-5" aria-hidden />
      </span>
      <span className="text-lg font-semibold tracking-tight text-slate-900">FlatMate</span>
    </div>
  )
}
