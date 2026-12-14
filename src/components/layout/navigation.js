import { Activity, BarChart3, LayoutDashboard, Receipt, Scale, Settings, Users } from 'lucide-react'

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
