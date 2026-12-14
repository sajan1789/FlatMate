-- =============================================================================
-- FlatMate · 008 · Reports
-- flat_report(): one read-only function computes every report number in the
-- database (integer paise, deleted expenses ignored, members only), so charts
-- stay accurate and fast however many expenses exist.
--
--   p_from / p_to   inclusive date range (at most 10 years)
--   p_category      optional category filter
--   p_paid_by       optional payer filter
-- Buckets are days for ranges up to 62 days, otherwise months; every bucket in
-- the range is returned (zero-filled) so charts have no gaps.
-- =============================================================================

create function public.flat_report(
  p_flat uuid, p_from date, p_to date, p_category text default null, p_paid_by uuid default null
) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_granularity text;
  v_start date;
begin
  v_uid := public._require_member(p_flat);
  if p_from is null or p_to is null then raise exception 'Choose a start and end date'; end if;
  if p_from > p_to then raise exception 'The start date must be on or before the end date'; end if;
  if p_to - p_from > 3660 then raise exception 'Choose a range of 10 years or less'; end if;

  v_granularity := case when p_to - p_from <= 62 then 'day' else 'month' end;
  v_start := case when v_granularity = 'day' then p_from else date_trunc('month', p_from)::date end;

  return (
    with scoped as (
      select e.id, e.title, e.amount_paise, e.category, e.paid_by, e.expense_date,
             coalesce(my.share_paise, 0) as my_share_paise
        from public.expenses e
        left join public.expense_shares my on my.expense_id = e.id and my.user_id = v_uid
       where e.flat_id = p_flat and e.deleted_at is null
         and e.expense_date between p_from and p_to
         and (p_category is null or e.category = p_category)
         and (p_paid_by is null or e.paid_by = p_paid_by)
    )
    select jsonb_build_object(
      'granularity', v_granularity,
      'total_paise', (select coalesce(sum(amount_paise), 0)::bigint from scoped),
      'expense_count', (select count(*)::integer from scoped),
      'my_share_paise', (select coalesce(sum(my_share_paise), 0)::bigint from scoped),
      'series', (
        select coalesce(jsonb_agg(jsonb_build_object(
                 'bucket', to_char(b.bucket_start, case when v_granularity = 'day' then 'YYYY-MM-DD' else 'YYYY-MM' end),
                 'total_paise', b.total_paise, 'my_share_paise', b.my_share_paise) order by b.bucket_start), '[]'::jsonb)
        from (
          select g::date as bucket_start,
                 coalesce(sum(s.amount_paise), 0)::bigint as total_paise,
                 coalesce(sum(s.my_share_paise), 0)::bigint as my_share_paise
            from generate_series(v_start::timestamp, p_to::timestamp,
                                 case when v_granularity = 'day' then interval '1 day' else interval '1 month' end) g
            left join scoped s on case when v_granularity = 'day' then s.expense_date = g::date
                                       else date_trunc('month', s.expense_date)::date = g::date end
           group by g
        ) b
      ),
      'categories', (
        select coalesce(jsonb_agg(jsonb_build_object(
                 'category', c.category, 'total_paise', c.total_paise, 'my_share_paise', c.my_share_paise, 'count', c.n)
                 order by c.total_paise desc, c.category), '[]'::jsonb)
        from (select category, sum(amount_paise)::bigint as total_paise, sum(my_share_paise)::bigint as my_share_paise, count(*)::integer as n
                from scoped group by category) c
      ),
      -- what each person paid out vs. what they consumed (their shares) in this range
      'people', (
        select coalesce(jsonb_agg(jsonb_build_object(
                 'user_id', p.user_id, 'paid_paise', p.paid_paise, 'share_paise', p.share_paise)
                 order by p.paid_paise desc, p.user_id), '[]'::jsonb)
        from (
          select u.user_id,
                 coalesce((select sum(s.amount_paise) from scoped s where s.paid_by = u.user_id), 0)::bigint as paid_paise,
                 coalesce((select sum(es.share_paise) from public.expense_shares es join scoped s on s.id = es.expense_id
                            where es.user_id = u.user_id), 0)::bigint as share_paise
            from (select paid_by as user_id from scoped
                  union select es.user_id from public.expense_shares es join scoped s on s.id = es.expense_id) u
        ) p
      ),
      'top_expenses', (
        select coalesce(jsonb_agg(jsonb_build_object(
                 'id', t.id, 'title', t.title, 'amount_paise', t.amount_paise, 'category', t.category,
                 'expense_date', t.expense_date, 'paid_by', t.paid_by) order by t.amount_paise desc, t.id), '[]'::jsonb)
        from (select * from scoped order by amount_paise desc, id limit 5) t
      )
    )
  );
end $$;

grant execute on function public.flat_report(uuid, date, date, text, uuid) to authenticated;
