-- Supabase Storage runs only in hosted or full-stack Supabase environments.
-- PGlite and plain Postgres installations have no storage schema.
do $$
begin
  if to_regclass('storage.buckets') is null then return; end if;
  insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
    values ('ev360-inspections', 'ev360-inspections', false, 2097152, array['image/jpeg'])
    on conflict (id) do nothing;
  if not exists (
    select from storage.buckets where id = 'ev360-inspections' and not public
      and file_size_limit = 2097152 and allowed_mime_types = array['image/jpeg']
  ) then
    raise exception 'Existing inspection bucket has incompatible settings';
  end if;
  -- Even a broader permissive browser policy must not expose this bucket.
  create policy ev360_inspections_api_only on storage.objects as restrictive for all to anon, authenticated
    using (bucket_id <> 'ev360-inspections') with check (bucket_id <> 'ev360-inspections');
  create policy ev360_inspection_bucket_api_only on storage.buckets as restrictive for all to anon, authenticated
    using (id <> 'ev360-inspections') with check (id <> 'ev360-inspections');
end $$;
