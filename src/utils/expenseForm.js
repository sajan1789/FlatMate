/**
 * Add/Edit Expense form logic. Pure: no React, no network.
 *
 * Form state (all strings so inputs stay editable while typing):
 *   { title, amount, category, paidBy, splitType, participantIds[], values{userId: string}, date, notes }
 * `values` holds each participant's input for the split type:
 *   custom -> rupees ("250.50"), percentage -> percent ("33.33"), shares -> units ("2"), equal -> unused.
 *
 * Shares are previewed with the same computeShares() the database mirrors; the
 * server recomputes them on save, so the preview is only a convenience.
 */
import { MAX_PAISE, MoneyError, paiseToRupeesString, rupeesToPaise, tryRupeesToPaise } from './money'
import { BASIS_POINTS_TOTAL, SPLIT_TYPES, SplitError, basisPointsToPercentString, computeShares, percentToBasisPoints } from './split'
import { isCategory } from './categories'

export const TITLE_MAX = 120
export const NOTES_MAX = 1000

/** Local calendar date as YYYY-MM-DD (not UTC, so "today" matches the user's day). */
export function todayISO(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export function isValidISODate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) return false
  const [y, m, d] = value.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  return y >= 2000 && date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
}

export function emptyForm({ memberIds, meId, today = todayISO() }) {
  return {
    title: '', amount: '', category: 'groceries', paidBy: meId, splitType: SPLIT_TYPES.EQUAL,
    participantIds: [...memberIds], values: {}, date: today, notes: '',
  }
}

/** Populates the form from a saved expense (as returned by the expense queries). */
export function formFromExpense(expense) {
  const values = {}
  for (const share of expense.shares) {
    if (share.splitValue == null) continue
    if (expense.splitType === SPLIT_TYPES.CUSTOM) values[share.userId] = paiseToRupeesString(share.splitValue)
    else if (expense.splitType === SPLIT_TYPES.PERCENTAGE) values[share.userId] = basisPointsToPercentString(share.splitValue)
    else values[share.userId] = String(share.splitValue)
  }
  return {
    title: expense.title, amount: paiseToRupeesString(expense.amountPaise), category: expense.category,
    paidBy: expense.paidBy, splitType: expense.splitType, participantIds: expense.shares.map((s) => s.userId),
    values, date: expense.expenseDate, notes: expense.notes ?? '',
  }
}

/** Parses one participant's input for the current split type. Returns an integer or null when blank/invalid. */
function parseValue(splitType, raw) {
  const text = String(raw ?? '').trim()
  if (!text) return null
  try {
    if (splitType === SPLIT_TYPES.CUSTOM) return rupeesToPaise(text)
    if (splitType === SPLIT_TYPES.PERCENTAGE) return percentToBasisPoints(text)
    if (splitType === SPLIT_TYPES.SHARES) return /^\d{1,4}$/.test(text) ? Number(text) : null
  } catch {
    return null
  }
  return null
}

/**
 * Live preview of everyone's share.
 * @returns {{ status: 'ok'|'incomplete'|'invalid', shares: Record<string, number>|null, message: string|null, summary: object }}
 *  summary: custom -> { enteredPaise, remainingPaise }, percentage -> { enteredBps, remainingBps }, shares -> { units }
 */
export function previewShares(form) {
  const total = tryRupeesToPaise(form.amount)
  const ids = form.participantIds
  const base = { shares: null, message: null, summary: {} }
  const type = form.splitType

  if (ids.length === 0) return { ...base, status: 'incomplete', message: 'Select at least one participant' }

  // Running totals that help the user while typing, even before everything is valid.
  if (type !== SPLIT_TYPES.EQUAL) {
    const parsed = ids.map((id) => parseValue(type, form.values[id]))
    const entered = parsed.reduce((sum, v) => sum + (v ?? 0), 0)
    if (type === SPLIT_TYPES.CUSTOM) base.summary = { enteredPaise: entered, remainingPaise: total == null ? null : total - entered }
    if (type === SPLIT_TYPES.PERCENTAGE) base.summary = { enteredBps: entered, remainingBps: BASIS_POINTS_TOTAL - entered }
    if (type === SPLIT_TYPES.SHARES) base.summary = { units: entered }
    if (parsed.some((v) => v == null)) return { ...base, status: 'incomplete', message: 'Enter a value for every selected person' }
  }
  if (total == null || total <= 0) return { ...base, status: 'incomplete', message: 'Enter the amount to see each share' }

  try {
    const participants = ids.map((userId) => ({ userId, value: type === SPLIT_TYPES.EQUAL ? undefined : parseValue(type, form.values[userId]) }))
    const result = computeShares({ totalPaise: total, splitType: type, participants })
    return { ...base, status: 'ok', shares: Object.fromEntries(result.map((r) => [r.userId, r.sharePaise])) }
  } catch (error) {
    if (error instanceof SplitError || error instanceof MoneyError) return { ...base, status: 'invalid', message: error.message }
    throw error
  }
}

