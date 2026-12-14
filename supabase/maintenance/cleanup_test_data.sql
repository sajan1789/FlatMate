-- =============================================================================
-- FlatMate · maintenance · remove throwaway TEST data (smoke / browser tests)
--
-- The automated tests create real accounts on your Supabase project:
--   flatmate.smoke.*@example.com, flatmate.e2e.*@example.com,
--   flatmate.rt.*@example.com, flatmate.probe.*@example.com, flatmate.s.*@example.com
-- This script removes those accounts, the flats they created (with everything in
-- them), and any "deleted account" left with no history. It NEVER touches other
-- people: the patterns are test-only addresses at example.com.
--
-- HOW TO USE (Supabase Dashboard > SQL Editor):
--   1. Run PART 1 (preview). Check the counts are what you expect.
--   2. Run PART 2 (delete) in a separate run.
--   3. Receipt images are not removed by SQL (Supabase protects storage tables):
--      delete the folders under Storage > receipts from the dashboard.
-- Deliberately hard-deleting is only for test data; real users close their account
-- with "Delete account" in Settings, which preserves history.
-- =============================================================================

-- ---------- PART 1: PREVIEW (read-only) ----------
with test_users as (
  select id from auth.users
   where email like 'flatmate.smoke.%@example.com' or email like 'flatmate.e2e.%@example.com'
      or email like 'flatmate.rt.%@example.com'    or email like 'flatmate.probe.%@example.com'
      or email like 'flatmate.s.%@example.com'
)
select
  (select count(*) from test_users)                                              as test_accounts,
  (select count(*) from public.flats f where f.created_by in (select id from test_users)) as test_flats,
  (select count(*) from public.expenses e join public.flats f on f.id = e.flat_id
     where f.created_by in (select id from test_users))                           as expenses_in_test_flats,
  (select count(*) from auth.users where email like '%@example.com'
     and email not like 'flatmate.smoke.%' and email not like 'flatmate.e2e.%'
     and email not like 'flatmate.rt.%' and email not like 'flatmate.probe.%'
     and email not like 'flatmate.s.%')                                           as OTHER_example_com_accounts_left_alone;

-- ---------- PART 2: DELETE (run only after checking the preview) ----------
begin;

-- 1. The test flats (cascades to their members, expenses, shares, settlements, invitations and audit rows).
delete from public.flats
 where created_by in (
   select id from auth.users
    where email like 'flatmate.smoke.%@example.com' or email like 'flatmate.e2e.%@example.com'
       or email like 'flatmate.rt.%@example.com'    or email like 'flatmate.probe.%@example.com'
       or email like 'flatmate.s.%@example.com');

-- 2. The test accounts, plus any deleted account (from the delete-account test) that no longer has any history.
delete from auth.users u
 where u.email like 'flatmate.smoke.%@example.com' or u.email like 'flatmate.e2e.%@example.com'
    or u.email like 'flatmate.rt.%@example.com'    or u.email like 'flatmate.probe.%@example.com'
    or u.email like 'flatmate.s.%@example.com'
    or (u.email like 'deleted-%@deleted.invalid'
        and exists (select 1 from public.profiles p where p.id = u.id and p.deleted_at is not null)
        and not exists (select 1 from public.flat_members m where m.user_id = u.id)
        and not exists (select 1 from public.expenses e where e.paid_by = u.id or e.created_by = u.id)
        and not exists (select 1 from public.expense_shares s where s.user_id = u.id)
        and not exists (select 1 from public.settlements t where t.paid_by = u.id or t.paid_to = u.id or t.created_by = u.id)
        and not exists (select 1 from public.flats f where f.created_by = u.id)
        and not exists (select 1 from public.flat_invitations i where i.created_by = u.id));

commit;
