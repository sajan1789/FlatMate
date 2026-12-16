/**
 * Smoke test against a REAL Supabase project, using only the public key
 * (exactly what the browser has). Run:  npm run smoke
 * Needs "Confirm email" OFF. Creates throwaway @example.com users + a flat.
 *
 * Since migration 012: every date is inside the currently open monthly cycle (closed cycles are locked),
 * and payments are confirmed by the person who RECEIVED them.
 */
import { createClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'
import { INVITATIONS_SELECT, MEMBERS_SELECT, MY_FLATS_SELECT } from '../src/services/flatQueries.js'
import { SETTLEMENTS_SELECT } from '../src/services/settlementQueries.js'
import { EXPENSE_SELECT, MY_EXPENSES_SELECT } from '../src/services/expenseQueries.js'

// The 8th→7th cycle rule with the grace period to the 10th, written out independently of the app (the database enforces it).
const addDays = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10) }
const cycleStart = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, d >= 8 ? m - 1 : m - 2, 8)).toISOString().slice(0, 10) }
const earliestOpenDate = (today) => { const s = cycleStart(today); return today <= addDays(s, 2) ? cycleStart(addDays(s, -1)) : s }

// Dates inside the open cycle (India time, like the database): D1 < D2 < D3 <= TODAY
const TODAY = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10)
const D1 = earliestOpenDate(TODAY)
const D2 = addDays(D1, 1)
const D3 = addDays(D1, 2)
const CLOSED = addDays(D1, -1) // the last day of a locked cycle
const FUTURE = addDays(TODAY, 1)

const url = process.env.VITE_SUPABASE_URL
const key = process.env.VITE_SUPABASE_ANON_KEY
if (!url || !key) { console.error('Missing VITE_SUPABASE_* (run via npm run smoke)'); process.exit(2) }

const results = []
const check = (name, ok, detail = '') => {
  results.push(ok)
  console.log(`${ok ? '  PASS' : '  FAIL'}  ${name}${ok ? '' : `  -> ${detail}`}`)
}
const client = () => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
const run = Date.now()
const password = `Sm0ke-${randomUUID()}`

async function signUp(tag) {
  const c = client()
  const { data, error } = await c.auth.signUp({
    email: `flatmate.smoke.${run}.${tag}@example.com`, password, options: { data: { full_name: `Smoke ${tag}` } },
  })
  return { c, user: data?.user, session: data?.session, error }
}
const expectErr = async (name, promise, pattern) => {
  const { data, error } = await promise
  check(name, Boolean(error) && (!pattern || pattern.test(`${error.message} ${error.code ?? ''}`)), error ? error.message : `unexpectedly succeeded: ${JSON.stringify(data)?.slice(0, 80)}`)
}
const ok = async (name, promise) => {
  const { data, error } = await promise
  check(name, !error, error?.message)
  return data
}
const parts = (...ids) => ids.map((user_id) => ({ user_id }))
const expenseArgs = (flat, a, over = {}) => ({
  p_flat_id: flat, p_title: 'Groceries', p_amount_paise: 120000, p_category: 'groceries', p_paid_by: a,
  p_split_type: 'equal', p_participants: parts(a), p_expense_date: D1, p_idempotency_key: randomUUID(), ...over,
})

console.log(`Dates used (open cycle, India time): ${D1}, ${D2}, ${D3}, today ${TODAY}`)
// Is migration 012 applied? (a missing function answers "could not find the function")
const HAS_012 = await (async () => {
  const r = await client().rpc('flat_pair_balances_at', { p_flat: '00000000-0000-4000-8000-000000000000', p_as_of: TODAY })
  return !(r.error && /could not find the function|schema cache/i.test(r.error.message))
})()
if (!HAS_012) console.log('NOTE  migration 012 is not applied: its checks are skipped (run supabase/migrations/012_monthly_cycles.sql)')

console.log('\n== Auth & profiles ==')
const A = await signUp('a')
if (A.error || !A.session) {
  console.log(`  FAIL  sign-up did not return a session (${A.error?.message ?? 'email confirmation is still ON'}).`)
  console.log('        Turn OFF Authentication > Providers > Email > "Confirm email", then rerun.')
  process.exit(1)
}
const B = await signUp('b'); const C = await signUp('c')
check('three users signed up with sessions', Boolean(B.session && C.session))
const prof = await A.c.from('profiles').select('id, full_name, email').eq('id', A.user.id).single()
check('profile row auto-created by trigger with full_name', prof.data?.full_name === 'Smoke a', prof.error?.message)
const dup = await client().auth.signUp({ email: `flatmate.smoke.${run}.a@example.com`, password })
check('duplicate sign-up does not create a second session', !dup.data?.session, JSON.stringify(dup.error))

console.log('\n== Sign-in, password change, sessions ==')
const D = await signUp('d')
const email = D.user.email
const weak = await client().auth.signUp({ email: `flatmate.smoke.${run}.weak@example.com`, password: 'abc' })
check('weak password rejected at sign-up', weak.error?.code === 'weak_password' || Boolean(weak.error), JSON.stringify(weak.error?.message))
const bad = await client().auth.signInWithPassword({ email, password: 'wrong-password-1' })
check('wrong password -> invalid_credentials', bad.error?.code === 'invalid_credentials', bad.error?.message)
const unknown = await client().auth.signInWithPassword({ email: `nobody.${run}@example.com`, password: 'wrong-password-1' })
check('unknown email gives the SAME error (no account enumeration)', unknown.error?.code === 'invalid_credentials' && unknown.error?.message === bad.error?.message)
const dc = client()
check('correct password signs in', !(await dc.auth.signInWithPassword({ email, password })).error)
const newPassword = `New-${randomUUID()}`
check('signed-in user can change password', !(await dc.auth.updateUser({ password: newPassword })).error)
check('old password no longer works', Boolean((await client().auth.signInWithPassword({ email, password })).error))
check('new password works', !(await client().auth.signInWithPassword({ email, password: newPassword })).error)
check('session can be refreshed', !(await dc.auth.refreshSession()).error)
check('profile row readable after sign-in', (await dc.from('profiles').select('id').eq('id', D.user.id)).data?.length === 1)
check('sign-out succeeds', !(await dc.auth.signOut()).error)
const afterOut = await dc.rpc('create_flat', { p_name: 'should fail' })
check('after sign-out, protected RPC is denied', Boolean(afterOut.error), JSON.stringify(afterOut.data))
check('after sign-out, profiles are unreadable', ((await dc.from('profiles').select('id')).data ?? []).length === 0)

