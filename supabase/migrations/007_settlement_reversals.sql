-- =============================================================================
-- FlatMate · 007 · Settlement reversals
-- Payments stay immutable. A mistaken payment is corrected by APPENDING a
-- reversal: a new settlements row with the parties swapped and the same amount,
-- pointing at the original via reverses_id. Both rows stay in the history, the
-- pairwise balance maths needs no change (a reversal is just a payment the
-- other way), and it works even when the original had cleared the debt.
--
-- Rules (enforced here, not in the browser):
--   * the payer, the receiver or a flat admin may reverse;
--   * a payment can be reversed once, and a reversal cannot be reversed
--     (record a new payment instead);
--   * both people must still be active members (a former member's balance is
--     frozen at zero and must not change);
--   * idempotent per request key; audit-logged as settlement.reversed.
-- =============================================================================

alter table public.settlements add column reverses_id uuid references public.settlements (id);

-- A payment can be reversed at most once (also holds under concurrent requests).
create unique index settlements_one_reversal on public.settlements (reverses_id) where reverses_id is not null;

-- Defence in depth: whatever writes a reversal row, it must exactly mirror its original.
create function public.settlements_check_reversal() returns trigger
language plpgsql as $$
declare v_orig public.settlements;
begin
  if new.reverses_id is null then return new; end if;
  select * into v_orig from public.settlements where id = new.reverses_id;
  if not found then raise exception 'Original payment not found'; end if;
  if v_orig.reverses_id is not null then raise exception 'A reversal cannot be reversed'; end if;
  if v_orig.flat_id <> new.flat_id or v_orig.paid_by <> new.paid_to or v_orig.paid_to <> new.paid_by
     or v_orig.amount_paise <> new.amount_paise then
    raise exception 'A reversal must mirror the original payment';
  end if;
  return new;
end $$;
create trigger settlements_check_reversal before insert on public.settlements
  for each row execute function public.settlements_check_reversal();

create function public.reverse_settlement(p_settlement_id uuid, p_idempotency_key uuid, p_reason text default null)
returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_orig public.settlements;
  v_existing public.settlements;
  v_id uuid;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  select * into v_orig from public.settlements where id = p_settlement_id;
  if not found then raise exception 'Payment not found'; end if;

  v_uid := public._require_member(v_orig.flat_id);
  perform public._lock_flat(v_orig.flat_id);

  -- a retry of the same request returns the same reversal
  select * into v_existing from public.settlements
   where flat_id = v_orig.flat_id and idempotency_key = p_idempotency_key;
  if found then
    if v_existing.created_by <> v_uid or v_existing.reverses_id is distinct from v_orig.id then
      raise exception 'Duplicate request key';
    end if;
    return v_existing.id;
  end if;

  if v_uid <> v_orig.paid_by and v_uid <> v_orig.paid_to and not public.is_flat_admin(v_orig.flat_id) then
    raise exception 'Only the payer, the receiver or a flat admin can reverse a payment' using errcode = '42501';
  end if;
  if v_orig.reverses_id is not null then raise exception 'A reversal cannot be reversed; record a new payment instead'; end if;
  if exists (select 1 from public.settlements where reverses_id = v_orig.id) then
    raise exception 'This payment has already been reversed';
  end if;
  if not public._is_active_member(v_orig.flat_id, v_orig.paid_by) or not public._is_active_member(v_orig.flat_id, v_orig.paid_to) then
    raise exception 'Both people must be current members of the flat to reverse a payment';
  end if;
  if v_reason is not null and char_length(v_reason) > 500 then raise exception 'Keep the reason under 500 characters'; end if;

  insert into public.settlements (flat_id, paid_by, paid_to, amount_paise, method, settled_on, notes,
                                  created_by, idempotency_key, reverses_id)
  values (v_orig.flat_id, v_orig.paid_to, v_orig.paid_by, v_orig.amount_paise, v_orig.method, current_date,
          v_reason, v_uid, p_idempotency_key, v_orig.id)
  returning id into v_id;

  perform public._log_activity(v_orig.flat_id, 'settlement.reversed', 'settlement', v_id,
    jsonb_build_object('settlement_id', v_orig.id, 'paid_by', v_orig.paid_by, 'paid_to', v_orig.paid_to, 'amount_paise', v_orig.amount_paise),
    jsonb_build_object('reversal_id', v_id, 'reason', v_reason));
  return v_id;
end $$;

grant execute on function public.reverse_settlement(uuid, uuid, text) to authenticated;
  