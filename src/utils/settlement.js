/** Settle-up form logic. Pure: no React, no network. The database re-checks every rule. */
import { MAX_PAISE, MoneyError, paiseToRupeesString, rupeesToPaise } from './money'
import { isValidISODate, todayISO } from './expenseForm'

export const NOTES_MAX = 500
export const METHODS = [
  { value: 'upi', label: 'UPI' },
  { value: 'cash', label: 'Cash' },
  { value: 'bank_transfer', label: 'Bank transfer' },
]
export const methodLabel = (value) => METHODS.find((m) => m.value === value)?.label ?? value

/** Starts as a full payment of what is owed; the user may lower it for a partial payment. */
export const emptySettleForm = (outstandingPaise, today = todayISO()) => ({
  amount: paiseToRupeesString(outstandingPaise), method: 'upi', date: today, notes: '',
})

/** Returns { field: message }. Empty object = valid. `outstandingPaise` is what is currently owed in this direction. */
export function validateSettleForm(form, { outstandingPaise, today = todayISO() }) {
  const errors = {}
  let paise = null
  try {
    paise = rupeesToPaise(form.amount)
  } catch (error) {
    errors.amount = error instanceof MoneyError ? error.message : 'Enter a valid amount'
  }
  if (paise !== null) {
    if (paise <= 0) errors.amount = 'Amount must be greater than zero'
    else if (paise > MAX_PAISE) errors.amount = 'That amount is too large'
    else if (paise > outstandingPaise) errors.amount = 'That is more than the outstanding balance'
  }
  if (!METHODS.some((m) => m.value === form.method)) errors.method = 'Choose how it was paid'
  if (!isValidISODate(form.date)) errors.date = 'Enter a valid date'
  else if (form.date > today) errors.date = 'The payment date cannot be in the future'
  if (form.notes.length > NOTES_MAX) errors.notes = `Keep notes under ${NOTES_MAX} characters`
  return errors
}

export const toSettleArgs = (form, { paidBy, paidTo }) => ({
  p_paid_by: paidBy, p_paid_to: paidTo, p_amount_paise: rupeesToPaise(form.amount),
  p_method: form.method, p_settled_on: form.date, p_notes: form.notes.trim() || null,
})

/** Splits pairs into the ones involving `meId` (with the other person and direction) and the rest. */
export function partitionPairs(pairs, meId) {
  const mine = []
  const others = []
  for (const pair of pairs) {
    if (pair.from === meId) mine.push({ ...pair, other: pair.to, iOwe: true })
    else if (pair.to === meId) mine.push({ ...pair, other: pair.from, iOwe: false })
    else others.push(pair)
  }
  return { mine, others }
}

/** What `meId` owes and is owed in total, from the "mine" pairs. The Balances page and the Dashboard both use this. */
export function mineTotals(mine) {
  const owe = mine.filter((p) => p.iOwe).reduce((sum, p) => sum + p.amountPaise, 0)
  const owed = mine.filter((p) => !p.iOwe).reduce((sum, p) => sum + p.amountPaise, 0)
  return { owe, owed, net: owed - owe }
}

/** Ids of payments that already have a reversal in `settlements`. */
export const reversedIds = (settlements) => new Set(settlements.filter((s) => s.reversesId).map((s) => s.reversesId))

/**
 * Mirrors the database rule for showing the Reverse button (the database decides for real):
 * payer, receiver or admin; once only; not a reversal; both people still in the flat.
 */
export function canReverse(settlement, { meId, isAdmin, people, reversed }) {
  if (settlement.reversesId || reversed.has(settlement.id)) return false
  if (people[settlement.paidBy]?.status !== 'active' || people[settlement.paidTo]?.status !== 'active') return false
  return isAdmin || settlement.paidBy === meId || settlement.paidTo === meId
}