console.log('\n== Flats, invitations, RLS ==')
const flat = await ok('A creates a flat (RPC)', A.c.rpc('create_flat', { p_name: 'Smoke Flat' })).then((d) => d)
const code = await ok('A creates an invitation', A.c.rpc('create_invitation', { p_flat: flat }))
await expectErr('C cannot join with a wrong code', C.c.rpc('join_flat_by_code', { p_code: 'ZZZZZZZZZZZZ' }), /invalid/i)
await ok('B joins with the code', B.c.rpc('join_flat_by_code', { p_code: code }))
await expectErr('B (member) cannot create invitations', B.c.rpc('create_invitation', { p_flat: flat }), /admin/i)
const cFlats = await C.c.from('flats').select('id')
check('outsider C sees no flats (RLS)', cFlats.data?.length === 0, JSON.stringify(cFlats))
const cMembers = await C.c.from('flat_members').select('id').eq('flat_id', flat)
check('outsider C sees no members (RLS)', cMembers.data?.length === 0)
const bInv = await B.c.from('flat_invitations').select('id')
check('member B cannot read invitations (admin only)', bInv.data?.length === 0)
const bSeesA = await B.c.from('profiles').select('id').eq('id', A.user.id)
check('B can see A’s profile (shared flat)', bSeesA.data?.length === 1)
const cSeesA = await C.c.from('profiles').select('id').eq('id', A.user.id)
check('C cannot see A’s profile (no shared flat)', cSeesA.data?.length === 0)

console.log('\n== Phase 3: the exact queries the app runs ==')
const myFlats = (c, u) => c.from('flat_members').select(MY_FLATS_SELECT).eq('user_id', u).eq('status', 'active')
const aFlats = await myFlats(A.c, A.user.id)
check('A: "my flats" query returns the flat with role admin', aFlats.data?.[0]?.flats?.name === 'Smoke Flat' && aFlats.data[0].role === 'admin', JSON.stringify(aFlats))
const bFlats = await myFlats(B.c, B.user.id)
check('B: "my flats" returns role member', bFlats.data?.[0]?.role === 'member', JSON.stringify(bFlats))
check('C (outsider): "my flats" is empty', (await myFlats(C.c, C.user.id)).data?.length === 0)
const mem = await A.c.from('flat_members').select(MEMBERS_SELECT).eq('flat_id', flat).eq('status', 'active')
check('members query embeds profiles (name + email) for both members',
  mem.data?.length === 2 && mem.data.every((m) => m.profiles?.full_name && m.profiles?.email), JSON.stringify(mem.error ?? mem.data))
check('outsider C gets no members', (await C.c.from('flat_members').select(MEMBERS_SELECT).eq('flat_id', flat)).data?.length === 0)
const invs = await A.c.from('flat_invitations').select(INVITATIONS_SELECT).eq('flat_id', flat).is('revoked_at', null).gt('expires_at', new Date().toISOString())
check('admin A lists active invitations', invs.data?.some((i) => i.code === code), JSON.stringify(invs.error ?? invs.data))
check('plain member B sees no invitations', (await B.c.from('flat_invitations').select(INVITATIONS_SELECT).eq('flat_id', flat)).data?.length === 0)

const prev = await C.c.rpc('preview_invitation', { p_code: code })
check('preview shows flat name + member count to a signed-in outsider', prev.data?.[0]?.flat_name === 'Smoke Flat' && prev.data[0].member_count === 2, JSON.stringify(prev))
check('preview of a bad code returns nothing', (await C.c.rpc('preview_invitation', { p_code: 'NOPENOPENOPE' })).data?.length === 0)
await expectErr('preview requires sign-in', client().rpc('preview_invitation', { p_code: code }), /permission|signed in/i)

await expectErr('B (member) cannot rename the flat', B.c.rpc('rename_flat', { p_flat: flat, p_name: 'Hacked' }), /admin/i)
await ok('A renames the flat', A.c.rpc('rename_flat', { p_flat: flat, p_name: 'Smoke Flat 2' }))
check('rename is visible through the app query', (await myFlats(B.c, B.user.id)).data?.[0]?.flats?.name === 'Smoke Flat 2')
await A.c.rpc('rename_flat', { p_flat: flat, p_name: 'Smoke Flat' })

await expectErr('B cannot promote self', B.c.rpc('set_member_role', { p_flat: flat, p_user: B.user.id, p_role: 'admin' }), /admin/i)
await expectErr('sole admin A cannot demote self', A.c.rpc('set_member_role', { p_flat: flat, p_user: A.user.id, p_role: 'member' }), /at least one admin/i)
await ok('A promotes B to admin', A.c.rpc('set_member_role', { p_flat: flat, p_user: B.user.id, p_role: 'admin' }))
await ok('B (now admin) can create an invitation', B.c.rpc('create_invitation', { p_flat: flat, p_days: 1, p_max_uses: 1 }))
await ok('A demotes B back to member', A.c.rpc('set_member_role', { p_flat: flat, p_user: B.user.id, p_role: 'member' }))
await expectErr('B can no longer create invitations', B.c.rpc('create_invitation', { p_flat: flat }), /admin/i)
const log3 = await A.c.from('activity_logs').select('action').eq('flat_id', flat)
check('audit log recorded flat, invitation, member and role events',
  ['flat.created', 'invitation.created', 'member.joined', 'member.role_changed', 'flat.renamed'].every((a) => log3.data?.some((l) => l.action === a)), JSON.stringify(log3.data?.map((l) => l.action)))

const E = await signUp('e')
const code2 = await ok('A creates a single-use invitation', A.c.rpc('create_invitation', { p_flat: flat, p_days: 1, p_max_uses: 1 }))
await ok('E joins with it', E.c.rpc('join_flat_by_code', { p_code: code2 }))
await expectErr('single-use code cannot be reused', C.c.rpc('join_flat_by_code', { p_code: code2 }), /invalid or has expired/i)
const inv2 = await A.c.from('flat_invitations').select('id').eq('code', code)
await ok('A revokes the first invitation', A.c.rpc('revoke_invitation', { p_invitation: inv2.data[0].id }))
await expectErr('revoked code cannot be used', C.c.rpc('join_flat_by_code', { p_code: code }), /invalid or has expired/i)
await expectErr('B (member) cannot remove E', B.c.rpc('remove_member', { p_flat: flat, p_user: E.user.id }), /admin/i)
await ok('A removes E (zero balance)', A.c.rpc('remove_member', { p_flat: flat, p_user: E.user.id }))
check('E no longer has the flat and sees no members', (await myFlats(E.c, E.user.id)).data?.length === 0 && (await E.c.from('flat_members').select('user_id').eq('flat_id', flat)).data?.length === 0)

