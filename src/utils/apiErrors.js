import { isSessionExpiredError } from './authErrors'

export const GENERIC_API_ERROR = 'Something went wrong. Please try again.'

/**
 * A few older database messages say "settle up"; FlatMate has no Settle Up any more (money is paid outside the app
 * and the receiver confirms it), so they are reworded for people. The rules themselves are unchanged.
 */
const CLEAR_BALANCE = 'Pay what is owed outside the app and have the person receiving it confirm it in FlatMate'
function reword(message) {
  return message
    .replace(/\. Settle up before leaving$/, `. ${CLEAR_BALANCE} before leaving.`)
    .replace(/ and must settle up first$/, `. ${CLEAR_BALANCE} first.`)
    .replace(/\. Settle up before deleting your account$/, `. ${CLEAR_BALANCE} before deleting your account.`)
    .replace(/^You cannot settle with yourself$/, 'A payment needs two different people.')
}

/**
 * Turns a PostgREST/Postgres error into text for the user.
 * Errors we raise on purpose in the database functions (codes P0001, 42501 and
 * 28000) are already written for people, so they are shown as they are. Anything
 * else (constraint names, internals) is replaced by a generic message.
 */
export function friendlyApiError(error, fallback = GENERIC_API_ERROR) {
  if (!error) return null
  const message = String(error.message ?? '')
  if (isSessionExpiredError(error)) return 'Your session expired. Please sign in again.'
  if (error.name === 'TypeError' || /failed to fetch|network|load failed/i.test(message)) {
    return 'Cannot reach the server. Check your internet connection and try again.'
  }
  if (/^permission denied/i.test(message)) return 'You don’t have permission to do that.'
  if (['P0001', '42501', '28000'].includes(error.code) && message) return reword(message)
  if (error.code === '23505') return 'That already exists.'
  if (error.code === '23514') return 'One of the values isn’t allowed. Check the form and try again.'
  return fallback
}
