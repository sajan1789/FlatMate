import { Building2, Car, Droplets, Package, ShoppingCart, Sparkles, Utensils, Wifi, Wrench, Zap } from 'lucide-react'

/** The ten expense categories (must match the CHECK constraint in the database). */
export const CATEGORIES = [
  { value: 'rent', label: 'Rent', icon: Building2 },
  { value: 'electricity', label: 'Electricity', icon: Zap },
  { value: 'water', label: 'Water', icon: Droplets },
  { value: 'internet', label: 'Internet', icon: Wifi },
  { value: 'groceries', label: 'Groceries', icon: ShoppingCart },
  { value: 'food', label: 'Food', icon: Utensils },
  { value: 'cleaning', label: 'Cleaning', icon: Sparkles },
  { value: 'transportation', label: 'Transportation', icon: Car },
  { value: 'maintenance', label: 'Maintenance', icon: Wrench },
  { value: 'other', label: 'Other', icon: Package },
]

const BY_VALUE = Object.fromEntries(CATEGORIES.map((c) => [c.value, c]))

export const categoryMeta = (value) => BY_VALUE[value] ?? BY_VALUE.other
export const categoryLabel = (value) => categoryMeta(value).label
export const isCategory = (value) => Object.hasOwn(BY_VALUE, value)
