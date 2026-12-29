/**
 * Upgrade safety for migration 013 on a database that already has real history (like production):
 * build the schema up to 012, create flats, members (one who left), expenses of every split type,
 * edits, deletes, payments and a reversed payment, then apply 013 and prove nothing existing changed,
 * using the same read-only fingerprint (supabase/maintenance/verify_fingerprint.sql) to be run on production.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { STUBS } from './stubs.js'

const HERE = fileURLToPath(new URL('.', import.meta.url))
const MIGRATIONS = join(HERE, '..', 'migrations')
const FINGERPRINT = readFileSync(join(HERE, '..', 'maintenance', 'verify_fingerprint.sql'), 'utf8')
const M013 = readFileSync(join(MIGRATIONS, '013_activity_reads.sql'), 'utf8')

const uid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const [RAHUL, AMAN, NEHA, KARAN] = [1, 2, 3, 4].map(uid)
let n = 0
const key = () => `22222222-2222-4222-8222-${String(++n).padStart(12, '0')}`
let db

async function rpc(user, fn, args = {}) {
  const keys = Object.keys(args)
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${user}', false);`)
  try {
    return (await db.query(`select * from public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')})`, keys.map((k) => args[k]))).rows
  } finally {
    await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);")
  }
}
const one = (rows) => Object.values(rows[0])[0]
const fingerprint = async () => (await db.query(FINGERPRINT)).rows.map((r) => `${r.what}: ${r.rows} ${r.checksum}`)
const balances = async (flat, viewer) => (await rpc(viewer, 'flat_member_balances', { p_flat: flat })).map((r) => `${r.user_id}=${r.balance_paise}`).sort()

let flat
let before

beforeAll(async () => {
  db = new PGlite()
  await db.exec(STUBS)
  for (const f of readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql') && f < '013').sort()) await db.exec(readFileSync(join(MIGRATIONS, f), 'utf8'))
  await db.exec("set flatmate.lock = 'off'") // the history below uses past dates
  for (const [id, name] of [[RAHUL, 'Rahul'], [AMAN, 'Aman'], [NEHA, 'Neha'], [KARAN, 'Karan']]) {
    await db.query('insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)', [id, `${name.toLowerCase()}@example.com`, JSON.stringify({ full_name: name })])
  }

  // ---- "production" history, created through the app's own functions
  flat = one(await rpc(RAHUL, 'create_flat', { p_name: 'Flat 402' }))
  const code = one(await rpc(RAHUL, 'create_invitation', { p_flat: flat }))
  for (const m of [AMAN, NEHA, KARAN]) await rpc(m, 'join_flat_by_code', { p_code: code })
  const add = (by, title, amount, type, participants, date) => rpc(by, 'create_expense', {
    p_flat_id: flat, p_title: title, p_amount_paise: amount, p_category: 'groceries', p_paid_by: by, p_split_type: type,
    p_participants: JSON.stringify(participants), p_expense_date: date, p_idempotency_key: key(),
  })
  await add(RAHUL, 'Rent', 4000000, 'equal', [RAHUL, AMAN, NEHA, KARAN].map((user_id) => ({ user_id })), '2026-11-08')
  await add(AMAN, 'Groceries', 123457, 'custom', [{ user_id: AMAN, value: 23457 }, { user_id: NEHA, value: 100000 }], '2026-11-12')
  await add(NEHA, 'Electricity', 300001, 'percentage', [{ user_id: RAHUL, value: 3333 }, { user_id: AMAN, value: 3333 }, { user_id: NEHA, value: 3334 }], '2026-11-20')
  await add(KARAN, 'Party', 90000, 'shares', [{ user_id: KARAN, value: 1 }, { user_id: RAHUL, value: 2 }], '2026-11-25')
  const edited = one(await add(RAHUL, 'Wi-Fi', 99900, 'equal', [{ user_id: RAHUL }, { user_id: AMAN }], '2026-12-01'))
  const [{ updated_at: ts }] = (await db.query('select updated_at from public.expenses where id = $1', [edited])).rows
  await rpc(RAHUL, 'update_expense', {
    p_expense_id: edited, p_title: 'Wi-Fi (Dec)', p_amount_paise: 99900, p_category: 'internet', p_paid_by: RAHUL, p_split_type: 'equal',
    p_participants: JSON.stringify([{ user_id: RAHUL }, { user_id: AMAN }, { user_id: NEHA }]), p_expense_date: '2026-12-01', p_notes: 'edited', p_receipt_path: null, p_expected_updated_at: ts,
  })
  const gone = one(await add(AMAN, 'Mistake', 5000, 'equal', [{ user_id: AMAN }, { user_id: RAHUL }], '2026-12-02'))
  await rpc(AMAN, 'delete_expense', { p_expense_id: gone })
  // payments (the receiver confirms), one of them undone
  await rpc(RAHUL, 'record_settlement', { p_flat_id: flat, p_paid_by: AMAN, p_paid_to: RAHUL, p_amount_paise: 500000, p_method: 'upi', p_settled_on: '2026-12-03', p_idempotency_key: key() })
  const wrong = one(await rpc(RAHUL, 'record_settlement', { p_flat_id: flat, p_paid_by: NEHA, p_paid_to: RAHUL, p_amount_paise: 1000, p_method: 'cash', p_settled_on: '2026-12-04', p_idempotency_key: key() }))
  await rpc(RAHUL, 'reverse_settlement', { p_settlement_id: wrong, p_idempotency_key: key(), p_reason: 'typo' })
  // Karan settles up and leaves
  const owe = (await rpc(KARAN, 'flat_pair_balances', { p_flat: flat })).filter((r) => r.debtor === KARAN)
  for (const r of owe) await rpc(r.creditor, 'record_settlement', { p_flat_id: flat, p_paid_by: KARAN, p_paid_to: r.creditor, p_amount_paise: Number(r.amount_paise), p_method: 'bank_transfer', p_settled_on: '2026-12-05', p_idempotency_key: key() })
  const owed = (await rpc(KARAN, 'flat_pair_balances', { p_flat: flat })).filter((r) => r.creditor === KARAN)
  for (const r of owed) await rpc(KARAN, 'record_settlement', { p_flat_id: flat, p_paid_by: r.debtor, p_paid_to: KARAN, p_amount_paise: Number(r.amount_paise), p_method: 'bank_transfer', p_settled_on: '2026-12-05', p_idempotency_key: key() })
  await rpc(KARAN, 'leave_flat', { p_flat: flat })

  before = { fp: await fingerprint(), bal: await balances(flat, RAHUL) }
})
afterAll(async () => db.close())

describe('migration 013 on a database with existing history', () => {
  it('the history is real: expenses, shares, payments, a reversal, a member who left', async () => {
    const counts = Object.fromEntries(before.fp.map((l) => { const [what, rest] = l.split(': '); return [what, Number(rest.split(' ')[0])] }))
    expect(counts.expenses).toBe(6) // including the soft-deleted one
    expect(counts.expense_shares).toBeGreaterThan(10)
    expect(counts.settlements).toBeGreaterThanOrEqual(4)
    expect(counts.flat_members).toBe(4)
    expect(counts['balances (all flats)']).toBeGreaterThan(0)
  })

  it('applying 013 leaves every existing row and every balance exactly as it was', async () => {
    await db.exec(M013)
    expect(await fingerprint()).toEqual(before.fp)
    expect(await balances(flat, RAHUL)).toEqual(before.bal)
  })

  it('running 013 a second time is harmless (safe to re-run)', async () => {
    await db.exec(M013)
    expect(await fingerprint()).toEqual(before.fp)
  })

  it('existing members start caught up: nothing from the past shows as new', async () => {
    for (const m of [RAHUL, AMAN, NEHA]) expect(await rpc(m, 'flat_unread_activity', { p_flat: flat })).toEqual([])
  })

  it('everything still works afterwards, and only NEW expenses count as unread, for the others only', async () => {
    await new Promise((r) => setTimeout(r, 5)) // the next expense is created after the baseline
    const id = one(await rpc(RAHUL, 'create_expense', {
      p_flat_id: flat, p_title: 'After 013', p_amount_paise: 3000, p_category: 'groceries', p_paid_by: RAHUL, p_split_type: 'equal',
      p_participants: JSON.stringify([{ user_id: RAHUL }, { user_id: AMAN }]), p_expense_date: '2026-12-29', p_idempotency_key: key(),
    }))
    expect((await rpc(AMAN, 'flat_unread_activity', { p_flat: flat })).map((r) => r.expense_id)).toEqual([id])
    expect((await rpc(NEHA, 'flat_unread_activity', { p_flat: flat })).map((r) => r.expense_id)).toEqual([id])
    expect(await rpc(RAHUL, 'flat_unread_activity', { p_flat: flat })).toEqual([])
    expect(one(await rpc(AMAN, 'mark_activity_read', { p_flat: flat, p_expense_ids: [id] }))).toBe(1)
    // reading changes no financial data: only the new expense differs from before
    const after = await fingerprint()
    const changed = after.filter((l, i) => l !== before.fp[i]).map((l) => l.split(':')[0])
    expect(changed.sort()).toEqual(['activity_logs', 'balances (all flats)', 'expense_shares', 'expenses'])
  })
})
