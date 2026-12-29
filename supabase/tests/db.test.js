/**
 * Database tests. Runs the REAL migrations in an in-process Postgres (PGlite)
 * with minimal stand-ins for Supabase's `auth` and `storage` schemas, and
 * exercises everything as the `authenticated` role so RLS and grants apply.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { computePairBalances } from '../../src/utils/balances.js'
import { computeShares } from '../../src/utils/split.js'

const MIGRATIONS = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'migrations')

const STUBS = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text,
                           raw_user_meta_data jsonb not null default '{}', encrypted_password text, banned_until timestamptz);
  create table auth.identities (id uuid primary key default gen_random_uuid(), user_id uuid not null);
  create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid not null);
  create table auth.refresh_tokens (id bigserial primary key, user_id varchar);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean,
                                file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid default auth.uid());
  alter table storage.objects enable row level security;
  grant usage on schema storage to authenticated;
  grant select, insert, delete on storage.objects to authenticated;
`

const uid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const [A, B, C, D, E] = [1, 2, 3, 4, 5].map(uid) // E is an outsider
const people = { [A]: 'A', [B]: 'B', [C]: 'C', [D]: 'D' }
let keyCounter = 0
const key = () => `11111111-1111-4111-8111-${String(++keyCounter).padStart(12, '0')}`

let db

async function as(user, fn) {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${user}', false);`)
  try {
    return await fn()
  } finally {
    await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);")
  }
}

/** Calls public.<fn>(named => args) and returns the rows. */
async function rpc(user, fn, args = {}) {
  const keys = Object.keys(args)
  const sql = `select * from public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')})`
  return as(user, async () => (await db.query(sql, keys.map((k) => args[k]))).rows)
}
const scalar = (rows) => Object.values(rows[0])[0]
const num = (v) => Number(v)

async function query(user, sql, params = []) {
  return as(user, async () => (await db.query(sql, params)).rows)
}

function expenseArgs(flat, over = {}) {
  return {
    p_flat_id: flat,
    p_title: 'Groceries',
    p_amount_paise: 120000,
    p_category: 'groceries',
    p_paid_by: A,
    p_split_type: 'equal',
    p_participants: JSON.stringify([{ user_id: A }, { user_id: B }]),
    p_expense_date: '2026-03-01',
    p_idempotency_key: key(),
    ...over,
  }
}
const parts = (...users) => JSON.stringify(users.map((user_id) => ({ user_id })))

async function newFlat(owner = A, members = []) {
  const flat = scalar(await rpc(owner, 'create_flat', { p_name: 'Test Flat' }))
  const code = scalar(await rpc(owner, 'create_invitation', { p_flat: flat }))
  for (const m of members) await rpc(m, 'join_flat_by_code', { p_code: code })
  return { flat, code }
}

async function balances(user, flat) {
  const rows = await rpc(user, 'flat_member_balances', { p_flat: flat })
  return Object.fromEntries(rows.map((r) => [people[r.user_id] ?? r.user_id, num(r.balance_paise)]))
}

beforeAll(async () => {
  db = new PGlite()
  await db.exec(STUBS)
  for (const file of readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(join(MIGRATIONS, file), 'utf8'))
  }
  for (const [id, name] of [[A, 'Asha'], [B, 'Bala'], [C, 'Chitra'], [D, 'Dev'], [E, 'Esha']]) {
    await db.query('insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)', [
      id, `${name.toLowerCase()}@example.com`, JSON.stringify({ full_name: name }),
    ])
  }
  // Existing tests use fixed past dates; the monthly-cycle lock (012) is tested separately with it on.
  await db.exec("set flatmate.lock = 'off'")
})
afterAll(async () => db.close())

describe('profiles & flats', () => {
  it('creates a profile automatically on sign-up', async () => {
    const rows = await db.query('select full_name from public.profiles where id = $1', [A])
    expect(rows.rows[0].full_name).toBe('Asha')
  })

  it('keeps profiles.email in sync when the auth email changes (005)', async () => {
    await db.query("update auth.users set email = 'esha.new@example.com' where id = $1", [E])
    expect((await db.query('select email from public.profiles where id = $1', [E])).rows[0].email).toBe('esha.new@example.com')
    await db.query("update auth.users set email = 'esha@example.com' where id = $1", [E])
    expect((await db.query('select email from public.profiles where id = $1', [E])).rows[0].email).toBe('esha@example.com')
  })

  it('creator becomes admin; outsiders see nothing', async () => {
    const { flat } = await newFlat(A, [B])
    const members = await query(A, 'select user_id, role from public.flat_members where flat_id = $1 order by role', [flat])
    expect(members).toHaveLength(2)
    expect(members.find((m) => m.user_id === A).role).toBe('admin')
    expect(await query(E, 'select * from public.flats where id = $1', [flat])).toHaveLength(0)
    expect(await query(E, 'select * from public.flat_members where flat_id = $1', [flat])).toHaveLength(0)
  })

  it('only admins see/create invitations; invalid, revoked and expired codes fail', async () => {
    const { flat, code } = await newFlat(A, [B])
    await expect(rpc(B, 'create_invitation', { p_flat: flat })).rejects.toThrow(/admin/)
    expect(await query(B, 'select * from public.flat_invitations')).toHaveLength(0)
    await expect(rpc(C, 'join_flat_by_code', { p_code: 'NOTACODE1234' })).rejects.toThrow(/invalid or has expired/)

    const [inv] = await query(A, 'select id from public.flat_invitations where code = $1', [code])
    await rpc(A, 'revoke_invitation', { p_invitation: inv.id })
    await expect(rpc(C, 'join_flat_by_code', { p_code: code })).rejects.toThrow(/invalid or has expired/)

    const fresh = scalar(await rpc(A, 'create_invitation', { p_flat: flat }))
    await db.query("update public.flat_invitations set expires_at = now() - interval '1 minute' where code = $1", [fresh])
    await expect(rpc(C, 'join_flat_by_code', { p_code: fresh })).rejects.toThrow(/invalid or has expired/)
  })

  it('invitation max_uses is enforced; code is case-insensitive', async () => {
    const { flat } = await newFlat(A)
    const code = scalar(await rpc(A, 'create_invitation', { p_flat: flat, p_max_uses: 1 }))
    await rpc(B, 'join_flat_by_code', { p_code: code.toLowerCase() })
    await expect(rpc(C, 'join_flat_by_code', { p_code: code })).rejects.toThrow(/invalid or has expired/)
  })

  it('a user can belong to several flats with independent data', async () => {
    const f1 = (await newFlat(A, [B])).flat
    const f2 = (await newFlat(B, [A])).flat
    await rpc(A, 'create_expense', expenseArgs(f1))
    expect(await query(A, 'select id from public.expenses where flat_id = $1', [f2])).toHaveLength(0)
    expect(await balances(A, f2)).toEqual({ A: 0, B: 0 })
  })
})

describe('direct writes are blocked (RLS + grants)', () => {
  it('clients cannot insert/update/delete financial or membership rows', async () => {
    const { flat } = await newFlat(A, [B])
    const exp = scalar(await rpc(A, 'create_expense', expenseArgs(flat)))

    await expect(query(A, `insert into public.expenses (flat_id, title, amount_paise, category, paid_by, created_by,
        split_type, expense_date, idempotency_key) values ($1,'x',100,'other',$2,$2,'equal','2026-01-01',$3)`, [flat, A, key()]))
      .rejects.toThrow(/permission denied/)
    await expect(query(A, 'update public.expenses set amount_paise = 1 where id = $1', [exp])).rejects.toThrow(/permission denied/)
    await expect(query(A, 'delete from public.expense_shares where expense_id = $1', [exp])).rejects.toThrow(/permission denied/)
    await expect(query(B, "update public.flat_members set role = 'admin' where user_id = $1", [B])).rejects.toThrow(/permission denied/)
    await expect(query(A, 'delete from public.activity_logs')).rejects.toThrow(/permission denied/)
    await expect(query(A, 'insert into public.settlements (flat_id) values ($1)', [flat])).rejects.toThrow(/permission denied/)
  })

  it('internal functions are not callable by clients', async () => {
    const { flat } = await newFlat(A, [B])
    await expect(query(A, 'select public._pair_balances($1)', [flat])).rejects.toThrow(/permission denied/)
    await expect(query(A, "select public._log_activity($1, 'x', 'y', null)", [flat])).rejects.toThrow(/permission denied/)
  })

  it('profiles: can edit own name but not email or someone else', async () => {
    await query(A, "update public.profiles set full_name = 'Asha K' where id = $1", [A])
    expect((await query(A, 'select full_name from public.profiles where id = $1', [A]))[0].full_name).toBe('Asha K')
    await expect(query(A, "update public.profiles set email = 'x@y.z' where id = $1", [A])).rejects.toThrow(/permission denied/)
    await query(A, "update public.profiles set full_name = 'Hacked' where id = $1", [B]) // RLS: 0 rows
    expect((await db.query('select full_name from public.profiles where id = $1', [B])).rows[0].full_name).toBe('Bala')
    await query(A, "update public.profiles set full_name = 'Asha' where id = $1", [A])
  })

  it('profiles are visible only to people sharing a flat', async () => {
    await newFlat(A, [B])
    expect((await query(A, 'select id from public.profiles where id = $1', [B]))).toHaveLength(1)
    expect((await query(E, 'select id from public.profiles where id = $1', [A]))).toHaveLength(0)
  })
})

describe('spec example 1: groceries shared by A and B only', () => {
  it('C and D have no obligation but still see the expense', async () => {
    const { flat } = await newFlat(A, [B, C, D])
    const exp = scalar(await rpc(A, 'create_expense', expenseArgs(flat)))

    const shares = await query(A, 'select user_id, share_paise from public.expense_shares where expense_id = $1', [exp])
    expect(shares.map((s) => [people[s.user_id], num(s.share_paise)]).sort()).toEqual([['A', 60000], ['B', 60000]])
    expect(await balances(C, flat)).toEqual({ A: 60000, B: -60000, C: 0, D: 0 })

    // Visible in the activity feed to every member, outsiders see nothing
    expect(await query(D, 'select id from public.expenses where id = $1', [exp])).toHaveLength(1)
    expect(await query(E, 'select id from public.expenses where id = $1', [exp])).toHaveLength(0)
    expect(await query(E, 'select id from public.expense_shares where expense_id = $1', [exp])).toHaveLength(0)
  })
})

