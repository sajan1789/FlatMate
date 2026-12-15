// One-off maintenance: deletes EVERY file in the "receipts" Storage bucket (the bucket itself stays).
// Use it before launch to remove test receipts. Do NOT run it once real users have uploaded receipts.
//
// It needs the service-role / secret key, which bypasses all security. Never put that key in .env files
// or the repo. Pass it for this one command only:
//
//   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_KEY=<secret key> node supabase/maintenance/empty_receipts_bucket.mjs
//   (add --yes to really delete; without it this only lists what it would delete)
//
import { createClient } from '@supabase/supabase-js'

const url = process.env.SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_KEY
const really = process.argv.includes('--yes')
if (!url || !key) {
  console.error('Set SUPABASE_URL and SUPABASE_SERVICE_KEY for this command (see the header of this file).')
  process.exit(1)
}

const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
const bucket = supabase.storage.from('receipts')

// Folders come back with id === null; files have an id. Walk folders recursively.
async function listAll(prefix = '') {
  const files = []
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await bucket.list(prefix, { limit: 100, offset })
    if (error) throw error
    if (!data.length) break
    for (const item of data) {
      const path = prefix ? `${prefix}/${item.name}` : item.name
      if (item.id === null) files.push(...(await listAll(path)))
      else files.push(path)
    }
    if (data.length < 100) break
  }
  return files
}

const files = await listAll()
console.log(`Found ${files.length} file(s) in the receipts bucket.`)
if (!files.length) process.exit(0)
if (!really) {
  files.slice(0, 20).forEach((f) => console.log('  ' + f))
  if (files.length > 20) console.log(`  ... and ${files.length - 20} more`)
  console.log('\nNothing deleted. Run again with --yes to delete all of them.')
  process.exit(0)
}

let removed = 0
for (let i = 0; i < files.length; i += 100) {
  const batch = files.slice(i, i + 100)
  const { error } = await bucket.remove(batch)
  if (error) throw error
  removed += batch.length
}
console.log(`Deleted ${removed} file(s). The empty folders disappear on their own.`)
