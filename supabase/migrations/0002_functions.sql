-- ============================================================
-- 0002_functions.sql — triggers, helpers, place_order RPC
-- ============================================================
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_profiles_updated_at        before update on public.profiles             for each row execute function public.set_updated_at();
create trigger trg_store_settings_updated_at  before update on public.store_settings       for each row execute function public.set_updated_at();
create trigger trg_categories_updated_at      before update on public.categories           for each row execute function public.set_updated_at();
create trigger trg_products_updated_at        before update on public.products             for each row execute function public.set_updated_at();
create trigger trg_variants_updated_at        before update on public.product_variants     for each row execute function public.set_updated_at();
create trigger trg_designs_updated_at         before update on public.designs              for each row execute function public.set_updated_at();
create trigger trg_orders_updated_at          before update on public.orders               for each row execute function public.set_updated_at();
create trigger trg_payments_updated_at        before update on public.payment_transactions for each row execute function public.set_updated_at();
create trigger trg_reviews_updated_at         before update on public.reviews              for each row execute function public.set_updated_at();

-- Auto-create a profile for every new auth user (incl. anonymous sessions)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (
    new.id,
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
             nullif(btrim(new.raw_user_meta_data ->> 'name'), '')),
    nullif(btrim(new.raw_user_meta_data ->> 'phone'), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Admin check used by RLS (security definer avoids recursive RLS on profiles)
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'
  );
$$;

grant execute on function public.is_admin() to anon, authenticated, service_role;