console.log('\n== Direct writes are blocked ==')
await expectErr('A cannot INSERT into expenses', A.c.from('expenses').insert({ flat_id: flat, title: 'x', amount_paise: 1, category: 'other', paid_by: A.user.id, created_by: A.user.id, split_type: 'equal', expense_date: '2026-01-01', idempotency_key: randomUUID() }), /permission|policy/i)
await expectErr('B cannot promote self to admin', B.c.from('flat_members').update({ role: 'admin' }).eq('user_id', B.user.id), /permission|policy/i)
await expectErr('A cannot DELETE activity_logs', A.c.from('activity_logs').delete().eq('flat_id', flat), /permission|policy/i)
await expectErr('internal _pair_balances not callable', A.c.rpc('_pair_balances', { p_flat: flat }), /permission|not.*found|function/i)
const own = await A.c.from('profiles').update({ full_name: 'Smoke A2' }).eq('id', A.user.id).select()
check('A can edit own profile name', own.data?.[0]?.full_name === 'Smoke A2', own.error?.message)
await expectErr('A cannot change own email column', A.c.from('profiles').update({ email: 'x@y.z' }).eq('id', A.user.id), /permission/i)

console.log('\n== Expenses & balances ==')
await expectErr('outsider C cannot create an expense', C.c.rpc('create_expense', expenseArgs(flat, A.user.id)), /not a member/i)
await expectErr('non-member participant rejected', A.c.rpc('create_expense', expenseArgs(flat, A.user.id, { p_participants: parts(A.user.id, C.user.id) })), /not a member|current members/i)
await expectErr('empty participants rejected', A.c.rpc('create_expense', expenseArgs(flat, A.user.id, { p_participants: [] })), /at least one/i)
const e1args = expenseArgs(flat, A.user.id, { p_participants: parts(A.user.id, B.user.id) })
const e1 = await ok('A pays ₹1,200 shared by A and B', A.c.rpc('create_expense', e1args))
const again = await A.c.rpc('create_expense', e1args)
check('same idempotency key returns the same expense', again.data === e1, again.error?.message)
const shares = await A.c.from('expense_shares').select('user_id, share_paise').eq('expense_id', e1)
check('exactly 2 shares of 60000 paise', shares.data?.length === 2 && shares.data.every((s) => Number(s.share_paise) === 60000), JSON.stringify(shares.data))
const seen = await B.c.from('expenses').select('id').eq('id', e1)
check('B sees the expense; C does not', seen.data?.length === 1 && (await C.c.from('expenses').select('id').eq('id', e1)).data?.length === 0)
const bal = await A.c.rpc('flat_member_balances', { p_flat: flat })
const net = Object.fromEntries((bal.data ?? []).map((r) => [r.user_id, Number(r.balance_paise)]))
check('balances: A +60000, B -60000, sum 0', net[A.user.id] === 60000 && net[B.user.id] === -60000, JSON.stringify(net))
await expectErr('outsider C cannot read balances', C.c.rpc('flat_member_balances', { p_flat: flat }), /not a member/i)
const edit = { p_expense_id: e1, p_title: 'x', p_amount_paise: 1000, p_category: 'other', p_paid_by: A.user.id, p_split_type: 'equal', p_participants: parts(A.user.id), p_expense_date: D2 }
await expectErr('B cannot edit A’s expense (not creator/admin)', B.c.rpc('update_expense', edit), /added this expense|admin/i)
await ok('A (creator) edits own expense', A.c.rpc('update_expense', { ...edit, p_title: 'Groceries v2', p_amount_paise: 90000, p_participants: parts(A.user.id, B.user.id) }))
const bal2 = await A.c.rpc('flat_member_balances', { p_flat: flat })
const net2 = Object.fromEntries((bal2.data ?? []).map((r) => [r.user_id, Number(r.balance_paise)]))
check('after edit: A +45000, B -45000', net2[A.user.id] === 45000 && net2[B.user.id] === -45000, JSON.stringify(net2))
const logs = await A.c.from('activity_logs').select('action').eq('entity_id', e1)
check('audit log has created + updated', ['expense.created', 'expense.updated'].every((a) => logs.data?.some((l) => l.action === a)), JSON.stringify(logs.data))

console.log('\n== Settlements & leaving ==')
await expectErr('B cannot leave with a balance', B.c.rpc('leave_flat', { p_flat: flat }), /outstanding/i)
const sargs = (over) => ({ p_flat_id: flat, p_paid_by: B.user.id, p_paid_to: A.user.id, p_amount_paise: 45001, p_method: 'upi', p_settled_on: TODAY, p_idempotency_key: randomUUID(), ...over })
await expectErr('over-settlement rejected', A.c.rpc('record_settlement', sargs()), /more than the outstanding/i)
await expectErr('wrong direction rejected', A.c.rpc('record_settlement', sargs({ p_paid_by: A.user.id, p_paid_to: B.user.id, p_amount_paise: 100 })), /nothing is owed/i)
await expectErr('outsider cannot settle', C.c.rpc('record_settlement', sargs({ p_amount_paise: 100 })), /not a member/i)
const s1 = sargs({ p_amount_paise: 45000 })
await ok('A confirms receiving ₹450 from B (full)', A.c.rpc('record_settlement', s1))
const sAgain = await A.c.rpc('record_settlement', s1)
check('settlement retry is idempotent', !sAgain.error, sAgain.error?.message)
const cnt = await B.c.from('settlements').select('id').eq('flat_id', flat)
check('only one settlement row exists', cnt.data?.length === 1)
await expectErr('settlements cannot be deleted by clients', B.c.from('settlements').delete().eq('flat_id', flat), /permission|policy/i)
const bal3 = await A.c.rpc('flat_member_balances', { p_flat: flat })
check('all balances are zero after the payment', (bal3.data ?? []).every((r) => Number(r.balance_paise) === 0), JSON.stringify(bal3.data))
await ok('B can now leave', B.c.rpc('leave_flat', { p_flat: flat }))
check('B no longer sees the flat', (await B.c.from('flats').select('id')).data?.length === 0)
await expectErr('A cannot delete an expense involving a former member', A.c.rpc('delete_expense', { p_expense_id: e1 }), /left the flat/i)

