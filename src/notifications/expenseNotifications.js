/**
 * In-app notifications for new expenses (no push, no extra service): a few popups plus an unread count
 * per flat for the Activity tab. Fed by the flat's existing Realtime channel (useFlatRealtime), so nothing
 * here talks to the database. Display only.
 *
 * Rules:
 *  - only INSERTs that someone else created (never your own adds, from this or another device);
 *  - each expense notifies once (Realtime can redeliver after a reconnect);
 *  - deleted rows are ignored;
 *  - while you are looking at Flat Activity the popup still shows, but nothing is counted as unread.
 * Unread counts are kept per user and flat in localStorage, so they survive a reload on this device.
 */

const STORAGE_KEY = 'flatmate.unread'
const MAX_TOASTS = 3

const listeners = new Set()
let state = { toasts: [], unread: readUnread() }
const notified = new Set()

function readUnread(storage = globalThis.localStorage) {
  try {
    const parsed = JSON.parse(storage?.getItem(STORAGE_KEY) ?? '{}')
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch { return {} }
}
function writeUnread(unread, storage = globalThis.localStorage) {
  try { storage?.setItem(STORAGE_KEY, JSON.stringify(unread)) } catch { /* storage full or blocked: counts stay in memory */ }
}

function setState(next) {
  state = next
  listeners.forEach((listener) => listener())
}

export const unreadKey = (userId, flatId) => `${userId}:${flatId}`

export function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export const getSnapshot = () => state

/**
 * Called for every expense INSERT the flat's Realtime channel delivers (`row` = the raw database row).
 * Returns the toast it created, or null when this event should not notify.
 */
export function notifyNewExpense({ row, meId, onActivityPage = false }) {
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
  const key = unreadKey(meId, row.flat_id)
  const unread = onActivityPage ? state.unread : { ...state.unread, [key]: (state.unread[key] ?? 0) + 1 }
  if (unread !== state.unread) writeUnread(unread)
  setState({ toasts: [toast, ...state.toasts].slice(0, MAX_TOASTS), unread })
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

export function clearUnread(userId, flatId) {
  const key = unreadKey(userId, flatId)
  if (!state.unread[key]) return
  const unread = { ...state.unread }
  delete unread[key]
  writeUnread(unread)
  setState({ ...state, unread })
}

/** Tests only: start from a clean slate. */
export function resetForTests() {
  notified.clear()
  state = { toasts: [], unread: {} }
  listeners.forEach((listener) => listener())
}
