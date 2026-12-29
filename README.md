# FlatMate

Split flat expenses with exactly the people who share them. React + Vite + Tailwind + Supabase (Auth, Postgres, Realtime, Storage).

**Features:** accounts and flats with invitations and roles; expenses with equal, exact-amount, percentage and share-based splits;
My Expenses vs Flat Activity; pairwise balances with receiver-confirmed payments (undo keeps history); dashboard, reports, charts and CSV export;
receipt photos; live updates; account deletion that preserves everyone's history. Money is INR, stored as integer paise.

## Quick start
```bash
npm install
cp .env.example .env.local   # then add your Supabase URL + anon key (see supabase/README.md)
npm run dev                  # http://localhost:5173
```

## Scripts
| Command | Purpose |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` / `npm run preview` | Production build into `dist/` / serve it locally |
| `npm test` | All tests (unit + database) |
| `npm run test:unit` / `npm run test:db` | Only one of the two |
| `npm run smoke` | Security/auth/feature smoke test against your real Supabase project (see supabase/README.md) |
| `node scripts/perf-db.mjs [N]` | Database timing with N seeded expenses (default 20,000) |
| `npm run lint` | oxlint |

## Layout
- `src/utils/`: pure money, split, balance, report and form logic (unit-tested; no UI, no network)
- `src/services/`, `src/hooks/`: all Supabase calls, and the TanStack Query hooks over them
- `src/pages/`, `src/components/`: screens (each page is its own lazily loaded chunk)
- `supabase/migrations/`: the database (schema, functions, RLS, storage), numbered; `supabase/tests/`: database tests
- `supabase/maintenance/`: one-off scripts (test-data cleanup)

## Money
Always integer **paise**. The database function `compute_shares` is the authority for splits;
`src/utils/split.js` mirrors it for live previews, and a randomised parity test keeps them identical.

## Deploying
1. Create the Supabase project and run migrations 001-011 in order ([supabase/README.md](supabase/README.md)).
2. Build with the two public variables set: `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (anon key only, **never** the service-role key).
   `npm run build` outputs static files in `dist/`; host them anywhere that serves static files.
3. Single-page-app fallback and security headers are included for **Vercel** (`vercel.json`) and **Netlify / Cloudflare Pages**
   (`public/_headers`, `public/_redirects`). On another host, send every route to `index.html` and copy the headers from `vercel.json`
   (Content-Security-Policy, nosniff, frame denial, referrer and permissions policies, HSTS).
   The CSP allows connections only to your own origin and `*.supabase.co` (REST, auth, storage, realtime websocket). If you use a custom Supabase domain, add it to `connect-src`.
4. In Supabase: set the Site URL and Redirect URLs to the production domain, turn **Confirm email ON**, set a custom SMTP provider,
   minimum password length 8 (checklist in supabase/README.md section 5). Enable CAPTCHA (next section) and review the auth rate limits.
5. Run the checklist in [SECURITY.md](SECURITY.md).

## Sign in with Google (optional, free)

