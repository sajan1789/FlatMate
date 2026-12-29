import { beforeEach, describe, expect, it } from 'vitest'
import { dismissToast, getSnapshot, notifyNewExpense, resetForTests, setToastShare } from './expenseNotifications'

const ME = 'me'
const row = (over = {}) => ({ id: 'e1', flat_id: 'f1', title: 'Groceries', amount_paise: 125000, created_by: 'ravi', paid_by: 'ravi', deleted_at: null, ...over })

// Popups only; the unread count lives in the database (migration 013, see supabase/tests/db.test.js).
describe('in-app expense popups', () => {
  beforeEach(() => resetForTests())

  it('pops up when someone else adds an expense, with title and amount', () => {
    const toast = notifyNewExpense({ row: row(), meId: ME })
    expect(toast).toMatchObject({ expenseId: 'e1', flatId: 'f1', title: 'Groceries', amountPaise: 125000, createdBy: 'ravi', myShare: undefined })
    expect(getSnapshot().toasts).toHaveLength(1)
  })

  it('never for your own expense, a deleted row or a malformed event', () => {
    expect(notifyNewExpense({ row: row({ created_by: ME }), meId: ME })).toBeNull()
    expect(notifyNewExpense({ row: row({ id: 'e2', deleted_at: '2026-12-01T00:00:00Z' }), meId: ME })).toBeNull()
    expect(notifyNewExpense({ row: null, meId: ME })).toBeNull()
    expect(notifyNewExpense({ row: row({ id: 'e3' }), meId: null })).toBeNull()
    expect(getSnapshot().toasts).toHaveLength(0)
  })

  it('once per expense even if the event is delivered again', () => {
    notifyNewExpense({ row: row(), meId: ME })
    expect(notifyNewExpense({ row: row(), meId: ME })).toBeNull()
    expect(getSnapshot().toasts).toHaveLength(1)
  })

  it('keeps at most three popups, newest first', () => {
    for (let i = 1; i <= 5; i++) notifyNewExpense({ row: row({ id: `e${i}`, title: `T${i}` }), meId: ME })
    expect(getSnapshot().toasts.map((t) => t.title)).toEqual(['T5', 'T4', 'T3'])
  })

  it('fills in your share later, and dismisses', () => {
    notifyNewExpense({ row: row(), meId: ME })
    setToastShare('e1', 41667)
    expect(getSnapshot().toasts[0].myShare).toBe(41667)
    setToastShare('e1', null)
    expect(getSnapshot().toasts[0].myShare).toBeNull()
    dismissToast('e1')
    expect(getSnapshot().toasts).toHaveLength(0)
  })
})