console.log('\n== Receipt storage ==')
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
const path = `${flat}/smoke-${run}.png`
const up = await A.c.storage.from('receipts').upload(path, png, { contentType: 'image/png' })
check('member A uploads a receipt', !up.error, up.error?.message)
check('outsider C cannot upload to the flat folder', Boolean((await C.c.storage.from('receipts').upload(`${flat}/c-${run}.png`, png, { contentType: 'image/png' })).error))
check('member A can download it', !(await A.c.storage.from('receipts').download(path)).error)
check('outsider C cannot download it', Boolean((await C.c.storage.from('receipts').download(path)).error))
check('non-image upload rejected by bucket rules', Boolean((await A.c.storage.from('receipts').upload(`${flat}/x-${run}.html`, Buffer.from('<script>'), { contentType: 'text/html' })).error))

console.log('\n== Phase 4: expense queries the app runs ==')
const F = await ok('A creates a fresh flat for expense tests', A.c.rpc('create_flat', { p_name: 'Expense Flat' }))
const fcode = await ok('A creates an invitation', A.c.rpc('create_invitation', { p_flat: F }))
await B.c.rpc('join_flat_by_code', { p_code: fcode }); await C.c.rpc('join_flat_by_code', { p_code: fcode })
const mk = (c, args) => c.rpc('create_expense', args)
const x1 = await ok('A: groceries 1200 paid by A, shared A+B', mk(A.c, expenseArgs(F, A.user.id, { p_participants: parts(A.user.id, B.user.id), p_expense_date: D2 })))
const x2 = await ok('B: rent 3000 paid by B, shared A+B+C', mk(B.c, expenseArgs(F, B.user.id, { p_title: 'Rent', p_category: 'rent', p_amount_paise: 300000, p_participants: parts(A.user.id, B.user.id, C.user.id), p_expense_date: D1 })))
const x3 = await ok('A: personal food 450 (A only)', mk(A.c, expenseArgs(F, A.user.id, { p_title: 'Lunch', p_category: 'food', p_amount_paise: 45000, p_participants: parts(A.user.id), p_expense_date: D3 })))
const list = (c, extra = (q) => q, select = EXPENSE_SELECT) => extra(c.from('expenses').select(select).eq('flat_id', F)).order('expense_date', { ascending: false }).order('created_at', { ascending: false }).order('id', { ascending: false })

const allC = await list(C.c)
check('Flat Activity as C (not in expense 1): sees all 3 expenses', allC.data?.length === 3, JSON.stringify(allC.error ?? allC.data?.length))
check('newest first by expense date', allC.data?.map((e) => e.expense_date).join() === [D3, D2, D1].join(), allC.data?.map((e) => e.expense_date).join())
check('embedded shares are complete (expense 1 has 2, rent has 3)', allC.data?.find((e) => e.id === x1)?.expense_shares.length === 2 && allC.data?.find((e) => e.id === x2)?.expense_shares.length === 3)
const mineSel = (c, u) => list(c, (q) => q.eq('mine.user_id', u.user.id), MY_EXPENSES_SELECT)
const mineC = await mineSel(C.c, C); const mineA = await mineSel(A.c, A); const mineB = await mineSel(B.c, B)
check('My Expenses: C only has the rent', mineC.data?.length === 1 && mineC.data[0].id === x2, JSON.stringify(mineC.error ?? mineC.data?.map((e) => e.title)))
check('My Expenses keeps ALL participants of the rent (not trimmed to C)', mineC.data?.[0]?.expense_shares.length === 3)
check('My Expenses: A has 3, B has 2', mineA.data?.length === 3 && mineB.data?.length === 2, `${mineA.data?.length}/${mineB.data?.length}`)
check('personal expense is invisible in B’s My Expenses but visible in Activity', !mineB.data?.some((e) => e.id === x3) && allC.data?.some((e) => e.id === x3))
const rentOnly = await list(A.c, (q) => q.eq('category', 'rent'))
check('category filter', rentOnly.data?.length === 1 && rentOnly.data[0].id === x2)
const march = await list(A.c, (q) => q.gte('expense_date', D2).lte('expense_date', D3))
check('date-range filter', march.data?.length === 2)
const p0 = await list(A.c).range(0, 1); const p1 = await list(A.c).range(2, 3)
check('pagination: 2 + 1 rows, no overlap', p0.data?.length === 2 && p1.data?.length === 1 && !p0.data.some((e) => e.id === p1.data[0].id))
const one = await A.c.from('expenses').select(EXPENSE_SELECT).eq('id', x2).maybeSingle()
check('single expense fetch includes split_value + updated_at', one.data?.expense_shares.length === 3 && Boolean(one.data.updated_at), JSON.stringify(one.error))
const outsider = await E.c.from('expenses').select(EXPENSE_SELECT).eq('flat_id', F)
check('removed member E sees nothing of this flat', outsider.data?.length === 0)

const editArgs = (over = {}) => ({ p_expense_id: x2, p_title: 'Rent (Feb)', p_amount_paise: 300000, p_category: 'rent', p_paid_by: B.user.id, p_split_type: 'equal', p_participants: parts(A.user.id, B.user.id, C.user.id), p_expense_date: D1, p_receipt_path: null, ...over })
await expectErr('C cannot edit B’s expense', C.c.rpc('update_expense', editArgs()), /added this expense|admin/i)
await ok('admin A can edit B’s expense, using the timestamp read through the API', A.c.rpc('update_expense', editArgs({ p_expected_updated_at: one.data.updated_at })))
await expectErr('the same (now stale) timestamp is rejected', A.c.rpc('update_expense', editArgs({ p_expected_updated_at: one.data.updated_at })), /changed by someone else/i)
const after = await A.c.from('expenses').select('title, updated_at').eq('id', x2).single()
check('edit is visible and updated_at advanced', after.data?.title === 'Rent (Feb)' && after.data.updated_at !== one.data.updated_at)
await ok('creator A deletes the personal lunch', A.c.rpc('delete_expense', { p_expense_id: x3 }))
check('deleted expense disappears from lists', (await list(A.c)).data?.length === 2)

