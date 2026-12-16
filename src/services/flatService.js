import { supabase } from '../lib/supabaseClient'
import { INVITATIONS_SELECT, MEMBERS_SELECT, MY_FLATS_SELECT } from './flatQueries'

/**
 * Reads use table queries (filtered by Row Level Security). Every change calls a
 * database function that re-checks permissions and writes the audit log.
 */
const unwrap = ({ data, error }) => {
  if (error) throw error
  return data
}

export async function listMyFlats(userId) {
  const rows = unwrap(
    await supabase.from('flat_members').select(MY_FLATS_SELECT).eq('user_id', userId).eq('status', 'active').order('joined_at'),
  )
  return rows
    .filter((row) => row.flats)
    .map((row) => ({ id: row.flats.id, name: row.flats.name, createdBy: row.flats.created_by, createdAt: row.flats.created_at, myRole: row.role }))
}

/** Every person who is or was in the flat (so names on old expenses still resolve). Filter on `status` for current members. */
export async function listMembers(flatId) {
  const rows = unwrap(
    await supabase.from('flat_members').select(MEMBERS_SELECT).eq('flat_id', flatId).order('joined_at'),
  )
  return rows.map((row) => ({
    userId: row.user_id,
    role: row.role,
    status: row.status,
    joinedAt: row.joined_at,
    name: row.profiles?.full_name ?? 'Unknown member',
    email: row.profiles?.email ?? null,
    avatarUrl: row.profiles?.avatar_url ?? null,
    upiId: row.profiles?.upi_id ?? null,
  }))
}

/** Net balance per member in paise (positive = is owed). Server-computed. */
export async function listBalances(flatId) {
  const rows = unwrap(await supabase.rpc('flat_member_balances', { p_flat: flatId }))
  return Object.fromEntries(rows.map((row) => [row.user_id, Number(row.balance_paise)]))
}

export async function listInvitations(flatId) {
  return unwrap(
    await supabase
      .from('flat_invitations')
      .select(INVITATIONS_SELECT)
      .eq('flat_id', flatId)
      .is('revoked_at', null)
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false }),
  )
}

export const createFlat = async (name) => unwrap(await supabase.rpc('create_flat', { p_name: name }))
export const renameFlat = async (flatId, name) => unwrap(await supabase.rpc('rename_flat', { p_flat: flatId, p_name: name }))
export const createInvitation = async (flatId, { days = 7, maxUses = null } = {}) =>
  unwrap(await supabase.rpc('create_invitation', { p_flat: flatId, p_days: days, p_max_uses: maxUses }))
export const revokeInvitation = async (invitationId) => unwrap(await supabase.rpc('revoke_invitation', { p_invitation: invitationId }))
export const joinFlat = async (code) => unwrap(await supabase.rpc('join_flat_by_code', { p_code: code }))
export const leaveFlat = async (flatId) => unwrap(await supabase.rpc('leave_flat', { p_flat: flatId }))
export const removeMember = async (flatId, userId) => unwrap(await supabase.rpc('remove_member', { p_flat: flatId, p_user: userId }))
export const setMemberRole = async (flatId, userId, role) =>
  unwrap(await supabase.rpc('set_member_role', { p_flat: flatId, p_user: userId, p_role: role }))

/** Returns { flat_id, flat_name, member_count } or null if the code is invalid/expired/used up. */
export async function previewInvitation(code) {
  const rows = unwrap(await supabase.rpc('preview_invitation', { p_code: code }))
  return rows[0] ?? null
}