/** Field-level errors for submit. Empty object = valid. */
export function validateExpenseForm(form, { memberIds, earliestDate = null }) {
  const errors = {}
  const title = form.title.trim()
  if (!title) errors.title = 'Give the expense a title'
  else if (title.length > TITLE_MAX) errors.title = `Title must be ${TITLE_MAX} characters or fewer`

  const amount = tryRupeesToPaise(form.amount)
  if (!String(form.amount).trim()) errors.amount = 'Enter the amount'
  else if (amount == null) errors.amount = 'Enter a valid amount with up to 2 decimals'
  else if (amount <= 0) errors.amount = 'Amount must be greater than zero'
  else if (amount > MAX_PAISE) errors.amount = 'Amount is too large'

  if (!isCategory(form.category)) errors.category = 'Choose a category'
  if (!memberIds.includes(form.paidBy)) errors.paidBy = 'Choose who paid'
  if (!isValidISODate(form.date)) errors.date = 'Enter a valid date'
  else if (earliestDate && form.date < earliestDate) errors.date = 'That date is in a closed monthly cycle. Choose a date in the current cycle.'
  if (form.notes.length > NOTES_MAX) errors.notes = `Notes must be ${NOTES_MAX} characters or fewer`

  if (form.participantIds.length === 0) errors.participants = 'Select at least one person who shares this expense'
  else if (form.participantIds.some((id) => !memberIds.includes(id))) errors.participants = 'Only current flat members can share an expense'
  else {
    const preview = previewShares(form)
    if (preview.status !== 'ok' && !errors.amount) errors.split = preview.message
    else if (preview.status === 'invalid') errors.split = preview.message
  }
  return errors
}

/** Arguments for the create_expense / update_expense database functions. Call only on a valid form. */
export function participantsPayload(form) {
  return form.participantIds.map((userId) => {
    const user_id = userId
    if (form.splitType === SPLIT_TYPES.EQUAL) return { user_id }
    return { user_id, value: parseValue(form.splitType, form.values[userId]) }
  })
}

export function toExpenseArgs(form) {
  return {
    p_title: form.title.trim(),
    p_amount_paise: rupeesToPaise(form.amount),
    p_category: form.category,
    p_paid_by: form.paidBy,
    p_split_type: form.splitType,
    p_participants: participantsPayload(form),
    p_expense_date: form.date,
    p_notes: form.notes.trim() || null,
  }
}

/** Selection helpers: keep per-person values for people who stay selected. */
export const selectAll = (form, memberIds) => ({ ...form, participantIds: [...memberIds] })
export const deselectAll = (form) => ({ ...form, participantIds: [] })
export function toggleParticipant(form, userId, memberIds) {
  const selected = new Set(form.participantIds)
  if (selected.has(userId)) selected.delete(userId)
  else selected.add(userId)
  return { ...form, participantIds: memberIds.filter((id) => selected.has(id)) } // keep flat order
}

/** Changing the split type clears the previous type's per-person inputs, since they mean something else. */
export function changeSplitType(form, splitType) {
  if (form.splitType === splitType) return form
  const values = {}
  if (splitType === SPLIT_TYPES.SHARES) for (const id of form.participantIds) values[id] = '1'
  return { ...form, splitType, values }
}

/** One-click helper: fill percentages with an equal split (remainder on the first people). */
export function fillEqualPercentages(form) {
  const n = form.participantIds.length
  if (n === 0) return form
  const base = Math.floor(BASIS_POINTS_TOTAL / n)
  const extra = BASIS_POINTS_TOTAL - base * n
  const values = {}
  form.participantIds.forEach((id, i) => { values[id] = basisPointsToPercentString(base + (i < extra ? 1 : 0)) })
  return { ...form, values }
}

/** The part of an expense that belongs to one person (0 if they do not participate). */
export const shareOf = (expense, userId) => expense.shares.find((s) => s.userId === userId)?.sharePaise ?? 0
export const participates = (expense, userId) => expense.shares.some((s) => s.userId === userId)
