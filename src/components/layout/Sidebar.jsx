import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import Avatar from '../common/Avatar'
import Logo from '../common/Logo'
import FlatSwitcher from '../flats/FlatSwitcher'
import { useAuth } from '../../hooks/useAuth'
import { useProfile } from '../../hooks/useProfile'
import UnreadBadge from '../notifications/UnreadBadge'
import { cn } from '../../utils/cn'
import { NAV_GROUPS } from './navigation'

const linkClass = ({ isActive }) =>
  cn(
    'group relative flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors',
    isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
  )

/** Desktop navigation: brand, flat switcher, grouped menu with a clear active marker, and the signed-in person. */
export default function Sidebar() {
  const { user, signOut } = useAuth()
  const { data: profile } = useProfile()
  const [leaving, setLeaving] = useState(false)
  const name = profile?.full_name ?? user?.user_metadata?.full_name ?? user?.email

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200 bg-white lg:flex">
      <div className="flex h-16 items-center px-5">
        <Logo />
      </div>

      <div className="px-3 pb-2">
        <p className="mb-1.5 px-3 text-xs font-semibold uppercase tracking-wider text-slate-500">Flat</p>
        <FlatSwitcher variant="sidebar" />
      </div>

      <nav aria-label="Main" className="flex-1 space-y-5 overflow-y-auto px-3 py-3">
        {NAV_GROUPS.map((group) => (
          <div key={group.title}>
            <p className="mb-1.5 px-3 text-xs font-semibold uppercase tracking-wider text-slate-500">{group.title}</p>
            <ul className="space-y-0.5">
              {group.items.map(({ to, label, icon: Icon, end }) => (
                <li key={to}>
                  <NavLink to={to} end={end} className={linkClass}>
                    {({ isActive }) => (
                      <>
                        {/* active marker on the left edge */}
                        <span aria-hidden className={cn('absolute -left-3 top-2 h-6 w-1 rounded-r-full bg-brand-600 transition-opacity', isActive ? 'opacity-100' : 'opacity-0')} />
                        <span className={cn('flex size-7 items-center justify-center rounded-lg transition-colors', isActive ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-500 group-hover:text-slate-700')}>
                          <Icon className="size-4" aria-hidden />
                        </span>
                        {label}
                        {to === '/activity' && <UnreadBadge className="ml-auto ring-0" />}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-slate-200 p-3">
        <div className="flex items-center gap-1 rounded-2xl bg-slate-50 p-1.5 ring-1 ring-inset ring-slate-200/70">
          <NavLink to="/settings" className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-1.5 py-1.5 hover:bg-white">
            <Avatar name={name} src={profile?.avatar_url} />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">{name}</p>
              <p className="truncate text-xs text-slate-500">{user?.email}<span className="sr-only">, profile and settings</span></p>
            </div>
          </NavLink>
          <button type="button" onClick={() => { setLeaving(true); signOut().catch(() => setLeaving(false)) }} disabled={leaving}
            aria-label="Sign out" title="Sign out"
            className="flex size-10 shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-white hover:text-red-600 disabled:opacity-50">
            <LogOut className="size-4" aria-hidden />
          </button>
        </div>
      </div>
    </aside>
  )
}