const probe = await A.c.rpc('flat_dashboard', { p_flat: F, p_today: TODAY, p_months: 6 })
if (probe.error && /could not find the function|schema cache/i.test(probe.error.message)) {
  console.log('  SKIP  flat_dashboard not found: run supabase/migrations/006_dashboard.sql, then rerun')
} else {
  const d = probe.data
  check('dashboard RPC works through the API', !probe.error && d?.expense_count === 2, JSON.stringify(probe.error))
  check('dashboard: total = 1200 + 3000', Number(d?.total_paise) === 420000)
  check('dashboard: A’s share = 600 + 1000', Number(d?.my_share_paise) === 160000, String(d?.my_share_paise))
  check('dashboard: 6 monthly buckets ending this month', d?.months?.length === 6 && d.months.at(-1).month === TODAY.slice(0, 7))
  check('dashboard: categories sorted by spend (rent first)', d?.categories?.[0]?.category === 'rent')
  const dC = (await C.c.rpc('flat_dashboard', { p_flat: F, p_today: TODAY, p_months: 6 })).data
  check('dashboard is personal: C’s share is only the rent part', Number(dC?.my_share_paise) === 100000)
  await expectErr('non-member cannot read the dashboard', E.c.rpc('flat_dashboard', { p_flat: F, p_today: TODAY, p_months: 6 }), /not a member/i)
}

console.log('\n== Phase 5: balances and confirmed payments ==')
const who = { [A.user.id]: A, [B.user.id]: B, [C.user.id]: C }
const pairsOf = async (c) => (await c.rpc('flat_pair_balances', { p_flat: F })).data ?? []
const pairs0 = await pairsOf(A.c)
const debtA = pairs0.find((p) => p.debtor === A.user.id)
const debtC = pairs0.find((p) => p.debtor === C.user.id)
check('pair balances readable by a member and netted (one row per pair)', pairs0.length > 0 && new Set(pairs0.map((p) => [p.debtor, p.creditor].sort().join())).size === pairs0.length, JSON.stringify(pairs0))
check('net balances across members sum to zero', ((await A.c.rpc('flat_member_balances', { p_flat: F })).data ?? []).reduce((s, r) => s + Number(r.balance_paise), 0) === 0)
await expectErr('removed member E cannot read pair balances', E.c.rpc('flat_pair_balances', { p_flat: F }), /not a member/i)
if (debtC) {
  const owedC = Number(debtC.amount_paise)
  const sArgs = (over = {}) => ({ p_flat_id: F, p_paid_by: C.user.id, p_paid_to: debtC.creditor, p_amount_paise: 10000, p_method: 'upi', p_settled_on: TODAY, p_idempotency_key: randomUUID(), ...over })
  const receiver = who[debtC.creditor]
  await expectErr('cannot settle more than is owed', C.c.rpc('record_settlement', sArgs({ p_amount_paise: owedC + 1 })), /more than the outstanding/i)
  await expectErr('cannot settle a zero amount', C.c.rpc('record_settlement', sArgs({ p_amount_paise: 0 })), /greater than zero/i)
  await expectErr('cannot record a payment between two other people', (debtA ? A : B).c.rpc('record_settlement', sArgs()), /only record payments/i)
  const keep = randomUUID()
  const id1 = await ok('the receiver confirms a partial payment from C', receiver.c.rpc('record_settlement', sArgs({ p_idempotency_key: keep })))
  const id2 = await ok('retrying the same request key returns the same payment', receiver.c.rpc('record_settlement', sArgs({ p_idempotency_key: keep })))
  check('idempotent retry created no duplicate', id1 === id2)
  const after5 = (await pairsOf(C.c)).find((p) => p.debtor === C.user.id)
  check('outstanding balance dropped by exactly the payment', Number(after5?.amount_paise) === owedC - 10000, String(after5?.amount_paise))
  const hist = await A.c.from('settlements').select(SETTLEMENTS_SELECT).eq('flat_id', F).order('settled_on', { ascending: false }).range(0, 19)
  check('another member (A) can read the payment history', !hist.error && hist.data.some((r) => r.id === id1), hist.error?.message)
  await expectErr('outsider E cannot read payment history', E.c.from('settlements').select('id').eq('flat_id', F).then((r) => ({ data: r.data?.length ? r.data : null, error: r.error ?? (r.data?.length ? null : { message: 'not a member (empty)' }) })), /not a member|permission/i)
  await expectErr('clients cannot edit a payment', C.c.from('settlements').update({ amount_paise: 1 }).eq('id', id1), /permission denied/i)
  await expectErr('clients cannot delete a payment', C.c.from('settlements').delete().eq('id', id1), /permission denied/i)
  await ok('the receiver confirms C paid the rest', receiver.c.rpc('record_settlement', sArgs({ p_amount_paise: owedC - 10000 })))
  check('C no longer owes anyone after paying in full', !(await pairsOf(C.c)).some((p) => p.debtor === C.user.id && p.creditor === debtC.creditor))
} else {
  console.log('  SKIP  no debt for C in this scenario')
}

