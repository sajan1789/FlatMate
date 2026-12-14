import { Link, useMatches } from 'react-router-dom'
import { Plus, Settings } from 'lucide-react'
import Button from '../common/Button'
import FlatSwitcher from '../flats/FlatSwitcher'
import RealtimeSync from './RealtimeSync'

export default function Topbar() {
  const matches = useMatches()
  const title = [...matches].reverse().find((m) => m.handle?.title)?.handle.title

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/85 backdrop-blur supports-[backdrop-filter]:bg-white/70">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6 lg:px-8">
        <p className="mr-auto hidden text-sm font-medium text-slate-500 lg:block">{title}</p>
        <RealtimeSync />
        <FlatSwitcher />

        <div className="flex items-center gap-2">
          <Link to="/expenses/new">
            <Button size="sm" icon={Plus}>
              <span className="hidden sm:inline">Add expense</span>
              <span className="sm:hidden">Add</span>
            </Button>
          </Link>
          <Link
            to="/settings"
            aria-label="Settings"
            className="flex size-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 lg:hidden"
          >
            <Settings className="size-5" aria-hidden />
          </Link>
        </div>
      </div>
    </header>
  )
}