The sign-in and sign-up pages show **Continue with Google** automatically once Google is switched on in Supabase (the app reads the project's public auth settings); before that the button stays hidden. No code or environment variable changes are needed.

1. Google Cloud Console, **Google Auth Platform**: create a project, set up the consent screen (External, app name, support email), then create an **OAuth client ID** of type *Web application*.
2. Authorized redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`.
3. Supabase, Authentication, Sign In / Providers, **Google**: enable it and paste the Client ID and Client Secret. The secret lives only in the Supabase dashboard, never in this repo or a `VITE_` variable.
4. Publish the consent screen (Audience, *Publish app*), otherwise only listed test users can sign in. With only the basic email and profile scopes no Google review is needed.

The flow uses PKCE like the email links: Google returns to `/auth/callback?code=…`, which is exchanged for a session. A new Google user gets a profile from the name Google provides; if the email already has a FlatMate account, Supabase links the two (both are verified emails). Invite links survive the trip (the return path is kept in sessionStorage and only same-app paths are accepted). People who joined with Google can optionally set a password in Settings.

## CAPTCHA (Cloudflare Turnstile)

Supabase can require a CAPTCHA token on sign-up, sign-in, password reset and resend. The app already sends one when configured. **Order matters**, because once Supabase enforces CAPTCHA any client without a token is refused:

1. Cloudflare dashboard, Turnstile, add a widget for your production domain. You get a **site key** (public) and a **secret key** (private).
2. Set `VITE_TURNSTILE_SITE_KEY` to the site key in your host's environment variables and **redeploy**. Check that the widget appears on `/login`.
3. Only then, in Supabase, Authentication, Attack Protection, enable CAPTCHA, choose Turnstile and paste the **secret key**. The secret goes only in the Supabase dashboard, never in this repo or a `VITE_` variable.
4. Test sign-up, sign-in, forgot-password and resend on the live site.

With the variable empty (local development, `npm run smoke`) the widget is hidden and no token is sent. While Supabase CAPTCHA is on, the smoke test and the e2e scripts that call the Auth API directly will be refused, so run them before enabling it, or against a separate project. The Content-Security-Policy in `vercel.json` and `public/_headers` already allows `challenges.cloudflare.com`.

## Backups

`bash scripts/backup-db.sh` makes a full backup (your data, accounts and receipt records) into `backups/` (git-ignored) and checks it. It only reads from the database. It asks for the connection string hidden and never stores it.

**One-time install** (Ubuntu's own `postgresql-client` is version 16 and can't back up a newer Supabase server; this adds the official PostgreSQL packages):
```
sudo apt install -y postgresql-common
sudo /usr/share/postgresql-common/pgdg/apt.postgresql.org.sh
sudo apt install -y postgresql-client-17
```
**Connection string:** Supabase dashboard, **Connect** (top bar), **Session pooler**, copy it and put your database password in place of `[YOUR-PASSWORD]` (forgot it? Project Settings, Database, Reset database password; the app is not affected).

**Restore** (only if something went wrong; ask for help first): `pg_restore --clean --if-exists --no-owner --dbname "<connection string>" backups/<file>.dump`.

## Deploying a database change safely

1. `npm test`, `npm run lint`, `npm run build` all pass.
2. Back up: `bash scripts/backup-db.sh`, and keep a second copy of the file somewhere safe.
3. In the SQL Editor, run `supabase/maintenance/verify_fingerprint.sql` (read-only) and save the result.
4. Run the new migration in the SQL Editor (each one is a single transaction: all or nothing).
5. Run `verify_fingerprint.sql` again: every line must match step 3. If anything differs, stop and restore the backup.
6. Only then `git push` (Vercel deploys the app).

Never run `scripts/smoke-test.mjs` or anything in `supabase/maintenance/` other than `verify_fingerprint.sql` against production without a deliberate decision: the smoke test creates test accounts and the clean-up script deletes data.

## New activity and in-app notifications

- **Never miss an expense (migration 013).** The Activity tab shows a red count of expenses flatmates added since you last opened Flat Activity, including ones added while your app was closed. Opening Flat Activity labels each of them **New**, shows "N new expenses since your last visit", and marks exactly those expenses as read (by id), so nothing is skipped and nothing is counted twice. Your own expenses never count. Read state is kept per person in the database (`expense_reads`), so it is the same on every device. The count refreshes when the app opens or comes back to the foreground, and live through the existing Realtime channel.
- **Popups while the app is open.** When a flatmate adds an expense while you have FlatMate open, a small popup shows who added it, the title, the amount and your share. Popups only appear while the app is open; nothing is pushed to a closed app.
- Both reuse what exists (Realtime, the expense list, Row Level Security). No extra service, cost or browser permission. If migration 013 isn't applied yet, the count and "New" labels simply stay off.
- Code: `supabase/migrations/013_activity_reads.sql`, `src/services/activityService.js`, `src/hooks/useActivity.js`, `src/notifications/`, `src/components/notifications/`.

## Install on a phone (PWA) and offline behaviour

FlatMate is an installable web app. On **Android (Chrome)**: open the site, tap the **⋮** menu, then **Install app** (or **Add to Home screen**); Settings inside the app also shows an **Install app** button when the browser offers it. It then opens full screen with no address bar, with its own icon and launch screen. On **iPhone (Safari)**: tap Share, then **Add to Home Screen**.

- A small service worker (`pwa/sw.template.js`, built into `dist/sw.js`) keeps only the app's own files (HTML, JS, CSS, icons) so it opens quickly and shows an offline screen. It only ever touches same-origin GET requests: every Supabase call (data, sign-in, storage) goes straight to the network, so **no balances, expenses, tokens or private responses are stored**, and nothing can be saved while offline.
- While offline a banner says so. Adding an expense or recording a payment fails with a clear message and is **never queued**; nothing is sent later without you pressing the button again.
- When a new version is deployed, a "new version is ready" bar appears; tapping **Reload** switches to it (an open form is never wiped without you choosing).
- The worker is registered only in production builds, never in `npm run dev`. Icons live in `public/icons/`, the manifest in `public/manifest.webmanifest`.
- On phones, pinch and double-tap zoom are switched off so the installed app feels native (`index.html` viewport, `touch-action: manipulation`, and `src/pwa/preventZoom.js` for iPhone Safari, which ignores the viewport setting). Every text field uses 16px text, so iOS never zooms into a field. Desktop browser zoom is unaffected. This is a deliberate trade-off: people who rely on pinch-zoom can use the phone's own Zoom or Larger Text accessibility settings.

### Add expense form
New expenses are always **paid by the person adding them**; there is no "Paid by" or "Notes" field. Editing an older expense keeps its original payer and notes unchanged (both are still sent back on save, because `update_expense` rewrites them).
The amount sits in a large card that also shows your own share as you type; each person's chip shows their share, and the Save button shows the total. Shares on screen are a preview only: the database recomputes them on save.

## How money works in FlatMate (monthly cycles)

- **Cycles run from the 8th to the 7th.** Every expense belongs to the cycle of its date; the Dashboard shows the current cycle, its dates and its total, and *Monthly history* shows any past cycle: opening balances, expenses, payments and closing balances.
- **Balances are a running total that never resets.** Whatever is still unpaid on the 7th is simply still owed on the 8th (it is marked "carried from before 8 Dec" on the Balances page). New expenses add to it; nothing is recalculated from scratch.
- **There is no Settle Up.** People pay each other outside the app (UPI, cash, bank) on any day. The person who **received** the money taps **Received?** next to the payer's name on the Balances page (the Dashboard's balance card links there with **Details**), checks the amount (lower it for a part payment) and the date, and confirms. Only the receiver can confirm, so nobody can mark their own debt as paid; a mistake can be undone by the receiver or a flat admin, and the record stays in the history.
- **Closed cycles are locked.** The previous cycle can still be corrected until the 10th; after that, expenses dated in it can't be added, edited or deleted, and payments can't be dated in it. This keeps past months exactly as they were. All of this is enforced in the database (migration 012), in India time.
