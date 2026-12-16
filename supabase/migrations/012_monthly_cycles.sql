-- =============================================================================
-- FlatMate · 012 · monthly cycles (8th → 7th), balances "as of" a date,
--                  and locking of closed cycles
--
-- Nothing here changes how balances are calculated, and no data is changed or
-- deleted. Balances remain the running pairwise ledger (every expense share
-- ever recorded minus every payment ever recorded), so an unpaid amount simply
-- stays owed when a new cycle starts: carry-forward needs no extra rule.
--
--  1. _pair_balances_as_of(flat, date): the SAME calculation, optionally limited
--     to expenses dated / payments made on or before a date. _pair_balances now
--     calls it (with no date), so there is still exactly one balance calculation.
--     flat_pair_balances_at(flat, date) exposes it to members: opening balance of
--     a cycle = as of the day before it starts; closing = as of its last day.
--
--  2. Cycles run from the 8th of one month to the 7th of the next, in India time.
--
--  3. Closed cycles are locked, with a grace period: the previous cycle stays
--     open until the 10th (inclusive), then only the current cycle can change.
--     Enforced by triggers on new / changed rows, so no function can bypass it:
--       - an expense dated in a locked cycle can't be added, edited or deleted;
--       - a payment can't be dated in a locked cycle, nor in the future.
--     Reversals are dated today, so correcting an old payment never rewrites a
--     closed cycle. Hard deletes (only the maintenance clean-up does them) are
--     not affected.
--
--  4. Only the person who received a payment can confirm it (or undo it; a flat
--     admin can also undo), so nobody can mark their own debt as paid.
-- =============================================================================

-- ---------- 1. balances as of a date ----------
create function public._pair_balances_as_of(p_flat uuid, p_as_of date)
returns table (debtor uuid, creditor uuid, amount_paise bigint)
language sql stable security definer set search_path = public, pg_temp as $$
  with flows as (
    select s.user_id as debtor, e.paid_by as creditor, s.share_paise as amt
    from public.expenses e
    join public.expense_shares s on s.expense_id = e.id
    where e.flat_id = p_flat and e.deleted_at is null and s.user_id <> e.paid_by
      and (p_as_of is null or e.expense_date <= p_as_of)
    union all
    -- "X paid Y" reduces what X owes Y, i.e. behaves like Y owing X.
    select st.paid_to, st.paid_by, st.amount_paise
    from public.settlements st
    where st.flat_id = p_flat and (p_as_of is null or st.settled_on <= p_as_of)
  ), pairs as (
    select least(debtor, creditor) as a, greatest(debtor, creditor) as b,
           sum(case when debtor < creditor then amt else -amt end)::bigint as net
    from flows group by 1, 2
  )
  select case when net > 0 then a else b end,
         case when net > 0 then b else a end,
         abs(net)::bigint
  from pairs where net <> 0;
$$;

-- Same signature and results as before; now a thin wrapper, so there is one calculation.
create or replace function public._pair_balances(p_flat uuid)
returns table (debtor uuid, creditor uuid, amount_paise bigint)
language sql stable security definer set search_path = public, pg_temp as $$
  select * from public._pair_balances_as_of(p_flat, null);
$$;

create function public.flat_pair_balances_at(p_flat uuid, p_as_of date)
returns table (debtor uuid, creditor uuid, amount_paise bigint)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public._require_member(p_flat);
  if p_as_of is null then raise exception 'Choose a date'; end if;
  return query select * from public._pair_balances_as_of(p_flat, p_as_of);
end $$;

-- ---------- 2. cycle helpers ----------
-- "Today" in India. Outside the app's API connection (SQL editor, automated tests) it can be
-- pinned with `set flatmate.today = 'YYYY-MM-DD'`; API requests (which arrive as the
-- `authenticator` login) can never change it.
create function public._flat_today()
returns date language sql stable security definer set search_path = public, pg_temp as $$
  select case
    when session_user <> 'authenticator' and coalesce(current_setting('flatmate.today', true), '') <> ''
      then current_setting('flatmate.today', true)::date
    else (now() at time zone 'Asia/Kolkata')::date
  end;
$$;

