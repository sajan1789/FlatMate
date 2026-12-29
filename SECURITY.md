# Security notes and review (Phase 7)

## Model
- Browsers hold only the public (anon) key. **No secret or service-role key exists anywhere in this repository or the built bundle** (scanned).
- Reads are filtered by Row Level Security: you see a flat's data only while you are an active member (former members see nothing of it).
- **All writes** go through `SECURITY DEFINER` functions that authenticate with `auth.uid()`, take a per-flat advisory lock, validate,
  recompute shares on the server, and append an audit row, in one transaction. Direct `INSERT/UPDATE/DELETE` on every table is revoked
  (the only client-writable columns are `full_name`, `avatar_url`, `upi_id` of your own profile).
- Financial records are never rewritten: expenses are soft-deleted, payments are immutable (corrected by an appended reversal), the audit log is append-only.
- Idempotency keys make retries and double-clicks safe; optimistic concurrency stops silent overwrites of someone else's edit.

## Automated checks that keep this true
`supabase/tests/db.test.js` ("security audit") fails if: a public table lacks RLS; the anonymous role gains any table/function privilege;
a client gains any write privilege or write policy; a `SECURITY DEFINER` function lacks a pinned `search_path`; an internal helper or trigger
function becomes callable; or the list of client-callable functions changes without review. `npm run smoke` repeats the important ones on the real project.

## Findings from the Phase 7 review
| # | Finding | Severity | Fix |
|---|---|---|---|
| 1 | Functions created by migrations 004-010 (reports, dashboard, reversals, receipts helper, trigger functions) were executable by the anonymous role, because Postgres grants new functions to PUBLIC and the earlier "alter default privileges" cannot remove that. Each function checks the signed-in user itself, so nothing was exploitable, but the exposed API was wider than intended. | Low (defence in depth) | Migration 011 re-locks all functions and grants back the reviewed list; a catalog test pins it. |
| 2 | A deleted account could have re-joined a flat it had left (re-activation updates a row instead of inserting) with a still-valid access token. Found by a test while building `delete_my_account`. | Medium (before release) | Trigger blocks both insert and re-activation for deleted accounts, and blocks profile edits. |
| 3 | `profiles.avatar_url` was client-writable with no format check, so a flatmate could place a `javascript:`/`http:` URL in front of others. | Low | https-only database check (011) and the Avatar component only loads https images. |
| 4 | No Content-Security-Policy or hardening headers. | Medium | Strict CSP + headers shipped (`vercel.json`, `public/_headers`); verified on the production build with zero violations across the full browser suite. |

No issues were found in: XSS sinks (no `dangerouslySetInnerHTML`, `innerHTML`, `eval`), open redirects (post-login paths are validated),
token storage (Supabase's own storage; app stores only the active-flat id), dependencies (`npm audit`: 0 vulnerabilities), receipts (private bucket,
type/size/magic-byte checks, short-lived signed links, folder-per-flat policies), CSV export (formula injection neutralised).

## Known limitations / accepted risks
- Supabase access tokens stay valid until they expire (default 1 hour) even after sign-out-everywhere or account deletion; deleted accounts are blocked from every write meanwhile.
- Receipt files are never deleted when an expense's receipt is replaced or removed (the audit trail may reference them).
- Title search uses `ILIKE` without a trigram index (fast up to tens of thousands of expenses per flat; measured below).
- Rate limiting and bot protection come from Supabase Auth settings. The app supports Cloudflare Turnstile: set `VITE_TURNSTILE_SITE_KEY` and enable CAPTCHA in Supabase with the matching secret (see README, "CAPTCHA"). The widget is shown on sign-in, sign-up, forgot-password and every resend button, because Supabase then requires a token on all of those endpoints.
- `unsafe-inline` styles are allowed in the CSP (the chart library and React set inline styles); scripts are strictly `self`.

## Performance (measured, 20,000 expenses / 120,000 shares in one flat, in-process Postgres)
Dashboard ~0.2 s, 3-year report ~0.25 s, pairwise balances ~0.1 s, an expense list page ~10 ms, My Expenses ~4 ms, title search ~0.2 s.
Typical flats have hundreds of expenses, so real timings are far lower. `node scripts/perf-db.mjs` reproduces this.
First load is about 180 kB gzipped (React, Supabase, TanStack Query, app shell); the chart library (~120 kB gzipped) loads only on the Dashboard and Reports; every page is its own chunk.

## Pre-launch checklist
- [ ] Migrations 001-011 applied; `npm run smoke` passes against a development project.
- [ ] Confirm email ON, custom SMTP, password length 8+, Site URL / Redirect URLs set to the production domain.
- [ ] CAPTCHA: site key in the host's env vars AND secret in Supabase (in that order, see README), plus sensible rate limits.
- [ ] Production env has only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- [ ] Security headers are served (check with `curl -I https://your-domain/`).
- [ ] Test data removed (`supabase/maintenance/cleanup_test_data.sql`) and the Storage receipts folders of test flats deleted.
- [ ] Backups: the Free plan has no downloadable backups; take one with `scripts/backup-db.sh` before every database change (README → Backups).

## Service worker (installable app)

`dist/sw.js` caches the app's own static files only. It ignores every non-GET request and every cross-origin request (Supabase, Cloudflare), so authentication tokens, API responses, receipts and financial data are never written to Cache Storage. This is checked by the browser test `pwa.mjs` (cache entries are all same-origin build files, none from Supabase). `sw.js` and the manifest are served with `Cache-Control: no-cache` so a fixed worker is picked up immediately. React Query's cache lives in memory only and is cleared on sign-out.

## Monthly cycles and payment confirmation (migration 012)

- **Only the receiver confirms a payment.** A database trigger on `settlements` requires `created_by = paid_to` for new payments, and for an undo (reversal) the original receiver or a flat admin. So a debtor cannot reduce their own debt through the API, even though `record_settlement` accepts either party.
- **Closed cycles are locked by triggers** on `expenses` (insert/update, including soft delete) and `settlements` (insert): nothing dated before the earliest open date (the current cycle's 8th, or the previous cycle's 8th until the 10th) can be written, and payments can't be dated in the future. Hard deletes (only the maintenance clean-up does them) are not affected.
- **"Today" is the India date on the server.** For tests and the SQL editor it can be pinned (`set flatmate.today`) and the lock switched off (`set flatmate.lock = 'off'`), but only when the connection is not the API's `authenticator` login, so app users can never change either. A database test verifies this.
- `flat_pair_balances_at(flat, date)` is a member-only read; `_pair_balances` now wraps the same date-aware query, so there is still exactly one balance calculation. No RLS policy or table grant changed.

## Google sign-in
- OAuth with PKCE (`flowType: 'pkce'`); no tokens in the URL. The client secret is stored only in Supabase.
- `prompt=select_account` so a shared phone never silently reuses someone else's Google session.
- The post-login return path (`src/utils/returnPath.js`) accepts only same-app paths (no `//host`, `/\host`, schemes, or auth pages); unit-tested.
- The button appears only when `/auth/v1/settings` reports Google enabled, so a half-configured provider never shows a broken button.
- Google users still go through the same RLS and invites: signing in grants nothing until they are invited to a flat.

