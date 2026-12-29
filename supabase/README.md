# Supabase setup for FlatMate

## 1. Create the project
1. Sign in at https://supabase.com and click **New project**.
2. Pick a name (e.g. `flatmate`), a strong database password (store it in a password manager) and the region closest to you.
3. Wait for provisioning to finish (about 2 minutes).

## 2. Run the migrations (in order)
Open **SQL Editor → New query**, paste each file's contents and click **Run**. Run them in this order, one at a time:

| Order | File | What it does |
|---|---|---|
| 1 | `migrations/001_schema.sql` | Tables, constraints, integrity triggers |
| 2 | `migrations/002_functions.sql` | All financial and membership logic (the only write path) |
| 3 | `migrations/003_security.sql` | Row Level Security, privileges, realtime |
| 4 | `migrations/004_storage.sql` | Private `receipts` bucket and its policies |
| 5 | `migrations/005_profile_email_sync.sql` | Keeps `profiles.email` in step with the auth account |
| 6 | `migrations/006_dashboard.sql` | `flat_dashboard()` — totals, monthly and category aggregates computed in the database |
| 7 | `migrations/007_settlement_reversals.sql` | `reverse_settlement()` — corrects a mistaken payment by appending a mirror entry; history stays immutable |
| 8 | `migrations/008_reports.sql` | `flat_report()` — report totals, series, categories and per-person figures computed in the database |
| 9 | `migrations/009_receipt_cleanup.sql` | Lets users delete only their own unattached receipt uploads |
| 10 | `migrations/010_delete_account.sql` | `delete_my_account()` — anonymises the person, keeps all financial history |
| 11 | `migrations/011_function_lockdown.sql` | Security fix from the Phase 7 review: re-locks every function, grants back only the reviewed API; https-only profile photos |
| 12 | `migrations/012_monthly_cycles.sql` | Monthly cycles (8th → 7th): `flat_pair_balances_at()` (balances as of a date, same calculation), closed cycles locked after a grace period to the 10th, and only the receiver can confirm (or undo) a payment. Changes no data |
| 13 | `migrations/013_activity_reads.sql` | "New activity" that survives being away: `flat_unread_activity()` and `mark_activity_read()`, plus a private `expense_reads` table and `flat_members.activity_since`. Nothing is written when an expense is created. Changes no existing data (existing members start caught up) |

**Adding a migration later?** Every new function must finish with `revoke execute on function ... from public, anon;` and, if
the browser should call it, `grant execute on function ... to authenticated;`. Postgres makes new functions callable by everyone
by default; a test in `supabase/tests/db.test.js` fails if the callable list changes without review.

Each should finish with "Success. No rows returned". Do not re-run a migration that already succeeded.

## 3. Connect the app
1. **Project Settings → API**: copy the **Project URL** and the **anon / public** key.
2. In the project root run `cp .env.example .env.local`, then fill in
   `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
3. **Never** use the `service_role` key anywhere in this project. It bypasses all security.
4. Restart `npm run dev` (Vite reads env files only at startup).

## 4. Authentication settings (needed from Phase 2)
**Authentication → URL Configuration**
- Site URL: `http://localhost:5173`
- Redirect URLs: add `http://localhost:5173/**` (and your production URL later).

**Authentication → Providers → Email**
- While developing you may turn **Confirm email** off for quicker sign-up.
- Turn it back **on** before going live.

## 5. Before going live (production checklist)
- **Authentication → Providers → Email**: turn **Confirm email ON**, set **Minimum password length** to 8.
- **Authentication → URL Configuration**: set the Site URL and Redirect URLs to your production domain.
- **Custom SMTP** (Authentication → Emails → SMTP Settings): Supabase's built-in mailer only delivers to your own team
  members and is heavily rate-limited, so real users won't receive verification or reset emails without it.
- Re-run `npm run smoke` only against a development project (it needs Confirm email OFF and creates test users).
- **Since 012 the smoke test needs updating before it can pass:** it records payments as the payer and uses fixed 2026 dates, which the receiver-only rule and the closed-cycle lock now refuse. `npm run test:db` covers this logic in the meantime.

## 6. Tests
`npm test` runs everything. The database tests (`supabase/tests/db.test.js`) execute these same
migrations in an in-process Postgres (PGlite) with stand-ins for Supabase's `auth` and `storage`
schemas, acting as the `authenticated` role so RLS and grants are really exercised.
PGlite is not identical to Supabase, so `npm run smoke` (`scripts/smoke-test.mjs`) repeats the key checks against your
real project using only the public key (needs Confirm email OFF; creates throwaway `@example.com` users).

## 7. Removing test data
The smoke and browser tests leave throwaway accounts and flats. `supabase/maintenance/cleanup_test_data.sql` removes
exactly those (test-only `@example.com` addresses), previews first, and never touches real people. It is covered by a database test.

## Security model in one paragraph
Browsers can only **read** rows their flat's RLS allows. Every write (create expense, edit, delete,
settle, join, leave…) goes through a `SECURITY DEFINER` function that checks `auth.uid()`,
re-computes all shares server-side, validates membership and balances, and writes an audit row,
all in one transaction. Direct `INSERT/UPDATE/DELETE` on financial tables is revoked.