describe('spec example 2: two expenses', () => {
  it('computes everyone’s net position and sums to zero', async () => {
    const { flat } = await newFlat(A, [B, C, D])
    await rpc(A, 'create_expense', expenseArgs(flat))
    await rpc(B, 'create_expense', expenseArgs(flat, {
      p_title: 'Electricity', p_amount_paise: 200000, p_category: 'electricity', p_paid_by: B,
      p_participants: parts(A, B, C, D),
    }))
    const bal = await balances(A, flat)
    expect(bal).toEqual({ A: 10000, B: 90000, C: -50000, D: -50000 })
    expect(Object.values(bal).reduce((a, b) => a + b, 0)).toBe(0)

    const pairs = await rpc(A, 'flat_pair_balances', { p_flat: flat })
    expect(pairs.map((p) => `${people[p.debtor]}->${people[p.creditor]}:${num(p.amount_paise)}`).sort())
      .toEqual(['B->A:10000', 'C->B:50000', 'D->B:50000'])
  })
})

describe('expense validation', () => {
  let flat
  beforeAll(async () => {
    flat = (await newFlat(A, [B, C])).flat
  })

  it('payer and participants are independent (A pays, B and C share)', async () => {
    await rpc(A, 'create_expense', expenseArgs(flat, { p_participants: parts(B, C) }))
    const bal = await balances(A, flat)
    expect(bal.A).toBeGreaterThanOrEqual(120000)
  })

  it('rejects non-member payer / participant, empty participants, outsiders', async () => {
    await expect(rpc(A, 'create_expense', expenseArgs(flat, { p_paid_by: E }))).rejects.toThrow(/payer/)
    await expect(rpc(A, 'create_expense', expenseArgs(flat, { p_participants: parts(A, E) }))).rejects.toThrow(/not a member/)
    await expect(rpc(A, 'create_expense', expenseArgs(flat, { p_participants: '[]' }))).rejects.toThrow(/at least one/)
    await expect(rpc(E, 'create_expense', expenseArgs(flat))).rejects.toThrow(/not a member/)
  })

  it('rejects bad amounts, categories and split inputs', async () => {
    await expect(rpc(A, 'create_expense', expenseArgs(flat, { p_amount_paise: 0 }))).rejects.toThrow()
    await expect(rpc(A, 'create_expense', expenseArgs(flat, { p_amount_paise: -5 }))).rejects.toThrow()
    await expect(rpc(A, 'create_expense', expenseArgs(flat, { p_category: 'gambling' }))).rejects.toThrow(/category/)
    await expect(rpc(A, 'create_expense', expenseArgs(flat, {
      p_split_type: 'custom', p_participants: JSON.stringify([{ user_id: A, value: 100 }, { user_id: B, value: 100 }]),
    }))).rejects.toThrow(/add up/)
    await expect(rpc(A, 'create_expense', expenseArgs(flat, {
      p_split_type: 'percentage', p_participants: JSON.stringify([{ user_id: A, value: 5000 }, { user_id: B, value: 4000 }]),
    }))).rejects.toThrow(/100%/)
    await expect(rpc(A, 'create_expense', expenseArgs(flat, { p_participants: parts(A, A) }))).rejects.toThrow(/more than once/)
  })

  it('a failed expense leaves nothing behind (atomic)', async () => {
    const before = (await db.query('select count(*)::int as n from public.expenses')).rows[0].n
    await expect(rpc(A, 'create_expense', expenseArgs(flat, { p_participants: parts(A, E) }))).rejects.toThrow()
    expect((await db.query('select count(*)::int as n from public.expenses')).rows[0].n).toBe(before)
  })

  it('rejects a receipt path outside the flat folder', async () => {
    await expect(rpc(A, 'create_expense', expenseArgs(flat, { p_receipt_path: `${uid(99)}/x.png` }))).rejects.toThrow(/receipt/)
    await rpc(A, 'create_expense', expenseArgs(flat, { p_receipt_path: `${flat}/x.png` }))
  })

  it('is idempotent: the same key never creates a second expense', async () => {
    const args = expenseArgs(flat)
    const first = scalar(await rpc(A, 'create_expense', args))
    const again = scalar(await rpc(A, 'create_expense', args))
    expect(again).toBe(first)
    const n = await query(A, 'select count(*)::int as n from public.expenses where idempotency_key = $1', [args.p_idempotency_key])
    expect(n[0].n).toBe(1)
    await expect(rpc(B, 'create_expense', args)).rejects.toThrow(/Duplicate/)
  })
})

describe('split types in the database', () => {
  it('stores rounding-safe shares for every split type', async () => {
    const { flat } = await newFlat(A, [B, C])
    const cases = [
      { type: 'equal', total: 10000, p: [{ user_id: A }, { user_id: B }, { user_id: C }] },
      { type: 'custom', total: 10000, p: [{ user_id: A, value: 1 }, { user_id: B, value: 9999 }] },
      { type: 'percentage', total: 10001, p: [{ user_id: A, value: 3333 }, { user_id: B, value: 3333 }, { user_id: C, value: 3334 }] },
      { type: 'shares', total: 10000, p: [{ user_id: A, value: 2 }, { user_id: B, value: 1 }, { user_id: C, value: 1 }] },
    ]
    for (const c of cases) {
      const id = scalar(await rpc(A, 'create_expense', expenseArgs(flat, {
        p_amount_paise: c.total, p_split_type: c.type, p_participants: JSON.stringify(c.p),
      })))
      const rows = await query(A, 'select share_paise from public.expense_shares where expense_id = $1', [id])
      expect(rows.reduce((s, r) => s + num(r.share_paise), 0)).toBe(c.total)
    }
  })

  it('SQL compute_shares matches the JavaScript implementation (randomised parity)', async () => {
    let seed = 42
    const rand = (n) => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed % n }
    const users = [A, B, C, D, E]
    for (let i = 0; i < 150; i += 1) {
      const type = ['equal', 'custom', 'percentage', 'shares'][rand(4)]
      const count = 1 + rand(5)
      const chosen = users.slice(0, count)
      const total = 1 + rand(2_000_000)
      let values
      if (type === 'equal') values = chosen.map(() => undefined)
      else if (type === 'shares') values = chosen.map(() => 1 + rand(5))
      else {
        // build values that sum to the target: total (custom) or 10000 (percentage)
        const target = type === 'custom' ? total : 10000
        if (target < count) continue
        const cuts = [0, ...Array.from({ length: count - 1 }, () => 1 + rand(target - 1)).sort((x, y) => x - y), target]
        values = cuts.slice(1).map((c, k) => c - cuts[k])
        if (values.some((v) => v < 1)) continue
      }
      const participants = chosen.map((userId, k) => ({ userId, value: values[k] }))
      let js
      try {
        js = computeShares({ totalPaise: total, splitType: type, participants })
      } catch {
        // JS rejects -> SQL must reject too
        await expect(db.query('select * from public.compute_shares($1, $2, $3)',
          [total, type, JSON.stringify(participants.map((p) => ({ user_id: p.userId, value: p.value })))])).rejects.toThrow()
        continue
      }
      const sql = (await db.query('select * from public.compute_shares($1, $2, $3) order by user_id',
        [total, type, JSON.stringify(participants.map((p) => ({ user_id: p.userId, value: p.value })))])).rows
      const fromSql = Object.fromEntries(sql.map((r) => [r.user_id, num(r.share_paise)]))
      const fromJs = Object.fromEntries(js.map((r) => [r.userId, r.sharePaise]))
      expect(fromSql).toEqual(fromJs)
    }
  })
})

describe('edit & delete', () => {
  it('editing replaces the old impact completely and is audited', async () => {
    const { flat } = await newFlat(A, [B, C])
    const exp = scalar(await rpc(A, 'create_expense', expenseArgs(flat)))
    expect(await balances(A, flat)).toEqual({ A: 60000, B: -60000, C: 0 })

    await rpc(A, 'update_expense', {
      p_expense_id: exp, p_title: 'Groceries v2', p_amount_paise: 90000, p_category: 'groceries', p_paid_by: C,
      p_split_type: 'equal', p_participants: parts(A, B, C), p_expense_date: '2026-03-02',
    })
    // C paid 900, everyone owes 300
    expect(await balances(A, flat)).toEqual({ A: -30000, B: -30000, C: 60000 })

    const logs = await query(A, "select action, before_data, after_data from public.activity_logs where entity_id = $1 order by created_at, id", [exp])
    const upd = logs.find((l) => l.action === 'expense.updated')
    expect(upd.before_data.amount_paise).toBe(120000)
    expect(upd.after_data.amount_paise).toBe(90000)
    expect(upd.after_data.shares).toHaveLength(3)
  })

  it('only the creator or an admin may edit/delete; other members may not', async () => {
    const { flat } = await newFlat(A, [B, C])
    const byB = scalar(await rpc(B, 'create_expense', expenseArgs(flat, { p_paid_by: B })))
    const edit = (id) => ({
      p_expense_id: id, p_title: 'x', p_amount_paise: 1000, p_category: 'other', p_paid_by: B,
      p_split_type: 'equal', p_participants: parts(B), p_expense_date: '2026-03-02',
    })
    await expect(rpc(C, 'update_expense', edit(byB))).rejects.toThrow(/creator|added this expense/)
    await expect(rpc(C, 'delete_expense', { p_expense_id: byB })).rejects.toThrow(/added this expense/)
    await expect(rpc(E, 'delete_expense', { p_expense_id: byB })).rejects.toThrow(/not a member/)
    await rpc(B, 'update_expense', edit(byB)) // creator
    await rpc(A, 'update_expense', { ...edit(byB), p_title: 'admin edit' }) // admin
  })

  it('stale edits are rejected (optimistic concurrency)', async () => {
    const { flat } = await newFlat(A, [B])
    const exp = scalar(await rpc(A, 'create_expense', expenseArgs(flat)))
    const edit = {
      p_expense_id: exp, p_title: 'x', p_amount_paise: 1000, p_category: 'other', p_paid_by: A,
      p_split_type: 'equal', p_participants: parts(A), p_expense_date: '2026-03-02',
    }
    await expect(rpc(A, 'update_expense', { ...edit, p_expected_updated_at: '2020-01-01T00:00:00Z' })).rejects.toThrow(/changed by someone else/)
  })

  it('deleting removes the balance impact but keeps the audit trail', async () => {
    const { flat } = await newFlat(A, [B])
    const exp = scalar(await rpc(A, 'create_expense', expenseArgs(flat)))
    await rpc(A, 'delete_expense', { p_expense_id: exp })
    expect(await balances(A, flat)).toEqual({ A: 0, B: 0 })
    expect(await query(A, 'select id from public.expenses where id = $1', [exp])).toHaveLength(0)
    await expect(rpc(A, 'delete_expense', { p_expense_id: exp })).rejects.toThrow(/not found/)
    const logs = await query(A, 'select action, before_data from public.activity_logs where entity_id = $1', [exp])
    expect(logs.map((l) => l.action).sort()).toEqual(['expense.created', 'expense.deleted'])
    expect(logs.find((l) => l.action === 'expense.deleted').before_data.amount_paise).toBe(120000)
  })
})

