-- =============================================================================
-- FlatMate · 003 · Row Level Security, grants, realtime
--
-- Principle: clients may READ what their flats' RLS allows, and may WRITE only
-- through the functions in 002. Direct INSERT/UPDATE/DELETE on every financial
-- or membership table is revoked, so even a hacked browser cannot forge an
-- expense, a share, a settlement or a role.
-- =============================================================================

alter table public.profiles         enable row level security;
alter table public.flats            enable row level security;
alter table public.flat_members     enable row level security;
alter table public.flat_invitations enable row level security;
alter table public.expenses         enable row level security;
alter table public.expense_shares   enable row level security;
alter table public.settlements      enable row level security;
alter table public.activity_logs    enable row level security;

-- ---------- policies (SELECT only; there are deliberately no write policies) ----
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_flat_with(id));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy flats_select on public.flats for select to authenticated
  using (public.is_flat_member(id));

create policy flat_members_select on public.flat_members for select to authenticated
  using (public.is_flat_member(flat_id));

create policy flat_invitations_select on public.flat_invitations for select to authenticated
  using (public.is_flat_admin(flat_id));

create policy expenses_select on public.expenses for select to authenticated
  using (public.is_flat_member(flat_id) and deleted_at is null);

create policy expense_shares_select on public.expense_shares for select to authenticated
  using (exists (select 1 from public.expenses e
                 where e.id = expense_id and e.deleted_at is null and public.is_flat_member(e.flat_id)));

create policy settlements_select on public.settlements for select to authenticated
  using (public.is_flat_member(flat_id));

create policy activity_logs_select on public.activity_logs for select to authenticated
  using (public.is_flat_member(flat_id));

-- ---------- table privileges ------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
grant select on public.profiles, public.flats, public.flat_members, public.flat_invitations,
                public.expenses, public.expense_shares, public.settlements, public.activity_logs
  to authenticated;
-- Users may edit only these columns of their own profile (RLS limits the row).
grant update (full_name, avatar_url, upi_id) on public.profiles to authenticated;

-- ---------- function privileges -----------------------------------------------------
-- Functions are executable by PUBLIC by default; lock everything down, then
-- grant back only the client-facing API.
revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

grant execute on function
  public.is_flat_member(uuid),
  public.is_flat_admin(uuid),
  public.shares_flat_with(uuid),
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
  public.flat_pair_balances(uuid),
  public.flat_member_balances(uuid),
  public.compute_shares(bigint, text, jsonb)
to authenticated;

-- ---------- realtime (Phase 6 uses it; RLS above still filters what is delivered) ----
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table
      public.expenses, public.expense_shares, public.settlements,
      public.flat_members, public.activity_logs;
  end if;
end $$;
