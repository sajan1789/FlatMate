-- =============================================================================
-- FlatMate · 010 · delete_my_account
-- Lets a person close their account WITHOUT rewriting anyone's financial history.
--
--   * refused while the person owes or is owed money in any flat (same rule as
--     leaving a flat) or is the only admin of a flat that still has other members;
--   * memberships become 'left'; every expense, share and settlement they were
--     part of stays exactly as it was, and the audit log is untouched;
--   * the profile is anonymised (name "Deleted user"; email, photo and UPI id
--     removed) so flatmates see "Deleted user" on old records;
--   * their open invitations are revoked, sign-in is disabled, the email address
--     is freed for re-use, and every session is ended.
-- The auth row is kept (disabled and scrambled), never hard-deleted: the foreign
-- keys from financial history to the profile are intentionally non-cascading.
-- =============================================================================

alter table public.profiles add column deleted_at timestamptz;

-- A deleted account's still-valid token must not be able to rename the profile...
create function public.profiles_block_deleted_edit() returns trigger
language plpgsql as $$
begin
  if old.deleted_at is not null and pg_trigger_depth() = 1 then
    raise exception 'This account has been deleted' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger profiles_block_deleted_edit before update on public.profiles
  for each row execute function public.profiles_block_deleted_edit();

-- ...or join or create a flat during the minutes before its token expires.
create function public.flat_members_block_deleted() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if exists (select 1 from public.profiles where id = new.user_id and deleted_at is not null) then
    raise exception 'This account has been deleted' using errcode = '42501';
  end if;
  return new;
end $$;
-- Covers both a new membership (insert) and re-joining a flat they had left (status flips back to active).
create trigger flat_members_block_deleted before insert or update of status on public.flat_members
  for each row when (new.status = 'active') execute function public.flat_members_block_deleted();

create function public.delete_my_account(p_confirm text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_flat record;
begin
  if v_uid is null then raise exception 'You must be signed in' using errcode = '28000'; end if;
  if p_confirm is distinct from 'DELETE' then raise exception 'Type DELETE to confirm'; end if;
  if exists (select 1 from public.profiles where id = v_uid and deleted_at is not null) then
    raise exception 'This account has already been deleted';
  end if;

  -- Check every flat first, so a refusal changes nothing.
  for v_flat in
    select f.id, f.name, m.role from public.flat_members m join public.flats f on f.id = m.flat_id
     where m.user_id = v_uid and m.status = 'active' order by f.name
  loop
    perform public._lock_flat(v_flat.id);
    if public._member_balance(v_flat.id, v_uid) <> 0 then
      raise exception 'You still have an outstanding balance in "%". Settle up before deleting your account', v_flat.name;
    end if;
    if v_flat.role = 'admin'
       and not exists (select 1 from public.flat_members where flat_id = v_flat.id and status = 'active' and role = 'admin' and user_id <> v_uid)
       and exists (select 1 from public.flat_members where flat_id = v_flat.id and status = 'active' and user_id <> v_uid) then
      raise exception 'Make another member an admin of "%" before deleting your account', v_flat.name;
    end if;
  end loop;

  for v_flat in select flat_id from public.flat_members where user_id = v_uid and status = 'active'
  loop
    update public.flat_members set status = 'left', left_at = now() where flat_id = v_flat.flat_id and user_id = v_uid;
    perform public._log_activity(v_flat.flat_id, 'member.left', 'member', v_uid, null, jsonb_build_object('reason', 'account_deleted'));
  end loop;

  update public.flat_invitations set revoked_at = now() where created_by = v_uid and revoked_at is null;

  -- Disable the sign-in and free the email address.
  update auth.users
     set email = 'deleted-' || v_uid::text || '@deleted.invalid',
         encrypted_password = null,
         banned_until = 'infinity',
         raw_user_meta_data = '{}'::jsonb
   where id = v_uid;
  if to_regclass('auth.identities') is not null then delete from auth.identities where user_id = v_uid; end if;
  if to_regclass('auth.sessions') is not null then delete from auth.sessions where user_id = v_uid; end if;
  if to_regclass('auth.refresh_tokens') is not null then delete from auth.refresh_tokens where user_id = v_uid::text; end if;

  -- Anonymise last (the email trigger above copies the new auth email into the profile).
  update public.profiles
     set full_name = 'Deleted user', email = null, avatar_url = null, upi_id = null, deleted_at = now()
   where id = v_uid;
end $$;

grant execute on function public.delete_my_account(text) to authenticated;
