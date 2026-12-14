import { Building2, Check, ChevronDown, KeyRound, Plus, Settings2 } from 'lucide-react'
import Menu from '../common/Menu'
import { useFlat } from '../../hooks/useFlat'
import { cn } from '../../utils/cn'

/** Active-flat selector for the top bar. Also the entry point for managing / creating / joining flats. */
export default function FlatSwitcher() {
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

  return (
    <Menu
      align="left"
      className="min-w-0 flex-1 lg:flex-none"
      items={items}
      trigger={({ open, props }) => (
        <button
          type="button"
          {...props}
          className="flex h-10 max-w-full items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 shadow-sm hover:bg-slate-50 lg:max-w-64"
        >
          <Building2 className="size-4 shrink-0 text-brand-600" aria-hidden />
          <span className="truncate">{activeFlat?.name ?? 'No flat yet'}</span>
          <ChevronDown className={cn('size-4 shrink-0 text-slate-400 transition-transform', open && 'rotate-180')} aria-hidden />
        </button>
      )}
    />
  )
}

