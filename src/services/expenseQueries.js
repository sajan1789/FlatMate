/** PostgREST select strings for expenses, shared with the real-database smoke test. No imports on purpose. */
export const EXPENSE_SELECT =
  'id, flat_id, title, amount_paise, category, paid_by, created_by, split_type, expense_date, notes, receipt_path, created_at, updated_at, expense_shares ( user_id, share_paise, split_value )'

/**
 * "My Expenses": an inner-joined alias of the shares table, filtered to the viewer,
 * keeps only expenses the viewer takes part in WITHOUT trimming the full list of
 * participants returned in `expense_shares`.
 */
export const MY_EXPENSES_SELECT = `${EXPENSE_SELECT}, mine:expense_shares!inner ( user_id )`

export const PAGE_SIZE = 20
