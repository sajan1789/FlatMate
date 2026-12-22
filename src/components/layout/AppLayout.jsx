import { Outlet, useMatches } from 'react-router-dom'
import { useEffect } from 'react'
import { cn } from '../../utils/cn'
import ExpenseToasts from '../notifications/ExpenseToasts'
import BottomNav from './BottomNav'
import Sidebar from './Sidebar'
import StatusBanners from './StatusBanners'
import Topbar from './Topbar'

export default function AppLayout() {
  const handle = [...useMatches()].reverse().find((m) => m.handle?.title)?.handle
  const title = handle?.title
  // "Focus" pages (Add/Edit expense) take the whole phone screen: their own header and a Save bar
  // replace the top bar and bottom navigation. Both stay mounted (hidden with CSS) and return on larger screens.
  const focus = Boolean(handle?.focus)
  useEffect(() => { document.title = title ? `${title} · FlatMate` : 'FlatMate' }, [title])
  return (
    <div className="min-h-dvh bg-slate-50">
      <Sidebar />
      <div className="lg:pl-64">
        <div className={cn(focus && 'max-sm:hidden')}><Topbar /></div>
        <main className={cn(
          'mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 lg:pb-10',
          // bottom room for the floating bottom bar (phones/tablets) or the form's Save bar (phones)
          focus ? 'pb-28 pt-0 sm:pb-32 sm:pt-6' : 'pb-32 pt-5 sm:pt-6',
        )}>
          <Outlet />
        </main>
      </div>
      <div className={cn(focus && 'max-sm:hidden')}><BottomNav /></div>
      <StatusBanners aboveFormBar={focus} />
      <ExpenseToasts />
    </div>
  )
}
