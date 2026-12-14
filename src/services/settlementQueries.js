/** Query text shared by the app and the real-Supabase smoke test (no browser-only imports here). */
export const SETTLEMENT_PAGE_SIZE = 20
export const SETTLEMENTS_SELECT = 'id, flat_id, paid_by, paid_to, amount_paise, method, settled_on, notes, created_by, created_at, reverses_id'
