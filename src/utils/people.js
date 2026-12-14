/** Display helpers for people referenced by expenses (`people` = { [userId]: member } from usePeople). */

export function personName(people, userId, meId) {
  if (userId === meId) return 'You'
  return people[userId]?.name ?? 'Former member'
}

/** "You, Bala +2" for a list of ids, capped to `max` names. */
export function summarizePeople(people, userIds, meId, max = 3) {
  const ordered = [...userIds].sort((a, b) => (a === meId ? -1 : b === meId ? 1 : 0))
  const names = ordered.slice(0, max).map((id) => personName(people, id, meId))
  const extra = ordered.length - max
  return extra > 0 ? `${names.join(', ')} +${extra} more` : names.join(', ')
}

/** True if anyone involved (payer or participant) has left the flat. Such expenses are read-only. */
export function involvesFormerMember(expense, people) {
  const ids = [expense.paidBy, ...expense.shares.map((s) => s.userId)]
  return ids.some((id) => people[id] && people[id].status !== 'active')
}

/** Mirrors the database rule: the creator or a flat admin may change an expense. */
export const canChangeExpense = (expense, userId, isAdmin) => expense.createdBy === userId || isAdmin
