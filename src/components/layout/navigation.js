import { Activity, BarChart3, CalendarRange, LayoutDashboard, Receipt, Scale, Settings, Users } from 'lucide-react'

/** Single source of truth for the sidebar, the mobile bottom bar and page titles. */
export const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', short: 'Home', icon: LayoutDashboard, end: true },
  { to: '/my-expenses', label: 'My Expenses', short: 'Mine', icon: Receipt },
  { to: '/activity', label: 'Flat Activity', short: 'Activity', icon: Activity },
  { to: '/balances', label: 'Balances', short: 'Balances', icon: Scale },
  { to: '/reports', label: 'Reports', short: 'Reports', icon: BarChart3 },
]

/** Flat management: in the sidebar, and reachable on mobile from the flat switcher menu. */
export const FLAT_ITEM = { to: '/flat', label: 'Flat & members', icon: Users }

export const SETTINGS_ITEM = { to: '/settings', label: 'Settings', icon: Settings }

/** Cycle-by-cycle history: in the sidebar; on phones it is reached from the Dashboard's cycle card, Balances and Reports. */
export const HISTORY_ITEM = { to: '/history', label: 'Monthly history', icon: CalendarRange }

/** Sidebar groups (desktop). */
export const NAV_GROUPS = [
  { title: 'Overview', items: [...NAV_ITEMS, HISTORY_ITEM] },
  { title: 'Your flat', items: [FLAT_ITEM] },
  { title: 'Account', items: [SETTINGS_ITEM] },
]
