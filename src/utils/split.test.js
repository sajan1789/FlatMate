import { describe, expect, it } from 'vitest'
import { SPLIT_TYPES, SplitError, basisPointsToPercentString, computeShares, percentToBasisPoints } from './split'

const ids = (n) => Array.from({ length: n }, (_, i) => ({ userId: `u${i + 1}` }))
const total = (shares) => shares.reduce((a, s) => a + s.sharePaise, 0)
const amounts = (shares) => shares.map((s) => s.sharePaise)

describe('equal split', () => {
  it('splits evenly: ₹1,200 between A and B', () => {
    const shares = computeShares({ totalPaise: 120000, splitType: 'equal', participants: ids(2) })
    expect(amounts(shares)).toEqual([60000, 60000])
  })

  it('assigns leftover paise deterministically (₹100 / 3)', () => {
    const shares = computeShares({ totalPaise: 10000, splitType: 'equal', participants: ids(3) })
    expect(amounts(shares)).toEqual([3334, 3333, 3333])
    expect(total(shares)).toBe(10000)
  })

  it('is independent of participant order', () => {
    const a = computeShares({ totalPaise: 10001, splitType: 'equal', participants: ids(3) })
    const b = computeShares({ totalPaise: 10001, splitType: 'equal', participants: [...ids(3)].reverse() })
    const byId = (shares) => Object.fromEntries(shares.map((s) => [s.userId, s.sharePaise]))
    expect(byId(a)).toEqual(byId(b))
  })

  it('always sums to the total, for many sizes', () => {
    for (let n = 1; n <= 9; n += 1) {
      for (const t of [1000, 1001, 9999, 123457, 100_000_000_00]) {
        const shares = computeShares({ totalPaise: t, splitType: 'equal', participants: ids(n) })
        expect(total(shares)).toBe(t)
        expect(Math.max(...amounts(shares)) - Math.min(...amounts(shares))).toBeLessThanOrEqual(1)
      }
    }
  })

  it('a single participant carries the whole expense (personal expense)', () => {
    expect(amounts(computeShares({ totalPaise: 4550, splitType: 'equal', participants: ids(1) }))).toEqual([4550])
  })
})

describe('custom split', () => {
  const p = (...values) => values.map((value, i) => ({ userId: `u${i + 1}`, value }))

  it('accepts amounts that add up exactly', () => {
    expect(amounts(computeShares({ totalPaise: 10000, splitType: 'custom', participants: p(2500, 7500) }))).toEqual([2500, 7500])
  })

  it('rejects a total mismatch either way', () => {
    expect(() => computeShares({ totalPaise: 10000, splitType: 'custom', participants: p(2500, 7400) })).toThrow(SplitError)
    expect(() => computeShares({ totalPaise: 10000, splitType: 'custom', participants: p(5000, 5001) })).toThrow(/add up/)
  })

  it('rejects zero, negative and fractional amounts', () => {
    expect(() => computeShares({ totalPaise: 100, splitType: 'custom', participants: p(0, 100) })).toThrow(SplitError)
    expect(() => computeShares({ totalPaise: 100, splitType: 'custom', participants: p(-50, 150) })).toThrow(SplitError)
    expect(() => computeShares({ totalPaise: 100, splitType: 'custom', participants: p(50.5, 49.5) })).toThrow(SplitError)
  })
})

describe('percentage split', () => {
  const p = (...values) => values.map((value, i) => ({ userId: `u${i + 1}`, value }))

  it('splits 50/30/20', () => {
    const shares = computeShares({ totalPaise: 100000, splitType: 'percentage', participants: p(5000, 3000, 2000) })
    expect(amounts(shares)).toEqual([50000, 30000, 20000])
  })

  it('rounds with largest remainder so the total is exact (33.33/33.33/33.34 of ₹100.01)', () => {
    const shares = computeShares({ totalPaise: 10001, splitType: 'percentage', participants: p(3333, 3333, 3334) })
    expect(total(shares)).toBe(10001)
  })

  it('rejects percentages that do not total 100', () => {
    expect(() => computeShares({ totalPaise: 1000, splitType: 'percentage', participants: p(5000, 4999) })).toThrow(/100%/)
    expect(() => computeShares({ totalPaise: 1000, splitType: 'percentage', participants: p(5000, 5001) })).toThrow(/100%/)
  })

  it('converts percent text without float error', () => {
    expect(percentToBasisPoints('33.33')).toBe(3333)
    expect(percentToBasisPoints('0.07')).toBe(7)
    expect(percentToBasisPoints('100')).toBe(10000)
    expect(basisPointsToPercentString(3333)).toBe('33.33')
    expect(() => percentToBasisPoints('12.345')).toThrow(SplitError)
    expect(() => percentToBasisPoints('abc')).toThrow(SplitError)
  })
})

describe('share-based split', () => {
  const p = (...values) => values.map((value, i) => ({ userId: `u${i + 1}`, value }))

  it('splits 2:1:1 of ₹1,000', () => {
    expect(amounts(computeShares({ totalPaise: 100000, splitType: 'shares', participants: p(2, 1, 1) }))).toEqual([50000, 25000, 25000])
  })

  it('distributes rounding remainder: 1:1:1 of ₹1.00 and 2:3 of ₹0.07', () => {
    expect(total(computeShares({ totalPaise: 100, splitType: 'shares', participants: p(1, 1, 1) }))).toBe(100)
    expect(total(computeShares({ totalPaise: 7, splitType: 'shares', participants: p(2, 3) }))).toBe(7)
  })

  it('rejects zero or fractional units', () => {
    expect(() => computeShares({ totalPaise: 100, splitType: 'shares', participants: p(0, 1) })).toThrow(SplitError)
    expect(() => computeShares({ totalPaise: 100, splitType: 'shares', participants: p(1.5, 1) })).toThrow(SplitError)
  })
})

describe('validation', () => {
  it('requires at least one participant', () => {
    expect(() => computeShares({ totalPaise: 100, splitType: 'equal', participants: [] })).toThrow(/at least one/)
  })

  it('rejects duplicate participants', () => {
    expect(() => computeShares({ totalPaise: 100, splitType: 'equal', participants: [{ userId: 'a' }, { userId: 'A' }] })).toThrow(/more than once/)
  })

  it('rejects non-positive, fractional and oversized totals', () => {
    for (const totalPaise of [0, -100, 10.5, 100_000_000_001]) {
      expect(() => computeShares({ totalPaise, splitType: 'equal', participants: ids(2) })).toThrow(SplitError)
    }
  })

  it('rejects unknown split types', () => {
    expect(() => computeShares({ totalPaise: 100, splitType: 'random', participants: ids(2) })).toThrow(/Unknown/)
  })

  it('rejects an amount too small to give everyone at least 1 paise', () => {
    expect(() => computeShares({ totalPaise: 2, splitType: SPLIT_TYPES.EQUAL, participants: ids(3) })).toThrow(/too small/)
  })
})
