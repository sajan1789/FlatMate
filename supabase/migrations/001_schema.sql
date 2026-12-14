-- =============================================================================
-- FlatMate · 001 · Schema, constraints and integrity triggers
-- Money is ALWAYS stored as integer paise (bigint). Never floats/numerics.
-- All financial writes go through the SECURITY DEFINER functions in 002; the
-- grants in 003 stop clients from writing these tables directly.
-- =============================================================================

-- ---------- shared trigger helpers ------------------------------------------
create function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------- profiles ---------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text,
  full_name   text not null check (char_length(btrim(full_name)) between 1 and 80),
  avatar_url  text,
  upi_id      text check (upi_id is null or char_length(upi_id) <= 100),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- A profile row is created automatically whenever someone signs up.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    left(coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
                  nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
                  'Flatmate'), 80)
  );
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- flats ------------------------------------------------------------
create table public.flats (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 1 and 80),
  created_by  uuid not null references public.profiles (id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger flats_updated_at before update on public.flats
  for each row execute function public.set_updated_at();

-- ---------- flat_members -----------------------------------------------------
-- Members are never deleted: leaving flips status to 'left' so every historical
-- expense share keeps pointing at a real person.
create table public.flat_members (
  id          uuid primary key default gen_random_uuid(),
  flat_id     uuid not null references public.flats (id) on delete cascade,
  user_id     uuid not null references public.profiles (id),
  role        text not null default 'member' check (role in ('admin', 'member')),
  status      text not null default 'active' check (status in ('active', 'left')),
  joined_at   timestamptz not null default now(),
  left_at     timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint flat_members_unique unique (flat_id, user_id),
  constraint flat_members_left_consistent check ((status = 'left') = (left_at is not null))
);
create index flat_members_user_idx on public.flat_members (user_id) where status = 'active';
create trigger flat_members_updated_at before update on public.flat_members
  for each row execute function public.set_updated_at();

-- ---------- flat_invitations ---------------------------------------------------
create table public.flat_invitations (
  id          uuid primary key default gen_random_uuid(),
  flat_id     uuid not null references public.flats (id) on delete cascade,
  code        text not null unique check (code ~ '^[A-Z0-9]{8,32}$'),
  created_by  uuid not null references public.profiles (id),
  expires_at  timestamptz not null,
  max_uses    integer check (max_uses is null or max_uses > 0),
  use_count   integer not null default 0 check (use_count >= 0),
  revoked_at  timestamptz,
  created_at  timestamptz not null default now()
);
create index flat_invitations_flat_idx on public.flat_invitations (flat_id);

-- ---------- expenses -----------------------------------------------------------
create table public.expenses (
  id               uuid primary key default gen_random_uuid(),
  flat_id          uuid not null references public.flats (id) on delete cascade,
  title            text not null check (char_length(btrim(title)) between 1 and 120),
  amount_paise     bigint not null check (amount_paise > 0 and amount_paise <= 100000000000),
  category         text not null check (category in (
                     'rent', 'electricity', 'water', 'internet', 'groceries',
                     'food', 'cleaning', 'transportation', 'maintenance', 'other')),
  paid_by          uuid not null references public.profiles (id),
  created_by       uuid not null references public.profiles (id),
  split_type       text not null check (split_type in ('equal', 'custom', 'percentage', 'shares')),
  expense_date     date not null,
  notes            text check (notes is null or char_length(notes) <= 1000),
  receipt_path     text check (receipt_path is null or char_length(receipt_path) <= 300),
  idempotency_key  uuid not null,
  deleted_at       timestamptz,
  deleted_by       uuid references public.profiles (id),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint expenses_idempotency unique (flat_id, idempotency_key),
  constraint expenses_deleted_consistent check ((deleted_at is null) = (deleted_by is null))
);
create index expenses_flat_date_idx on public.expenses (flat_id, expense_date desc, created_at desc)
  where deleted_at is null;
create index expenses_paid_by_idx on public.expenses (paid_by);
create trigger expenses_updated_at before update on public.expenses
  for each row execute function public.set_updated_at();

-- ---------- expense_shares -----------------------------------------------------
-- One row per participant. Only people with a row here are financially affected.
-- `split_value` keeps the user's original input (paise / basis points / share
-- units) so the edit form can be re-populated exactly.
create table public.expense_shares (
  id           uuid primary key default gen_random_uuid(),
  expense_id   uuid not null references public.expenses (id) on delete cascade,
  user_id      uuid not null references public.profiles (id),
  share_paise  bigint not null check (share_paise > 0),
  split_value  bigint,
  created_at   timestamptz not null default now(),
  constraint expense_shares_unique unique (expense_id, user_id)
);
create index expense_shares_user_idx on public.expense_shares (user_id);

