/**
 * Monthly expense cycles: the 8th of one month to the 7th of the next.
 * Pure date-string helpers (YYYY-MM-DD). They mirror the database exactly
 * (public._cycle_start / _earliest_open_date in migration 012), which is what actually enforces the rules.
 */
import { addDays } from './reportRange'

export const CYCLE_START_DAY = 8
/** The previous cycle stays editable on the first GRACE_DAYS days of a new cycle (the 8th, 9th and 10th). */
export const GRACE_DAYS = 3

const pad = (n) => String(n).padStart(2, '0')
const parse = (s) => s.split('-').map(Number)
const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`
const shiftMonth = (y, m, by) => {
  const t = y * 12 + (m - 1) + by
  return [Math.floor(t / 12), (t % 12) + 1]
}
const daysBetween = (a, b) => Math.round((Date.UTC(...toUTC(b)) - Date.UTC(...toUTC(a))) / 86_400_000)
const toUTC = (s) => { const [y, m, d] = parse(s); return [y, m - 1, d] }

/** First day (the 8th) of the cycle containing `date`. */
export function cycleStart(date) {
  const [y, m, d] = parse(date)
  if (d >= CYCLE_START_DAY) return iso(y, m, CYCLE_START_DAY)
  const [py, pm] = shiftMonth(y, m, -1)
  return iso(py, pm, CYCLE_START_DAY)
}

const MONTH = new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'UTC' })
const short = (date, withYear) => {
  const [y, m, d] = parse(date)
  const month = MONTH.format(new Date(Date.UTC(y, m - 1, d)))
  return withYear ? `${d} ${month} ${y}` : `${d} ${month}`
}

/** { start, end, key, label, days } for the cycle containing `date`. */
export function cycleFor(date) {
  const start = cycleStart(date)
  const [y, m] = parse(start)
  const [ny, nm] = shiftMonth(y, m, 1)
  const end = iso(ny, nm, CYCLE_START_DAY - 1)
  return {
    start, end, key: start,
    label: `${short(start, false)} – ${short(end, true)}`, // the year once, at the end: "8 Dec – 7 Jan 2027"
    days: daysBetween(start, end) + 1,
  }
}

export const previousCycle = (cycle) => cycleFor(addDays(cycle.start, -1))
export const nextCycle = (cycle) => cycleFor(addDays(cycle.end, 1))
/** The last day before the cycle: balances "as of" this day are the cycle's opening balances. */
export const openingDate = (cycle) => addDays(cycle.start, -1)

/** Where `today` is within its cycle: { day (1-based), daysLeft (after today) }. */
export function cycleProgress(cycle, today) {
  const day = Math.min(cycle.days, Math.max(1, daysBetween(cycle.start, today) + 1))
  return { day, daysLeft: cycle.days - day }
}

/** Earliest date that can still be changed (DB: _earliest_open_date). */
export function earliestOpenDate(today) {
  const start = cycleStart(today)
  return daysBetween(start, today) < GRACE_DAYS ? cycleStart(addDays(start, -1)) : start
}
export const isLockedDate = (date, today) => date < earliestOpenDate(today)

/** Cycles from the one containing `from` up to the one containing `to`, newest first. */
export function cyclesBetween(from, to) {
  const out = []
  let c = cycleFor(to)
  const first = cycleStart(from)
  while (c.start >= first && out.length < 240) { out.push(c); c = previousCycle(c) }
  return out
}
