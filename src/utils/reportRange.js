/** Date-range presets for Reports. Pure; `today` is the user's local date (YYYY-MM-DD). */
import { isValidISODate } from './expenseForm'

const pad = (n) => String(n).padStart(2, '0')
const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`
const parse = (s) => s.split('-').map(Number)
const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate()

export function addDays(date, n) {
  const [y, m, d] = parse(date)
  const t = new Date(Date.UTC(y, m - 1, d + n))
  return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate())
}

export const PRESETS = [
  { key: 'this-cycle', label: 'This cycle (8th–7th)' },
  { key: 'last-cycle', label: 'Last cycle' },
  { key: 'this-month', label: 'This month' },
  { key: 'last-month', label: 'Last month' },
  { key: 'last-30', label: 'Last 30 days' },
  { key: 'last-3-months', label: 'Last 3 months' },
  { key: 'this-year', label: 'This year' },
  { key: 'custom', label: 'Custom range' },
]

/** Returns { from, to } for a preset ('custom' is handled by the caller). */
export function presetRange(key, today) {
  const [y, m] = parse(today)
  switch (key) {
    case 'this-month': return { from: iso(y, m, 1), to: iso(y, m, daysInMonth(y, m)) }
    case 'last-month': {
      const [py, pm] = m === 1 ? [y - 1, 12] : [y, m - 1]
      return { from: iso(py, pm, 1), to: iso(py, pm, daysInMonth(py, pm)) }
    }
    case 'last-30': return { from: addDays(today, -29), to: today }
    case 'last-3-months': {
      const [sy, sm] = m <= 2 ? [y - 1, m + 10] : [y, m - 2]
      return { from: iso(sy, sm, 1), to: iso(y, m, daysInMonth(y, m)) }
    }
    case 'this-year': return { from: iso(y, 1, 1), to: iso(y, 12, 31) }
    default: return { from: iso(y, m, 1), to: today }
  }
}

/** Returns an error message for a custom range, or null. */
export function validateRange({ from, to }) {
  if (!isValidISODate(from) || !isValidISODate(to)) return 'Choose a valid start and end date.'
  if (from > to) return 'The start date must be on or before the end date.'
  if (new Date(to) - new Date(from) > 3660 * 86_400_000) return 'Choose a range of 10 years or less.'
  return null
}
