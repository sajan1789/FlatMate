-- =============================================================================
-- FlatMate · 009 · Receipt clean-up policy
-- Kept separate from 008 so the report function never depends on storage privileges.
-- =============================================================================

-- A user may delete only receipt files they uploaded themselves, in flats they belong to.
-- Used to tidy up when saving an expense fails after its receipt was uploaded.
create policy receipts_delete on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and owner = auth.uid() and public.is_flat_member(public.receipt_flat_id(name)));
