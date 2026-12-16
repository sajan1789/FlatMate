import { Link } from 'react-router-dom'
import { X } from 'lucide-react'
import { useFlat } from '../../hooks/useFlat'

/** Phone header for full-screen forms: close (back without saving), title and which flat it is for. Hidden from sm up. */
export default function FormScreenHeader({ title, backTo }) {
  const { activeFlat } = useFlat()
  return (
    <div className="sticky top-0 z-20 -mx-4 mb-2 flex h-12 items-center gap-2 border-b border-slate-200 bg-white/95 px-2 backdrop-blur sm:hidden">
      <Link to={backTo} aria-label="Close without saving" className="flex size-11 shrink-0 items-center justify-center rounded-xl text-slate-600 active:bg-slate-100">
        <X className="size-6" aria-hidden />
      </Link>
      <div className="min-w-0">
        <h1 className="truncate text-lg font-semibold leading-tight tracking-tight text-slate-900">{title}</h1>
        {activeFlat && <p className="truncate text-xs text-slate-500">{activeFlat.name}</p>}
      </div>
    </div>
  )
}
