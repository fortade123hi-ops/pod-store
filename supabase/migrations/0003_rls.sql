-- ============================================================
-- 0003_rls.sql — row level security
-- Admin server code uses the service-role key (bypasses RLS)
-- after verifying the caller with is_admin().
-- ============================================================
alter table public.profiles             enable row level security;
alter table public.store_settings       enable row level security;
alter table public.categories           enable row level security;
alter table public.products             enable row level security;
alter table public.product_images       enable row level security;
alter table public.product_colors       enable row level security;
alter table public.product_variants     enable row level security;
alter table public.designs              enable row level security;
alter table public.design_assets        enable row level security;
alter table public.orders               enable row level security;
alter table public.order_items          enable row level security;
alter table public.order_item_files     enable row level security;
alter table public.payment_transactions enable row level security;
alter table public.reviews              enable row level security;
alter table public.contact_messages     enable row level security;

-- ---------- profiles ----------
create policy "profiles: read own or admin" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or public.is_admin());

create policy "profiles: update own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Users may edit only safe columns (role can never be self-escalated)
revoke update on public.profiles from authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

-- ---------- store_settings ----------
create policy "store_settings: public read" on public.store_settings
  for select to anon, authenticated using (true);

create policy "store_settings: admin update" on public.store_settings
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- catalog: public reads active rows, admin writes ----------
create policy "categories: public read active" on public.categories
  for select to anon, authenticated using (is_active or public.is_admin());
create policy "categories: admin write" on public.categories
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "products: public read active" on public.products
  for select to anon, authenticated using (is_active or public.is_admin());
create policy "products: admin write" on public.products
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "product_images: public read" on public.product_images
  for select to anon, authenticated
  using (
    public.is_admin()
    or exists (select 1 from public.products p where p.id = product_id and p.is_active)
  );
create policy "product_images: admin write" on public.product_images
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "product_colors: public read" on public.product_colors
  for select to anon, authenticated
  using (
    public.is_admin()
    or exists (select 1 from public.products p where p.id = product_id and p.is_active)
  );
create policy "product_colors: admin write" on public.product_colors
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "product_variants: public read" on public.product_variants
  for select to anon, authenticated
  using (
    public.is_admin()
    or exists (select 1 from public.products p where p.id = product_id and p.is_active)
  );
create policy "product_variants: admin write" on public.product_variants
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- designs: owner only ----------
create policy "designs: read own or admin" on public.designs
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());
create policy "designs: owner insert" on public.designs
  for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "designs: owner or admin update" on public.designs
  for update to authenticated
  using (user_id = (select auth.uid()) or public.is_admin())
  with check (user_id = (select auth.uid()) or public.is_admin());
create policy "designs: owner or admin delete" on public.designs
  for delete to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

-- ---------- design_assets ----------
create policy "design_assets: read own or admin" on public.design_assets
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());
create policy "design_assets: owner insert" on public.design_assets
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.designs d
      where d.id = design_id and d.user_id = (select auth.uid())
    )
  );
create policy "design_assets: owner or admin update" on public.design_assets
  for update to authenticated
  using (user_id = (select auth.uid()) or public.is_admin())
  with check (user_id = (select auth.uid()) or public.is_admin());
create policy "design_assets: owner or admin delete" on public.design_assets
  for delete to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

-- ---------- orders: read own; writes happen through place_order() ----------
create policy "orders: read own or admin" on public.orders
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());
create policy "orders: admin update" on public.orders
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "orders: admin delete" on public.orders
  for delete to authenticated using (public.is_admin());

create policy "order_items: read own or admin" on public.order_items
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.orders o
      where o.id = order_id and o.user_id = (select auth.uid())
    )
  );
create policy "order_items: admin write" on public.order_items
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "order_item_files: read own or admin" on public.order_item_files
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.order_items oi
      join public.orders o on o.id = oi.order_id
      where oi.id = order_item_id and o.user_id = (select auth.uid())
    )
  );
create policy "order_item_files: admin write" on public.order_item_files
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- payments: admin only ----------
create policy "payment_transactions: admin all" on public.payment_transactions
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- reviews ----------
create policy "reviews: public read approved" on public.reviews
  for select to anon, authenticated
  using (status = 'approved' or user_id = (select auth.uid()) or public.is_admin());
create policy "reviews: submit pending" on public.reviews
  for insert to anon, authenticated
  with check (status = 'pending' and is_verified_purchase = false
              and user_id is not distinct from (select auth.uid()));
create policy "reviews: admin all" on public.reviews
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- contact messages ----------
create policy "contact_messages: submit" on public.contact_messages
  for insert to anon, authenticated
  with check (status = 'new');
create policy "contact_messages: admin read" on public.contact_messages
  for select to authenticated using (public.is_admin());
create policy "contact_messages: admin update" on public.contact_messages
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "contact_messages: admin delete" on public.contact_messages
  for delete to authenticated using (public.is_admin());
