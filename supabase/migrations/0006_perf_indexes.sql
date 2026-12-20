-- ============================================================
-- 0006_perf_indexes.sql — indexes for hot public/admin queries
-- ============================================================

-- Admin reviews list: filter by status, newest first.
create index if not exists reviews_status_created_idx
  on public.reviews (status, created_at desc);

-- Homepage general reviews: approved rows with product_id is null, newest first.
create index if not exists reviews_general_approved_idx
  on public.reviews (created_at desc)
  where product_id is null and status = 'approved';

-- Product page reviews: approved rows per product, newest first.
create index if not exists reviews_product_approved_idx
  on public.reviews (product_id, created_at desc)
  where product_id is not null and status = 'approved';

-- Contact messages admin/MCP list: filter by status, newest first.
create index if not exists contact_messages_status_created_idx
  on public.contact_messages (status, created_at desc);

-- Storefront catalog listing: active products newest first.
create index if not exists products_active_created_idx
  on public.products (created_at desc)
  where is_active;
