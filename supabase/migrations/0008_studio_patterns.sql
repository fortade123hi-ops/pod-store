-- ============================================================
-- 0008_studio_patterns.sql — admin-managed ready-made Studio patterns
--
-- Admins upload PNG/JPEG designs to the public `studio-patterns` bucket and
-- register them in `studio_patterns`. Active patterns are offered to customers
-- in the Design Studio beside "upload image" and "add text" and are inserted
-- as regular image layers (so checkout/print validation stays unchanged).
-- ============================================================

create table if not exists public.studio_patterns (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(btrim(name)) between 1 and 80),
  storage_path text not null,
  sort_order   integer not null default 0 check (sort_order between 0 and 9999),
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists studio_patterns_active_order_idx
  on public.studio_patterns (is_active, sort_order, created_at);

drop trigger if exists trg_studio_patterns_updated_at on public.studio_patterns;
create trigger trg_studio_patterns_updated_at
  before update on public.studio_patterns
  for each row execute function public.set_updated_at();

alter table public.studio_patterns enable row level security;

drop policy if exists "studio_patterns: public read active" on public.studio_patterns;
create policy "studio_patterns: public read active" on public.studio_patterns
  for select to anon, authenticated
  using (is_active or public.is_admin());

drop policy if exists "studio_patterns: admin write" on public.studio_patterns;
create policy "studio_patterns: admin write" on public.studio_patterns
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

grant select, insert, update, delete on public.studio_patterns
  to anon, authenticated, service_role;

-- ---------- studio-patterns bucket: public read, admin manage ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('studio-patterns', 'studio-patterns', true, 5242880, array['image/png', 'image/jpeg'])
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "studio-patterns: public read" on storage.objects;
create policy "studio-patterns: public read" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'studio-patterns');

drop policy if exists "studio-patterns: admin all" on storage.objects;
create policy "studio-patterns: admin all" on storage.objects
  for all to authenticated
  using (bucket_id = 'studio-patterns' and public.is_admin())
  with check (bucket_id = 'studio-patterns' and public.is_admin());