-- ------------------------------------------------------------
-- place_order(p_payload jsonb) — atomic checkout.
-- Payload shape:
-- {
--   "customer": { "name", "phone", "city", "address", "notes" },
--   "payment_method": "cod",
--   "items": [
--     { "kind": "ready_made", "variant_id": "uuid", "quantity": 1 },
--     { "kind": "custom", "variant_id": "uuid", "quantity": 1,
--       "design_id": "uuid",
--       "design_snapshot": { ...layers/placements at purchase... },
--       "files": [
--         { "role": "preview",  "side": "front", "bucket": "design-previews",
--           "path": "{uid}/{design_id}/front-preview.png", "mime_type": "image/png",
--           "width_px": 800, "height_px": 800, "file_size_bytes": 123456 },
--         { "role": "original", "side": "front", "bucket": "design-assets",
--           "path": "{uid}/{design_id}/{asset_id}.png", ... }
--       ] }
--   ]
-- }
-- All amounts are USD cents, read from the database (never trusted from the client).
-- ------------------------------------------------------------
create or replace function public.place_order(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid         uuid := auth.uid();
  v_settings    public.store_settings;
  v_items       jsonb := coalesce(p_payload -> 'items', '[]'::jsonb);
  v_item        jsonb;
  v_line        jsonb;
  v_file        jsonb;
  v_lines       jsonb := '[]'::jsonb;
  v_kind        public.order_item_kind;
  v_qty         integer;
  v_product     public.products;
  v_variant     public.product_variants;
  v_color       public.product_colors;
  v_design      public.designs;
  v_unit_price  integer;
  v_line_total  integer;
  v_subtotal    integer := 0;
  v_shipping    integer := 0;
  v_total       integer := 0;
  v_order       public.orders;
  v_order_item_id uuid;
  v_file_count  integer;
begin
  select * into v_settings from public.store_settings where id = 1;
  if not found then
    raise exception 'store_not_configured';
  end if;

  -- 1. Customer details (the app normalises the phone before calling)
  if coalesce(btrim(p_payload #>> '{customer,name}'), '') = '' then
    raise exception 'invalid_customer_name';
  end if;
  if coalesce(btrim(p_payload #>> '{customer,phone}'), '') !~ '^\+?[0-9]{7,15}$' then
    raise exception 'invalid_customer_phone';
  end if;
  if coalesce(btrim(p_payload #>> '{customer,city}'), '') = '' then
    raise exception 'invalid_customer_city';
  end if;
  if coalesce(btrim(p_payload #>> '{customer,address}'), '') = '' then
    raise exception 'invalid_customer_address';
  end if;

  -- 2. Payment method (COD only for now — new gateways are added here)
  if coalesce(p_payload ->> 'payment_method', 'cod') <> 'cod' or not v_settings.cod_enabled then
    raise exception 'unsupported_payment_method';
  end if;

  -- 3. Items
  if jsonb_typeof(v_items) <> 'array' or jsonb_array_length(v_items) = 0 then
    raise exception 'empty_order';
  end if;
  if jsonb_array_length(v_items) > 50 then
    raise exception 'too_many_items';
  end if;

  -- Pass 1: validate, lock rows, decrement stock, snapshot prices
  for v_item in select value from jsonb_array_elements(v_items) loop
    v_qty := coalesce((v_item ->> 'quantity')::integer, 0);
    if v_qty < 1 or v_qty > 50 then
      raise exception 'invalid_quantity';
    end if;

    select * into v_variant
      from public.product_variants
     where id = (v_item ->> 'variant_id')::uuid
       for update;
    if not found or not v_variant.is_active then
      raise exception 'variant_unavailable';
    end if;

    select * into v_product from public.products where id = v_variant.product_id;
    if not found or not v_product.is_active then
      raise exception 'product_unavailable';
    end if;

    select * into v_color from public.product_colors where id = v_variant.color_id;
    if not found then
      raise exception 'color_unavailable';
    end if;

    if (v_item ->> 'kind') = 'custom' then
      v_kind := 'custom';
      if v_product.kind <> 'blank' then
        raise exception 'product_not_customizable';
      end if;
      if v_uid is null then
        raise exception 'authentication_required_for_custom_items';
      end if;

      select * into v_design from public.designs where id = (v_item ->> 'design_id')::uuid;
      if not found then
        raise exception 'design_not_found';
      end if;
      if v_design.user_id is distinct from v_uid then
        raise exception 'design_not_owned';
      end if;
      if coalesce(jsonb_array_length(v_design.canvas_state -> 'front'), 0)
         + coalesce(jsonb_array_length(v_design.canvas_state -> 'back'), 0) = 0 then
        raise exception 'design_is_empty';
      end if;

      -- Validate the file manifest
      v_file_count := jsonb_array_length(coalesce(v_item -> 'files', '[]'::jsonb));
      if v_file_count = 0 or v_file_count > 25 then
        raise exception 'invalid_order_files';
      end if;
      for v_file in select value from jsonb_array_elements(v_item -> 'files') loop
        if coalesce(v_file ->> 'role', '') not in ('preview', 'original') then
          raise exception 'invalid_file_role';
        end if;
        if ((v_file ->> 'role') = 'preview'  and (v_file ->> 'bucket') <> 'design-previews')
           or ((v_file ->> 'role') = 'original' and (v_file ->> 'bucket') <> 'design-assets') then
          raise exception 'invalid_file_bucket';
        end if;
        if coalesce(v_file ->> 'path', '') not like (v_uid::text || '/%') then
          raise exception 'invalid_file_path';
        end if;
        -- Originals must be registered uploads belonging to THIS design
        if (v_file ->> 'role') = 'original' and not exists (
          select 1 from public.design_assets a
          where a.design_id = v_design.id
            and a.user_id = v_uid
            and a.storage_path = v_file ->> 'path'
        ) then
          raise exception 'original_file_not_registered';
        end if;
      end loop;

    elsif (v_item ->> 'kind') = 'ready_made' then
      v_kind := 'ready_made';
      if v_product.kind <> 'ready_made' then
        raise exception 'product_not_ready_made';
      end if;
    else
      raise exception 'invalid_item_kind';
    end if;

    if v_variant.stock_quantity < v_qty then
      raise exception 'insufficient_stock:%', v_variant.id;
    end if;

    update public.product_variants
       set stock_quantity = stock_quantity - v_qty,
           updated_at = now()
     where id = v_variant.id;

    v_unit_price := coalesce(v_variant.price_override, v_product.base_price);
    v_line_total := v_unit_price * v_qty;
    v_subtotal   := v_subtotal + v_line_total;

    v_lines := v_lines || jsonb_build_object(
      'kind',            v_kind::text,
      'product_id',      v_product.id,
      'variant_id',      v_variant.id,
      'design_id',       case when v_kind = 'custom' then v_design.id end,
      'product_title',   v_product.title,
      'garment_type',    v_product.garment_type::text,
      'color_name',      v_color.name,
      'color_hex',       v_color.hex_code,
      'size',            v_variant.size::text,
      'quantity',        v_qty,
      'unit_price',      v_unit_price,
      'line_total',      v_line_total,
      'print_file_path', v_product.print_file_path,
      'design_snapshot', case when v_kind = 'custom'
                              then coalesce(v_item -> 'design_snapshot', '{}'::jsonb) end,
      'files',           case when v_kind = 'custom' then v_item -> 'files' end
    );
  end loop;

  -- Shipping + totals (computed server-side only)
  if v_settings.free_shipping_threshold is not null
     and v_subtotal >= v_settings.free_shipping_threshold then
    v_shipping := 0;
  else
    v_shipping := v_settings.shipping_fee;
  end if;
  v_total := v_subtotal + v_shipping;

  insert into public.orders (
    user_id, status, payment_method, payment_status, currency,
    subtotal, shipping_fee, discount_total, total,
    customer_name, customer_phone, city, address_line, notes
  ) values (
    v_uid, 'pending', 'cod', 'unpaid', v_settings.currency,
    v_subtotal, v_shipping, 0, v_total,
    btrim(p_payload #>> '{customer,name}'),
    btrim(p_payload #>> '{customer,phone}'),
    btrim(p_payload #>> '{customer,city}'),
    btrim(p_payload #>> '{customer,address}'),
    nullif(btrim(coalesce(p_payload #>> '{customer,notes}', '')), '')
  )
  returning * into v_order;

  -- Pass 2: insert snapshot lines + file manifest
  for v_line in select value from jsonb_array_elements(v_lines) loop
    v_order_item_id := gen_random_uuid();

    insert into public.order_items (
      id, order_id, kind, product_id, variant_id, design_id,
      product_title, garment_type, color_name, color_hex, size,
      quantity, unit_price, line_total, print_file_path, design_snapshot
    ) values (
      v_order_item_id, v_order.id,
      (v_line ->> 'kind')::public.order_item_kind,
      (v_line ->> 'product_id')::uuid,
      (v_line ->> 'variant_id')::uuid,
      (v_line ->> 'design_id')::uuid,
      v_line ->> 'product_title',
      (v_line ->> 'garment_type')::public.garment_type,
      v_line ->> 'color_name',
      v_line ->> 'color_hex',
      (v_line ->> 'size')::public.apparel_size,
      (v_line ->> 'quantity')::integer,
      (v_line ->> 'unit_price')::integer,
      (v_line ->> 'line_total')::integer,
      v_line ->> 'print_file_path',
      nullif(v_line -> 'design_snapshot', 'null'::jsonb)
    );

    if (v_line ->> 'kind') = 'custom' then
      for v_file in select value from jsonb_array_elements(coalesce(v_line -> 'files', '[]'::jsonb)) loop
        insert into public.order_item_files (
          order_item_id, file_role, side, storage_bucket, storage_path,
          mime_type, width_px, height_px, file_size_bytes
        ) values (
          v_order_item_id,
          v_file ->> 'role',
          nullif(v_file ->> 'side', '')::public.print_side,
          v_file ->> 'bucket',
          v_file ->> 'path',
          nullif(v_file ->> 'mime_type', ''),
          nullif(v_file ->> 'width_px', '')::integer,
          nullif(v_file ->> 'height_px', '')::integer,
          nullif(v_file ->> 'file_size_bytes', '')::bigint
        );
      end loop;
    end if;
  end loop;

  return jsonb_build_object(
    'id',             v_order.id,
    'order_number',   v_order.order_number,
    'status',         v_order.status,
    'payment_method', v_order.payment_method,
    'currency',       v_order.currency,
    'subtotal',       v_order.subtotal,
    'shipping_fee',   v_order.shipping_fee,
    'total',          v_order.total,
    'created_at',     v_order.created_at
  );
end;
$$;

revoke all on function public.place_order(jsonb) from public;
grant execute on function public.place_order(jsonb) to anon, authenticated, service_role;