describe('settlements', () => {
  async function owing() {
    const { flat } = await newFlat(A, [B, C])
    await rpc(A, 'create_expense', expenseArgs(flat)) // B owes A 600
    return flat
  }
  const settle = (flat, over = {}) => ({
    p_flat_id: flat, p_paid_by: B, p_paid_to: A, p_amount_paise: 25000, p_method: 'upi',
    p_settled_on: '2026-03-05', p_idempotency_key: key(), ...over,
  })

  it('partial then full settlement clears the debt', async () => {
    const flat = await owing()
    await rpc(A, 'record_settlement', settle(flat))
    expect(await balances(A, flat)).toEqual({ A: 35000, B: -35000, C: 0 })
    await rpc(A, 'record_settlement', settle(flat, { p_amount_paise: 35000, p_method: 'cash' })) // receiver may record too
    expect(await balances(A, flat)).toEqual({ A: 0, B: 0, C: 0 })
    expect(await rpc(A, 'flat_pair_balances', { p_flat: flat })).toHaveLength(0)
  })

  it('is validated against what is actually outstanding', async () => {
    const flat = await owing()
    await expect(rpc(A, 'record_settlement', settle(flat, { p_amount_paise: 60001 }))).rejects.toThrow(/more than the outstanding/)
    await expect(rpc(A, 'record_settlement', settle(flat, { p_paid_by: A, p_paid_to: B }))).rejects.toThrow(/Nothing is owed/)
    await expect(rpc(C, 'record_settlement', settle(flat, { p_paid_by: C, p_paid_to: A }))).rejects.toThrow(/Nothing is owed/)
    await expect(rpc(A, 'record_settlement', settle(flat, { p_amount_paise: 0 }))).rejects.toThrow()
    await expect(rpc(B, 'record_settlement', settle(flat, { p_paid_to: B }))).rejects.toThrow(/yourself/)
    await expect(rpc(A, 'record_settlement', settle(flat, { p_method: 'bitcoin' }))).rejects.toThrow(/method/)
  })

  it('cannot record payments between two other people, or for outsiders', async () => {
    const flat = await owing()
    await expect(rpc(C, 'record_settlement', settle(flat))).rejects.toThrow(/only record payments you made or received/)
    await expect(rpc(E, 'record_settlement', settle(flat))).rejects.toThrow(/not a member/)
  })

  it('cannot be processed twice (idempotency) and cannot over-settle by repetition', async () => {
    const flat = await owing()
    const args = settle(flat, { p_amount_paise: 60000 })
    const id = scalar(await rpc(A, 'record_settlement', args))
    expect(scalar(await rpc(A, 'record_settlement', args))).toBe(id)
    expect((await query(B, 'select count(*)::int as n from public.settlements where flat_id = $1', [flat]))[0].n).toBe(1)
    await expect(rpc(A, 'record_settlement', settle(flat, { p_amount_paise: 100 }))).rejects.toThrow(/Nothing is owed/)
  })

  it('settlements cannot be edited or deleted by clients', async () => {
    const flat = await owing()
    const id = scalar(await rpc(A, 'record_settlement', settle(flat)))
    await expect(query(B, 'delete from public.settlements where id = $1', [id])).rejects.toThrow(/permission denied/)
    await expect(query(B, 'update public.settlements set amount_paise = 1 where id = $1', [id])).rejects.toThrow(/permission denied/)
  })

  it('payment history is visible to members only, newest first', async () => {
    const flat = await owing()
    await rpc(A, 'record_settlement', settle(flat, { p_amount_paise: 10000, p_settled_on: '2026-03-01' }))
    await rpc(A, 'record_settlement', settle(flat, { p_amount_paise: 20000, p_settled_on: '2026-03-04' }))
    const rows = await query(C, 'select amount_paise::int as a from public.settlements where flat_id = $1 order by settled_on desc', [flat])
    expect(rows.map((r) => r.a)).toEqual([20000, 10000]) // C is a member who was not part of the payments
    expect(await query(E, 'select id from public.settlements where flat_id = $1', [flat])).toHaveLength(0)
    await expect(rpc(E, 'flat_pair_balances', { p_flat: flat })).rejects.toThrow(/not a member/)
  })

  it('pair balances show every debt once, netted, and omit settled pairs', async () => {
    const { flat } = await newFlat(A, [B, C])
    await rpc(A, 'create_expense', expenseArgs(flat)) // B owes A 600
    await rpc(B, 'create_expense', expenseArgs(flat, { p_paid_by: B, p_participants: parts(A, B), p_amount_paise: 20000 })) // A owes B 100
    const pairs = await rpc(C, 'flat_pair_balances', { p_flat: flat })
    expect(pairs).toHaveLength(1)
    expect(pairs[0]).toMatchObject({ debtor: B, creditor: A, amount_paise: 50000 })
  })

  describe('reversals (007)', () => {
    const reverse = (id, over = {}) => ({ p_settlement_id: id, p_idempotency_key: key(), ...over })
    const sBalances = async (flat) => balances(A, flat)

    it('reversing a payment that cleared the debt restores it, and keeps both rows', async () => {
      const flat = await owing()
      const id = scalar(await rpc(A, 'record_settlement', settle(flat, { p_amount_paise: 60000 }))) // recorded by mistake
      expect(await sBalances(flat)).toEqual({ A: 0, B: 0, C: 0 })
      const rev = scalar(await rpc(A, 'reverse_settlement', reverse(id, { p_reason: 'Not actually paid' })))
      expect(await sBalances(flat)).toEqual({ A: 60000, B: -60000, C: 0 })
      const rows = await query(C, 'select id, paid_by, paid_to, amount_paise::int as amt, reverses_id, notes from public.settlements where flat_id = $1 order by created_at', [flat])
      expect(rows).toHaveLength(2)
      const r = rows.find((x) => x.id === rev)
      expect(r).toMatchObject({ paid_by: A, paid_to: B, amt: 60000, reverses_id: id, notes: 'Not actually paid' })
      expect(rows.find((x) => x.id === id).reverses_id).toBeNull() // the original is untouched
    })

    it('reversing a partial payment restores exactly that amount', async () => {
      const flat = await owing()
      const id = scalar(await rpc(A, 'record_settlement', settle(flat, { p_amount_paise: 25000 })))
      await rpc(A, 'reverse_settlement', reverse(id))
      expect(await sBalances(flat)).toEqual({ A: 60000, B: -60000, C: 0 })
    })

    it('can be done once only, and a reversal cannot itself be reversed', async () => {
      const flat = await owing()
      const id = scalar(await rpc(A, 'record_settlement', settle(flat)))
      const rev = scalar(await rpc(A, 'reverse_settlement', reverse(id)))
      await expect(rpc(A, 'reverse_settlement', reverse(id))).rejects.toThrow(/already been reversed/)
      await expect(rpc(A, 'reverse_settlement', reverse(rev))).rejects.toThrow(/cannot be reversed/)
      // after reversing, a corrected payment can be recorded normally
      await rpc(A, 'record_settlement', settle(flat, { p_amount_paise: 60000 }))
      expect(await sBalances(flat)).toEqual({ A: 0, B: 0, C: 0 })
    })

    it('is idempotent per request key, and a key cannot be reused for another payment', async () => {
      const flat = await owing()
      const id = scalar(await rpc(A, 'record_settlement', settle(flat)))
      const args = reverse(id)
      const first = scalar(await rpc(A, 'reverse_settlement', args))
      expect(scalar(await rpc(A, 'reverse_settlement', args))).toBe(first)
      expect((await query(A, 'select count(*)::int as n from public.settlements where reverses_id = $1', [id]))[0].n).toBe(1)
      const id2 = scalar(await rpc(A, 'record_settlement', settle(flat)))
      await expect(rpc(A, 'reverse_settlement', reverse(id2, { p_idempotency_key: args.p_idempotency_key }))).rejects.toThrow(/Duplicate request key/)
    })

    it('payer, receiver and admins may reverse; other members and outsiders may not', async () => {
      const flat = await owing()
      const mk = async () => scalar(await rpc(A, 'record_settlement', settle(flat, { p_amount_paise: 1000 })))
      await expect(rpc(C, 'reverse_settlement', reverse(await mk()))).rejects.toThrow(/payer, the receiver or a flat admin/)
      await expect(rpc(E, 'reverse_settlement', reverse(await mk()))).rejects.toThrow(/not a member/)
      await expect(rpc(B, 'reverse_settlement', reverse(await mk()))).rejects.toThrow(/Only the person who received this payment/) // payer (012)
      await rpc(A, 'reverse_settlement', reverse(await mk())) // receiver (also admin)
      await rpc(A, 'set_member_role', { p_flat: flat, p_user: C, p_role: 'admin' })
      await rpc(C, 'reverse_settlement', reverse(await mk())) // admin who is neither party
    })

    it('is blocked once either person has left the flat; records stay intact', async () => {
      const { flat } = await newFlat(A, [B])
      await rpc(A, 'create_expense', expenseArgs(flat))
      const id = scalar(await rpc(A, 'record_settlement', settle(flat, { p_amount_paise: 60000 })))
      await rpc(B, 'leave_flat', { p_flat: flat })
      await expect(rpc(A, 'reverse_settlement', reverse(id))).rejects.toThrow(/current members/)
      expect((await query(A, 'select id from public.settlements where flat_id = $1', [flat]))).toHaveLength(1)
    })

    it('is audit-logged and cannot be forged or altered by clients', async () => {
      const flat = await owing()
      const id = scalar(await rpc(A, 'record_settlement', settle(flat)))
      const rev = scalar(await rpc(A, 'reverse_settlement', reverse(id, { p_reason: 'oops' })))
      const logs = await query(A, "select actor_id, after_data from public.activity_logs where flat_id = $1 and action = 'settlement.reversed'", [flat])
      expect(logs).toHaveLength(1)
      expect(logs[0].actor_id).toBe(A) // the receiver undid it (012: only the receiver or an admin can)
      expect(logs[0].after_data).toMatchObject({ reversal_id: rev, reason: 'oops' })
      await expect(query(B, 'insert into public.settlements (flat_id, reverses_id) values ($1, $2)', [flat, id])).rejects.toThrow(/permission denied/)
      await expect(query(B, 'update public.settlements set reverses_id = null where id = $1', [rev])).rejects.toThrow(/permission denied/)
      await expect(query(B, 'delete from public.settlements where id = $1', [rev])).rejects.toThrow(/permission denied/)
      await expect(rpc(A, 'reverse_settlement', reverse(id, { p_settlement_id: '00000000-0000-4000-8000-0000000000ff' }))).rejects.toThrow(/not found/)
    })

    it('the database itself refuses a reversal row that does not mirror its original', async () => {
      const flat = await owing()
      const id = scalar(await rpc(A, 'record_settlement', settle(flat)))
      await expect(db.query(`insert into public.settlements (flat_id, paid_by, paid_to, amount_paise, method, settled_on, created_by, idempotency_key, reverses_id)
        values ($1, $2, $3, 1, 'cash', '2026-03-05', $2, $4, $5)`, [flat, A, B, key(), id])).rejects.toThrow(/mirror/)
    })
  })

  it('a former member is no longer a valid party to a payment', async () => {
    const { flat } = await newFlat(A, [B])
    await rpc(B, 'leave_flat', { p_flat: flat })
    await expect(rpc(A, 'record_settlement', settle(flat))).rejects.toThrow(/current members|Nothing is owed/)
  })
})

