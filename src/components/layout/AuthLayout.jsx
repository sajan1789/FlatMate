import { Outlet } from 'react-router-dom'
import { Check } from 'lucide-react'
import Logo from '../common/Logo'
import StatusBanners from './StatusBanners'

const POINTS = [
  'Choose exactly who shares each expense',
  'Everyone sees the activity, only participants owe',
  'Exact to the paisa, with a full audit trail',
]

/** Shell for all signed-out screens: brand panel on large screens, centred card everywhere. */
export default function AuthLayout() {
  return (
    <div className="grid min-h-dvh bg-slate-50 lg:grid-cols-[1fr_minmax(0,32rem)]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-brand-700 via-brand-600 to-brand-800 p-12 text-white lg:flex">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-xl bg-white/15 text-lg font-bold">F</span>
          <span className="text-lg font-semibold tracking-tight">FlatMate</span>
        </div>
        <div>
          <h2 className="max-w-md text-4xl font-semibold leading-tight tracking-tight">
            Split flat expenses with exactly the people who share them.
          </h2>
          <ul className="mt-8 space-y-3 text-brand-50">
            {POINTS.map((point) => (
              <li key={point} className="flex items-center gap-3">
                <span className="flex size-6 items-center justify-center rounded-full bg-white/15"><Check className="size-4" aria-hidden /></span>
                {point}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-brand-100">Fair shares for shared homes.</p>
      </aside>

      <main className="flex flex-col justify-center px-4 py-10 sm:px-8">
        <div className="mx-auto w-full max-w-md">
          <Logo className="mb-8 lg:hidden" />
          <div className="rounded-[var(--radius-card)] border border-slate-200/70 bg-white p-6 shadow-card sm:p-8">
            <Outlet />
          </div>
        </div>
      </main>
      <StatusBanners />
    </div>
  )
}
