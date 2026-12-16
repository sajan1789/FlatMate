import { describe, expect, it } from 'vitest'
import {
  changeSplitType, deselectAll, emptyForm, fillEqualPercentages, formFromExpense, isValidISODate, participates,
  previewShares, selectAll, shareOf, toExpenseArgs, todayISO, toggleParticipant, validateExpenseForm,
} from './expenseForm'
import { categoryLabel, isCategory } from './categories'

const [A, B, C, D] = ['a', 'b', 'c', 'd']
const members = [A, B, C, D]
const form = (over = {}) => ({ ...emptyForm({ memberIds: members, meId: A, today: '2026-03-01' }), title: 'Groceries', amount: '1200', ...over })

describe('spec example: groceries ₹1,200 paid by A, shared by A and B only', () => {
  const f = form({ participantIds: [A, B] })

  it('previews ₹600 each and nothing for C and D', () => {
    const p = previewShares(f)
    expect(p.status).toBe('ok')
    expect(p.shares).toEqual({ a: 60000, b: 60000 })
    expect(p.shares.c).toBeUndefined()
  })
  it('builds RPC args: only A and B participate, payer independent', () => {
    expect(validateExpenseForm(f, { memberIds: members })).toEqual({})
    expect(toExpenseArgs(f)).toEqual({
      p_title: 'Groceries', p_amount_paise: 120000, p_category: 'groceries', p_paid_by: A, p_split_type: 'equal',
      p_participants: [{ user_id: A }, { user_id: B }], p_expense_date: '2026-03-01', p_notes: null,
    })
  })
  it('payer need not be a participant (A pays, B and C share)', () => {
    const g = form({ participantIds: [B, C] })
    expect(validateExpenseForm(g, { memberIds: members })).toEqual({})
    expect(toExpenseArgs(g).p_paid_by).toBe(A)
    expect(previewShares(g).shares).toEqual({ b: 60000, c: 60000 })
  })
})

describe('participant selection', () => {
  it('starts with everyone selected and supports select all / deselect all / toggle', () => {
    const f = form()
    expect(f.participantIds).toEqual(members)
    expect(deselectAll(f).participantIds).toEqual([])
    expect(selectAll(deselectAll(f), members).participantIds).toEqual(members)
    expect(toggleParticipant(f, B, members).participantIds).toEqual([A, C, D])
    expect(toggleParticipant(toggleParticipant(f, B, members), B, members).participantIds).toEqual(members) // back in flat order
  })
  it('requires at least one participant', () => {
    expect(validateExpenseForm(deselectAll(form()), { memberIds: members }).participants).toMatch(/at least one/)
  })
})

describe('equal split preview and rounding', () => {
  it('gives the extra paise deterministically and always sums to the total', () => {
    const p = previewShares(form({ amount: '100', participantIds: [A, B, C] }))
    expect(Object.values(p.shares).sort()).toEqual([3333, 3333, 3334])
    expect(Object.values(p.shares).reduce((x, y) => x + y, 0)).toBe(10000)
  })
  it('is incomplete (not an error) until an amount is typed', () => {
    expect(previewShares(form({ amount: '' })).status).toBe('incomplete')
    expect(previewShares(form({ amount: 'abc' })).status).toBe('incomplete')
  })
})

describe('custom split', () => {
  const custom = (values, amount = '1000') => form({ splitType: 'custom', amount, participantIds: [A, B], values })
  it('accepts amounts that add up and tracks the remainder while typing', () => {
    expect(previewShares(custom({ [A]: '400', [B]: '600' })).shares).toEqual({ a: 40000, b: 60000 })
    const partial = previewShares(custom({ [A]: '400', [B]: '' }))
    expect(partial.status).toBe('incomplete')
    expect(partial.summary).toEqual({ enteredPaise: 40000, remainingPaise: 60000 })
  })
  it('rejects a mismatch with a clear message, and blocks submit', () => {
    const f = custom({ [A]: '400', [B]: '599.99' })
    expect(previewShares(f).status).toBe('invalid')
    expect(validateExpenseForm(f, { memberIds: members }).split).toMatch(/add up to the total/)
  })
  it('sends paise integers', () => {
    expect(toExpenseArgs(custom({ [A]: '400.50', [B]: '599.50' })).p_participants).toEqual([{ user_id: A, value: 40050 }, { user_id: B, value: 59950 }])
  })
})

describe('percentage split', () => {
  const pct = (values, amount = '100.01', ids = [A, B, C]) => form({ splitType: 'percentage', amount, participantIds: ids, values })
  it('splits with largest remainder and sends basis points', () => {
    const f = pct({ [A]: '33.33', [B]: '33.33', [C]: '33.34' })
    const p = previewShares(f)
    expect(p.status).toBe('ok')
    expect(Object.values(p.shares).reduce((x, y) => x + y, 0)).toBe(10001)
    expect(toExpenseArgs(f).p_participants.map((x) => x.value)).toEqual([3333, 3333, 3334])
  })
  it('requires 100% and reports what is left', () => {
    const p = previewShares(pct({ [A]: '50', [B]: '30', [C]: '10' }))
    expect(p.status).toBe('invalid')
    expect(p.message).toMatch(/100%/)
    expect(p.summary).toEqual({ enteredBps: 9000, remainingBps: 1000 })
  })
  it('fills equal percentages that sum to exactly 100', () => {
    const filled = fillEqualPercentages(form({ splitType: 'percentage', participantIds: [A, B, C] }))
    expect(Object.values(filled.values)).toEqual(['33.34', '33.33', '33.33'])
    expect(previewShares({ ...filled, amount: '90' }).status).toBe('ok')
  })
})

