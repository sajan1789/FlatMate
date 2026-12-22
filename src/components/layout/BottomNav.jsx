import { NavLink } from 'react-router-dom'
import UnreadBadge from '../notifications/UnreadBadge'
import { cn } from '../../utils/cn'
import { NAV_ITEMS } from './navigation'

/**
 * Phone/tablet navigation: a floating bar above the home indicator (safe-area aware).
 * Pages reserve room for it (AppLayout's bottom padding), so it never covers content or action buttons.
 */
export default function BottomNav() {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden"
    >
      <ul className="mx-auto flex max-w-lg rounded-2xl border border-slate-200/80 bg-white/90 p-1 shadow-[0_8px_30px_-8px_rgb(15_23_42/0.25)] backdrop-blur-md">
        {NAV_ITEMS.map(({ to, short, icon: Icon, end }) => (
          <li key={to} className="flex-1">
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl text-xs transition-colors',
                  isActive ? 'font-semibold text-brand-700' : 'font-medium text-slate-600 active:bg-slate-100',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span className={cn(
                    'relative flex h-8 w-12 items-center justify-center rounded-full transition-all duration-200',
                    isActive ? 'bg-brand-600 text-white shadow-sm shadow-brand-600/30' : 'bg-transparent active:scale-90',
                  )}>
                    <Icon className="size-5" strokeWidth={isActive ? 2.25 : 2} aria-hidden />
                    {to === '/activity' && <UnreadBadge className="absolute -top-1 right-0.5" />}
                  </span>
                  {short}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
