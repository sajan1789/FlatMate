-- =============================================================================
-- FlatMate · 002 · Business functions
--
-- Every financial or membership write happens inside one of these SECURITY
-- DEFINER functions, i.e. inside ONE transaction, with authorisation checked
-- against auth.uid() (never against a value sent by the browser). The browser
-- cannot write the tables directly (see 003).
--
-- Naming: functions starting with "_" are internal and not callable by clients.
-- =============================================================================

-- ---------- access helpers (also used by RLS policies) -------------------------
create function public.is_flat_member(p_flat uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.flat_members
                 where flat_id = p_flat and user_id = auth.uid() and status = 'active');
$$;

create function public.is_flat_admin(p_flat uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.flat_members
                 where flat_id = p_flat and user_id = auth.uid()
                   and status = 'active' and role = 'admin');
$$;

-- True if p_user shares at least one flat with the caller (any membership status
-- for p_user, so names on historical expenses keep resolving).
create function public.shares_flat_with(p_user uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.flat_members me
    join public.flat_members other on other.flat_id = me.flat_id
    where me.user_id = auth.uid() and me.status = 'active' and other.user_id = p_user
  );
$$;

-- ---------- internal helpers -----------------------------------------------------
create function public._require_member(p_flat uuid) returns uuid
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then
    raise exception 'You must be signed in' using errcode = '28000';
  end if;
  if not public.is_flat_member(p_flat) then
    raise exception 'You are not a member of this flat' using errcode = '42501';
  end if;
  return auth.uid();
end $$;

create function public._require_admin(p_flat uuid) returns uuid
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public._require_member(p_flat);
  if not public.is_flat_admin(p_flat) then
    raise exception 'Only a flat admin can do this' using errcode = '42501';
  end if;
  return auth.uid();
end $$;

-- Serialises financial writes per flat so two concurrent requests cannot
-- both pass a validation that only one of them should.
create function public._lock_flat(p_flat uuid) returns void
language sql as $$
  select pg_advisory_xact_lock(hashtextextended(p_flat::text, 0));
$$;

create function public._is_active_member(p_flat uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.flat_members
                 where flat_id = p_flat and user_id = p_user and status = 'active');
$$;

create function public._log_activity(
  p_flat uuid, p_action text, p_entity_type text, p_entity_id uuid,
  p_before jsonb default null, p_after jsonb default null
) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into public.activity_logs (flat_id, actor_id, action, entity_type, entity_id, before_data, after_data)
  values (p_flat, auth.uid(), p_action, p_entity_type, p_entity_id, p_before, p_after);
$$;

