const dateFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

export const formatDate = (value) => dateFormat.format(new Date(value))

/** "in 6 days", "in 3 hours", "soon" for a future timestamp. */
export function timeUntil(value, now = new Date()) {
  const ms = new Date(value) - now
  if (ms <= 0) return 'expired'
  const hours = Math.floor(ms / 3_600_000)
  if (hours < 1) return 'in under an hour'
  if (hours < 48) return `in ${hours} hour${hours === 1 ? '' : 's'}`
  return `in ${Math.ceil(hours / 24)} days`
}

const monthShort = new Intl.DateTimeFormat('en-IN', { month: 'short', year: '2-digit', timeZone: 'UTC' })
const monthLong = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })

/** "2026-03" -> "Mar 26" (axis) or "March 2026" (tooltip / table). */
export function formatMonth(yyyyMm, { long = false } = {}) {
  const [year, month] = yyyyMm.split('-').map(Number)
  return (long ? monthLong : monthShort).format(new Date(Date.UTC(year, month - 1, 1)))
}

/** Calendar date stored as YYYY-MM-DD -> "5 Mar 2026" (no timezone shift). */
export function formatDay(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number)
  return dateFormat.format(new Date(y, m - 1, d))
}

/** Short axis label for paise: 125000 -> "₹1.3k", 1200000 -> "₹12k", 15000000 -> "₹1.5L". */
export function compactINR(paise) {
  const rupees = Math.abs(paise) / 100
  const sign = paise < 0 ? '-' : ''
  const trim = (n) => String(Number(n.toFixed(1)))
  if (rupees >= 1e7) return `${sign}₹${trim(rupees / 1e7)}Cr`
  if (rupees >= 1e5) return `${sign}₹${trim(rupees / 1e5)}L`
  if (rupees >= 1e3) return `${sign}₹${trim(rupees / 1e3)}k`
  return `${sign}₹${Math.round(rupees)}`
}

const dayShort = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
/** Chart bucket label: "2026-03" -> "Mar 26" (month buckets) or "2026-03-05" -> "5 Mar" (day buckets). */
export function formatBucket(bucket, granularity, { long = false } = {}) {
  if (granularity === 'day') {
    const [y, m, d] = bucket.split('-').map(Number)
    return (long ? new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : dayShort).format(new Date(Date.UTC(y, m - 1, d)))
  }
  return formatMonth(bucket, { long })
}
