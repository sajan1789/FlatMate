import { Link, useMatches } from 'react-router-dom'
import { Plus } from 'lucide-react'
import Avatar from '../common/Avatar'
import Button from '../common/Button'
import FlatSwitcher from '../flats/FlatSwitcher'
import { useAuth } from '../../hooks/useAuth'
import { useProfile } from '../../hooks/useProfile'
import RealtimeSync from './RealtimeSync'

/**
 * Phones/tablets: flat switcher, live status, Add, and your avatar (opens Settings).
 * Desktop: page title, live status and Add (the flat switcher and profile live in the sidebar).
 */
export default function Topbar() {
  const matches = useMatches()
  const title = [...matches].reverse().find((m) => m.handle?.title)?.handle.title
  const { user } = useAuth()
  const { data: profile } = useProfile()
  const name = profile?.full_name ?? user?.user_metadata?.full_name ?? user?.email

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/85 backdrop-blur supports-[backdrop-filter]:bg-white/70">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:gap-3 sm:px-6 lg:px-8">
        <p className="mr-auto hidden text-base font-semibold text-slate-900 lg:block">{title}</p>
        <div className="flex min-w-0 flex-1 lg:hidden"><FlatSwitcher /></div>
        <RealtimeSync />
        <Link to="/expenses/new" className="shrink-0">
          <Button size="sm" icon={Plus} className="h-10 sm:h-9">
            <span className="hidden sm:inline">Add expense</span>
            <span className="sm:hidden">Add</span>
          </Button>
        </Link>
        <Link to="/settings" data-testid="topbar-profile" className="shrink-0 rounded-full ring-2 ring-transparent transition-shadow hover:ring-brand-200 lg:hidden">
          <Avatar name={name} src={profile?.avatar_url} />
          <span className="sr-only">Profile and settings</span>
        </Link>
      </div>
    </header>
  )
}