describe('membership rules', () => {
  it('cannot leave or be removed with a non-zero balance; can after settling', async () => {
    const { flat } = await newFlat(A, [B, C])
    const exp = scalar(await rpc(A, 'create_expense', expenseArgs(flat)))
    await expect(rpc(B, 'leave_flat', { p_flat: flat })).rejects.toThrow(/outstanding balance/)
    await expect(rpc(A, 'remove_member', { p_flat: flat, p_user: B })).rejects.toThrow(/outstanding balance/)
    await expect(rpc(A, 'leave_flat', { p_flat: flat })).rejects.toThrow(/outstanding balance/)

    await rpc(A, 'record_settlement', {
      p_flat_id: flat, p_paid_by: B, p_paid_to: A, p_amount_paise: 60000, p_method: 'cash',
      p_settled_on: '2026-03-05', p_idempotency_key: key(),
    })
    await rpc(B, 'leave_flat', { p_flat: flat })

    // history is intact, but B lost access
    expect(await query(B, 'select id from public.expenses where flat_id = $1', [flat])).toHaveLength(0)
    expect(await query(A, 'select id from public.expense_shares where expense_id = $1', [exp])).toHaveLength(2)
    await expect(rpc(B, 'create_expense', expenseArgs(flat, { p_paid_by: B }))).rejects.toThrow(/not a member/)
    // A cannot add B anymore, and an expense involving a former member is frozen
    await expect(rpc(A, 'create_expense', expenseArgs(flat))).rejects.toThrow(/members/)
    await expect(rpc(A, 'delete_expense', { p_expense_id: exp })).rejects.toThrow(/left the flat/)
    // B (settled, left) no longer appears in the list of balances
    expect(await balances(A, flat)).toEqual({ A: 0, C: 0 })
  })

  it('a former member can rejoin with a valid code', async () => {
    const { flat, code } = await newFlat(A, [B])
    await rpc(B, 'leave_flat', { p_flat: flat })
    await rpc(B, 'join_flat_by_code', { p_code: code })
    expect((await query(B, 'select role, status from public.flat_members where user_id = $1 and flat_id = $2', [B, flat]))[0])
      .toEqual({ role: 'member', status: 'active' })
  })

  it('a flat always keeps an admin; only admins manage members', async () => {
    const { flat } = await newFlat(A, [B, C])
    await expect(rpc(A, 'leave_flat', { p_flat: flat })).rejects.toThrow(/another member an admin/)
    await expect(rpc(A, 'set_member_role', { p_flat: flat, p_user: A, p_role: 'member' })).rejects.toThrow(/at least one admin/)
    await expect(rpc(B, 'set_member_role', { p_flat: flat, p_user: B, p_role: 'admin' })).rejects.toThrow(/admin/)
    await expect(rpc(B, 'remove_member', { p_flat: flat, p_user: C })).rejects.toThrow(/admin/)
    await expect(rpc(A, 'remove_member', { p_flat: flat, p_user: A })).rejects.toThrow(/Leave flat/)

    await rpc(A, 'set_member_role', { p_flat: flat, p_user: B, p_role: 'admin' })
    await rpc(A, 'leave_flat', { p_flat: flat })
    await rpc(B, 'remove_member', { p_flat: flat, p_user: C })
    expect((await query(B, "select count(*)::int as n from public.flat_members where flat_id = $1 and status = 'active'", [flat]))[0].n).toBe(1)
  })
})

describe('database-level integrity (even for privileged writers)', () => {
  it('rejects shares that do not add up, at commit', async () => {
    const { flat } = await newFlat(A, [B])
    await expect(db.transaction(async (tx) => {
      const { rows: [e] } = await tx.query(`insert into public.expenses (flat_id, title, amount_paise, category, paid_by,
        created_by, split_type, expense_date, idempotency_key) values ($1,'x',1000,'other',$2,$2,'equal','2026-01-01',$3) returning id`,
      [flat, A, key()])
      await tx.query('insert into public.expense_shares (expense_id, user_id, share_paise) values ($1,$2,400)', [e.id, A])
    })).rejects.toThrow(/must add up/)
  })

  it('rejects an expense with no participants, a non-member payer and a non-member participant', async () => {
    const { flat } = await newFlat(A, [B])
    const insertExpense = (tx, payer) => tx.query(`insert into public.expenses (flat_id, title, amount_paise, category, paid_by,
        created_by, split_type, expense_date, idempotency_key) values ($1,'x',1000,'other',$2,$3,'equal','2026-01-01',$4) returning id`,
    [flat, payer, A, key()])
    await expect(db.transaction(async (tx) => { await insertExpense(tx, A) })).rejects.toThrow(/at least one participant/)
    await expect(db.transaction(async (tx) => { await insertExpense(tx, E) })).rejects.toThrow(/payer is not a member/)
    await expect(db.transaction(async (tx) => {
      const { rows: [e] } = await insertExpense(tx, A)
      await tx.query('insert into public.expense_shares (expense_id, user_id, share_paise) values ($1,$2,1000)', [e.id, E])
    })).rejects.toThrow(/participant is not a member/)
  })

  it('activity_logs is append-only', async () => {
    const { flat } = await newFlat(A, [B])
    await expect(db.query('update public.activity_logs set action = $1 where flat_id = $2', ['x', flat])).rejects.toThrow(/append-only/)
    await expect(db.query('delete from public.activity_logs where flat_id = $1', [flat])).rejects.toThrow(/append-only/)
  })

  it('an expense cannot be moved to another flat', async () => {
    const f1 = (await newFlat(A, [B])).flat
    const f2 = (await newFlat(A, [B])).flat
    const exp = scalar(await rpc(A, 'create_expense', expenseArgs(f1)))
    await expect(db.query('update public.expenses set flat_id = $1 where id = $2', [f2, exp])).rejects.toThrow(/another flat/)
  })
})

describe('dashboard aggregates (006)', () => {
  const dash = async (user, flat, today = '2026-03-15', months = 6) =>
    (await rpc(user, 'flat_dashboard', { p_flat: flat, p_today: today, p_months: months }))[0].flat_dashboard

  it('computes totals, my share, owe/owed, months and categories in integer paise', async () => {
    const { flat } = await newFlat(A, [B, C])
    await rpc(A, 'create_expense', expenseArgs(flat, { p_expense_date: '2026-03-01' })) // 1200 groceries, A+B: 600 each
    await rpc(B, 'create_expense', expenseArgs(flat, {
      p_title: 'Electricity', p_amount_paise: 200000, p_category: 'electricity', p_paid_by: B,
      p_participants: parts(A, B, C), p_expense_date: '2026-02-10',
    })) // 2000 / 3 = 666.67 / 666.67 / 666.66 (the extra paisa goes to the lowest id)
    const a = await dash(A, flat)
    expect(a.total_paise).toBe(320000)
    expect(a.expense_count).toBe(2)
    expect(a.month_total_paise).toBe(120000) // only March
    expect(a.my_share_paise).toBe(60000 + 66667)
    expect(a.month_my_share_paise).toBe(60000)
    expect(a.months.map((m) => m.month)).toEqual(['2025-10', '2025-11', '2025-12', '2026-01', '2026-02', '2026-03'])
    expect(a.months.at(-1)).toEqual({ month: '2026-03', total_paise: 120000, my_share_paise: 60000 })
    expect(a.months.find((m) => m.month === '2026-02').total_paise).toBe(200000)
    expect(a.months.find((m) => m.month === '2026-01').total_paise).toBe(0) // zero-filled
    expect(a.categories.map((c) => [c.category, c.total_paise])).toEqual([['electricity', 200000], ['groceries', 120000]])

    // A is owed 600 by B, and owes B 666.67 -> net: A owes B 66.67 ... pairwise netting
    expect(a.owed_paise).toBe(0)
    expect(a.owe_paise).toBe(6667)
    const c = await dash(C, flat)
    expect(c.my_share_paise).toBe(66666)
    expect(c.my_share_paise).toBeLessThanOrEqual(c.total_paise)
    expect(c.owe_paise).toBe(66666) // C owes B
  })

  it('the sum of every member’s share equals the flat total (nothing lost to rounding)', async () => {
    const { flat } = await newFlat(A, [B, C, D])
    await rpc(A, 'create_expense', expenseArgs(flat, { p_amount_paise: 10001, p_participants: parts(A, B, C) }))
    await rpc(B, 'create_expense', expenseArgs(flat, { p_amount_paise: 777, p_paid_by: B, p_participants: parts(A, B, C, D) }))
    const total = (await dash(A, flat)).total_paise
    const mine = []
    for (const u of [A, B, C, D]) mine.push((await dash(u, flat)).my_share_paise) // sequential: one shared connection
    expect(mine.reduce((x, y) => x + y, 0)).toBe(total)
  })

  it('ignores deleted expenses and respects the window', async () => {
    const { flat } = await newFlat(A, [B])
    const keep = scalar(await rpc(A, 'create_expense', expenseArgs(flat, { p_expense_date: '2026-03-02' })))
    const gone = scalar(await rpc(A, 'create_expense', expenseArgs(flat, { p_amount_paise: 5000, p_expense_date: '2026-03-03' })))
    await rpc(A, 'create_expense', expenseArgs(flat, { p_amount_paise: 9000, p_expense_date: '2025-01-01' })) // outside 6-month window
    await rpc(A, 'delete_expense', { p_expense_id: gone })
    const d = await dash(A, flat)
    expect(d.total_paise).toBe(120000 + 9000) // all-time total still includes older expenses
    expect(d.month_total_paise).toBe(120000)
    expect(d.categories.reduce((s, c) => s + c.total_paise, 0)).toBe(120000) // window only
    expect(keep).toBeTruthy()
  })

  it('personal expenses show in my share but create no debt', async () => {
    const { flat } = await newFlat(A, [B])
    await rpc(A, 'create_expense', expenseArgs(flat, { p_participants: parts(A) }))
    const d = await dash(A, flat)
    expect(d.my_share_paise).toBe(120000)
    expect(d.owe_paise + d.owed_paise).toBe(0)
    expect((await dash(B, flat)).my_share_paise).toBe(0)
  })

  it('is members-only and validates the window', async () => {
    const { flat } = await newFlat(A, [B])
    await expect(rpc(E, 'flat_dashboard', { p_flat: flat, p_today: '2026-03-15', p_months: 6 })).rejects.toThrow(/not a member/)
    await expect(rpc(A, 'flat_dashboard', { p_flat: flat, p_today: '2026-03-15', p_months: 0 })).rejects.toThrow(/between 1 and 24/)
    await expect(rpc(A, 'flat_dashboard', { p_flat: flat, p_today: '2026-03-15', p_months: 99 })).rejects.toThrow(/between 1 and 24/)
  })
})

