import { supabase } from '../lib/supabaseClient'

const unwrap = ({ data, error }) => {
  if (error) throw error
  return data
}

/** Report numbers computed by the database for a date range (YYYY-MM-DD, inclusive). */
export async function getReport({ flatId, from, to, category, paidBy }) {
  const r = unwrap(await supabase.rpc('flat_report', { p_flat: flatId, p_from: from, p_to: to, p_category: category || null, p_paid_by: paidBy || null }))
  return {
    granularity: r.granularity,
    totalPaise: Number(r.total_paise), expenseCount: r.expense_count, myShareTotalPaise: Number(r.my_share_paise),
    series: r.series.map((b) => ({ bucket: b.bucket, totalPaise: Number(b.total_paise), myShareTotalPaise: Number(b.my_share_paise) })),
    categories: r.categories.map((c) => ({ category: c.category, totalPaise: Number(c.total_paise), myShareTotalPaise: Number(c.my_share_paise), count: c.count })),
    people: r.people.map((p) => ({ userId: p.user_id, paidPaise: Number(p.paid_paise), sharePaise: Number(p.share_paise) })),
    topExpenses: r.top_expenses.map((t) => ({ id: t.id, title: t.title, amountPaise: Number(t.amount_paise), category: t.category, expenseDate: t.expense_date, paidBy: t.paid_by })),
  }
}
