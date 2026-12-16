import { searchPattern } from '../utils/search'
import { supabase } from '../lib/supabaseClient'
import { EXPENSE_SELECT, MY_EXPENSES_SELECT, PAGE_SIZE } from './expenseQueries'

const unwrap = ({ data, error }) => {
  if (error) throw error
  return data
}

/** Database row -> the camelCase shape the UI and the pure helpers use. Amounts become plain numbers (paise). */
export function mapExpense(row) {
  return {
    id: row.id,
    flatId: row.flat_id,
    title: row.title,
    amountPaise: Number(row.amount_paise),
    category: row.category,
    paidBy: row.paid_by,
    createdBy: row.created_by,
    splitType: row.split_type,
    expenseDate: row.expense_date,
    notes: row.notes,
    receiptPath: row.receipt_path,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    shares: [...row.expense_shares]
      .map((s) => ({ userId: s.user_id, sharePaise: Number(s.share_paise), splitValue: s.split_value == null ? null : Number(s.split_value) }))
      .sort((a, b) => (a.userId < b.userId ? -1 : 1)),
  }
}

/**
 * One page of expenses, newest first.
 * scope 'all'  -> everything in the flat (Flat Activity)
 * scope 'mine' -> only expenses where `userId` has a share (My Expenses)
 */
export async function listExpenses({ flatId, scope = 'all', userId, category, from, to, search, paidBy, page = 0, pageSize = PAGE_SIZE }) {
  let query = supabase.from('expenses').select(scope === 'mine' ? MY_EXPENSES_SELECT : EXPENSE_SELECT).eq('flat_id', flatId)
  if (scope === 'mine') query = query.eq('mine.user_id', userId)
  if (category) query = query.eq('category', category)
  if (paidBy) query = query.eq('paid_by', paidBy)
  const pattern = search ? searchPattern(search) : null
  if (pattern) query = query.ilike('title', pattern)
  if (from) query = query.gte('expense_date', from)
  if (to) query = query.lte('expense_date', to)
  const rows = unwrap(
    await query
      .order('expense_date', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(page * pageSize, page * pageSize + pageSize - 1),
  )
  return rows.map(mapExpense)
}

/** Every expense matching the filters, for export. Pages through the list; capped so a huge flat can't hang the browser. */
export const EXPORT_LIMIT = 5000
export async function listAllExpenses(params) {
  const out = []
  for (let page = 0; out.length < EXPORT_LIMIT; page += 1) {
    const batch = await listExpenses({ ...params, page, pageSize: 200 })
    out.push(...batch)
    if (batch.length < 200) break
  }
  return out.slice(0, EXPORT_LIMIT)
}

/** Date of the flat's earliest expense (YYYY-MM-DD), or null. Used to know how far back the monthly history goes. */
export async function firstExpenseDate(flatId) {
  const rows = unwrap(await supabase.from('expenses').select('expense_date').eq('flat_id', flatId).order('expense_date', { ascending: true }).limit(1))
  return rows[0]?.expense_date ?? null
}

export async function getExpense(id) {
  const row = unwrap(await supabase.from('expenses').select(EXPENSE_SELECT).eq('id', id).maybeSingle())
  return row ? mapExpense(row) : null
}

/** `idempotencyKey` makes a double-click or retry return the same expense instead of a duplicate. */
export const createExpense = async ({ flatId, args, idempotencyKey }) =>
  unwrap(await supabase.rpc('create_expense', { p_flat_id: flatId, ...args, p_idempotency_key: idempotencyKey }))

/** `expectedUpdatedAt` rejects the save if someone else changed the expense meanwhile. */
export const updateExpense = async ({ expenseId, args, receiptPath = null, expectedUpdatedAt }) =>
  unwrap(await supabase.rpc('update_expense', { p_expense_id: expenseId, ...args, p_receipt_path: receiptPath, p_expected_updated_at: expectedUpdatedAt }))

export const deleteExpense = async (expenseId) => unwrap(await supabase.rpc('delete_expense', { p_expense_id: expenseId }))

/** Dashboard numbers computed by the database. `today` is the user's local date (YYYY-MM-DD). */
export async function getDashboard({ flatId, today, months = 6 }) {
  const d = unwrap(await supabase.rpc('flat_dashboard', { p_flat: flatId, p_today: today, p_months: months }))
  return {
    totalPaise: Number(d.total_paise), expenseCount: d.expense_count, myShareTotalPaise: Number(d.my_share_paise),
    monthTotalPaise: Number(d.month_total_paise), monthMyShareTotalPaise: Number(d.month_my_share_paise),
    owePaise: Number(d.owe_paise), owedPaise: Number(d.owed_paise),
    months: d.months.map((m) => ({ month: m.month, totalPaise: Number(m.total_paise), myShareTotalPaise: Number(m.my_share_paise) })),
    categories: d.categories.map((c) => ({ category: c.category, totalPaise: Number(c.total_paise), myShareTotalPaise: Number(c.my_share_paise) })),
  }
}
