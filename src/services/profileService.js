import { supabase } from '../lib/supabaseClient'

const COLUMNS = 'id, email, full_name, avatar_url, upi_id, created_at'

export async function getProfile(userId) {
  const { data, error } = await supabase.from('profiles').select(COLUMNS).eq('id', userId).maybeSingle()
  if (error) throw error
  return data // null if the row is missing
}

/** Updates only the editable columns (the database grants nothing else). */
export async function updateProfile(userId, { fullName, upiId }) {
  const { data, error } = await supabase
    .from('profiles')
    .update({ full_name: fullName.trim(), upi_id: upiId?.trim() || null })
    .eq('id', userId)
    .select(COLUMNS)
    .maybeSingle()
  if (error) throw error
  if (!data) throw new Error('Profile not found')
  // Keep the name stored in the auth account in step with the profile row.
  await supabase.auth.updateUser({ data: { full_name: data.full_name } })
  return data
}

/**
 * Closes the account: anonymises the profile and ends every session, while every
 * expense, share, settlement and audit record stays as it was. The database
 * refuses while money is owed or the person is a flat's only admin.
 */
export async function deleteMyAccount() {
  const { error } = await supabase.rpc('delete_my_account', { p_confirm: 'DELETE' })
  if (error) throw error
}
