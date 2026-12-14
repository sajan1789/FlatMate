import { describe, expect, it } from 'vitest'
import { SettlementError, computeMemberBalances, computePairBalances, outstandingBetween, validateSettlement } from './balances'
import { computeShares } from './split'

const [A, B, C, D] = ['a', 'b', 'c', 'd']
const members = [A, B, C, D]

/** Helper: build an expense with computed shares. */
function expense({ paidBy, amountPaise, participants, splitType = 'equal', deletedAt = null }) {
  const shares = computeShares({
    totalPaise: amountPaise,
    splitType,
    participants: participants.map((p) => (typeof p === 'string' ? { userId: p } : p)),
  })
  return { paidBy, amountPaise, deletedAt, shares }
}

const sum = (map) => [...map.values()].reduce((a, b) => a + b, 0)

describe('spec example: groceries shared by A and B only', () => {
  it('C and D have no obligation at all', () => {
    const expenses = [expense({ paidBy: A, amountPaise: 120000, participants: [A, B] })]
    const balances = computeMemberBalances({ memberIds: members, expenses })
    expect(Object.fromEntries(balances)).toEqual({ a: 60000, b: -60000, c: 0, d: 0 })
    expect(computePairBalances({ expenses })).toEqual([{ from: B, to: A, amountPaise: 60000 }])
  })
})

describe('spec example: two expenses', () => {
  const expenses = [
    expense({ paidBy: A, amountPaise: 120000, participants: [A, B] }), // B owes A 600
    expense({ paidBy: B, amountPaise: 200000, participants: [A, B, C, D] }), // 500 each
  ]

  it('nets A<->B into one debt and sums to zero', () => {
    const pairs = computePairBalances({ expenses })
    // B owes A 600, A owes B 500  =>  B owes A 100 (single net debt, no opposing debts)
    expect(outstandingBetween(pairs, B, A)).toBe(10000)
    expect(outstandingBetween(pairs, A, B)).toBe(0)
    expect(outstandingBetween(pairs, A, C)).toBe(0)
    expect(outstandingBetween(pairs, C, B)).toBe(50000)
    expect(outstandingBetween(pairs, D, B)).toBe(50000)

    const balances = computeMemberBalances({ memberIds: members, expenses })
    expect(Object.fromEntries(balances)).toEqual({ a: 10000, b: 90000, c: -50000, d: -50000 })
    expect(sum(balances)).toBe(0)
  })
})

describe('personal expenses', () => {
  it('create no debt when payer is the only participant', () => {
    const expenses = [expense({ paidBy: A, amountPaise: 45000, participants: [A] })]
    expect(computePairBalances({ expenses })).toEqual([])
  })
})

describe('payer independent from participants', () => {
  it('A pays ₹1,200 for B and C: both owe A, A owes nothing', () => {
    const expenses = [expense({ paidBy: A, amountPaise: 120000, participants: [B, C] })]
    const balances = computeMemberBalances({ memberIds: members, expenses })
    expect(Object.fromEntries(balances)).toEqual({ a: 120000, b: -60000, c: -60000, d: 0 })
  })
})

describe('rounding', () => {
  it('uneven splits still balance to exactly zero', () => {
    const expenses = [
      expense({ paidBy: A, amountPaise: 10001, participants: [A, B, C] }),
      expense({ paidBy: C, amountPaise: 9999, participants: [A, B, C, D] }),
      expense({ paidBy: D, amountPaise: 7, participants: [{ userId: B, value: 2 }, { userId: C, value: 3 }], splitType: 'shares' }),
    ]
    expect(sum(computeMemberBalances({ memberIds: members, expenses }))).toBe(0)
  })
})