describe('receipt storage policies', () => {
  it('only members of the flat can read or upload receipts in its folder', async () => {
    const { flat } = await newFlat(A, [B])
    await db.query("insert into storage.objects (bucket_id, name) values ('receipts', $1)", [`${flat}/r1.png`])
    expect(await query(B, "select name from storage.objects where bucket_id = 'receipts'")).toHaveLength(1)
    expect(await query(E, "select name from storage.objects where bucket_id = 'receipts'")).toHaveLength(0)
    await query(A, "insert into storage.objects (bucket_id, name) values ('receipts', $1)", [`${flat}/r2.png`])
    await expect(query(E, "insert into storage.objects (bucket_id, name) values ('receipts', $1)", [`${flat}/r3.png`])).rejects.toThrow(/row-level security/)
    await expect(query(A, "insert into storage.objects (bucket_id, name) values ('receipts', 'not-a-uuid/x.png')")).rejects.toThrow(/row-level security/)
  })
})

describe('receipt clean-up (008)', () => {
  it('a user can delete only their own uploads, and only in their flat', async () => {
    const { flat } = await newFlat(A, [B])
    await query(A, "insert into storage.objects (bucket_id, name) values ('receipts', $1)", [`${flat}/mine.png`])
    await db.query("insert into storage.objects (bucket_id, name, owner) values ('receipts', $1, $2)", [`${flat}/bs.png`, B])
    await query(A, "delete from storage.objects where name = $1", [`${flat}/bs.png`]) // not A's: silently matches nothing
    expect(await query(B, "select name from storage.objects where name = $1", [`${flat}/bs.png`])).toHaveLength(1)
    await query(B, "delete from storage.objects where name = $1", [`${flat}/bs.png`])
    expect(await query(A, "select name from storage.objects where name = $1", [`${flat}/bs.png`])).toHaveLength(0)
    await query(A, "delete from storage.objects where name = $1", [`${flat}/mine.png`])
    expect(await query(A, "select name from storage.objects where name = $1", [`${flat}/mine.png`])).toHaveLength(0)
    await query(A, "insert into storage.objects (bucket_id, name) values ('receipts', $1)", [`${flat}/x.png`])
    await query(E, "delete from storage.objects where name = $1", [`${flat}/x.png`])
    expect(await query(A, "select name from storage.objects where name = $1", [`${flat}/x.png`])).toHaveLength(1)
  })
})

describe('randomised ledger: database matches the JavaScript model', () => {
  it('pair balances agree and always sum to zero', async () => {
    let seed = 7
    const rand = (n) => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed % n }
    const members = [A, B, C, D]
    const { flat } = await newFlat(A, [B, C, D])
    const types = ['equal', 'custom', 'percentage', 'shares']

    for (let i = 0; i < 25; i += 1) {
      const payer = members[rand(4)]
      const chosen = members.filter(() => rand(2) === 1)
      if (chosen.length === 0) chosen.push(members[rand(4)])
      const type = types[rand(4)]
      const total = 100 + rand(500000)
      let p
      if (type === 'equal') p = chosen.map((user_id) => ({ user_id }))
      else if (type === 'shares') p = chosen.map((user_id) => ({ user_id, value: 1 + rand(4) }))
      else {
        const target = type === 'custom' ? total : 10000
        const cuts = [0, ...Array.from({ length: chosen.length - 1 }, () => 1 + rand(target - 1)).sort((x, y) => x - y), target]
        const vals = cuts.slice(1).map((c, k) => c - cuts[k])
        if (vals.some((v) => v < 1)) continue
        p = chosen.map((user_id, k) => ({ user_id, value: vals[k] }))
      }
      await rpc(payer, 'create_expense', expenseArgs(flat, {
        p_paid_by: payer, p_amount_paise: total, p_split_type: type, p_participants: JSON.stringify(p),
      }))
    }
    // some partial settlements that are valid at the time
    for (let i = 0; i < 6; i += 1) {
      const pairs = await rpc(A, 'flat_pair_balances', { p_flat: flat })
      if (pairs.length === 0) break
      const pr = pairs[rand(pairs.length)]
      await rpc(pr.creditor, 'record_settlement', { // the receiver confirms (012)
        p_flat_id: flat, p_paid_by: pr.debtor, p_paid_to: pr.creditor,
        p_amount_paise: 1 + rand(num(pr.amount_paise)), p_method: 'upi', p_settled_on: '2026-03-10', p_idempotency_key: key(),
      })
    }
    // a deletion too
    const [victim] = await query(A, 'select id from public.expenses where flat_id = $1 limit 1', [flat])
    await rpc((await query(A, 'select created_by from public.expenses where id = $1', [victim.id]))[0].created_by, 'delete_expense', { p_expense_id: victim.id })

    const expenses = (await db.query(`select e.id, e.paid_by, e.amount_paise from public.expenses e where e.flat_id = $1 and e.deleted_at is null`, [flat])).rows
    const shareRows = (await db.query('select expense_id, user_id, share_paise from public.expense_shares')).rows
    const settlements = (await db.query('select paid_by, paid_to, amount_paise from public.settlements where flat_id = $1', [flat])).rows

    const js = computePairBalances({
      expenses: expenses.map((e) => ({
        paidBy: e.paid_by, amountPaise: num(e.amount_paise),
        shares: shareRows.filter((s) => s.expense_id === e.id).map((s) => ({ userId: s.user_id, sharePaise: num(s.share_paise) })),
      })),
      settlements: settlements.map((s) => ({ paidBy: s.paid_by, paidTo: s.paid_to, amountPaise: num(s.amount_paise) })),
    })
    const dbPairs = (await rpc(A, 'flat_pair_balances', { p_flat: flat }))
      .map((r) => ({ from: r.debtor, to: r.creditor, amountPaise: num(r.amount_paise) }))
    const norm = (ps) => ps.map((p) => `${p.from}>${p.to}:${p.amountPaise}`).sort()
    expect(norm(dbPairs)).toEqual(norm(js))

    const bal = await balances(A, flat)
    expect(Object.values(bal).reduce((a, b) => a + b, 0)).toBe(0)
  })
})

describe('reports (008)', () => {
  const rep = async (user, flat, over = {}) => (await rpc(user, 'flat_report', { p_flat: flat, p_from: '2026-01-01', p_to: '2026-03-31', ...over }))[0].flat_report
  async function seeded() {
    const { flat } = await newFlat(A, [B, C])
    await rpc(A, 'create_expense', expenseArgs(flat, { p_title: 'Jan rent', p_amount_paise: 300000, p_category: 'rent', p_expense_date: '2026-01-05', p_participants: parts(A, B, C) }))
    await rpc(B, 'create_expense', expenseArgs(flat, { p_title: 'Feb food', p_amount_paise: 90000, p_category: 'food', p_paid_by: B, p_expense_date: '2026-02-10', p_participants: parts(A, B) }))
    const gone = scalar(await rpc(A, 'create_expense', expenseArgs(flat, { p_title: 'Mar oops', p_amount_paise: 50000, p_category: 'other', p_expense_date: '2026-03-02' })))
    await rpc(A, 'delete_expense', { p_expense_id: gone })
    return flat
  }

  it('totals, monthly zero-filled buckets, categories, people and top expenses are right', async () => {
    const flat = await seeded()
    const r = await rep(A, flat)
    expect(r).toMatchObject({ granularity: 'month', total_paise: 390000, expense_count: 2, my_share_paise: 100000 + 45000 })
    expect(r.series.map((x) => [x.bucket, x.total_paise])).toEqual([['2026-01', 300000], ['2026-02', 90000], ['2026-03', 0]])
    expect(r.categories.map((c) => c.category)).toEqual(['rent', 'food'])
    const byUser = Object.fromEntries(r.people.map((p) => [p.user_id, p]))
    expect(byUser[A]).toMatchObject({ paid_paise: 300000, share_paise: 145000 })
    expect(byUser[B]).toMatchObject({ paid_paise: 90000, share_paise: 145000 })
    expect(byUser[C]).toMatchObject({ paid_paise: 0, share_paise: 100000 })
    expect(r.people.reduce((s, p) => s + p.paid_paise, 0)).toBe(r.total_paise)
    expect(r.people.reduce((s, p) => s + p.share_paise, 0)).toBe(r.total_paise) // shares always add up to the total
    expect(r.top_expenses[0].title).toBe('Jan rent')
  })

  it('is personal for my share, and supports category and payer filters', async () => {
    const flat = await seeded()
    expect((await rep(C, flat)).my_share_paise).toBe(100000)
    expect((await rep(A, flat, { p_category: 'food' }))).toMatchObject({ total_paise: 90000, expense_count: 1 })
    expect((await rep(A, flat, { p_paid_by: A }))).toMatchObject({ total_paise: 300000, expense_count: 1 })
    expect((await rep(A, flat, { p_from: '2026-02-01', p_to: '2026-02-28' })).total_paise).toBe(90000)
  })

  it('uses daily buckets for short ranges and validates the range', async () => {
    const flat = await seeded()
    const r = await rep(A, flat, { p_from: '2026-02-08', p_to: '2026-02-12' })
    expect(r.granularity).toBe('day')
    expect(r.series).toHaveLength(5)
    expect(r.series.find((x) => x.bucket === '2026-02-10').total_paise).toBe(90000)
    await expect(rep(A, flat, { p_from: '2026-04-01', p_to: '2026-03-01' })).rejects.toThrow(/on or before/)
    await expect(rep(A, flat, { p_from: '2000-01-01', p_to: '2026-03-01' })).rejects.toThrow(/10 years/)
    expect((await rep(A, flat, { p_from: '2030-01-01', p_to: '2030-01-31' })).total_paise).toBe(0)
  })

  it('is members only', async () => {
    const flat = await seeded()
    await expect(rep(E, flat)).rejects.toThrow(/not a member/)
  })
})