console.log('\n== Phase 5b: settlement reversals (migration 007) ==')
{
  const { data: ids } = await B.c.rpc('flat_member_balances', { p_flat: F }) // B is a member; just ensures the flat is readable
  void ids
  const probe7 = await A.c.rpc('reverse_settlement', { p_settlement_id: '00000000-0000-4000-8000-000000000000', p_idempotency_key: randomUUID() })
  if (probe7.error && /could not find the function|schema cache/i.test(probe7.error.message)) {
    console.log('  SKIP  reverse_settlement not found: run supabase/migrations/007_settlement_reversals.sql, then rerun')
  } else {
    check('unknown payment is reported as not found', /not found/i.test(probe7.error?.message ?? ''), probe7.error?.message)
    // B pays A in full for what B owes A (if any), by mistake, then reverses it
    // give B a known debt to A so this section never depends on earlier scenarios
    await ok('A adds an expense B shares (so B owes A)', A.c.rpc('create_expense', { p_flat_id: F, p_title: 'Reversal fixture', p_amount_paise: 100000, p_category: 'other', p_paid_by: A.user.id, p_split_type: 'equal', p_participants: parts(A.user.id, B.user.id), p_expense_date: TODAY, p_idempotency_key: randomUUID() }))
    const owes = (await pairsOf(A.c)).find((p) => p.debtor === B.user.id && p.creditor === A.user.id)
    if (!owes) { console.log('  SKIP  B owes A nothing in this scenario') } else {
      const amt = Number(owes.amount_paise)
      const pay = await ok('A confirms a full payment from B (by mistake)', A.c.rpc('record_settlement', { p_flat_id: F, p_paid_by: B.user.id, p_paid_to: A.user.id, p_amount_paise: amt, p_method: 'cash', p_settled_on: TODAY, p_idempotency_key: randomUUID() }))
      check('debt is cleared', !(await pairsOf(A.c)).some((p) => p.debtor === B.user.id && p.creditor === A.user.id))
      await expectErr('flat member C (not payer/receiver/admin) cannot reverse it', C.c.rpc('reverse_settlement', { p_settlement_id: pay, p_idempotency_key: randomUUID() }), /payer, the receiver or a flat admin/i)
      await expectErr('outsider E cannot reverse it', E.c.rpc('reverse_settlement', { p_settlement_id: pay, p_idempotency_key: randomUUID() }), /not a member|not found/i)
      const rk = randomUUID()
      if (HAS_012) await expectErr('012: the payer (B) cannot undo the receiver’s confirmation', B.c.rpc('reverse_settlement', { p_settlement_id: pay, p_idempotency_key: randomUUID() }), /Only the person who received this payment/i)
      const rev = await ok('the receiver (A) undoes it', A.c.rpc('reverse_settlement', { p_settlement_id: pay, p_idempotency_key: rk, p_reason: 'smoke' }))
      check('same request key returns the same reversal', (await A.c.rpc('reverse_settlement', { p_settlement_id: pay, p_idempotency_key: rk })).data === rev)
      const back = (await pairsOf(A.c)).find((p) => p.debtor === B.user.id && p.creditor === A.user.id)
      check('the debt is restored exactly', Number(back?.amount_paise) === amt, String(back?.amount_paise))
      await expectErr('cannot be reversed twice', A.c.rpc('reverse_settlement', { p_settlement_id: pay, p_idempotency_key: randomUUID() }), /already been reversed/i)
      await expectErr('a reversal cannot be reversed', A.c.rpc('reverse_settlement', { p_settlement_id: rev, p_idempotency_key: randomUUID() }), /cannot be reversed/i)
      const h = await A.c.from('settlements').select(SETTLEMENTS_SELECT).in('id', [pay, rev])
      check('original and reversal both stay in the history, linked', h.data?.length === 2 && h.data.find((r) => r.id === rev)?.reverses_id === pay, JSON.stringify(h.error))
      await expectErr('clients cannot forge a reversal row', B.c.from('settlements').insert({ flat_id: F, paid_by: A.user.id, paid_to: B.user.id, amount_paise: 1, method: 'cash', settled_on: TODAY, created_by: B.user.id, idempotency_key: randomUUID(), reverses_id: pay }), /permission denied/i)
      await ok('a corrected payment can be confirmed after undoing', A.c.rpc('record_settlement', { p_flat_id: F, p_paid_by: B.user.id, p_paid_to: A.user.id, p_amount_paise: amt, p_method: 'cash', p_settled_on: TODAY, p_idempotency_key: randomUUID() }))
    }
  }
}