-- First day (the 8th) of the cycle that contains p_day.
create function public._cycle_start(p_day date)
returns date language sql immutable security definer set search_path = public, pg_temp as $$
  select case when extract(day from p_day) >= 8
    then (date_trunc('month', p_day)::date + 7)
    else ((date_trunc('month', p_day) - interval '1 month')::date + 7)
  end;
$$;

-- Earliest date that may still be changed: the current cycle's start, or the previous
-- cycle's start during the grace period (the 8th, 9th and 10th).
create function public._earliest_open_date()
returns date language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_today date := public._flat_today();
  v_start date := public._cycle_start(v_today);
begin
  if v_today - v_start <= 2 then return public._cycle_start(v_start - 1); end if;
  return v_start;
end $$;

-- Tests and the SQL editor may switch the lock off with `set flatmate.lock = 'off'`; API requests cannot.
create function public._cycle_lock_active()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select not (session_user <> 'authenticator' and coalesce(current_setting('flatmate.lock', true), '') = 'off');
$$;

-- ---------- 3. lock closed cycles ----------
create function public._expenses_enforce_open_cycle()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_open date;
begin
  if not public._cycle_lock_active() then return new; end if;
  v_open := public._earliest_open_date();
  if tg_op = 'UPDATE' and old.expense_date < v_open then
    raise exception 'This expense belongs to a closed monthly cycle, so it can no longer be changed or deleted'
      using errcode = 'P0001';
  end if;
  if new.expense_date < v_open then
    raise exception 'That date is in a closed monthly cycle. Expenses can be dated from % onwards', to_char(v_open, 'FMDD Mon YYYY')
      using errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger expenses_enforce_open_cycle
  before insert or update on public.expenses
  for each row execute function public._expenses_enforce_open_cycle();

create function public._settlements_enforce_open_cycle()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_open date;
begin
  if not public._cycle_lock_active() then return new; end if;
  v_open := public._earliest_open_date();
  if new.settled_on > public._flat_today() then
    raise exception 'The payment date can’t be in the future' using errcode = 'P0001';
  end if;
  if new.settled_on < v_open then
    raise exception 'That date is in a closed monthly cycle. Payments can be dated from % onwards', to_char(v_open, 'FMDD Mon YYYY')
      using errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger settlements_enforce_open_cycle
  before insert on public.settlements
  for each row execute function public._settlements_enforce_open_cycle();

-- ---------- 4. only the receiver confirms a payment ----------
-- FlatMate has no in-app payments: money moves outside the app (UPI, cash, bank), and the person who
-- RECEIVED it confirms it here, so nobody can mark their own debt as paid. A mistaken confirmation can be
-- undone (an appended reversal) only by that receiver or a flat admin. record_settlement / reverse_settlement
-- already require the caller to be one of the two people (or an admin); this narrows it to the receiver.
create function public._settlements_receiver_only()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.reverses_id is null then
    if new.created_by is distinct from new.paid_to then
      raise exception 'Only the person who received the money can confirm a payment' using errcode = '42501';
    end if;
  else
    -- A reversal runs in the opposite direction, so its paid_by is the person who received the original payment.
    if new.created_by is distinct from new.paid_by and not public.is_flat_admin(new.flat_id) then
      raise exception 'Only the person who received this payment, or a flat admin, can undo it' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create trigger settlements_receiver_only
  before insert on public.settlements
  for each row execute function public._settlements_receiver_only();

-- ---------- grants (see 011: new functions are executable by PUBLIC until revoked) ----------
revoke all on function public._pair_balances_as_of(uuid, date) from public, anon, authenticated;
revoke all on function public._flat_today() from public, anon, authenticated;
revoke all on function public._cycle_start(date) from public, anon, authenticated;
revoke all on function public._earliest_open_date() from public, anon, authenticated;
revoke all on function public._cycle_lock_active() from public, anon, authenticated;
revoke all on function public._expenses_enforce_open_cycle() from public, anon, authenticated;
revoke all on function public._settlements_enforce_open_cycle() from public, anon, authenticated;
revoke all on function public._settlements_receiver_only() from public, anon, authenticated;
revoke all on function public.flat_pair_balances_at(uuid, date) from public, anon;
grant execute on function public.flat_pair_balances_at(uuid, date) to authenticated;

notify pgrst, 'reload schema';