describe('editing and deleting expenses', () => {
  const original = expense({ paidBy: A, amountPaise: 120000, participants: [A, B] })
  const other = expense({ paidBy: B, amountPaise: 30000, participants: [A, B, C] })

  it('an edit fully replaces the old impact (no leftovers)', () => {
    // original: B owes A 600; other: A and C each owe B 100  => B owes A 500, C owes B 100
    const before = computeMemberBalances({ memberIds: members, expenses: [original, other] })
    expect(Object.fromEntries(before)).toEqual({ a: 50000, b: -40000, c: -10000, d: 0 })

    // edit: amount 900 and C now participates (300 each) => B owes A 200, C owes A 300, C owes B 100
    const edited = expense({ paidBy: A, amountPaise: 90000, participants: [A, B, C] })
    const after = computeMemberBalances({ memberIds: members, expenses: [edited, other] })
    expect(Object.fromEntries(after)).toEqual({ a: 50000, b: -10000, c: -40000, d: 0 })
    expect(sum(after)).toBe(0)
  })

  it('deleting removes exactly that expense impact', () => {
    const deleted = { ...original, deletedAt: '2026-01-01T00:00:00Z' }
    const withDelete = computeMemberBalances({ memberIds: members, expenses: [deleted, other] })
    const withoutIt = computeMemberBalances({ memberIds: members, expenses: [other] })
    expect(Object.fromEntries(withDelete)).toEqual(Object.fromEntries(withoutIt))
  })
})

describe('settlements', () => {
  const expenses = [expense({ paidBy: A, amountPaise: 120000, participants: [A, B] })] // B owes A 600

  it('a partial settlement reduces the debt', () => {
    const settlements = [{ paidBy: B, paidTo: A, amountPaise: 25000 }]
    expect(computePairBalances({ expenses, settlements })).toEqual([{ from: B, to: A, amountPaise: 35000 }])
  })

  it('a full settlement clears it, balances go to zero', () => {
    const settlements = [{ paidBy: B, paidTo: A, amountPaise: 60000 }]
    expect(computePairBalances({ expenses, settlements })).toEqual([])
    expect(Object.fromEntries(computeMemberBalances({ memberIds: members, expenses, settlements }))).toEqual({ a: 0, b: 0, c: 0, d: 0 })
  })

  it('settlements across several expenses and directions stay consistent', () => {
    const more = [...expenses, expense({ paidBy: B, amountPaise: 20000, participants: [A, B] })] // A owes B 100 -> net B owes A 500
    const settlements = [{ paidBy: B, paidTo: A, amountPaise: 20000 }]
    const pairs = computePairBalances({ expenses: more, settlements })
    expect(pairs).toEqual([{ from: B, to: A, amountPaise: 30000 }])
    expect(sum(computeMemberBalances({ memberIds: members, expenses: more, settlements }))).toBe(0)
  })

  describe('validateSettlement', () => {
    const pairs = computePairBalances({ expenses })

    it('accepts up to the outstanding amount', () => {
      expect(validateSettlement({ pairs, paidBy: B, paidTo: A, amountPaise: 60000 })).toBe(60000)
      expect(validateSettlement({ pairs, paidBy: B, paidTo: A, amountPaise: 1 })).toBe(60000)
    })

    it('rejects over-payment, wrong direction, unrelated people, self, and bad amounts', () => {
      expect(() => validateSettlement({ pairs, paidBy: B, paidTo: A, amountPaise: 60001 })).toThrow(/more than/)
      expect(() => validateSettlement({ pairs, paidBy: A, paidTo: B, amountPaise: 100 })).toThrow(/Nothing is owed/)
      expect(() => validateSettlement({ pairs, paidBy: C, paidTo: A, amountPaise: 100 })).toThrow(SettlementError)
      expect(() => validateSettlement({ pairs, paidBy: A, paidTo: A, amountPaise: 100 })).toThrow(/yourself/)
      expect(() => validateSettlement({ pairs, paidBy: B, paidTo: A, amountPaise: 0 })).toThrow(SettlementError)
      expect(() => validateSettlement({ pairs, paidBy: B, paidTo: A, amountPaise: 10.5 })).toThrow(SettlementError)
    })
  })
})
