/**
 * In-app popups for new expenses while the app is open (no push, no extra service), fed by the flat's
 * existing Realtime channel (useFlatRealtime). Display only. The unread count on the Activity tab is NOT
 * kept here: it comes from the database (migration 013), so expenses added while you were away count too.
 *
 * Rules:
 *  - only INSERTs that someone else created (never your own adds, from this or another device);
 *  - each expense pops up once (Realtime can redeliver after a reconnect);
 *  - deleted rows are ignored.
 */

const MAX_TOASTS = 3

const listeners = new Set()
let state = { toasts: [] }
const notified = new Set()

function setState(next) {
  state = next
  listeners.forEach((listener) => listener())
}

export function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export const getSnapshot = () => state

/**
 * Called for every expense INSERT the flat's Realtime channel delivers (`row` = the raw database row).
 * Returns the toast it created, or null when this event should not notify.
 */
export function notifyNewExpense({ row, meId }) {
  if (!row?.id || !row.flat_id || !meId) return null
  if (row.created_by === meId || row.deleted_at) return null
  if (notified.has(row.id)) return null
  notified.add(row.id)

  const toast = {
    id: row.id,
    flatId: row.flat_id,
    expenseId: row.id,
    title: String(row.title ?? 'New expense'),
    amountPaise: Number(row.amount_paise ?? 0),
    createdBy: row.created_by,
    myShare: undefined, // undefined = loading, null = not involved, number = your share in paise, 'unknown' = couldn't read it
  }
  setState({ toasts: [toast, ...state.toasts].slice(0, MAX_TOASTS) })
  return toast
}

/** Fills in "your share" once the expense (with its shares) has been read through the normal secured query. */
export function setToastShare(expenseId, myShare) {
  if (!state.toasts.some((t) => t.expenseId === expenseId)) return
  setState({ ...state, toasts: state.toasts.map((t) => (t.expenseId === expenseId ? { ...t, myShare } : t)) })
}

export function dismissToast(id) {
  if (!state.toasts.some((t) => t.id === id)) return
  setState({ ...state, toasts: state.toasts.filter((t) => t.id !== id) })
}

/** Tests only: start from a clean slate. */
export function resetForTests() {
  notified.clear()
  state = { toasts: [] }
  listeners.forEach((listener) => listener())
}
