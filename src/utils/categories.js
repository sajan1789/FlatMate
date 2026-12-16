import { Building2, Car, Droplets, Package, ShoppingCart, Sparkles, Utensils, Wifi, Wrench, Zap } from 'lucide-react'

/** The ten expense categories (must match the CHECK constraint in the database). `tone` = icon colours, display only. */
export const CATEGORIES = [
  { value: 'rent', tone: 'bg-indigo-100 text-indigo-700', label: 'Rent', icon: Building2 },
  { value: 'electricity', tone: 'bg-amber-100 text-amber-700', label: 'Electricity', icon: Zap },
  { value: 'water', tone: 'bg-sky-100 text-sky-700', label: 'Water', icon: Droplets },
  { value: 'internet', tone: 'bg-violet-100 text-violet-700', label: 'Internet', icon: Wifi },
  { value: 'groceries', tone: 'bg-emerald-100 text-emerald-700', label: 'Groceries', icon: ShoppingCart },
  { value: 'food', tone: 'bg-orange-100 text-orange-700', label: 'Food', icon: Utensils },
  { value: 'cleaning', tone: 'bg-teal-100 text-teal-700', label: 'Cleaning', icon: Sparkles },
  { value: 'transportation', tone: 'bg-rose-100 text-rose-700', label: 'Transportation', icon: Car },
  { value: 'maintenance', tone: 'bg-slate-200 text-slate-700', label: 'Maintenance', icon: Wrench },
  { value: 'other', tone: 'bg-fuchsia-100 text-fuchsia-700', label: 'Other', icon: Package },
]

const BY_VALUE = Object.fromEntries(CATEGORIES.map((c) => [c.value, c]))

export const categoryMeta = (value) => BY_VALUE[value] ?? BY_VALUE.other
export const categoryLabel = (value) => categoryMeta(value).label
export const isCategory = (value) => Object.hasOwn(BY_VALUE, value)
