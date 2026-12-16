import { Outlet, useMatches } from 'react-router-dom'
import { useEffect } from 'react'
import BottomNav from './BottomNav'
import Sidebar from './Sidebar'
import StatusBanners from './StatusBanners'
import Topbar from './Topbar'

export default function AppLayout() {
  const title = [...useMatches()].reverse().find((m) => m.handle?.title)?.handle.title
  useEffect(() => { document.title = title ? `${title} · FlatMate` : 'FlatMate' }, [title])
  return (
    <div className="min-h-dvh bg-slate-50">
      <Sidebar />
      <div className="lg:pl-64">
        <Topbar />
        <main className="mx-auto w-full max-w-6xl px-4 py-6 pb-32 sm:px-6 lg:px-8 lg:pb-10">
          <Outlet />
        </main>
      </div>
      <BottomNav />
      <StatusBanners />
    </div>
  )
}
