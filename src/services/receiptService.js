import { supabase } from '../lib/supabaseClient'
import { receiptPathFor } from '../utils/receipt'

const BUCKET = 'receipts'

/** Uploads to `<flatId>/<uuid>.<ext>` in the private bucket and returns the path to store on the expense. */
export async function uploadReceipt(flatId, file) {
  const path = receiptPathFor(flatId, file.type)
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false })
  if (error) throw error
  return path
}

/** Best-effort tidy-up of a file that never got attached to an expense (only your own uploads can be deleted). */
export async function discardReceipt(path) {
  try { await supabase.storage.from(BUCKET).remove([path]) } catch { /* nothing more to do */ }
}

/** The bucket is private: view a receipt through a short-lived signed link. */
export async function receiptUrl(path) {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 300)
  if (error) throw error
  return data.signedUrl
}
