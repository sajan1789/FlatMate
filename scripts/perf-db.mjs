/**
 * Database performance check: seeds a large flat (default 20,000 expenses x 6 sharers) into an in-process
 * Postgres and times the dashboard, report, balances, list and search queries.  Run: node scripts/perf-db.mjs [N]
 */
import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from "node:url"
const M=fileURLToPath(new URL("../supabase/migrations", import.meta.url))
const db=new PGlite()
await db.exec(`create role anon nologin; create role authenticated nologin; create schema auth;
 create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb not null default '{}', encrypted_password text, banned_until timestamptz);
 create table auth.identities (id uuid primary key default gen_random_uuid(), user_id uuid not null);
 create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid not null);
 create table auth.refresh_tokens (id bigserial primary key, user_id varchar);
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
 grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
 create schema storage; create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
 create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid default auth.uid()); alter table storage.objects enable row level security; grant usage on schema storage to authenticated; grant select, insert, delete on storage.objects to authenticated;`)
for (const f of readdirSync(M).filter(f=>f.endsWith('.sql')).sort()) await db.exec(readFileSync(`${M}/${f}`,'utf8'))
const u=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`
for (let i=1;i<=6;i++) await db.query("insert into auth.users (id,email,raw_user_meta_data) values ($1,$2,'{\"full_name\":\"U\"}')",[u(i),`u${i}@x.com`])
const flat=(await db.query("insert into public.flats (name,created_by) values ('Perf',$1) returning id",[u(1)])).rows[0].id
for (let i=1;i<=6;i++) await db.query("insert into public.flat_members (flat_id,user_id,role) values ($1,$2,$3)",[flat,u(i),i===1?'admin':'member'])
const N=Number(process.argv[2]||20000)
let t=Date.now()
await db.exec(`set session_replication_role = replica;`)
await db.query(`insert into public.expenses (id,flat_id,title,amount_paise,category,paid_by,created_by,split_type,expense_date,idempotency_key)
 select gen_random_uuid(), $1, 'Expense '||g, 60000, (array['rent','food','groceries','other','water'])[1+g%5], ('00000000-0000-4000-8000-'||lpad((1+g%6)::text,12,'0'))::uuid, ('00000000-0000-4000-8000-'||lpad((1+g%6)::text,12,'0'))::uuid,'equal', date '2024-01-01' + (g%900), gen_random_uuid() from generate_series(1,${N}) g`,[flat])
await db.query(`insert into public.expense_shares (expense_id,user_id,share_paise) select e.id, ('00000000-0000-4000-8000-'||lpad(k::text,12,'0'))::uuid, 10000 from public.expenses e, generate_series(1,6) k`)
await db.exec(`set session_replication_role = origin; analyze;`)
console.log(`seeded ${N} expenses, ${N*6} shares in ${Date.now()-t}ms`)
const as=async(fn)=>{await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${u(1)}',false);`);try{return await fn()}finally{await db.exec("reset role; select set_config('request.jwt.claim.sub','',false);")}}
const time=async(name,sql,params=[])=>{const s=Date.now();const r=await as(()=>db.query(sql,params));console.log(name.padEnd(34),String(Date.now()-s).padStart(6),'ms', r.rows.length,'rows');}
await time('flat_pair_balances',"select * from public.flat_pair_balances($1)",[flat])
await time('flat_member_balances',"select * from public.flat_member_balances($1)",[flat])
await time('flat_dashboard',"select public.flat_dashboard($1,'2026-12-14',6)",[flat])
await time('flat_report (3y, monthly)',"select public.flat_report($1,'2024-01-01','2026-12-31')",[flat])
await time('flat_report (30d, daily)',"select public.flat_report($1,'2025-06-01','2025-06-30')",[flat])
await time('list page 1 (20, all)',"select e.id, x.expense_shares from (select * from public.expenses where flat_id=$1 order by expense_date desc, created_at desc, id desc limit 20) e left join lateral (select array_agg(user_id) expense_shares from public.expense_shares s where s.expense_id=e.id) x on true",[flat])
await time('list page 100 (offset 1980)',"select id from public.expenses where flat_id=$1 order by expense_date desc, created_at desc, id desc offset 1980 limit 20",[flat])
await time('my expenses (inner join)',"select e.id from public.expenses e join public.expense_shares s on s.expense_id=e.id and s.user_id=$2 where e.flat_id=$1 order by e.expense_date desc, e.created_at desc, e.id desc limit 20",[flat,u(1)])
await time('search title ilike',"select id from public.expenses where flat_id=$1 and title ilike '%Expense 1234%' order by expense_date desc limit 20",[flat])
const plan=await as(()=>db.query("explain select e.id from public.expenses e join public.expense_shares s on s.expense_id=e.id and s.user_id=$2 where e.flat_id=$1 order by e.expense_date desc, e.created_at desc, e.id desc limit 20",[flat,u(1)]))
console.log(plan.rows.map(r=>r['QUERY PLAN']).join('\n'))
process.exit(0)