describe('share-based split', () => {
  it('splits 2:1:1 and defaults every person to 1 share when switching type', () => {
    const f = changeSplitType(form({ amount: '1000', participantIds: [A, B, C] }), 'shares')
    expect(f.values).toEqual({ a: '1', b: '1', c: '1' })
    const g = { ...f, values: { a: '2', b: '1', c: '1' } }
    expect(previewShares(g).shares).toEqual({ a: 50000, b: 25000, c: 25000 })
    expect(toExpenseArgs(g).p_participants.map((x) => x.value)).toEqual([2, 1, 1])
  })
  it('rejects zero or fractional shares as incomplete input', () => {
    const g = form({ splitType: 'shares', participantIds: [A, B], values: { a: '0', b: '1.5' } })
    expect(previewShares(g).status).toBe('incomplete')
  })
  it('switching type drops the previous type’s inputs', () => {
    const f = form({ splitType: 'custom', values: { a: '100' } })
    expect(changeSplitType(f, 'percentage').values).toEqual({})
  })
})

describe('field validation', () => {
  const errs = (over) => validateExpenseForm(form(over), { memberIds: members })
  it('requires title, amount, category, payer and date', () => {
    expect(errs({ title: '  ' }).title).toBeTruthy()
    expect(errs({ title: 'x'.repeat(121) }).title).toMatch(/120/)
    expect(errs({ amount: '' }).amount).toBe('Enter the amount')
    expect(errs({ amount: '12.345' }).amount).toMatch(/valid amount/)
    expect(errs({ amount: '0' }).amount).toMatch(/greater than zero/)
    expect(errs({ category: 'gambling' }).category).toBeTruthy()
    expect(errs({ paidBy: 'zzz' }).paidBy).toBeTruthy()
    expect(errs({ date: '2026-02-30' }).date).toBeTruthy()
    expect(errs({ notes: 'x'.repeat(1001) }).notes).toMatch(/1000/)
  })
  it('refuses participants who are not members', () => {
    expect(errs({ participantIds: [A, 'ghost'] }).participants).toMatch(/current flat members/)
  })
  it('amount too small to split is reported', () => {
    expect(errs({ amount: '0.02', participantIds: [A, B, C] }).split).toMatch(/too small/)
  })
})

describe('editing: expense -> form -> args round-trips', () => {
  const saved = (splitType, shares) => ({
    title: 'Rent', amountPaise: 1000000, category: 'rent', paidBy: B, splitType, expenseDate: '2026-02-05', notes: 'Feb rent',
    shares,
  })
  it.each([
    ['equal', [{ userId: A, sharePaise: 500000, splitValue: null }, { userId: B, sharePaise: 500000, splitValue: null }]],
    ['custom', [{ userId: A, sharePaise: 400050, splitValue: 400050 }, { userId: B, sharePaise: 599950, splitValue: 599950 }]],
    ['percentage', [{ userId: A, sharePaise: 333300, splitValue: 3333 }, { userId: B, sharePaise: 666700, splitValue: 6667 }]],
    ['shares', [{ userId: A, sharePaise: 250000, splitValue: 1 }, { userId: B, sharePaise: 750000, splitValue: 3 }]],
  ])('%s', (type, shares) => {
    const f = formFromExpense(saved(type, shares))
    expect(validateExpenseForm(f, { memberIds: members })).toEqual({})
    const args = toExpenseArgs(f)
    expect(args.p_amount_paise).toBe(1000000)
    expect(args.p_paid_by).toBe(B)
    expect(args.p_notes).toBe('Feb rent')
    // The recomputed shares equal what was stored
    const preview = previewShares(f).shares
    expect(Object.fromEntries(shares.map((s) => [s.userId, s.sharePaise]))).toEqual(preview)
  })
  it('share helpers', () => {
    const e = saved('equal', [{ userId: A, sharePaise: 5, splitValue: null }])
    expect(shareOf(e, A)).toBe(5)
    expect(shareOf(e, C)).toBe(0)
    expect(participates(e, A)).toBe(true)
    expect(participates(e, C)).toBe(false)
  })
})

describe('dates and categories', () => {
  it('formats local dates and validates ISO dates', () => {
    expect(todayISO(new Date(2026, 2, 5))).toBe('2026-03-05')
    expect(isValidISODate('2026-02-28')).toBe(true)
    expect(isValidISODate('2026-02-30')).toBe(false)
    expect(isValidISODate('26-02-28')).toBe(false)
    expect(isValidISODate('1999-01-01')).toBe(false)
    expect(isValidISODate('')).toBe(false)
  })
  it('knows the ten categories', () => {
    expect(isCategory('rent')).toBe(true)
    expect(isCategory('crypto')).toBe(false)
    expect(categoryLabel('transportation')).toBe('Transportation')
    expect(categoryLabel('unknown')).toBe('Other')
  })
})

describe('closed monthly cycles', () => {
  it('refuses a date before the earliest open date, when one is given', async () => {
    const { emptyForm: make, validateExpenseForm: check } = await import('./expenseForm')
    const form = { ...make({ memberIds: ['a', 'b'], meId: 'a', today: '2026-03-15' }), title: 'x', amount: '10', date: '2026-03-07' }
    expect(check(form, { memberIds: ['a', 'b'], earliestDate: '2026-03-08' }).date).toMatch(/closed monthly cycle/)
    expect(check({ ...form, date: '2026-03-08' }, { memberIds: ['a', 'b'], earliestDate: '2026-03-08' }).date).toBeUndefined()
    expect(check(form, { memberIds: ['a', 'b'] }).date).toBeUndefined() // no lock information: no extra rule
  })
})
