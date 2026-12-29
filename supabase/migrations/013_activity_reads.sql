-- =============================================================================
-- FlatMate · 013 · "new activity" that survives being away
--
-- Shows each member the expenses flatmates added since they last looked at
-- Flat Activity, whether or not the app was open when they were added.
--
-- Nothing is written when an expense is created: "new" is worked out from the
-- expenses table itself, so expense creation, splitting, balances and payments
-- are untouched.
--
--   unread for me = expenses in my flat
--                   - added by someone else,
--                   - not deleted,
--                   - added after I (re)joined and after this feature started
--                     (activity_since), so old history is not a flood of "new",
--                   - and not yet in my read list.
--
-- Opening Flat Activity marks as read EXACTLY the expenses that were shown
-- (by id), never "everything up to now": an expense saved at the same moment
-- stays unread, and the same expense can never be counted twice.
--
-- Clients can't touch expense_reads directly (RLS on, no grants, no policies);
-- they only use the two functions below, which check membership themselves.
--
-- Safety: additive only. It adds one column (with a default, so no existing
-- row changes and no existing code breaks), one new table and two new
-- functions. It never updates or deletes existing rows. It runs as one
-- transaction (all or nothing) and is safe to run again.
-- Check with supabase/maintenance/verify_fingerprint.sql before and after.
-- =============================================================================

begin;

-- Baseline: existing members start "caught up" at the moment this runs; new
-- members get the time they join (default). Rejoining resets joined_at, which
-- is also respected below.
alter table public.flat_members
  add column if not exists activity_since timestamptz not null default now();

create table if not exists public.expense_reads (
  expense_id uuid not null references public.expenses (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  read_at    timestamptz not null default now(),
  primary key (expense_id, user_id)
);
create index if not exists expense_reads_user_idx on public.expense_reads (user_id);
alter table public.expense_reads enable row level security;
revoke all on table public.expense_reads from public, anon, authenticated;

-- Unread new expenses for the signed-in member, newest first (at most 500).
create or replace function public.flat_unread_activity(p_flat uuid)
returns table (expense_id uuid, created_at timestamptz)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_since timestamptz;
begin
  select greatest(m.activity_since, m.joined_at) into v_since
    from public.flat_members m
   where m.flat_id = p_flat and m.user_id = v_uid and m.status = 'active';
  if v_uid is null or v_since is null then
    raise exception 'You are not a member of this flat' using errcode = '42501';
  end if;

  return query
    select e.id, e.created_at
      from public.expenses e
     where e.flat_id = p_flat
       and e.deleted_at is null
       and e.created_by is distinct from v_uid
       and e.created_at > v_since
       and not exists (select 1 from public.expense_reads r where r.expense_id = e.id and r.user_id = v_uid)
     order by e.created_at desc
     limit 500;
end $$;

-- Marks the given expenses as read for the signed-in member. Ids that are not
-- expenses of this flat are ignored. Returns how many were newly marked.
create or replace function public.mark_activity_read(p_flat uuid, p_expense_ids uuid[])
returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_count integer;
begin
  if v_uid is null or not public.is_flat_member(p_flat) then
    raise exception 'You are not a member of this flat' using errcode = '42501';
  end if;
  if p_expense_ids is null or cardinality(p_expense_ids) = 0 then
    return 0;
  end if;
  if cardinality(p_expense_ids) > 500 then
    raise exception 'Too many items at once' using errcode = '22023';
  end if;

  insert into public.expense_reads (expense_id, user_id)
  select e.id, v_uid
    from public.expenses e
   where e.id = any (p_expense_ids)
     and e.flat_id = p_flat
  on conflict do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- ---------- grants (see 011: new functions are executable by PUBLIC until revoked) ----------
revoke all on function public.flat_unread_activity(uuid) from public, anon;
revoke all on function public.mark_activity_read(uuid, uuid[]) from public, anon;
grant execute on function public.flat_unread_activity(uuid) to authenticated;
grant execute on function public.mark_activity_read(uuid, uuid[]) to authenticated;

commit;
