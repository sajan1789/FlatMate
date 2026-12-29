-- =============================================================================
-- FlatMate · data fingerprint (READ-ONLY: only SELECTs, changes nothing)
--
-- Run it in Supabase, SQL Editor, BEFORE and AFTER a migration, and compare the
-- two results. Every row must be identical: same row count and same checksum
-- for every table that holds existing data, and for every flat's balances.
-- If any line differs, existing data was changed: stop and restore the backup.
--
-- flat_members is fingerprinted on its original columns only, so a new column
-- (013 adds activity_since) doesn't count as a change to existing data.
-- =============================================================================
select 'expenses' as what, count(*) as rows, md5(coalesce(string_agg(t::text, '|' order by t.id), '')) as checksum from public.expenses t
union all
select 'expense_shares', count(*), md5(coalesce(string_agg(t::text, '|' order by t.id), '')) from public.expense_shares t
union all
select 'settlements', count(*), md5(coalesce(string_agg(t::text, '|' order by t.id), '')) from public.settlements t
union all
select 'flats', count(*), md5(coalesce(string_agg(t::text, '|' order by t.id), '')) from public.flats t
union all
select 'flat_members', count(*), md5(coalesce(string_agg(
         concat_ws(',', t.id, t.flat_id, t.user_id, t.role, t.status, t.joined_at, t.left_at, t.created_at, t.updated_at),
         '|' order by t.id), '')) from public.flat_members t
union all
select 'profiles', count(*), md5(coalesce(string_agg(t::text, '|' order by t.id), '')) from public.profiles t
union all
select 'flat_invitations', count(*), md5(coalesce(string_agg(t::text, '|' order by t.id), '')) from public.flat_invitations t
union all
select 'activity_logs', count(*), md5(coalesce(string_agg(t::text, '|' order by t.id), '')) from public.activity_logs t
union all
select 'auth.users', count(*), md5(coalesce(string_agg(concat_ws(',', u.id, u.email), '|' order by u.id), '')) from auth.users u
union all
select 'balances (all flats)', count(*), md5(coalesce(string_agg(concat_ws(',', f.id, b.debtor, b.creditor, b.amount_paise), '|' order by f.id, b.debtor, b.creditor), ''))
  from public.flats f cross join lateral public._pair_balances(f.id) b
order by 1;