create function public._expense_snapshot(p_expense uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select to_jsonb(e) - 'idempotency_key' || jsonb_build_object(
    'shares', coalesce((select jsonb_agg(jsonb_build_object(
                'user_id', s.user_id, 'share_paise', s.share_paise, 'split_value', s.split_value)
                order by s.user_id)
              from public.expense_shares s where s.expense_id = e.id), '[]'::jsonb))
  from public.expenses e where e.id = p_expense;
$$;

-- ---------- split calculation (authority; mirrors src/utils/split.js) ------------
-- p_participants: [{"user_id": "<uuid>", "value": <integer>}]
--   equal       value ignored
--   custom      value = paise
--   percentage  value = basis points (must total 10000)
--   shares      value = share units (>= 1)
-- Largest-remainder rounding, ties by ascending user_id, so the shares always
-- add up to p_total exactly.
create function public.compute_shares(p_total bigint, p_split_type text, p_participants jsonb)
returns table (user_id uuid, share_paise bigint, split_value bigint)
language plpgsql stable set search_path = public, pg_temp as $$
declare
  v_count integer; v_distinct integer; v_null_ids integer; v_bad_values integer; v_sum numeric;
  r record;
begin
  if p_total is null or p_total <= 0 then raise exception 'Amount must be greater than zero'; end if;
  if p_total > 100000000000 then raise exception 'Amount is too large'; end if;
  if p_split_type is null or p_split_type not in ('equal', 'custom', 'percentage', 'shares') then
    raise exception 'Unknown split type: %', p_split_type;
  end if;
  if p_participants is null or jsonb_typeof(p_participants) <> 'array'
     or jsonb_array_length(p_participants) = 0 then
    raise exception 'Select at least one participant';
  end if;

  with parts as (
    select (e ->> 'user_id')::uuid as uid,
           case when p_split_type = 'equal' then 1 else (e ->> 'value')::bigint end as w
    from jsonb_array_elements(p_participants) e
  )
  select count(*), count(distinct uid), count(*) filter (where uid is null),
         count(*) filter (where w is null or w < 1), coalesce(sum(w), 0)
    into v_count, v_distinct, v_null_ids, v_bad_values, v_sum
  from parts;

  if v_null_ids > 0 then raise exception 'Participant is missing'; end if;
  if v_distinct <> v_count then raise exception 'A participant is listed more than once'; end if;
  if v_bad_values > 0 then raise exception 'Every participant needs a value greater than zero'; end if;
  if p_split_type = 'percentage' and v_sum <> 10000 then raise exception 'Percentages must total 100%%'; end if;
  if p_split_type = 'custom' and v_sum <> p_total then raise exception 'Custom amounts must add up to the total'; end if;

  for r in
    with parts as (
      select (e ->> 'user_id')::uuid as uid,
             case when p_split_type = 'equal' then null else (e ->> 'value')::bigint end as val,
             case when p_split_type = 'equal' then 1 else (e ->> 'value')::bigint end as w
      from jsonb_array_elements(p_participants) e
    ), calc as (
      select uid, val,
             div(p_total::numeric * w, v_sum)::bigint as fl,
             mod(p_total::numeric * w, v_sum)          as rem
      from parts
    ), ranked as (
      select uid, val, fl,
             row_number() over (order by rem desc, uid asc) as rn,
             p_total - sum(fl) over () as leftover
      from calc
    )
    select uid, val, (fl + case when rn <= leftover then 1 else 0 end)::bigint as share
    from ranked order by uid
  loop
    if r.share <= 0 then
      raise exception 'Amount is too small to split between this many people';
    end if;
    user_id := r.uid; share_paise := r.share; split_value := r.val;
    return next;
  end loop;
end $$;

-- Replaces all shares of an expense with freshly computed ones.
create function public._replace_shares(
  p_expense uuid, p_flat uuid, p_total bigint, p_split_type text, p_participants jsonb
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from public.expense_shares where expense_id = p_expense;
  insert into public.expense_shares (expense_id, user_id, share_paise, split_value)
  select p_expense, c.user_id, c.share_paise, c.split_value
  from public.compute_shares(p_total, p_split_type, p_participants) c;

  if exists (select 1 from public.expense_shares s
             where s.expense_id = p_expense and not public._is_active_member(p_flat, s.user_id)) then
    raise exception 'All participants must be current members of the flat';
  end if;
end $$;

-- ---------- balances --------------------------------------------------------------
-- Net debt between every pair of people. One row per pair, never both directions.
-- Mirrors src/utils/balances.js (computePairBalances).
create function public._pair_balances(p_flat uuid)
returns table (debtor uuid, creditor uuid, amount_paise bigint)
language sql stable security definer set search_path = public, pg_temp as $$
  with flows as (
    select s.user_id as debtor, e.paid_by as creditor, s.share_paise as amt
    from public.expenses e
    join public.expense_shares s on s.expense_id = e.id
    where e.flat_id = p_flat and e.deleted_at is null and s.user_id <> e.paid_by
    union all
    -- "X paid Y" reduces what X owes Y, i.e. behaves like Y owing X.
    select st.paid_to, st.paid_by, st.amount_paise
    from public.settlements st where st.flat_id = p_flat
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

create function public.flat_pair_balances(p_flat uuid)
returns table (debtor uuid, creditor uuid, amount_paise bigint)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public._require_member(p_flat);
  return query select * from public._pair_balances(p_flat);
end $$;

create function public._member_balance(p_flat uuid, p_user uuid) returns bigint
language sql stable security definer set search_path = public, pg_temp as $$
  select (coalesce(sum(amount_paise) filter (where creditor = p_user), 0)
        - coalesce(sum(amount_paise) filter (where debtor = p_user), 0))::bigint
  from public._pair_balances(p_flat);
$$;

-- Net position per member. Positive = is owed money, negative = owes money.
create function public.flat_member_balances(p_flat uuid)
returns table (user_id uuid, balance_paise bigint)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public._require_member(p_flat);
  return query
    with pb as (select * from public._pair_balances(p_flat))
    select m.user_id,
           (coalesce((select sum(pb.amount_paise) from pb where pb.creditor = m.user_id), 0)
          - coalesce((select sum(pb.amount_paise) from pb where pb.debtor = m.user_id), 0))::bigint
    from public.flat_members m
    where m.flat_id = p_flat
      and (m.status = 'active'
           or exists (select 1 from pb where pb.debtor = m.user_id or pb.creditor = m.user_id));
end $$;

-- ---------- flats -----------------------------------------------------------------
create function public.create_flat(p_name text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_flat uuid;
begin
  if v_uid is null then raise exception 'You must be signed in' using errcode = '28000'; end if;
  insert into public.flats (name, created_by) values (btrim(p_name), v_uid) returning id into v_flat;
  insert into public.flat_members (flat_id, user_id, role) values (v_flat, v_uid, 'admin');
  perform public._log_activity(v_flat, 'flat.created', 'flat', v_flat, null, jsonb_build_object('name', btrim(p_name)));
  return v_flat;
end $$;

create function public.rename_flat(p_flat uuid, p_name text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_old text;
begin
  perform public._require_admin(p_flat);
  select name into v_old from public.flats where id = p_flat;
  update public.flats set name = btrim(p_name) where id = p_flat;
  perform public._log_activity(p_flat, 'flat.renamed', 'flat', p_flat,
    jsonb_build_object('name', v_old), jsonb_build_object('name', btrim(p_name)));
end $$;

-- ---------- invitations ------------------------------------------------------------
create function public.create_invitation(p_flat uuid, p_days integer default 7, p_max_uses integer default null)
returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid; v_code text; v_id uuid;
begin
  v_uid := public._require_admin(p_flat);
  if p_days is null or p_days < 1 or p_days > 30 then raise exception 'Invitation validity must be 1 to 30 days'; end if;
  v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
  insert into public.flat_invitations (flat_id, code, created_by, expires_at, max_uses)
  values (p_flat, v_code, v_uid, now() + make_interval(days => p_days), p_max_uses)
  returning id into v_id;
  perform public._log_activity(p_flat, 'invitation.created', 'invitation', v_id);
  return v_code;
end $$;

create function public.revoke_invitation(p_invitation uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_flat uuid;
begin
  select flat_id into v_flat from public.flat_invitations where id = p_invitation;
  if v_flat is null then raise exception 'Invitation not found'; end if;
  perform public._require_admin(v_flat);
  update public.flat_invitations set revoked_at = now() where id = p_invitation and revoked_at is null;
  perform public._log_activity(v_flat, 'invitation.revoked', 'invitation', p_invitation);
end $$;

-- Lets someone see which flat a code belongs to before joining. Reveals only
-- the flat name and size, and only for a currently valid code.
create function public.preview_invitation(p_code text)
returns table (flat_id uuid, flat_name text, member_count integer)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'You must be signed in' using errcode = '28000'; end if;
  return query
    select f.id, f.name,
           (select count(*)::integer from public.flat_members m where m.flat_id = f.id and m.status = 'active')
    from public.flat_invitations i join public.flats f on f.id = i.flat_id
    where i.code = upper(btrim(p_code)) and i.revoked_at is null and i.expires_at > now()
      and (i.max_uses is null or i.use_count < i.max_uses);
end $$;

create function public.join_flat_by_code(p_code text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_inv public.flat_invitations; v_member public.flat_members;
begin
  if v_uid is null then raise exception 'You must be signed in' using errcode = '28000'; end if;

  select * into v_inv from public.flat_invitations where code = upper(btrim(p_code)) for update;
  if not found or v_inv.revoked_at is not null or v_inv.expires_at <= now()
     or (v_inv.max_uses is not null and v_inv.use_count >= v_inv.max_uses) then
    raise exception 'This invitation is invalid or has expired';
  end if;

  select * into v_member from public.flat_members where flat_id = v_inv.flat_id and user_id = v_uid;
  if found and v_member.status = 'active' then
    return v_inv.flat_id; -- already a member: nothing to do, no use consumed
  end if;

  if found then
    update public.flat_members
       set status = 'active', left_at = null, role = 'member', joined_at = now()
     where id = v_member.id;
  else
    insert into public.flat_members (flat_id, user_id) values (v_inv.flat_id, v_uid);
  end if;
  update public.flat_invitations set use_count = use_count + 1 where id = v_inv.id;
  perform public._log_activity(v_inv.flat_id, 'member.joined', 'member', v_uid);
  return v_inv.flat_id;
end $$;

-- ---------- membership management --------------------------------------------------
create function public.leave_flat(p_flat uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid; v_role text;
begin
  v_uid := public._require_member(p_flat);
  perform public._lock_flat(p_flat);
  if public._member_balance(p_flat, v_uid) <> 0 then
    raise exception 'You still have an outstanding balance. Settle up before leaving';
  end if;
  select role into v_role from public.flat_members where flat_id = p_flat and user_id = v_uid;
  if v_role = 'admin'
     and not exists (select 1 from public.flat_members where flat_id = p_flat and status = 'active'
                       and role = 'admin' and user_id <> v_uid)
     and exists (select 1 from public.flat_members where flat_id = p_flat and status = 'active'
                   and user_id <> v_uid) then
    raise exception 'Make another member an admin before you leave';
  end if;
  update public.flat_members set status = 'left', left_at = now() where flat_id = p_flat and user_id = v_uid;
  perform public._log_activity(p_flat, 'member.left', 'member', v_uid);
end $$;

create function public.remove_member(p_flat uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid;
begin
  v_uid := public._require_admin(p_flat);
  if p_user = v_uid then raise exception 'Use "Leave flat" to remove yourself'; end if;
  perform public._lock_flat(p_flat);
  if not public._is_active_member(p_flat, p_user) then raise exception 'That person is not an active member'; end if;
  if public._member_balance(p_flat, p_user) <> 0 then
    raise exception 'This member has an outstanding balance and must settle up first';
  end if;
  update public.flat_members set status = 'left', left_at = now() where flat_id = p_flat and user_id = p_user;
  perform public._log_activity(p_flat, 'member.removed', 'member', p_user);
end $$;

create function public.set_member_role(p_flat uuid, p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_old text;
begin
  perform public._require_admin(p_flat);
  if p_role not in ('admin', 'member') then raise exception 'Invalid role'; end if;
  select role into v_old from public.flat_members where flat_id = p_flat and user_id = p_user and status = 'active';
  if v_old is null then raise exception 'That person is not an active member'; end if;
  if v_old = 'admin' and p_role = 'member'
     and not exists (select 1 from public.flat_members where flat_id = p_flat and status = 'active'
                       and role = 'admin' and user_id <> p_user) then
    raise exception 'A flat needs at least one admin';
  end if;
  update public.flat_members set role = p_role where flat_id = p_flat and user_id = p_user;
  perform public._log_activity(p_flat, 'member.role_changed', 'member', p_user,
    jsonb_build_object('role', v_old), jsonb_build_object('role', p_role));
end $$;

-- ---------- expenses ----------------------------------------------------------------
-- p_participants: [{"user_id": "...", "value": 123}]  (see compute_shares)
create function public.create_expense(
  p_flat_id uuid, p_title text, p_amount_paise bigint, p_category text, p_paid_by uuid,
  p_split_type text, p_participants jsonb, p_expense_date date, p_idempotency_key uuid,
  p_notes text default null, p_receipt_path text default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid; v_id uuid; v_existing public.expenses;
begin
  v_uid := public._require_member(p_flat_id);
  perform public._lock_flat(p_flat_id);

  -- Duplicate submission (double click / retry): return the original, do nothing.
  select * into v_existing from public.expenses
   where flat_id = p_flat_id and idempotency_key = p_idempotency_key;
  if found then
    if v_existing.created_by <> v_uid then raise exception 'Duplicate request key'; end if;
    return v_existing.id;
  end if;

  if not public._is_active_member(p_flat_id, p_paid_by) then
    raise exception 'The payer must be a current member of the flat';
  end if;
  if p_receipt_path is not null and left(p_receipt_path, 37) <> p_flat_id::text || '/' then
    raise exception 'Invalid receipt path';
  end if;

  insert into public.expenses (flat_id, title, amount_paise, category, paid_by, created_by, split_type,
                               expense_date, notes, receipt_path, idempotency_key)
  values (p_flat_id, btrim(p_title), p_amount_paise, p_category, p_paid_by, v_uid, p_split_type,
          p_expense_date, nullif(btrim(coalesce(p_notes, '')), ''), p_receipt_path, p_idempotency_key)
  returning id into v_id;

  perform public._replace_shares(v_id, p_flat_id, p_amount_paise, p_split_type, p_participants);
  perform public._log_activity(p_flat_id, 'expense.created', 'expense', v_id, null, public._expense_snapshot(v_id));
  return v_id;
end $$;

-- Shared by update & delete: loads, authorises and locks an expense.
create function public._load_expense_for_change(p_expense uuid) returns public.expenses
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid; v_exp public.expenses;
begin
  select * into v_exp from public.expenses where id = p_expense and deleted_at is null;
  if not found then raise exception 'Expense not found'; end if;
  v_uid := public._require_member(v_exp.flat_id);
  perform public._lock_flat(v_exp.flat_id);
  select * into v_exp from public.expenses where id = p_expense and deleted_at is null for update;
  if not found then raise exception 'Expense not found'; end if;

  if v_uid <> v_exp.created_by and not public.is_flat_admin(v_exp.flat_id) then
    raise exception 'Only the person who added this expense or a flat admin can change it' using errcode = '42501';
  end if;

  -- Someone who left had their balance frozen at zero; changing an expense they
  -- are part of would silently change it. Such history is read-only.
  if exists (
    select 1 from public.flat_members m
    where m.flat_id = v_exp.flat_id and m.status <> 'active'
      and (m.user_id = v_exp.paid_by
           or m.user_id in (select s.user_id from public.expense_shares s where s.expense_id = v_exp.id))
  ) then
    raise exception 'This expense involves someone who has left the flat and can no longer be changed';
  end if;
  return v_exp;
end $$;

-- Replaces the expense's values AND shares atomically. The previous financial
-- impact disappears because balances are derived from the current shares.
create function public.update_expense(
  p_expense_id uuid, p_title text, p_amount_paise bigint, p_category text, p_paid_by uuid,
  p_split_type text, p_participants jsonb, p_expense_date date,
  p_notes text default null, p_receipt_path text default null,
  p_expected_updated_at timestamptz default null
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_exp public.expenses; v_before jsonb;
begin
  v_exp := public._load_expense_for_change(p_expense_id);
  if p_expected_updated_at is not null and v_exp.updated_at <> p_expected_updated_at then
    raise exception 'This expense was changed by someone else. Reload and try again';
  end if;
  if not public._is_active_member(v_exp.flat_id, p_paid_by) then
    raise exception 'The payer must be a current member of the flat';
  end if;
  if p_receipt_path is not null and left(p_receipt_path, 37) <> v_exp.flat_id::text || '/' then
    raise exception 'Invalid receipt path';
  end if;

  v_before := public._expense_snapshot(v_exp.id);
  update public.expenses
     set title = btrim(p_title), amount_paise = p_amount_paise, category = p_category,
         paid_by = p_paid_by, split_type = p_split_type, expense_date = p_expense_date,
         notes = nullif(btrim(coalesce(p_notes, '')), ''), receipt_path = p_receipt_path
   where id = v_exp.id;
  perform public._replace_shares(v_exp.id, v_exp.flat_id, p_amount_paise, p_split_type, p_participants);
  perform public._log_activity(v_exp.flat_id, 'expense.updated', 'expense', v_exp.id, v_before, public._expense_snapshot(v_exp.id));
end $$;

-- Soft delete: the row and its shares stay for the audit trail, but balances ignore it.
create function public.delete_expense(p_expense_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_exp public.expenses; v_before jsonb;
begin
  v_exp := public._load_expense_for_change(p_expense_id);
  v_before := public._expense_snapshot(v_exp.id);
  update public.expenses set deleted_at = now(), deleted_by = auth.uid() where id = v_exp.id;
  perform public._log_activity(v_exp.flat_id, 'expense.deleted', 'expense', v_exp.id, v_before, null);
end $$;

-- ---------- settlements --------------------------------------------------------------
-- Either party of the payment may record it. The amount may not exceed what
-- p_paid_by currently owes p_paid_to.
create function public.record_settlement(
  p_flat_id uuid, p_paid_by uuid, p_paid_to uuid, p_amount_paise bigint, p_method text,
  p_settled_on date, p_idempotency_key uuid, p_notes text default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid; v_id uuid; v_owed bigint; v_existing public.settlements;
begin
  v_uid := public._require_member(p_flat_id);
  perform public._lock_flat(p_flat_id);

  select * into v_existing from public.settlements
   where flat_id = p_flat_id and idempotency_key = p_idempotency_key;
  if found then
    if v_existing.created_by <> v_uid then raise exception 'Duplicate request key'; end if;
    return v_existing.id;
  end if;

  if v_uid <> p_paid_by and v_uid <> p_paid_to then
    raise exception 'You can only record payments you made or received' using errcode = '42501';
  end if;
  if p_paid_by = p_paid_to then raise exception 'You cannot settle with yourself'; end if;
  if not public._is_active_member(p_flat_id, p_paid_by) or not public._is_active_member(p_flat_id, p_paid_to) then
    raise exception 'Both people must be current members of the flat';
  end if;
  if p_amount_paise is null or p_amount_paise <= 0 then raise exception 'Amount must be greater than zero'; end if;

  select coalesce(sum(amount_paise), 0) into v_owed
    from public._pair_balances(p_flat_id) where debtor = p_paid_by and creditor = p_paid_to;
  if v_owed = 0 then raise exception 'Nothing is owed in this direction'; end if;
  if p_amount_paise > v_owed then raise exception 'Amount is more than the outstanding balance'; end if;

  insert into public.settlements (flat_id, paid_by, paid_to, amount_paise, method, settled_on, notes,
                                  created_by, idempotency_key)
  values (p_flat_id, p_paid_by, p_paid_to, p_amount_paise, p_method, p_settled_on,
          nullif(btrim(coalesce(p_notes, '')), ''), v_uid, p_idempotency_key)
  returning id into v_id;

  perform public._log_activity(p_flat_id, 'settlement.created', 'settlement', v_id, null,
    jsonb_build_object('paid_by', p_paid_by, 'paid_to', p_paid_to, 'amount_paise', p_amount_paise, 'method', p_method));
  return v_id;
end $$;
