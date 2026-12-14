-- =============================================================================
-- FlatMate · 011 · Function privilege lockdown (found in the Phase 7 security review)
-- Postgres makes new functions executable by PUBLIC (hence by the anonymous role).
-- Migration 003 locked the functions that existed then, but its
-- "alter default privileges ... revoke" cannot remove that built-in default, so
-- functions added later (004-010) were left callable by anyone with the public
-- key. Every one of them checks the signed-in user itself, so nothing was
-- exploitable, but a client-facing API should expose only what is intended.
--
-- This re-applies the lockdown to everything and grants back exactly the
-- reviewed client API. RULE FOR FUTURE MIGRATIONS: every new function must end
-- with an explicit  revoke ... from public, anon;  and, if clients should call
-- it,  grant execute ... to authenticated;  (a catalog test enforces the list).
-- =============================================================================

revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function
  public.is_flat_member(uuid),
  public.is_flat_admin(uuid),
  public.shares_flat_with(uuid),
  public.receipt_flat_id(text),
  public.create_flat(text),
  public.rename_flat(uuid, text),
  public.create_invitation(uuid, integer, integer),
  public.revoke_invitation(uuid),
  public.preview_invitation(text),
  public.join_flat_by_code(text),
  public.leave_flat(uuid),
  public.remove_member(uuid, uuid),
  public.set_member_role(uuid, uuid, text),
  public.create_expense(uuid, text, bigint, text, uuid, text, jsonb, date, uuid, text, text),
  public.update_expense(uuid, text, bigint, text, uuid, text, jsonb, date, text, text, timestamptz),
  public.delete_expense(uuid),
  public.record_settlement(uuid, uuid, uuid, bigint, text, date, uuid, text),
  public.reverse_settlement(uuid, uuid, text),
  public.flat_pair_balances(uuid),
  public.flat_member_balances(uuid),
  public.flat_dashboard(uuid, date, integer),
  public.flat_report(uuid, date, date, text, uuid),
  public.compute_shares(bigint, text, jsonb),
  public.delete_my_account(text)
to authenticated;

-- Profile photos are shown to flatmates: only https links are accepted (a flatmate cannot plant a
-- javascript:/data: URL or a plain-http tracking pixel in someone else's screen).
alter table public.profiles add constraint profiles_avatar_https
  check (avatar_url is null or (char_length(avatar_url) <= 500 and avatar_url ~ '^https://[^[:space:]]+$'));
