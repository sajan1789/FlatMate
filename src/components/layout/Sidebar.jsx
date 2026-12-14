import { NavLink } from 'react-router-dom'
import Avatar from '../common/Avatar'
import Logo from '../common/Logo'
import { useAuth } from '../../hooks/useAuth'
import { useProfile } from '../../hooks/useProfile'
import { cn } from '../../utils/cn'
import { FLAT_ITEM, NAV_ITEMS, SETTINGS_ITEM } from './navigation'

const linkClass = ({ isActive }) =>
  cn(
    'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
    isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
  )

export default function Sidebar() {
  const { user } = useAuth()
  const { data: profile } = useProfile()
  const name = profile?.full_name ?? user?.user_metadata?.full_name ?? user?.email

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200 bg-white lg:flex">
      <div className="flex h-16 items-center px-5">
        <Logo />
      </div>

      <nav aria-label="Main" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {[...NAV_ITEMS, FLAT_ITEM, SETTINGS_ITEM].map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={linkClass}>
            <Icon className="size-5" aria-hidden />
            {label}
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-slate-200 p-3">
        <NavLink to="/settings" className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-slate-50">
          <Avatar name={name} src={profile?.avatar_url} />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-slate-900">{name}</p>
            <p className="truncate text-xs text-slate-500">{user?.email}</p>
          </div>
        </NavLink>
      </div>
    </aside>
  )
}
