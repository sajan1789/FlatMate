/** Pure rules behind the flat screens. The database enforces all of them again. */

/** Which flat is active: the remembered one if the user still belongs to it, else the first. */
export function resolveActiveFlatId(flats, storedId) {
  if (storedId && flats.some((flat) => flat.id === storedId)) return storedId
  return flats[0]?.id ?? null
}

/**
 * What the viewer may do to one member row.
 * `reason` explains why a button is disabled (shown to the user).
 */
export function memberActions({ viewerId, viewerIsAdmin, member, balancePaise = 0, adminCount }) {
  const isSelf = member.userId === viewerId
  const hasBalance = balancePaise !== 0
  const balanceReason = 'Settle the outstanding balance first'

  if (isSelf) {
    const lastAdminWithOthers = member.role === 'admin' && adminCount <= 1
    return {
      canLeave: !hasBalance && !lastAdminWithOthers,
      leaveReason: hasBalance ? balanceReason : lastAdminWithOthers ? 'Make another member an admin first' : null,
      canRemove: false, canPromote: false, canDemote: false,
    }
  }
  if (!viewerIsAdmin) return { canLeave: false, canRemove: false, canPromote: false, canDemote: false }
  return {
    canLeave: false,
    canRemove: !hasBalance,
    removeReason: hasBalance ? balanceReason : null,
    canPromote: member.role === 'member',
    canDemote: member.role === 'admin' && adminCount > 1,
  }
}

export const countAdmins = (members) => members.filter((m) => m.role === 'admin').length
