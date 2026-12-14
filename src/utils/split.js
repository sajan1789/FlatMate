/**
 * Expense splitting. Pure functions, integer paise only.
 *
 * The database function `compute_shares` implements EXACTLY the same
 * algorithm and is the authority: the browser uses this module for live
 * previews, the server recomputes everything on save. A parity test
 * (supabase/tests) keeps both in sync.
 *
 * participants: [{ userId, value }] where `value` is an INTEGER whose meaning
 * depends on the split type:
 *   equal       value ignored
 *   custom      value = amount in paise
 *   percentage  value = percent in basis points (33.33% -> 3333, total 10000)
 *   shares      value = positive number of share units (e.g. 2 for "2 parts")
 *
 * Equal / percentage / shares use the LARGEST REMAINDER method: every
 * participant first gets floor(total * weight / totalWeight); the leftover
 * paise go one each to the largest fractional remainders, ties broken by
 * ascending userId. Shares therefore always sum to the total exactly.
 */
import { MAX_PAISE } from './money'

export const SPLIT_TYPES = Object.freeze({
  EQUAL: 'equal',
  CUSTOM: 'custom',
  PERCENTAGE: 'percentage',
  SHARES: 'shares',
})

export const BASIS_POINTS_TOTAL = 10_000

export class SplitError extends Error {
  constructor(message) {
    super(message)
    this.name = 'SplitError'
  }
}

/** "33.33" -> 3333. Strict, max 2 decimals. Throws SplitError. */
export function percentToBasisPoints(input) {
  const text = String(input ?? '').replace(/[%\s]/g, '')
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text)
  if (!match) throw new SplitError('Enter a valid percentage with up to 2 decimals')
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0') || '0')
}

export function basisPointsToPercentString(bps) {
  return `${Math.trunc(bps / 100)}.${String(bps % 100).padStart(2, '0')}`
}

/**
 * @returns {{userId: string, sharePaise: number}[]} in the same order as `participants`
 * @throws {SplitError} on any invalid input
 */
export function computeShares({ totalPaise, splitType, participants }) {
  if (!Number.isSafeInteger(totalPaise) || totalPaise <= 0) throw new SplitError('Amount must be greater than zero')
  if (totalPaise > MAX_PAISE) throw new SplitError('Amount is too large')
  if (!Array.isArray(participants) || participants.length === 0) {
    throw new SplitError('Select at least one participant')
  }

  const ids = participants.map((p) => String(p.userId).toLowerCase())
  if (new Set(ids).size !== ids.length) throw new SplitError('A participant is listed more than once')

  let shares
  switch (splitType) {
    case SPLIT_TYPES.EQUAL:
      shares = largestRemainder(totalPaise, ids, ids.map(() => 1n))
      break
    case SPLIT_TYPES.SHARES: {
      const weights = participants.map((p) => {
        if (!Number.isSafeInteger(p.value) || p.value < 1) throw new SplitError('Each share must be a whole number of 1 or more')
        return BigInt(p.value)
      })
      shares = largestRemainder(totalPaise, ids, weights)
      break
    }
    case SPLIT_TYPES.PERCENTAGE: {
      const weights = participants.map((p) => {
        if (!Number.isSafeInteger(p.value) || p.value < 1) throw new SplitError('Each percentage must be greater than zero')
        return BigInt(p.value)
      })
      const sum = weights.reduce((a, b) => a + b, 0n)
      if (sum !== BigInt(BASIS_POINTS_TOTAL)) {
        throw new SplitError(`Percentages must total 100% (currently ${basisPointsToPercentString(Number(sum))}%)`)
      }
      shares = largestRemainder(totalPaise, ids, weights)
      break
    }
    case SPLIT_TYPES.CUSTOM: {
      shares = participants.map((p) => {
        if (!Number.isSafeInteger(p.value) || p.value < 1) throw new SplitError('Each custom amount must be greater than zero')
        return p.value
      })
      const sum = shares.reduce((a, b) => a + b, 0)
      if (sum !== totalPaise) {
        throw new SplitError(`Custom amounts must add up to the total (difference ${totalPaise - sum} paise)`)
      }
      break
    }
    default:
      throw new SplitError(`Unknown split type: ${splitType}`)
  }

  if (shares.some((s) => s <= 0)) {
    throw new SplitError('Amount is too small to split between this many people')
  }
  return participants.map((p, i) => ({ userId: p.userId, sharePaise: shares[i] }))
}

function largestRemainder(total, ids, weights) {
  const T = BigInt(total)
  const W = weights.reduce((a, b) => a + b, 0n)
  const rows = ids.map((id, index) => {
    const product = T * weights[index]
    return { index, id, floor: product / W, remainder: product % W }
  })
  const leftover = Number(T - rows.reduce((a, r) => a + r.floor, 0n))
  const order = [...rows].sort((a, b) => {
    if (a.remainder !== b.remainder) return a.remainder > b.remainder ? -1 : 1
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
  })
  const result = rows.map((r) => Number(r.floor))
  for (let k = 0; k < leftover; k += 1) result[order[k].index] += 1
  return result
}