-- ---------- settlements --------------------------------------------------------
-- Manual payment records. Immutable: a mistake is corrected by recording a
-- reverse payment, so the history is never rewritten.
create table public.settlements (
  id               uuid primary key default gen_random_uuid(),
  flat_id          uuid not null references public.flats (id) on delete cascade,
  paid_by          uuid not null references public.profiles (id),
  paid_to          uuid not null references public.profiles (id),
  amount_paise     bigint not null check (amount_paise > 0 and amount_paise <= 100000000000),
  method           text not null check (method in ('upi', 'cash', 'bank_transfer')),
  settled_on       date not null,
  notes            text check (notes is null or char_length(notes) <= 500),
  created_by       uuid not null references public.profiles (id),
  idempotency_key  uuid not null,
  created_at       timestamptz not null default now(),
  constraint settlements_no_self check (paid_by <> paid_to),
  constraint settlements_idempotency unique (flat_id, idempotency_key)
);
create index settlements_flat_idx on public.settlements (flat_id, settled_on desc);

-- ---------- activity_logs ------------------------------------------------------
-- Append-only audit trail of every financial / membership change.
create table public.activity_logs (
  id           uuid primary key default gen_random_uuid(),
  flat_id      uuid not null references public.flats (id) on delete cascade,
  actor_id     uuid not null references public.profiles (id),
  action       text not null,
  entity_type  text not null,
  entity_id    uuid,
  before_data  jsonb,
  after_data   jsonb,
  created_at   timestamptz not null default now()
);
create index activity_logs_flat_idx on public.activity_logs (flat_id, created_at desc);

create function public.block_log_mutation() returns trigger
language plpgsql as $$
begin
  -- Cascades from deleting a whole flat run at trigger depth > 1 and are allowed.
  if pg_trigger_depth() = 1 then
    raise exception 'activity_logs is append-only';
  end if;
  return coalesce(old, new);
end $$;
create trigger activity_logs_append_only before update or delete on public.activity_logs
  for each row execute function public.block_log_mutation();

-- =============================================================================
-- Integrity triggers: the database refuses inconsistent financial data even if
-- a bug elsewhere tries to write it.
-- =============================================================================

-- An expense's flat can never change.
create function public.expenses_immutable_flat() returns trigger
language plpgsql as $$
begin
  if new.flat_id <> old.flat_id then
    raise exception 'An expense cannot be moved to another flat';
  end if;
  return new;
end $$;
create trigger expenses_immutable_flat before update on public.expenses
  for each row execute function public.expenses_immutable_flat();

-- Payer must belong to the expense's flat.
create function public.expenses_check_payer() returns trigger
language plpgsql as $$
begin
  if not exists (select 1 from public.flat_members
                 where flat_id = new.flat_id and user_id = new.paid_by) then
    raise exception 'The payer is not a member of this flat';
  end if;
  return new;
end $$;
create trigger expenses_check_payer before insert or update of paid_by on public.expenses
  for each row execute function public.expenses_check_payer();

-- Participants must belong to the expense's flat.
create function public.expense_shares_check_member() returns trigger
language plpgsql as $$
begin
  if not exists (
    select 1 from public.expenses e
    join public.flat_members m on m.flat_id = e.flat_id and m.user_id = new.user_id
    where e.id = new.expense_id
  ) then
    raise exception 'A participant is not a member of this flat';
  end if;
  return new;
end $$;
create trigger expense_shares_check_member before insert or update of user_id on public.expense_shares
  for each row execute function public.expense_shares_check_member();

-- Shares must add up to the expense amount and there must be >= 1 participant.
-- DEFERRED so a function can replace all shares inside one transaction; it is
-- verified at COMMIT.
create function public.check_expense_balanced() returns trigger
language plpgsql as $$
declare
  v_expense_id uuid;
  v_amount bigint;
  v_count integer;
  v_sum bigint;
begin
  -- Separate branches: plpgsql rejects a reference to a column the firing
  -- table does not have, even inside an untaken CASE arm.
  if tg_table_name = 'expenses' then
    v_expense_id := new.id;
  elsif tg_op = 'DELETE' then
    v_expense_id := old.expense_id;
  else
    v_expense_id := new.expense_id;
  end if;

  select amount_paise into v_amount from public.expenses where id = v_expense_id;
  if not found then
    return null; -- expense itself was deleted
  end if;
  select count(*), coalesce(sum(share_paise), 0) into v_count, v_sum
  from public.expense_shares where expense_id = v_expense_id;
  if v_count = 0 then
    raise exception 'An expense needs at least one participant';
  end if;
  if v_sum <> v_amount then
    raise exception 'Shares (% paise) must add up to the expense amount (% paise)', v_sum, v_amount;
  end if;
  return null;
end $$;

create constraint trigger expenses_balanced
  after insert or update of amount_paise on public.expenses
  deferrable initially deferred
  for each row execute function public.check_expense_balanced();

create constraint trigger expense_shares_balanced
  after insert or update or delete on public.expense_shares
  deferrable initially deferred
  for each row execute function public.check_expense_balanced();
