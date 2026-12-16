import { describe, expect, it } from 'vitest'
import { canReverse, emptySettleForm, explainPair, mineTotals, partitionPairs, signedWith, reversedIds, toSettleArgs, validateSettleForm } from './settlement'

const base = { amount: '100', method: 'cash', date: '2026-03-01', notes: '' }
const ctx = { outstandingPaise: 60000, today: '2026-03-05' }

describe('settle form', () => {
  it('prefills the full outstanding amount', () => {
    expect(emptySettleForm(60050, '2026-03-05')).toEqual({ amount: '600.50', method: 'upi', date: '2026-03-05', notes: '' })
  })
  it('accepts partial and full payments', () => {
    expect(validateSettleForm(base, ctx)).toEqual({})
    expect(validateSettleForm({ ...base, amount: '600' }, ctx)).toEqual({})
  })
  it('rejects zero, negative-looking, over-balance, malformed and huge amounts', () => {
    expect(validateSettleForm({ ...base, amount: '0' }, ctx).amount).toMatch(/greater than zero/)
    expect(validateSettleForm({ ...base, amount: '600.01' }, ctx).amount).toMatch(/more than the outstanding/)
    expect(validateSettleForm({ ...base, amount: '-5' }, ctx).amount).toBeTruthy()
    expect(validateSettleForm({ ...base, amount: '1.234' }, ctx).amount).toBeTruthy()
    expect(validateSettleForm({ ...base, amount: '' }, ctx).amount).toBeTruthy()
  })
  it('rejects bad method, future or invalid date, long notes', () => {
    expect(validateSettleForm({ ...base, method: 'crypto' }, ctx).method).toBeTruthy()
    expect(validateSettleForm({ ...base, date: '2026-03-06' }, ctx).date).toMatch(/future/)
    expect(validateSettleForm({ ...base, date: '2026-02-30' }, ctx).date).toBeTruthy()
    expect(validateSettleForm({ ...base, notes: 'x'.repeat(501) }, ctx).notes).toBeTruthy()
  })
  it('builds RPC args in integer paise', () => {
    expect(toSettleArgs({ ...base, amount: '1,250.50', notes: '  hi ' }, { paidBy: 'b', paidTo: 'a' })).toEqual({
      p_paid_by: 'b', p_paid_to: 'a', p_amount_paise: 125050, p_method: 'cash', p_settled_on: '2026-03-01', p_notes: 'hi',
    })
  })
  it('splits pairs into mine (with direction) and others', () => {
    const pairs = [{ from: 'a', to: 'b', amountPaise: 5 }, { from: 'c', to: 'a', amountPaise: 7 }, { from: 'b', to: 'c', amountPaise: 9 }]
    const { mine, others } = partitionPairs(pairs, 'a')
    expect(mine).toEqual([{ from: 'a', to: 'b', amountPaise: 5, other: 'b', iOwe: true }, { from: 'c', to: 'a', amountPaise: 7, other: 'c', iOwe: false }])
    expect(others).toEqual([{ from: 'b', to: 'c', amountPaise: 9 }])
  })
  it('totals what I owe and am owed (shared by Balances and the Dashboard)', () => {
    const pairs = [{ from: 'a', to: 'b', amountPaise: 500 }, { from: 'a', to: 'd', amountPaise: 250 }, { from: 'c', to: 'a', amountPaise: 700 }]
    expect(mineTotals(partitionPairs(pairs, 'a').mine)).toEqual({ owe: 750, owed: 700, net: -50 })
    expect(mineTotals([])).toEqual({ owe: 0, owed: 0, net: 0 })
  })
})

describe('reversals', () => {
  const people = { a: { status: 'active' }, b: { status: 'active' }, c: { status: 'active' }, x: { status: 'left' } }
  const pay = { id: 'p1', paidBy: 'b', paidTo: 'a', reversesId: null }
  const base = (over = {}) => ({ meId: 'b', isAdmin: false, people, reversed: new Set(), ...over })
  it('the receiver and an admin can undo; the payer and other members cannot (012)', () => {
    expect(canReverse(pay, base())).toBe(false) // b paid: can't undo the confirmation of their own payment
    expect(canReverse(pay, base({ meId: 'b', isAdmin: true }))).toBe(true)
    expect(canReverse(pay, base({ meId: 'a' }))).toBe(true)
    expect(canReverse(pay, base({ meId: 'c', isAdmin: true }))).toBe(true)
    expect(canReverse(pay, base({ meId: 'c' }))).toBe(false)
  })
  it('not twice, not a reversal, not after someone left', () => {
    expect(canReverse(pay, base({ meId: 'a', reversed: new Set(['p1']) }))).toBe(false)
    expect(canReverse({ ...pay, reversesId: 'p0' }, base({ meId: 'a' }))).toBe(false)
    expect(canReverse({ ...pay, paidTo: 'x' }, base({ meId: 'x', isAdmin: true }))).toBe(false)
  })
  it('collects reversed ids', () => {
    expect(reversedIds([pay, { id: 'r1', reversesId: 'p1' }])).toEqual(new Set(['p1']))
  })
})

describe('carry-forward explanation (display only)', () => {
  const me = 'me', rahul = 'rahul', amit = 'amit'
  it('signs balances from my side', () => {
    const pairs = [{ from: me, to: rahul, amountPaise: 100000 }, { from: amit, to: me, amountPaise: 50000 }]
    expect(signedWith(pairs, me, rahul)).toBe(-100000)
    expect(signedWith(pairs, me, amit)).toBe(50000)
    expect(signedWith(pairs, me, 'nobody')).toBe(0)
  })
  it('spec example: ₹1,000 carried, ₹800 of new shares, ₹500 paid → ₹1,300 owed now', () => {
    const pair = { from: me, to: rahul, amountPaise: 130000, other: rahul, iOwe: true }
    const opening = [{ from: me, to: rahul, amountPaise: 100000 }]
    const payments = [{ paidBy: me, paidTo: rahul, amountPaise: 50000 }, { paidBy: amit, paidTo: rahul, amountPaise: 99999 }]
    const parts = explainPair({ pair, meId: me, opening, payments })
    expect(parts).toEqual({ opening: 100000, payments: -50000, expenses: 80000 })
    expect(parts.opening + parts.expenses + parts.payments).toBe(130000)
  })
  it('works when the direction flipped during the cycle, and with a reversal', () => {
    // I owed Rahul 200 at the start; now Rahul owes me 300
    const pair = { from: rahul, to: me, amountPaise: 30000, other: rahul, iOwe: false }
    const opening = [{ from: me, to: rahul, amountPaise: 20000 }]
    const payments = [
      { paidBy: rahul, paidTo: me, amountPaise: 10000 }, // he paid me 100...
      { paidBy: me, paidTo: rahul, amountPaise: 10000 }, // ...then it was undone (a reversal runs the other way)
    ]
    const parts = explainPair({ pair, meId: me, opening, payments })
    expect(parts).toEqual({ opening: -20000, payments: 0, expenses: 50000 })
    expect(parts.opening + parts.expenses + parts.payments).toBe(30000)
  })
})
