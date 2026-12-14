/**
 * Money helpers. The whole app stores money as INTEGER PAISE (1 rupee = 100
 * paise) so floating point error can never creep into a balance.
 * Floats are only ever used for display, never for arithmetic.
 */

/** Largest single amount accepted (₹100 crore). Mirrors the DB CHECK constraint. */
export const MAX_PAISE = 100_000_000_000

export class MoneyError extends Error {
  constructor(message) {
    super(message)
    this.name = 'MoneyError'
  }
}

/**
 * Convert user input ("1,200.50", "₹ 99", 12.5) to integer paise.
 * Strict: at most 2 decimals, digits only. Throws MoneyError otherwise.
 */
export function rupeesToPaise(input) {
  if (input === null || input === undefined) throw new MoneyError('Amount is required')
  const text = String(input).replace(/[₹,\s]/g, '')
  if (text === '') throw new MoneyError('Amount is required')
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text)
  if (!match) throw new MoneyError('Enter a valid amount with up to 2 decimals')
  const rupees = Number(match[1])
  const paise = Number((match[2] ?? '').padEnd(2, '0') || '0')
  const total = rupees * 100 + paise
  if (!Number.isSafeInteger(total) || total > MAX_PAISE) throw new MoneyError('Amount is too large')
  return total
}

/** Non-throwing variant for live form validation. Returns null if invalid. */
export function tryRupeesToPaise(input) {
  try {
    return rupeesToPaise(input)
  } catch {
    return null
  }
}

/** Integer paise -> plain editable string ("120050" -> "1200.50"). */
export function paiseToRupeesString(paise) {
  assertPaise(paise)
  const sign = paise < 0 ? '-' : ''
  const abs = Math.abs(paise)
  return `${sign}${Math.trunc(abs / 100)}.${String(abs % 100).padStart(2, '0')}`
}

/** Integer paise -> display string in Indian grouping, e.g. "₹1,20,050.00". */
export function formatINR(paise, { decimals = true } = {}) {
  assertPaise(paise)
  const sign = paise < 0 ? '-' : ''
  const abs = Math.abs(paise)
  const rupees = Math.trunc(abs / 100).toLocaleString('en-IN')
  const fraction = String(abs % 100).padStart(2, '0')
  return decimals || fraction !== '00' ? `${sign}₹${rupees}.${fraction}` : `${sign}₹${rupees}`
}

export function sumPaise(values) {
  let total = 0
  for (const v of values) {
    assertPaise(v)
    total += v
  }
  return total
}

export function assertPaise(value) {
  if (!Number.isSafeInteger(value)) throw new MoneyError(`Expected integer paise, got ${value}`)
}
