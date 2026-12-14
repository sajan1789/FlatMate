import { Loader2 } from 'lucide-react'
import { cn } from '../../utils/cn'

export default function Spinner({ label = 'Loading', className }) {
  return (
    <div role="status" className={cn('flex items-center justify-center gap-2 py-10 text-slate-500', className)}>
      <Loader2 className="size-5 animate-spin" aria-hidden />
      <span className="text-sm">{label}…</span>
    </div>
  )
}