describe('delete_my_account (010)', () => {
  // Fresh people for every test: the shared A-E users carry balances from other tests.
  let next = 100
  const person = async (name) => {
    const id = uid(++next)
    await db.query('insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)', [id, `${name.toLowerCase()}${next}@example.com`, JSON.stringify({ full_name: name })])
    return id
  }
  const exp = (flat, payer, ids, amount, title = 'Shared') => rpc(payer, 'create_expense', {
    p_flat_id: flat, p_title: title, p_amount_paise: amount, p_category: 'groceries', p_paid_by: payer, p_split_type: 'equal',
    p_participants: parts(...ids), p_expense_date: '2026-03-01', p_idempotency_key: key(),
  })
  const pay = (flat, from, to, amt) => rpc(to, 'record_settlement', { p_flat_id: flat, p_paid_by: from, p_paid_to: to, p_amount_paise: amt, p_method: 'cash', p_settled_on: '2026-03-05', p_idempotency_key: key() })
  const snapshot = async (viewer, flat) => JSON.stringify(await query(viewer, `select e.id, e.title, e.amount_paise::text, e.paid_by, e.deleted_at,
      (select json_agg(json_build_object('u', s.user_id, 'p', s.share_paise::text) order by s.user_id) from public.expense_shares s where s.expense_id = e.id) as shares
      from public.expenses e where e.flat_id = $1 order by e.title`, [flat]))

  it('requires the exact confirmation word and a signed-in user', async () => {
    const [x, y] = [await person('X'), await person('Y')]
    await newFlat(x, [y])
    await expect(rpc(y, 'delete_my_account', { p_confirm: 'yes' })).rejects.toThrow(/Type DELETE/)
    await expect(rpc('', 'delete_my_account', { p_confirm: 'DELETE' })).rejects.toThrow()
  })

  it('is refused while money is owed or owing, and changes nothing', async () => {
    const [x, y] = [await person('X'), await person('Y')]
    const { flat } = await newFlat(x, [y])
    await exp(flat, x, [x, y], 120000) // Y owes X
    await expect(rpc(y, 'delete_my_account', { p_confirm: 'DELETE' })).rejects.toThrow(/outstanding balance in/)
    await expect(rpc(x, 'delete_my_account', { p_confirm: 'DELETE' })).rejects.toThrow(/outstanding balance in/)
    expect((await query(x, 'select status from public.flat_members where user_id = $1', [y]))[0].status).toBe('active')
    expect((await query(x, 'select full_name from public.profiles where id = $1', [y]))[0].full_name).toBe('Y')
  })

  it('is refused for the only admin of a flat that still has other members', async () => {
    const [x, y] = [await person('X'), await person('Y')]
    await newFlat(x, [y])
    await expect(rpc(x, 'delete_my_account', { p_confirm: 'DELETE' })).rejects.toThrow(/Make another member an admin/)
  })

  it('anonymises the person but leaves every record exactly as it was', async () => {
    const [x, y, z] = [await person('X'), await person('Y'), await person('Z')]
    const { flat } = await newFlat(x, [y, z])
    await exp(flat, x, [x, y], 120000, 'X paid')
    await pay(flat, y, x, 60000)
    await exp(flat, z, [y, z], 40000, 'Z paid') // Y owes Z 200
    await pay(flat, y, z, 20000)
    const before = await snapshot(x, flat)
    const settlementsBefore = JSON.stringify(await query(x, 'select id, paid_by, paid_to, amount_paise::text from public.settlements where flat_id = $1 order by id', [flat]))
    const logsBefore = (await query(x, 'select count(*)::int n from public.activity_logs where flat_id = $1', [flat]))[0].n

    await db.query('insert into auth.identities (user_id) values ($1)', [y])
    await db.query('insert into auth.sessions (user_id) values ($1)', [y])
    await db.query('insert into auth.refresh_tokens (user_id) values ($1)', [y])
    await db.query("update public.profiles set upi_id = 'y@upi', avatar_url = 'https://x.example/y.png' where id = $1", [y])
    await rpc(y, 'delete_my_account', { p_confirm: 'DELETE' })

    const p = (await query(x, 'select full_name, email, avatar_url, upi_id, deleted_at from public.profiles where id = $1', [y]))[0]
    expect(p).toMatchObject({ full_name: 'Deleted user', email: null, avatar_url: null, upi_id: null })
    expect(p.deleted_at).not.toBeNull()
    const u = (await db.query('select email, encrypted_password, banned_until from auth.users where id = $1', [y])).rows[0]
    expect(u.email).toBe(`deleted-${y}@deleted.invalid`)
    expect(u.encrypted_password).toBeNull()
    expect(String(u.banned_until)).toMatch(/infinity|Infinity|9999|275760/)
    for (const t of ['identities', 'sessions']) expect((await db.query(`select count(*)::int n from auth.${t} where user_id = $1`, [y])).rows[0].n).toBe(0)
    expect((await db.query('select count(*)::int n from auth.refresh_tokens where user_id = $1', [y])).rows[0].n).toBe(0)
    expect((await query(x, 'select status from public.flat_members where flat_id = $1 and user_id = $2', [flat, y]))[0].status).toBe('left')
    expect(await snapshot(x, flat)).toBe(before)
    expect(JSON.stringify(await query(x, 'select id, paid_by, paid_to, amount_paise::text from public.settlements where flat_id = $1 order by id', [flat]))).toBe(settlementsBefore)
    expect((await query(x, 'select count(*)::int n from public.activity_logs where flat_id = $1', [flat]))[0].n).toBeGreaterThan(logsBefore)
    const bal = await rpc(x, 'flat_member_balances', { p_flat: flat })
    expect(bal.every((r) => Number(r.balance_paise) === 0)).toBe(true)
    const log = await query(x, "select after_data from public.activity_logs where flat_id = $1 and action = 'member.left' and entity_id = $2", [flat, y])
    expect(log[0].after_data).toMatchObject({ reason: 'account_deleted' })
  })

  it('a deleted account cannot come back through a still-valid token', async () => {
    const [x, y] = [await person('X'), await person('Y')]
    const { flat } = await newFlat(x, [y])
    const code = scalar(await rpc(x, 'create_invitation', { p_flat: flat, p_days: 7, p_max_uses: 5 }))
    await rpc(y, 'delete_my_account', { p_confirm: 'DELETE' })
    await expect(rpc(y, 'delete_my_account', { p_confirm: 'DELETE' })).rejects.toThrow(/already been deleted/)
    await expect(query(y, "update public.profiles set full_name = 'Back' where id = $1", [y])).rejects.toThrow(/has been deleted/)
    await expect(rpc(y, 'create_flat', { p_name: 'Sneaky' })).rejects.toThrow(/has been deleted/)
    await expect(rpc(y, 'join_flat_by_code', { p_code: code })).rejects.toThrow(/has been deleted/)
  })

  it('revokes the invitations the person created', async () => {
    const [x, y, z] = [await person('X'), await person('Y'), await person('Z')]
    const { flat } = await newFlat(x, [y])
    await rpc(x, 'set_member_role', { p_flat: flat, p_user: y, p_role: 'admin' })
    const code = scalar(await rpc(y, 'create_invitation', { p_flat: flat, p_days: 7, p_max_uses: 5 }))
    await rpc(y, 'delete_my_account', { p_confirm: 'DELETE' })
    await expect(rpc(z, 'join_flat_by_code', { p_code: code })).rejects.toThrow()
  })

  it('a sole member can delete their account; the flat history remains', async () => {
    const x = await person('X')
    const { flat } = await newFlat(x, [])
    await exp(flat, x, [x], 5000)
    await rpc(x, 'delete_my_account', { p_confirm: 'DELETE' })
    expect((await db.query('select count(*)::int n from public.expenses where flat_id = $1', [flat])).rows[0].n).toBe(1)
  })
})

