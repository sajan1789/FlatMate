-- =============================================================================
-- FlatMate · 004 · Receipt storage (private bucket)
-- Files live at   <flat_id>/<anything>.<ext>   and only members of that flat
-- can read or upload them. Used from Phase 6.
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Safe parse of the first path segment as a flat id (a malformed path must
-- deny access, never raise an error that leaks details).
create function public.receipt_flat_id(p_name text) returns uuid
language sql immutable set search_path = public, pg_temp as $$
  select case when split_part(p_name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then split_part(p_name, '/', 1)::uuid end;
$$;
grant execute on function public.receipt_flat_id(text) to authenticated;

create policy receipts_select on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and public.is_flat_member(public.receipt_flat_id(name)));

create policy receipts_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and public.is_flat_member(public.receipt_flat_id(name)));
