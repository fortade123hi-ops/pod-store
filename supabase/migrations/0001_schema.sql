-- ============================================================
-- 0001_schema.sql — enums, tables, indexes
-- Store language: Arabic (single-language).
-- Money columns are integers in USD cents. Display in SYP is
-- derived from store_settings.syp_exchange_rate.
-- ============================================================
create extension if not exists pgcrypto;

-- ---------- Enums (extend with ALTER TYPE ... ADD VALUE) ----------
create type public.user_role       as enum ('customer', 'admin');
create type public.product_kind    as enum ('ready_made', 'blank');
create type public.garment_type    as enum ('tshirt', 'hoodie', 'sweatshirt', 'longsleeve', 'tote', 'cap');
create type public.apparel_size    as enum ('S', 'M', 'L', 'XL', 'XXL', 'XXXL');
create type public.print_side      as enum ('front', 'back');
create type public.design_quality  as enum ('ok', 'low', 'unknown');
create type public.design_status   as enum ('draft', 'submitted');
create type public.order_item_kind as enum ('ready_made', 'custom');
create type public.order_status    as enum ('pending', 'confirmed', 'in_production', 'ready', 'shipped', 'delivered', 'cancelled');
create type public.payment_method  as enum ('cod');   -- later: alter type public.payment_method add value 'stripe';
create type public.payment_status  as enum ('unpaid', 'paid', 'refunded', 'failed');
create type public.review_status   as enum ('pending', 'approved', 'rejected');
create type public.contact_status  as enum ('new', 'read', 'archived');

-- ---------- Store settings (single row, id = 1) ----------
create table public.store_settings (
  id                      smallint primary key default 1 check (id = 1),
  store_name              text not null default 'ستايلك',
  currency                text not null default 'USD',
  syp_exchange_rate       numeric(14, 2) not null default 1 check (syp_exchange_rate > 0),
  shipping_fee            integer not null default 0 check (shipping_fee >= 0),
  free_shipping_threshold integer check (free_shipping_threshold >= 0),
  cod_enabled             boolean not null default true,
  whatsapp_number         text,
  contact_email           text,
  contact_phone           text,
  updated_at              timestamptz not null default now()
);

insert into public.store_settings (id) values (1) on conflict (id) do nothing;

-- ---------- Profiles (1:1 with auth.users, created by trigger) ----------
create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  full_name  text,
  phone      text,
  role       public.user_role not null default 'customer',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- Catalog ----------
