-- ============================================================
-- 0004_storage.sql — buckets + storage policies
-- Paths: {auth.uid()}/{design_id}/{file}
-- ============================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('product-images',  'product-images',  true,  5242880,  array['image/png', 'image/jpeg', 'image/webp', 'image/avif']),
  ('design-assets',   'design-assets',   false, 26214400, array['image/png', 'image/jpeg']),
  ('design-previews', 'design-previews', false, 2097152,  array['image/png', 'image/jpeg', 'image/webp']),
  ('print-files',     'print-files',     false, 52428800, array['image/png', 'image/jpeg', 'application/pdf'])
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ---------- product-images: public read, admin manage ----------
create policy "product-images: public read" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'product-images');

create policy "product-images: admin all" on storage.objects
  for all to authenticated
  using (bucket_id = 'product-images' and public.is_admin())
  with check (bucket_id = 'product-images' and public.is_admin());

-- ---------- design-assets: owner-only (+ admin) ----------
create policy "design-assets: owner read" on storage.objects
  for select to authenticated
  using (bucket_id = 'design-assets'
         and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "design-assets: owner insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'design-assets'
              and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "design-assets: owner update" on storage.objects
  for update to authenticated
  using (bucket_id = 'design-assets'
         and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'design-assets'
              and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "design-assets: owner delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'design-assets'
         and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "design-assets: admin all" on storage.objects
  for all to authenticated
  using (bucket_id = 'design-assets' and public.is_admin())
  with check (bucket_id = 'design-assets' and public.is_admin());

-- ---------- design-previews: owner-only (+ admin) ----------
create policy "design-previews: owner read" on storage.objects
  for select to authenticated
  using (bucket_id = 'design-previews'
         and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "design-previews: owner insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'design-previews'
              and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "design-previews: owner update" on storage.objects
  for update to authenticated
  using (bucket_id = 'design-previews'
         and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'design-previews'
              and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "design-previews: owner delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'design-previews'
         and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "design-previews: admin all" on storage.objects
  for all to authenticated
  using (bucket_id = 'design-previews' and public.is_admin())
  with check (bucket_id = 'design-previews' and public.is_admin());

-- ---------- print-files: admin only (print shop artwork) ----------
create policy "print-files: admin all" on storage.objects
  for all to authenticated
  using (bucket_id = 'print-files' and public.is_admin())
  with check (bucket_id = 'print-files' and public.is_admin());
