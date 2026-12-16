import { Building2, Check, ChevronDown, KeyRound, Plus, Settings2 } from 'lucide-react'
import Menu from '../common/Menu'
import { useFlat } from '../../hooks/useFlat'
import { cn } from '../../utils/cn'

/** Active-flat selector for the top bar. Also the entry point for managing / creating / joining flats. */
export default function FlatSwitcher({ variant = 'bar' }) {
  const { flats, activeFlat, setActiveFlatId } = useFlat()

  const items = [
    ...flats.map((flat) => ({
      label: flat.name,
      hint: flat.myRole === 'admin' ? 'Admin' : 'Member',
      icon: flat.id === activeFlat?.id ? Check : Building2,
      active: flat.id === activeFlat?.id,
      onClick: () => setActiveFlatId(flat.id),
    })),
    ...(flats.length ? [{ separator: true }, { label: 'Manage flat', icon: Settings2, to: '/flat' }] : []),
    { label: 'Create a new flat', icon: Plus, to: '/flats/new' },
    { label: 'Join a flat', icon: KeyRound, to: '/join' },
  ]

  const initial = (activeFlat?.name ?? '?').trim().charAt(0).toUpperCase()
  const role = activeFlat ? (activeFlat.myRole === 'admin' ? 'Admin' : 'Member') : 'Create or join one'

  return (
    <Menu
      align="left"
      className={variant === 'sidebar' ? 'w-full' : 'min-w-0 flex-1 lg:flex-none'}
      items={items}
      trigger={({ open, props }) => (
        <button
          type="button"
          {...props}
          className={cn(
            'flex max-w-full items-center gap-2.5 rounded-xl border border-slate-200 bg-white text-left shadow-sm transition-colors hover:bg-slate-50',
            variant === 'sidebar' ? 'h-14 w-full px-2.5' : 'h-11 py-1 pl-1.5 pr-2.5 lg:max-w-64',
          )}
        >
          <span className={cn('flex shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-brand-700 font-semibold text-white', variant === 'sidebar' ? 'size-9 text-sm' : 'size-8 text-sm')} aria-hidden>
            {activeFlat ? initial : <Building2 className="size-4" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-slate-900">{activeFlat?.name ?? 'No flat yet'}</span>
            <span className="block truncate text-xs text-slate-500">{role}<span className="sr-only">, switch or manage flats</span></span>
          </span>
          <ChevronDown className={cn('size-4 shrink-0 text-slate-400 transition-transform', open && 'rotate-180')} aria-hidden />
        </button>
      )}
    />
  )
}