create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name        text not null,
  description text,
  image_path  text,
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.products (
  id               uuid primary key default gen_random_uuid(),
  slug             text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  kind             public.product_kind not null,          -- ready_made | blank (customizable)
  garment_type     public.garment_type not null,
  category_id      uuid references public.categories (id) on delete set null,
  title            text not null,
  description      text,
  base_price       integer not null check (base_price >= 0),   -- USD cents
  compare_at_price integer check (compare_at_price >= 0),      -- USD cents
  print_file_path  text,                                  -- ready-made: hi-res artwork (print-files bucket)
  tags             text[] not null default '{}',
  is_featured      boolean not null default false,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index products_kind_idx     on public.products (kind) where is_active;
create index products_category_idx on public.products (category_id);

create table public.product_images (
  id           uuid primary key default gen_random_uuid(),
  product_id   uuid not null references public.products (id) on delete cascade,
  storage_path text not null,                             -- product-images bucket
  alt          text,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now()
);
create index product_images_product_idx on public.product_images (product_id, sort_order);

create table public.product_colors (
  id         uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  name       text not null,
  hex_code   text not null check (hex_code ~ '^#[0-9A-Fa-f]{6}$'),
  image_path text,                                        -- optional per-color mockup
  sort_order integer not null default 0,
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  unique (product_id, name),
  unique (id, product_id)                                 -- target for composite FK below
);
create index product_colors_product_idx on public.product_colors (product_id, sort_order);

create table public.product_variants (
  id             uuid primary key default gen_random_uuid(),
  product_id     uuid not null,
  color_id       uuid not null,
  size           public.apparel_size not null,
  sku            text unique,
  price_override integer check (price_override >= 0),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  is_active      boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint product_variants_color_fk
    foreign key (color_id, product_id)
    references public.product_colors (id, product_id) on delete cascade,
  constraint product_variants_unique unique (product_id, color_id, size)
);
create index product_variants_product_idx on public.product_variants (product_id);

-- ---------- Custom design studio ----------
create table public.designs (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name              text,
  blank_product_id  uuid references public.products (id) on delete set null,
  blank_color_id    uuid references public.product_colors (id) on delete set null,
  garment_color_hex text not null default '#ffffff' check (garment_color_hex ~ '^#[0-9A-Fa-f]{6}$'),
  -- Serializable canvas: { "version": 1, "front": [layers...], "back": [layers...] }
  canvas_state      jsonb not null default '{"version": 1, "front": [], "back": []}'::jsonb,
  status            public.design_status not null default 'draft',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index designs_user_idx on public.designs (user_id, updated_at desc);

create table public.design_assets (
  id                uuid primary key default gen_random_uuid(),
  design_id         uuid not null references public.designs (id) on delete cascade,
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  side              public.print_side not null default 'front',
  storage_path      text not null unique,                 -- design-assets bucket: {uid}/{design_id}/{asset_id}.png
  original_filename text,
  mime_type         text not null,
  file_size_bytes   bigint not null check (file_size_bytes > 0),
  width_px          integer not null check (width_px > 0),
  height_px         integer not null check (height_px > 0),
  quality           public.design_quality not null default 'unknown',
  created_at        timestamptz not null default now()
);
create index design_assets_design_idx on public.design_assets (design_id);

-- ---------- Orders ----------
create sequence public.order_number_seq start 1000;

create table public.orders (
  id              uuid primary key default gen_random_uuid(),
  order_number    text not null unique
                  default ('ORD-' || to_char(now(), 'YYMMDD') || '-' ||
                           lpad(nextval('public.order_number_seq')::text, 5, '0')),
  user_id         uuid references auth.users (id) on delete set null,
  status          public.order_status not null default 'pending',
  payment_method  public.payment_method not null default 'cod',
  payment_status  public.payment_status not null default 'unpaid',
  currency        text not null default 'USD',
  subtotal        integer not null check (subtotal >= 0),
  shipping_fee    integer not null default 0 check (shipping_fee >= 0),
  discount_total  integer not null default 0 check (discount_total >= 0),
  total           integer not null check (total >= 0),
  customer_name   text not null,
  customer_phone  text not null,
  city            text not null,
  address_line    text not null,
  notes           text,
  admin_notes     text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index orders_user_idx   on public.orders (user_id, created_at desc);
create index orders_status_idx on public.orders (status, created_at desc);

create table public.order_items (
  id               uuid primary key default gen_random_uuid(),
  order_id         uuid not null references public.orders (id) on delete cascade,
  kind             public.order_item_kind not null,
  product_id       uuid references public.products (id) on delete set null,
  variant_id       uuid references public.product_variants (id) on delete set null,
  design_id        uuid references public.designs (id) on delete set null,
  -- Immutable snapshot taken at purchase time
  product_title    text not null,
  garment_type     public.garment_type not null,
  color_name       text not null,
  color_hex        text not null,
  size             public.apparel_size not null,
  quantity         integer not null check (quantity > 0),
  unit_price       integer not null check (unit_price >= 0),
  line_total       integer not null check (line_total >= 0),
  print_file_path  text,                                  -- ready-made: artwork snapshot for print shop
  design_snapshot  jsonb,                                 -- custom: layers, placements, asset ids, quality at purchase
  created_at       timestamptz not null default now()
);
create index order_items_order_idx on public.order_items (order_id);

-- File manifest per order item: previews (verification) + originals (print shop)
create table public.order_item_files (
  id              uuid primary key default gen_random_uuid(),
  order_item_id   uuid not null references public.order_items (id) on delete cascade,
  file_role       text not null check (file_role in ('preview', 'original', 'print_artwork')),
  side            public.print_side,
  storage_bucket  text not null,
  storage_path    text not null,
  mime_type       text,
  width_px        integer,
  height_px       integer,
  file_size_bytes bigint,
  created_at      timestamptz not null default now(),
  unique (order_item_id, file_role, side, storage_path)
);
create index order_item_files_item_idx on public.order_item_files (order_item_id);

-- Ledger for future gateways (Stripe, local providers). COD needs no rows.
create table public.payment_transactions (
  id                 uuid primary key default gen_random_uuid(),
  order_id           uuid not null references public.orders (id) on delete cascade,
  provider           text not null,
  provider_reference text,
  amount             integer not null check (amount >= 0),
  currency           text not null,
  status             text not null default 'pending'
                     check (status in ('pending', 'authorized', 'captured', 'failed', 'refunded')),
  raw_payload        jsonb,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index payment_transactions_order_idx on public.payment_transactions (order_id);

-- ---------- Reviews & contact ----------
create table public.reviews (
  id                   uuid primary key default gen_random_uuid(),
  product_id           uuid references public.products (id) on delete cascade,  -- null = general site review
  user_id              uuid references auth.users (id) on delete set null,
  author_name          text not null check (char_length(btrim(author_name)) between 2 and 80),
  rating               smallint not null check (rating between 1 and 5),
  title                text check (char_length(title) <= 120),
  body                 text not null check (char_length(btrim(body)) between 2 and 2000),
  status               public.review_status not null default 'pending',
  is_verified_purchase boolean not null default false,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index reviews_product_idx on public.reviews (product_id, status);

create table public.contact_messages (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(btrim(name)) between 2 and 80),
  email      text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone      text,
  subject    text check (subject is null or char_length(subject) <= 150),
  message    text not null check (char_length(btrim(message)) between 5 and 5000),
  status     public.contact_status not null default 'new',
  created_at timestamptz not null default now()
);