describe('monthly cycles, carry-forward and closed-cycle lock (012)', () => {
  let next = 500
  const person = async (name) => {
    const id = uid(++next)
    await db.query('insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)', [id, `${name.toLowerCase()}${next}@example.com`, JSON.stringify({ full_name: name })])
    return id
  }
  const spend = (flat, payer, ids, amount, date) => rpc(payer, 'create_expense', {
    p_flat_id: flat, p_title: `Spend ${date}`, p_amount_paise: amount, p_category: 'groceries', p_paid_by: payer, p_split_type: 'equal',
    p_participants: parts(...ids), p_expense_date: date, p_idempotency_key: key(),
  })
  const pay = (flat, from, to, amount, date, by = to) => rpc(by, 'record_settlement', {
    p_flat_id: flat, p_paid_by: from, p_paid_to: to, p_amount_paise: amount, p_method: 'upi', p_settled_on: date, p_idempotency_key: key(),
  })
  // { "debtor>creditor": paise } for easy comparison
  const pairsAt = async (viewer, flat, date) => Object.fromEntries((await rpc(viewer, 'flat_pair_balances_at', { p_flat: flat, p_as_of: date })).map((r) => [`${r.debtor}>${r.creditor}`, num(r.amount_paise)]))
  const pairsNow = async (viewer, flat) => Object.fromEntries((await rpc(viewer, 'flat_pair_balances', { p_flat: flat })).map((r) => [`${r.debtor}>${r.creditor}`, num(r.amount_paise)]))
  const memberSum = async (viewer, flat) => (await rpc(viewer, 'flat_member_balances', { p_flat: flat })).reduce((sum, r) => sum + num(r.balance_paise), 0)
  const lock = async (today) => db.exec(`set flatmate.lock = 'on'; set flatmate.today = '${today}'`)
  const unlock = async () => db.exec("set flatmate.lock = 'off'; set flatmate.today = ''")

  it('cycles run from the 8th to the 7th (including the year change)', async () => {
    const cases = [['2026-01-07', '2025-12-08'], ['2026-01-08', '2026-01-08'], ['2026-02-07', '2026-01-08'], ['2026-02-08', '2026-02-08'],
      ['2026-03-31', '2026-03-08'], ['2026-12-31', '2026-12-08'], ['2026-01-01', '2025-12-08'], ['2024-03-07', '2024-02-08']]
    for (const [day, start] of cases) {
      const got = (await db.query('select public._cycle_start($1::date)::text as s', [day])).rows[0].s
      expect(`${day} -> ${got}`).toBe(`${day} -> ${start}`)
    }
  })

  it('the spec example: partial payment, carry-forward, more payments, fully paid, history unchanged', async () => {
    const [me, rahul, amit] = [await person('Me'), await person('Rahul'), await person('Amit')]
    const { flat } = await newFlat(me, [rahul, amit])
    // Cycle 1 (8 Jan – 7 Feb): I owe Rahul 2,000 · Rahul owes Amit 1,000 · Amit owes me 1,000
    await spend(flat, rahul, [me, rahul], 400000, '2026-01-10')
    await spend(flat, amit, [rahul, amit], 200000, '2026-01-15')
    await spend(flat, me, [me, amit], 200000, '2026-01-20')
    expect(await pairsNow(me, flat)).toEqual({ [`${me}>${rahul}`]: 200000, [`${rahul}>${amit}`]: 100000, [`${amit}>${me}`]: 100000 })

    // I pay Rahul 1,000 on 3 Feb (confirmed by Rahul): 1,000 remains
    await pay(flat, me, rahul, 100000, '2026-02-03')
    const closing1 = await pairsAt(me, flat, '2026-02-07')
    expect(closing1).toEqual({ [`${me}>${rahul}`]: 100000, [`${rahul}>${amit}`]: 100000, [`${amit}>${me}`]: 100000 })

    // Cycle 2 (8 Feb – 7 Mar): the unpaid 1,000 carries forward; a new expense adds to it, it does not replace it
    expect(await pairsAt(me, flat, '2026-02-07')).toEqual(closing1) // opening of cycle 2 = closing of cycle 1
    await spend(flat, rahul, [me, rahul], 60000, '2026-02-15') // I owe Rahul another 300
    expect((await pairsNow(me, flat))[`${me}>${rahul}`]).toBe(130000)

    // Payments on any date, several of them, partial then full
    await pay(flat, me, rahul, 50000, '2026-02-20')
    expect((await pairsNow(me, flat))[`${me}>${rahul}`]).toBe(80000)
    await expect(pay(flat, me, rahul, 80001, '2026-02-21')).rejects.toThrow(/more than the outstanding/)
    await pay(flat, me, rahul, 80000, '2026-02-25')
    expect((await pairsNow(me, flat))[`${me}>${rahul}`]).toBeUndefined() // fully paid: the pair disappears (zero)
    expect(await pairsNow(me, flat)).toEqual({ [`${rahul}>${amit}`]: 100000, [`${amit}>${me}`]: 100000 }) // others untouched

    // History: cycle 1's closing balances are exactly as before; member balances always sum to zero
    expect(await pairsAt(me, flat, '2026-02-07')).toEqual(closing1)
    expect(await memberSum(me, flat)).toBe(0)
    // ...and "as of" any day equals "now" once nothing later exists
    expect(await pairsAt(me, flat, '2099-12-31')).toEqual(await pairsNow(me, flat))
  })

  it('balances as of a date: members only, a date is required', async () => {
    const [x, y] = [await person('X'), await person('Y')]
    const { flat } = await newFlat(x, [y])
    await spend(flat, x, [x, y], 10000, '2026-01-10')
    expect(await pairsAt(y, flat, '2026-01-09')).toEqual({}) // before the expense
    expect(await pairsAt(y, flat, '2026-01-10')).toEqual({ [`${y}>${x}`]: 5000 })
    await expect(pairsAt(E, flat, '2026-01-10')).rejects.toThrow()
    await expect(rpc(x, 'flat_pair_balances_at', { p_flat: flat, p_as_of: null })).rejects.toThrow(/Choose a date/)
  })

  it('locks closed cycles: expenses (add, edit, delete) and payments', async () => {
    const [x, y] = [await person('X'), await person('Y')]
    const { flat } = await newFlat(x, [y])
    const old = scalar(await spend(flat, x, [x, y], 10000, '2026-03-07')) // created while unlocked
    try {
      await lock('2026-03-15') // current cycle 8 Mar – 7 Apr, grace over
      await expect(spend(flat, x, [x, y], 10000, '2026-03-07')).rejects.toThrow(/closed monthly cycle.*8 Mar 2026/)
      expect(scalar(await spend(flat, x, [x, y], 10000, '2026-03-08'))).toBeTruthy()
      await expect(rpc(x, 'update_expense', {
        p_expense_id: old, p_title: 'Edited', p_amount_paise: 10000, p_category: 'groceries', p_paid_by: x, p_split_type: 'equal',
        p_participants: parts(x, y), p_expense_date: '2026-03-10',
      })).rejects.toThrow(/closed monthly cycle/)
      await expect(rpc(x, 'delete_expense', { p_expense_id: old })).rejects.toThrow(/closed monthly cycle/)
      // payments: not in a closed cycle, not in the future, fine on any open date
      await expect(pay(flat, y, x, 1000, '2026-03-07')).rejects.toThrow(/closed monthly cycle/)
      await expect(pay(flat, y, x, 1000, '2026-03-16')).rejects.toThrow(/future/)
      expect(scalar(await pay(flat, y, x, 1000, '2026-03-12'))).toBeTruthy()
      // a new expense can't be moved back into a closed cycle either
      const fresh = scalar(await spend(flat, x, [x, y], 2000, '2026-03-09'))
      await expect(rpc(x, 'update_expense', {
        p_expense_id: fresh, p_title: 'Moved', p_amount_paise: 2000, p_category: 'groceries', p_paid_by: x, p_split_type: 'equal',
        p_participants: parts(x, y), p_expense_date: '2026-03-01',
      })).rejects.toThrow(/closed monthly cycle/)
    } finally { await unlock() }
  })

  it('grace period: the previous cycle stays open until the 10th', async () => {
    const [x, y] = [await person('X'), await person('Y')]
    const { flat } = await newFlat(x, [y])
    try {
      for (const today of ['2026-03-08', '2026-03-09', '2026-03-10']) {
        await lock(today)
        expect(scalar(await spend(flat, x, [x, y], 1000, '2026-02-20'))).toBeTruthy()
        await expect(spend(flat, x, [x, y], 1000, '2026-02-07')).rejects.toThrow(/8 Feb 2026/) // the cycle before is still locked
      }
      await lock('2026-03-11')
      await expect(spend(flat, x, [x, y], 1000, '2026-02-20')).rejects.toThrow(/8 Mar 2026/)
    } finally { await unlock() }
  })

  it('correcting a payment from a closed cycle is allowed and leaves that cycle unchanged', async () => {
    const [x, y] = [await person('X'), await person('Y')]
    const { flat } = await newFlat(x, [y])
    await spend(flat, x, [x, y], 20000, '2026-01-10')
    const paid = scalar(await pay(flat, y, x, 5000, '2026-01-20'))
    const closing = await pairsAt(x, flat, '2026-02-07')
    try {
      await db.exec("set flatmate.lock = 'on'; set flatmate.today = ''") // the real date: January is long closed
      await rpc(x, 'reverse_settlement', { p_settlement_id: paid, p_idempotency_key: key(), p_reason: 'Wrong amount' })
    } finally { await unlock() }
    expect(await pairsAt(x, flat, '2026-02-07')).toEqual(closing) // the closed cycle is unchanged
    expect((await pairsNow(x, flat))[`${y}>${x}`]).toBe(10000) // the correction counts from today
  })

  it('only the receiver can confirm a payment; only the receiver or an admin can undo it', async () => {
    const [x, y, z] = [await person('X'), await person('Y'), await person('Z')]
    const { flat } = await newFlat(x, [y, z]) // x is the admin
    await spend(flat, y, [x, y, z], 30000, '2026-01-10') // x and z each owe y 100
    await expect(pay(flat, x, y, 5000, '2026-01-11', x)).rejects.toThrow(/Only the person who received the money/) // the payer can't
    await expect(pay(flat, z, y, 5000, '2026-01-11', x)).rejects.toThrow(/only record payments you made or received/) // nor a bystander
    const fromZ = scalar(await pay(flat, z, y, 5000, '2026-01-11', y)) // the receiver can
    const fromX = scalar(await pay(flat, x, y, 4000, '2026-01-11', y))
    await expect(rpc(z, 'reverse_settlement', { p_settlement_id: fromZ, p_idempotency_key: key() })).rejects.toThrow(/Only the person who received this payment/)
    await rpc(y, 'reverse_settlement', { p_settlement_id: fromZ, p_idempotency_key: key() }) // the receiver can undo
    await rpc(x, 'reverse_settlement', { p_settlement_id: fromX, p_idempotency_key: key() }) // an admin can too (here also the payer)
    expect(await pairsNow(y, flat)).toEqual({ [`${x}>${y}`]: 10000, [`${z}>${y}`]: 10000 })
    expect(await memberSum(y, flat)).toBe(0)
  })

  it('the "today" and lock switches only work outside the app (never for API requests)', async () => {
    await db.exec(`do $$ begin if not exists (select 1 from pg_roles where rolname = 'authenticator') then create role authenticator login; end if; end $$;
      grant execute on function public._flat_today() to authenticator;
      grant execute on function public._cycle_lock_active() to authenticator`)
    try {
      await db.exec("set flatmate.today = '2000-01-01'; set flatmate.lock = 'off'")
      expect((await db.query('select public._flat_today()::text t, public._cycle_lock_active() l')).rows[0]).toEqual({ t: '2000-01-01', l: false })
      await db.exec('set session authorization authenticator')
      const real = (await db.query("select public._flat_today()::text t, public._cycle_lock_active() l, ((now() at time zone 'Asia/Kolkata')::date)::text r")).rows[0]
      expect(real.l).toBe(true)
      expect(real.t).toBe(real.r)
    } finally {
      await db.exec('set session authorization postgres') // PGlite ignores RESET SESSION AUTHORIZATION
      await db.exec('revoke execute on function public._flat_today() from authenticator')
      await db.exec('revoke execute on function public._cycle_lock_active() from authenticator')
      await unlock()
    }
  })
})

