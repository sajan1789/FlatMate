import { supabase } from '../lib/supabaseClient'
import { SETTLEMENTS_SELECT, SETTLEMENT_PAGE_SIZE } from './settlementQueries'

const unwrap = ({ data, error }) => {
  if (error) throw error
  return data
}

export { SETTLEMENT_PAGE_SIZE }

/** Who owes whom, netted pairwise by the database: [{ from (debtor), to (creditor), amountPaise }]. */
export async function listPairBalances(flatId) {
  const rows = unwrap(await supabase.rpc('flat_pair_balances', { p_flat: flatId }))
  return rows
    .map((r) => ({ from: r.debtor, to: r.creditor, amountPaise: Number(r.amount_paise) }))
    .sort((a, b) => b.amountPaise - a.amountPaise)
}

/** The same pair balances, counting only expenses dated and payments made on or before `asOf` (YYYY-MM-DD). */
export async function listPairBalancesAt(flatId, asOf) {
  const rows = unwrap(await supabase.rpc('flat_pair_balances_at', { p_flat: flatId, p_as_of: asOf }))
  return rows
    .map((r) => ({ from: r.debtor, to: r.creditor, amountPaise: Number(r.amount_paise) }))
    .sort((a, b) => b.amountPaise - a.amountPaise)
}

export const mapSettlement = (row) => ({
  id: row.id, flatId: row.flat_id, paidBy: row.paid_by, paidTo: row.paid_to, amountPaise: Number(row.amount_paise),
  method: row.method, settledOn: row.settled_on, notes: row.notes, createdBy: row.created_by, createdAt: row.created_at, reversesId: row.reverses_id ?? null,
})

/** One page of payments, newest first. Settlements are immutable, so there is no edit or delete. */
export async function listSettlements({ flatId, page = 0, pageSize = SETTLEMENT_PAGE_SIZE }) {
  const rows = unwrap(
    await supabase.from('settlements').select(SETTLEMENTS_SELECT).eq('flat_id', flatId)
      .order('settled_on', { ascending: false }).order('created_at', { ascending: false }).order('id', { ascending: false })
      .range(page * pageSize, page * pageSize + pageSize - 1),
  )
  return rows.map(mapSettlement)
}

/** Every payment dated within [from, to] (inclusive), newest first. Capped at 1000 rows. */
export async function listSettlementsInRange({ flatId, from, to }) {
  const rows = unwrap(
    await supabase.from('settlements').select(SETTLEMENTS_SELECT).eq('flat_id', flatId)
      .gte('settled_on', from).lte('settled_on', to)
      .order('settled_on', { ascending: false }).order('created_at', { ascending: false }).order('id', { ascending: false })
      .range(0, 999),
  )
  return rows.map(mapSettlement)
}

/** `idempotencyKey` makes a double-click or retry record the payment once. */
export const recordSettlement = async ({ flatId, args, idempotencyKey }) =>
  unwrap(await supabase.rpc('record_settlement', { p_flat_id: flatId, ...args, p_idempotency_key: idempotencyKey }))

/** Appends a mirror-image payment that cancels `settlementId`; the original is never changed. */
export const reverseSettlement = async ({ settlementId, reason, idempotencyKey }) =>
  unwrap(await supabase.rpc('reverse_settlement', { p_settlement_id: settlementId, p_idempotency_key: idempotencyKey, p_reason: reason?.trim() || null }))
