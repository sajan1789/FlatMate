-- =============================================================================
-- FlatMate · 006 · Dashboard aggregates
-- One read-only function returns every dashboard number, computed in the
-- database: accurate (integer paise, same rules as balances) and fast no matter
-- how many expenses exist. Members only; deleted expenses are ignored.
--
--   p_today   the caller's local date (so "this month" matches their calendar)
--   p_months  how many months (including the current one) the series covers
-- =============================================================================

create function public.flat_dashboard(p_flat uuid, p_today date default current_date, p_months integer default 6)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_month_start date;
  v_window_start date;
begin
  v_uid := public._require_member(p_flat);
  if p_months is null or p_months < 1 or p_months > 24 then
    raise exception 'Months must be between 1 and 24';
  end if;
  v_month_start := date_trunc('month', p_today)::date;
  v_window_start := (v_month_start - make_interval(months => p_months - 1))::date;

  return jsonb_build_object(
    -- everything the flat has spent, and my part of it
    'total_paise', (select coalesce(sum(e.amount_paise), 0)::bigint from public.expenses e
                    where e.flat_id = p_flat and e.deleted_at is null),
    'expense_count', (select count(*)::integer from public.expenses e
                      where e.flat_id = p_flat and e.deleted_at is null),
    'my_share_paise', (select coalesce(sum(s.share_paise), 0)::bigint
                       from public.expense_shares s join public.expenses e on e.id = s.expense_id
                       where e.flat_id = p_flat and e.deleted_at is null and s.user_id = v_uid),
    -- this calendar month
    'month_total_paise', (select coalesce(sum(e.amount_paise), 0)::bigint from public.expenses e
                          where e.flat_id = p_flat and e.deleted_at is null
                            and e.expense_date >= v_month_start
                            and e.expense_date < (v_month_start + interval '1 month')::date),
    'month_my_share_paise', (select coalesce(sum(s.share_paise), 0)::bigint
                             from public.expense_shares s join public.expenses e on e.id = s.expense_id
                             where e.flat_id = p_flat and e.deleted_at is null and s.user_id = v_uid
                               and e.expense_date >= v_month_start
                               and e.expense_date < (v_month_start + interval '1 month')::date),
    -- what I owe / am owed (same pairwise ledger as the balances)
    'owe_paise', (select coalesce(sum(b.amount_paise), 0)::bigint from public._pair_balances(p_flat) b where b.debtor = v_uid),
    'owed_paise', (select coalesce(sum(b.amount_paise), 0)::bigint from public._pair_balances(p_flat) b where b.creditor = v_uid),
    -- one row per month in the window, zero-filled
    'months', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'month', to_char(m.month_start, 'YYYY-MM'),
               'total_paise', m.total_paise,
               'my_share_paise', m.my_share_paise) order by m.month_start), '[]'::jsonb)
      from (
        select g::date as month_start,
               (select coalesce(sum(e.amount_paise), 0)::bigint from public.expenses e
                 where e.flat_id = p_flat and e.deleted_at is null
                   and e.expense_date >= g::date and e.expense_date < (g + interval '1 month')::date) as total_paise,
               (select coalesce(sum(s.share_paise), 0)::bigint
                  from public.expense_shares s join public.expenses e on e.id = s.expense_id
                 where e.flat_id = p_flat and e.deleted_at is null and s.user_id = v_uid
                   and e.expense_date >= g::date and e.expense_date < (g + interval '1 month')::date) as my_share_paise
        from generate_series(v_window_start::timestamp, v_month_start::timestamp, interval '1 month') g
      ) m
    ),
    -- spend per category across the window, largest first
    'categories', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'category', c.category, 'total_paise', c.total_paise, 'my_share_paise', c.my_share_paise)
               order by c.total_paise desc, c.category), '[]'::jsonb)
      from (
        select e.category,
               sum(e.amount_paise)::bigint as total_paise,
               coalesce(sum(s.share_paise), 0)::bigint as my_share_paise
        from public.expenses e
        left join public.expense_shares s on s.expense_id = e.id and s.user_id = v_uid
        where e.flat_id = p_flat and e.deleted_at is null
          and e.expense_date >= v_window_start
          and e.expense_date < (v_month_start + interval '1 month')::date
        group by e.category
      ) c
    )
  );
end $$;

grant execute on function public.flat_dashboard(uuid, date, integer) to authenticated;