describe('new activity while away (013)', () => {
  let next = 700
  const person = async (name) => {
    const id = uid(++next)
    await db.query('insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)', [id, `${name.toLowerCase()}${next}@example.com`, JSON.stringify({ full_name: name })])
    return id
  }
  const add = async (flat, by, title, ids) => scalar(await rpc(by, 'create_expense', {
    p_flat_id: flat, p_title: title, p_amount_paise: 30000, p_category: 'groceries', p_paid_by: by, p_split_type: 'equal',
    p_participants: parts(...ids), p_expense_date: '2026-03-01', p_idempotency_key: key(),
  }))
  const unread = async (who, flat) => (await rpc(who, 'flat_unread_activity', { p_flat: flat })).map((r) => r.expense_id)
  const markRead = async (who, flat, ids) => scalar(await rpc(who, 'mark_activity_read', { p_flat: flat, p_expense_ids: ids }))
  // Pretend the member joined a moment ago (the baseline is "now" at join; tests run within the same instant).
  const joinedBefore = (flat, who) => db.query("update public.flat_members set activity_since = now() - interval '1 hour', joined_at = now() - interval '1 hour' where flat_id = $1 and user_id = $2", [flat, who])

  it('Rahul adds 5 while Aman is away: Aman sees all 5, newest first; Rahul sees none of his own', async () => {
    const [rahul, aman] = [await person('Rahul'), await person('Aman')]
    const { flat } = await newFlat(rahul, [aman])
    await joinedBefore(flat, aman); await joinedBefore(flat, rahul)
    const ids = []
    for (let i = 1; i <= 5; i++) ids.push(await add(flat, rahul, `R${i}`, [rahul, aman]))
    const list = await unread(aman, flat)
    expect(list).toHaveLength(5)
    expect(new Set(list)).toEqual(new Set(ids))
    expect(await unread(rahul, flat)).toEqual([]) // the creator is never notified
  })

  it('viewing marks exactly what was shown; something added meanwhile stays unread; no duplicates', async () => {
    const [rahul, aman] = [await person('Rahul'), await person('Aman')]
    const { flat } = await newFlat(rahul, [aman])
    await joinedBefore(flat, aman)
    const e1 = await add(flat, rahul, 'one', [rahul, aman])
    const e2 = await add(flat, rahul, 'two', [rahul])
    const shown = await unread(aman, flat)
    const e3 = await add(flat, rahul, 'three', [rahul, aman]) // saved while Aman's page was loading
    expect(await markRead(aman, flat, shown)).toBe(2)
    expect(await unread(aman, flat)).toEqual([e3])
    expect(await markRead(aman, flat, shown)).toBe(0) // marking again changes nothing
    expect(await markRead(aman, flat, [e3])).toBe(1)
    expect(await unread(aman, flat)).toEqual([])
    expect(shown.sort()).toEqual([e1, e2].sort()) // includes expenses Aman isn't part of: it's flat activity
  })

  it('read state is per person: one flatmate reading does not clear it for another', async () => {
    const [rahul, aman, neha] = [await person('Rahul'), await person('Aman'), await person('Neha')]
    const { flat } = await newFlat(rahul, [aman, neha])
    await joinedBefore(flat, aman); await joinedBefore(flat, neha)
    const e1 = await add(flat, rahul, 'one', [rahul, aman, neha])
    await markRead(aman, flat, [e1])
    expect(await unread(aman, flat)).toEqual([])
    expect(await unread(neha, flat)).toEqual([e1])
  })

  it('deleted expenses stop being "new"; expenses from before joining never are', async () => {
    const [rahul, aman, late] = [await person('Rahul'), await person('Aman'), await person('Late')]
    const { flat, code } = await newFlat(rahul, [aman])
    await joinedBefore(flat, aman)
    const old = await add(flat, rahul, 'before late joined', [rahul, aman])
    await rpc(late, 'join_flat_by_code', { p_code: code })
    expect(await unread(late, flat)).toEqual([]) // history before joining is not "new"
    const gone = await add(flat, rahul, 'to delete', [rahul, aman])
    await rpc(rahul, 'delete_expense', { p_expense_id: gone })
    expect(await unread(aman, flat)).toEqual([old])
  })

  it('outsiders and former members get nothing and cannot mark anything', async () => {
    const [rahul, aman, outsider] = [await person('Rahul'), await person('Aman'), await person('Out')]
    const { flat } = await newFlat(rahul, [aman])
    await joinedBefore(flat, aman)
    const e1 = await add(flat, rahul, 'one', [rahul]) // Aman owes nothing, so he is free to leave below
    await expect(unread(outsider, flat)).rejects.toThrow(/not a member/)
    await expect(markRead(outsider, flat, [e1])).rejects.toThrow(/not a member/)
    await rpc(aman, 'leave_flat', { p_flat: flat })
    await expect(unread(aman, flat)).rejects.toThrow(/not a member/)
  })

  it('ids from another flat are ignored, and the read list cannot be read or written directly', async () => {
    const [rahul, aman] = [await person('Rahul'), await person('Aman')]
    const { flat } = await newFlat(rahul, [aman])
    const { flat: other } = await newFlat(rahul)
    const foreign = await add(other, rahul, 'elsewhere', [rahul])
    expect(await markRead(aman, flat, [foreign])).toBe(0)
    await expect(query(aman, 'select * from public.expense_reads')).rejects.toThrow(/permission denied/)
    await expect(query(aman, 'insert into public.expense_reads (expense_id, user_id) values ($1, $2)', [foreign, aman])).rejects.toThrow(/permission denied/)
  })

  it('rejects absurd batches', async () => {
    const [rahul] = [await person('Rahul')]
    const { flat } = await newFlat(rahul)
    const many = Array.from({ length: 501 }, (_, i) => uid(90000 + i))
    await expect(markRead(rahul, flat, many)).rejects.toThrow(/Too many/)
    expect(await markRead(rahul, flat, [])).toBe(0)
  })
})

describe('security audit (catalog checks)', () => {
  it('profile photo links must be https', async () => {
    for (const bad of ['javascript:alert(1)', 'http://x.example/a.png', 'data:image/png;base64,AAAA', 'https://x.example/a b.png']) {
      await expect(query(A, 'update public.profiles set avatar_url = $2 where id = $1', [A, bad])).rejects.toThrow(/profiles_avatar_https/)
    }
    await query(A, "update public.profiles set avatar_url = 'https://x.example/a.png' where id = $1", [A])
    await query(A, 'update public.profiles set avatar_url = null where id = $1', [A])
  })

  it('every public table has Row Level Security enabled', async () => {
    const rows = (await db.query("select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity")).rows
    expect(rows.map((r) => r.relname)).toEqual([])
  })

  it('the anonymous role has no table or function access in public', async () => {
    const tables = (await db.query("select table_name, privilege_type from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public'")).rows
    expect(tables).toEqual([])
    const fns = (await db.query("select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')")).rows
    expect(fns.map((r) => r.proname)).toEqual([])
  })

  it('signed-in clients can only SELECT from tables (plus editing three profile columns)', async () => {
    const grants = (await db.query("select table_name, privilege_type from information_schema.role_table_grants where grantee = 'authenticated' and table_schema = 'public' and privilege_type <> 'SELECT'")).rows
    expect(grants).toEqual([])
    const cols = (await db.query("select column_name from information_schema.column_privileges where grantee = 'authenticated' and table_schema = 'public' and privilege_type = 'UPDATE' order by 1")).rows
    expect(cols.map((r) => r.column_name)).toEqual(['avatar_url', 'full_name', 'upi_id'])
  })

  it('no policy allows a client to write, except editing your own profile', async () => {
    const rows = (await db.query("select tablename, policyname, cmd from pg_policies where schemaname = 'public' and cmd not in ('SELECT')")).rows
    expect(rows.map((r) => `${r.tablename}.${r.policyname}`)).toEqual(['profiles.profiles_update_own'])
  })

  it('every SECURITY DEFINER function pins its search_path', async () => {
    const rows = (await db.query("select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prosecdef and not coalesce(p.proconfig::text ilike '%search_path%', false)")).rows
    expect(rows.map((r) => r.proname)).toEqual([])
  })

  it('internal helpers (underscore-prefixed) and trigger functions are not callable by clients', async () => {
    const rows = (await db.query("select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and (p.proname like '\\_%' or p.prorettype = 'trigger'::regtype) and has_function_privilege('authenticated', p.oid, 'execute')")).rows
    expect(rows.map((r) => r.proname)).toEqual([])
  })

  it('the full list of client-callable functions is exactly the reviewed one', async () => {
    const rows = (await db.query("select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and has_function_privilege('authenticated', p.oid, 'execute') order by 1")).rows
    expect(rows.map((r) => r.proname)).toEqual([
      'compute_shares', 'create_expense', 'create_flat', 'create_invitation', 'delete_expense', 'delete_my_account', 'flat_dashboard',
      'flat_member_balances', 'flat_pair_balances', 'flat_pair_balances_at', 'flat_report', 'flat_unread_activity', 'is_flat_admin', 'is_flat_member', 'join_flat_by_code', 'leave_flat',
      'mark_activity_read', 'preview_invitation', 'receipt_flat_id', 'record_settlement', 'remove_member', 'rename_flat', 'reverse_settlement',
      'revoke_invitation', 'set_member_role', 'shares_flat_with', 'update_expense',
    ])
  })
})

describe('test-data cleanup script (maintenance)', () => {
  it('removes only the throwaway test accounts and their flats, never real people', async () => {
    const sql = readFileSync(join(MIGRATIONS, '..', 'maintenance', 'cleanup_test_data.sql'), 'utf8')
    const addUser = async (n, email, name) => {
      const id = uid(n)
      await db.query('insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)', [id, email, JSON.stringify({ full_name: name })])
      return id
    }
    const t1 = await addUser(901, 'flatmate.e2e.123.a@example.com', 'T1')
    const t2 = await addUser(902, 'flatmate.smoke.5.b@example.com', 'T2')
    const real = await addUser(903, 'real.person@example.com', 'Real')
    const realCom = await addUser(904, 'flatmate.e2e.9@gmail.com', 'Lookalike')
    const tFlat = scalar(await rpc(t1, 'create_flat', { p_name: 'Test flat' }))
    const code = scalar(await rpc(t1, 'create_invitation', { p_flat: tFlat }))
    await rpc(t2, 'join_flat_by_code', { p_code: code })
    await rpc(t1, 'create_expense', { p_flat_id: tFlat, p_title: 'x', p_amount_paise: 1000, p_category: 'other', p_paid_by: t1, p_split_type: 'equal',
      p_participants: parts(t1, t2), p_expense_date: '2026-03-01', p_idempotency_key: key() })
    const rFlat = scalar(await rpc(real, 'create_flat', { p_name: 'Real flat' }))
    await rpc(real, 'create_expense', { p_flat_id: rFlat, p_title: 'keep', p_amount_paise: 500, p_category: 'other', p_paid_by: real, p_split_type: 'equal',
      p_participants: parts(real), p_expense_date: '2026-03-01', p_idempotency_key: key() })
    // a real person who deleted their account keeps their history, so they must NOT be removed
    const gone = await addUser(905, 'someone@example.com', 'Gone')
    const rcode = scalar(await rpc(real, 'create_invitation', { p_flat: rFlat }))
    await rpc(gone, 'join_flat_by_code', { p_code: rcode })
    await rpc(gone, 'delete_my_account', { p_confirm: 'DELETE' })

    // the preview part is read-only and runs first
    const [preview, ...rest] = sql.split('-- ---------- PART 2')
    const rows = (await db.query(preview.slice(preview.indexOf('with test_users')))).rows
    expect(Number(rows[0].test_accounts)).toBe(2)
    expect(Number(rows[0].test_flats)).toBe(1)
    await db.exec('begin;' + rest.join('').split('begin;')[1])

    const left = (await db.query('select id from auth.users where id = any($1)', [[t1, t2, real, realCom, gone]])).rows.map((r) => r.id)
    expect(left.sort()).toEqual([real, realCom, gone].sort())
    expect((await db.query('select count(*)::int n from public.flats where id = $1', [tFlat])).rows[0].n).toBe(0)
    expect((await db.query('select count(*)::int n from public.expenses where flat_id = $1', [tFlat])).rows[0].n).toBe(0)
    expect((await db.query('select count(*)::int n from public.expenses where flat_id = $1', [rFlat])).rows[0].n).toBe(1) // real history untouched
    expect((await db.query('select count(*)::int n from public.profiles where id = $1 and deleted_at is not null', [gone])).rows[0].n).toBe(1)
  })
})
