-- =============================================================================
-- FlatMate · 005 · Keep profiles.email in step with the auth account
-- profiles.email is a copy used to show flatmates; auth.users is the source of
-- truth. Runs after Supabase confirms an email change.
-- =============================================================================

create function public.handle_user_email_change() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.profiles set email = new.email
   where id = new.id and email is distinct from new.email;
  return new;
end $$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function public.handle_user_email_change();
