import { supabase } from '../lib/supabaseClient'

/**
 * "New activity" kept in the database (migration 013): expenses flatmates added since you last looked at
 * Flat Activity, even if the app was closed at the time. Both calls check membership on the server.
 */

// PostgREST answers PGRST202 when the function doesn't exist yet (migration 013 not applied): then the
// feature quietly stays off instead of showing errors.
const isMissingFunction = (error) => error?.code === 'PGRST202' || error?.code === '42883'

/** Ids of unread new expenses in this flat, newest first. */
export async function listUnreadActivity(flatId) {
  const { data, error } = await supabase.rpc('flat_unread_activity', { p_flat: flatId })
  if (error) {
    if (isMissingFunction(error)) return { available: false, ids: [] }
    throw error
  }
  return { available: true, ids: (data ?? []).map((row) => row.expense_id) }
}

/** Marks exactly these expenses as read for you (never "everything up to now"). */
export async function markActivityRead(flatId, expenseIds) {
  if (!expenseIds.length) return 0
  const { data, error } = await supabase.rpc('mark_activity_read', { p_flat: flatId, p_expense_ids: expenseIds })
  if (error) throw error
  return data
}
