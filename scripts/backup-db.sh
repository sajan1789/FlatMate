#!/usr/bin/env bash
# FlatMate · full database backup (read-only for the database: pg_dump only reads).
#
#   bash scripts/backup-db.sh
#
# Asks for your Supabase connection string (Dashboard → Connect → "Session pooler", with your database
# password filled in). It is typed hidden, used once and never saved or printed.
# Writes backups/flatmate-YYYYMMDD-HHMMSS.dump (custom format, restorable with pg_restore) and checks it.
set -euo pipefail
cd "$(dirname "$0")/.."

need() { command -v "$1" >/dev/null || { echo "✗ '$1' is not installed. See README → Backups for the one-time install."; exit 1; }; }
need pg_dump; need pg_restore; need psql

read -rsp "Paste the Supabase connection string (hidden): " DB_URL; echo
[[ "$DB_URL" == postgres*://* ]] || { echo "✗ That doesn't look like a postgresql:// connection string."; exit 1; }
export PGCONNECT_TIMEOUT=15

server=$(psql "$DB_URL" -tAc "show server_version_num") || { echo "✗ Couldn't connect. Check the password and that you used the Session pooler string."; exit 1; }
server_major=$((server / 10000))
client_major=$(pg_dump --version | grep -oE '[0-9]+' | head -1)
if (( client_major < server_major )); then
  echo "✗ pg_dump $client_major is older than the database (PostgreSQL $server_major). Install postgresql-client-$server_major (README → Backups)."
  exit 1
fi

mkdir -p backups
out="backups/flatmate-$(date +%Y%m%d-%H%M%S).dump"
echo "→ Backing up (PostgreSQL $server_major) to $out …"
# Your data (public), accounts (auth) and receipt file records (storage). Receipt images themselves live in Storage.
pg_dump "$DB_URL" --format=custom --no-owner --no-privileges --schema=public --schema=auth --schema=storage --file="$out"

# Check the file is a complete, readable backup that contains the money tables.
list=$(pg_restore --list "$out")
for t in expenses expense_shares settlements flat_members flats profiles; do
  grep -qE "TABLE DATA public $t " <<<"$list" || { echo "✗ Backup is missing table data for $t. Do NOT continue."; exit 1; }
done
rows=$(psql "$DB_URL" -tAc "select (select count(*) from public.expenses)||' expenses, '||(select count(*) from public.settlements)||' payments, '||(select count(*) from public.flat_members)||' memberships'")
unset DB_URL
echo "✓ Backup OK: $out ($(du -h "$out" | cut -f1)). Database had: $rows."
echo "  Keep a copy somewhere safe too (e.g. Google Drive). Restore help: README → Backups."