console.log('\n== Phase 6: reports, receipts, realtime (migration 008) ==')
const rep = await A.c.rpc('flat_report', { p_flat: F, p_from: D1, p_to: TODAY })
if (rep.error && /could not find the function|schema cache/i.test(rep.error.message)) {
  console.log('  SKIP  flat_report not found: run supabase/migrations/008_reports.sql, then rerun')
} else {
  const r = rep.data
  check('report RPC works through the API (daily buckets for a short range)', !rep.error && r?.granularity === 'day', JSON.stringify(rep.error ?? r?.granularity))
  check('report: people paid and share totals both equal the flat total', r.people.reduce((t, p) => t + Number(p.paid_paise), 0) === Number(r.total_paise) && r.people.reduce((t, p) => t + Number(p.share_paise), 0) === Number(r.total_paise))
  check('report: one zero-filled bucket per day from the first to the last', r.series.length >= 3 && String(r.series[0].bucket).startsWith(D1), r.series.map((b) => b.bucket).join())
  const filtered = (await A.c.rpc('flat_report', { p_flat: F, p_from: D1, p_to: TODAY, p_category: 'rent' })).data
  check('report: category filter narrows the total', Number(filtered.total_paise) <= Number(r.total_paise) && filtered.categories.every((c) => c.category === 'rent'))
  await expectErr('report: bad range rejected', A.c.rpc('flat_report', { p_flat: F, p_from: D3, p_to: D1 }), /on or before/i)
  await expectErr('report: outsider E cannot read it', E.c.rpc('flat_report', { p_flat: F, p_from: D1, p_to: TODAY }), /not a member/i)

  // --- receipts (private bucket)
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
  const path = `${F}/${randomUUID()}.png`
  await ok('member A uploads a receipt image', A.c.storage.from('receipts').upload(path, PNG, { contentType: 'image/png' }))
  const signed = await B.c.storage.from('receipts').createSignedUrl(path, 60)
  check('another member B can open it via a signed link', Boolean(signed.data?.signedUrl), signed.error?.message)
  if (signed.data?.signedUrl) { const res = await fetch(signed.data.signedUrl); check('the signed link serves the image', res.ok && (await res.arrayBuffer()).byteLength === PNG.length) }
  const eSigned = await E.c.storage.from('receipts').createSignedUrl(path, 60)
  check('removed member E cannot get a link', !eSigned.data?.signedUrl, 'got a link')
  const direct = await fetch(`${url}/storage/v1/object/public/receipts/${path}`)
  check('the bucket is private (no public URL)', !direct.ok)
  await expectErr('E cannot upload into the flat folder', E.c.storage.from('receipts').upload(`${F}/${randomUUID()}.png`, PNG, { contentType: 'image/png' }), /row-level security|not allowed|unauthorized|violates/i)
  await expectErr('a non-image type is refused by the bucket', A.c.storage.from('receipts').upload(`${F}/${randomUUID()}.txt`, Buffer.from('hello'), { contentType: 'text/plain' }), /mime|type|not supported/i)
  await expectErr('a file over 5 MB is refused', A.c.storage.from('receipts').upload(`${F}/${randomUUID()}.png`, Buffer.alloc(5 * 1024 * 1024 + 1), { contentType: 'image/png' }), /size|large|exceed/i)
  const bad = await A.c.rpc('create_expense', { p_flat_id: F, p_title: 'bad receipt', p_amount_paise: 1000, p_category: 'other', p_paid_by: A.user.id, p_split_type: 'equal', p_participants: parts(A.user.id), p_expense_date: TODAY, p_receipt_path: `${randomUUID()}/x.png`, p_idempotency_key: randomUUID() })
  check('expense with a receipt path in another flat’s folder is rejected', /Invalid receipt path/i.test(bad.error?.message ?? ''), bad.error?.message)
  const withR = await ok('expense can be created with its receipt', A.c.rpc('create_expense', { p_flat_id: F, p_title: 'With receipt', p_amount_paise: 1000, p_category: 'other', p_paid_by: A.user.id, p_split_type: 'equal', p_participants: parts(A.user.id), p_expense_date: TODAY, p_receipt_path: path, p_idempotency_key: randomUUID() }))
  const readBack = await B.c.from('expenses').select('receipt_path').eq('id', withR).single()
  check('receipt path is stored and readable by members', readBack.data?.receipt_path === path)
  await ok('uploader can delete their own unattached file', A.c.storage.from('receipts').remove([`${F}/none-${randomUUID()}.png`]))
  const mine = `${F}/${randomUUID()}.png`
  await A.c.storage.from('receipts').upload(mine, PNG, { contentType: 'image/png' })
  const del = await B.c.storage.from('receipts').remove([mine])
  check('another member cannot delete A’s upload', (del.data ?? []).length === 0, JSON.stringify(del))
  const del2 = await A.c.storage.from('receipts').remove([mine])
  check('the uploader can delete it', (del2.data ?? []).length === 1, JSON.stringify(del2))

  // --- realtime: B listens, A adds an expense; RLS must still hide it from E
  const seen = { b: false, e: false }
  const chB = B.c.channel(`smoke-b-${run}`).on('postgres_changes', { event: '*', schema: 'public', table: 'expenses', filter: `flat_id=eq.${F}` }, () => { seen.b = true })
  const chE = E.c.channel(`smoke-e-${run}`).on('postgres_changes', { event: '*', schema: 'public', table: 'expenses', filter: `flat_id=eq.${F}` }, () => { seen.e = true })
  const subscribed = (ch) => new Promise((resolve) => ch.subscribe((s) => { if (['SUBSCRIBED', 'CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(s)) resolve(s) }))
  const [sb, se] = await Promise.all([subscribed(chB), subscribed(chE)])
  check('B’s realtime channel subscribes', sb === 'SUBSCRIBED', sb)
  await new Promise((r) => setTimeout(r, 1500)) // the server needs a moment to register the table subscriptions after SUBSCRIBED
  await A.c.rpc('create_expense', { p_flat_id: F, p_title: 'Realtime ping', p_amount_paise: 500, p_category: 'other', p_paid_by: A.user.id, p_split_type: 'equal', p_participants: parts(A.user.id), p_expense_date: TODAY, p_idempotency_key: randomUUID() })
  for (let i = 0; i < 40 && !seen.b; i += 1) await new Promise((r) => setTimeout(r, 250))
  check('B receives the live change', seen.b)
  check('removed member E receives nothing (RLS applies to realtime)', !seen.e, `E channel state: ${se}`)
  await B.c.removeChannel(chB); await E.c.removeChannel(chE)
}

console.log('\n== Phase 7: account deletion (010) and function lockdown (011) ==')
{
  // 011: the signed-out (anon) client must not be able to execute ANY function in the API.
  const anon = client()
  const fnNames = ['create_flat', 'join_flat_by_code', 'create_expense', 'record_settlement', 'reverse_settlement', 'flat_dashboard', 'flat_report',
    'flat_pair_balances', 'flat_pair_balances_at', 'delete_my_account', 'preview_invitation', 'compute_shares', 'is_flat_member', 'update_expense', 'delete_expense']
  const probe = await anon.rpc('delete_my_account', { p_confirm: 'nope' })
  if (probe.error && /could not find the function|schema cache/i.test(probe.error.message)) {
    console.log('  SKIP  delete_my_account not found: run supabase/migrations/010_delete_account.sql, then rerun')
  } else {
    let open = []
    for (const fn of fnNames) {
      const r = await anon.rpc(fn, {})
      if (!r.error || !/permission denied for function|could not find the function|schema cache/i.test(r.error.message)) open.push(`${fn}: ${r.error?.message ?? 'callable'}`)
    }
    check('011: anonymous client cannot execute any API function', open.length === 0, open.join(' | '))

    // --- a deleted account, end to end
    const G = await signUp('g'), Fx = await signUp('f')
    const gFlat = (await G.c.rpc('create_flat', { p_name: 'Deletion Flat' })).data
    const gCode = (await G.c.rpc('create_invitation', { p_flat: gFlat, p_days: 7, p_max_uses: 5 })).data
    await ok('F joins G’s flat', Fx.c.rpc('join_flat_by_code', { p_code: Array.isArray(gCode) ? gCode[0].code : gCode.code ?? gCode }))
    void gCode
    const exp = await ok('F pays an expense shared with G', Fx.c.rpc('create_expense', { p_flat_id: gFlat, p_title: 'Before deletion', p_amount_paise: 100000, p_category: 'other', p_paid_by: Fx.user.id, p_split_type: 'equal', p_participants: parts(Fx.user.id, G.user.id), p_expense_date: TODAY, p_idempotency_key: randomUUID() }))
    await expectErr('wrong confirmation word is refused', Fx.c.rpc('delete_my_account', { p_confirm: 'yes' }), /Type DELETE/i)
    await expectErr('refused while G owes F money', Fx.c.rpc('delete_my_account', { p_confirm: 'DELETE' }), /outstanding balance/i)
    await expectErr('refused for G too (still owed/owing)', G.c.rpc('delete_my_account', { p_confirm: 'DELETE' }), /outstanding balance/i)
    await ok('F confirms G paid them back', Fx.c.rpc('record_settlement', { p_flat_id: gFlat, p_paid_by: G.user.id, p_paid_to: Fx.user.id, p_amount_paise: 50000, p_method: 'cash', p_settled_on: TODAY, p_idempotency_key: randomUUID() }))
    await expectErr('G (only admin of a flat with F in it) cannot delete', G.c.rpc('delete_my_account', { p_confirm: 'DELETE' }), /another member an admin/i)
    await ok('G makes F an admin too', G.c.rpc('set_member_role', { p_flat: gFlat, p_user: Fx.user.id, p_role: 'admin' }))
    const fCode = (await ok('F (now admin) creates an invitation', Fx.c.rpc('create_invitation', { p_flat: gFlat, p_days: 7, p_max_uses: 3 })))
    const before = (await G.c.from('expenses').select(EXPENSE_SELECT).eq('id', exp).single()).data
    await ok('F deletes their account', Fx.c.rpc('delete_my_account', { p_confirm: 'DELETE' }))
    const after = (await G.c.from('expenses').select(EXPENSE_SELECT).eq('id', exp).single()).data
    check('the expense and its shares are exactly as before', JSON.stringify(before) === JSON.stringify(after))
    const prof = (await G.c.from('profiles').select('full_name, email, avatar_url, upi_id').eq('id', Fx.user.id).single()).data
    check('G now sees F as “Deleted user” with no email', prof?.full_name === 'Deleted user' && prof.email === null, JSON.stringify(prof))
    const mem = (await G.c.from('flat_members').select('status').eq('flat_id', gFlat).eq('user_id', Fx.user.id).single()).data
    check('F’s membership is marked left', mem?.status === 'left')
    check('balances still sum to zero', ((await G.c.rpc('flat_member_balances', { p_flat: gFlat })).data ?? []).reduce((t, r) => t + Number(r.balance_paise), 0) === 0)
    const login = await client().auth.signInWithPassword({ email: Fx.user.email, password })
    check('the old email + password can no longer sign in', Boolean(login.error), 'signed in!')
    const upd = await Fx.c.from('profiles').update({ full_name: 'Back' }).eq('id', Fx.user.id)
    check('the still-valid session cannot edit the profile', Boolean(upd.error), 'updated')
    await expectErr('...or create a new flat', Fx.c.rpc('create_flat', { p_name: 'Sneaky' }), /has been deleted|permission|not signed|JWT/i)
    const fCodeText = Array.isArray(fCode) ? fCode[0]?.code : fCode?.code ?? fCode
    const reuse = await G.c.rpc('join_flat_by_code', { p_code: fCodeText })
    check('invitations F created no longer work', Boolean(reuse.error), 'joined via a deleted user’s invite')
    const rereg = await client().auth.signUp({ email: Fx.user.email, password, options: { data: { full_name: 'New F' } } })
    check('the freed email address can be registered again', !rereg.error && Boolean(rereg.data.user), rereg.error?.message)
    // the new account is a different person: it sees none of the old history
    if (rereg.data.session) {
      const c2 = client()
      await c2.auth.signInWithPassword({ email: Fx.user.email, password })
      const old = await c2.from('expenses').select('id').eq('id', exp)
      check('the new account does not inherit the old account’s history', (old.data ?? []).length === 0)
    }
  }
}

console.log('\n== Phase 8: monthly cycles, carry-forward and receiver-only payments (012) ==')
if (!HAS_012) {
  console.log('  SKIP  run supabase/migrations/012_monthly_cycles.sql, then rerun')
} else {
  const H = await signUp('h'), I = await signUp('i')
  const hFlat = await ok('H creates a flat', H.c.rpc('create_flat', { p_name: 'Cycle Flat' }))
  const hCode = await ok('H invites I', H.c.rpc('create_invitation', { p_flat: hFlat }))
  await ok('I joins', I.c.rpc('join_flat_by_code', { p_code: hCode }))
  const pairsAt = async (c, d) => ((await c.rpc('flat_pair_balances_at', { p_flat: hFlat, p_as_of: d })).data ?? []).map((r) => `${r.debtor === H.user.id ? 'H' : 'I'}>${r.creditor === H.user.id ? 'H' : 'I'}:${r.amount_paise}`).join()
  const pairsNow = async (c) => ((await c.rpc('flat_pair_balances', { p_flat: hFlat })).data ?? []).map((r) => `${r.debtor === H.user.id ? 'H' : 'I'}>${r.creditor === H.user.id ? 'H' : 'I'}:${r.amount_paise}`).join()
  const spend = (payer, amount, date) => payer.c.rpc('create_expense', { p_flat_id: hFlat, p_title: `Cycle ${date}`, p_amount_paise: amount, p_category: 'groceries', p_paid_by: payer.user.id, p_split_type: 'equal', p_participants: parts(H.user.id, I.user.id), p_expense_date: date, p_idempotency_key: randomUUID() })
  await ok('H pays ₹4,000 shared with I (I owes H ₹2,000)', spend(H, 400000, D1))
  check('balances as of the day before: nothing owed yet', (await pairsAt(I.c, CLOSED)) === '')
  check('balances as of that day: I owes H ₹2,000', (await pairsAt(I.c, D1)) === 'I>H:200000', await pairsAt(I.c, D1))
  await expectErr('an outsider cannot read balances as of a date', C.c.rpc('flat_pair_balances_at', { p_flat: hFlat, p_as_of: D1 }), /not a member/i)
  const pay = (by, amount, date, from = I, to = H) => by.c.rpc('record_settlement', { p_flat_id: hFlat, p_paid_by: from.user.id, p_paid_to: to.user.id, p_amount_paise: amount, p_method: 'upi', p_settled_on: date, p_idempotency_key: randomUUID() })
  await expectErr('the payer cannot confirm their own payment', pay(I, 50000, D2), /Only the person who received the money/i)
  await ok('H confirms ₹500 received (part payment)', pay(H, 50000, D2))
  await ok('H confirms another ₹700 received (multiple payments)', pay(H, 70000, D3))
  check('outstanding is now ₹800', (await pairsNow(H.c)) === 'I>H:80000', await pairsNow(H.c))
  check('history as of D1 is unchanged (₹2,000)', (await pairsAt(H.c, D1)) === 'I>H:200000')
  await expectErr('more than outstanding is refused', pay(H, 80001, TODAY), /more than the outstanding/i)
  await expectErr('an expense dated in a closed cycle is refused', spend(H, 1000, CLOSED), /closed monthly cycle/i)
  await expectErr('a payment dated in a closed cycle is refused', pay(H, 1000, CLOSED), /closed monthly cycle/i)
  await expectErr('a payment dated in the future is refused', pay(H, 1000, FUTURE), /future/i)
  await ok('H confirms the final ₹800', pay(H, 80000, TODAY))
  check('fully paid: nothing is owed', (await pairsNow(I.c)) === '')
  check('balances still sum to zero', ((await H.c.rpc('flat_member_balances', { p_flat: hFlat })).data ?? []).reduce((t, r) => t + Number(r.balance_paise), 0) === 0)
  check('as of a far-future date equals now', (await pairsAt(H.c, '2099-12-31')) === (await pairsNow(H.c)))
}

const failed = results.filter((r) => !r).length
console.log(`\n${results.length - failed}/${results.length} checks passed${failed ? `, ${failed} FAILED` : ''}`)
console.log(`Throwaway users: flatmate.smoke.${run}.*@example.com. Remove them with supabase/maintenance/cleanup_test_data.sql`)
process.exit(failed ? 1 : 0)
