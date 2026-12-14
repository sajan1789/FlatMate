/** Invitation codes: 12 characters from A-Z / 0-9. Shown as ABCD-EF12-3456 for readability. */

/** Accepts a bare code, a code with dashes/spaces, or a full invite link. Returns the plain code. */
export function normalizeInviteCode(input) {
  const text = String(input ?? '').trim()
  const fromLink = /\/join\/([A-Za-z0-9-]+)/.exec(text)
  return (fromLink ? fromLink[1] : text).replace(/[^A-Za-z0-9]/g, '').toUpperCase()
}

export const isValidInviteCode = (code) => /^[A-Z0-9]{8,32}$/.test(String(code ?? ''))

export function formatInviteCode(code) {
  return String(code ?? '').replace(/(.{4})(?=.)/g, '$1-')
}

export const inviteLink = (code, origin) => `${origin}/join/${code}`

/** active | expired | used_up | revoked */
export function invitationStatus(invitation, now = new Date()) {
  if (invitation.revoked_at) return 'revoked'
  if (new Date(invitation.expires_at) <= now) return 'expired'
  if (invitation.max_uses != null && invitation.use_count >= invitation.max_uses) return 'used_up'
  return 'active'
}
