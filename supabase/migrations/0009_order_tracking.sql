-- ============================================================
-- 0009_order_tracking.sql — shipment / tracking number on orders
--
-- Optional carrier tracking reference entered by admins. It is shown in
-- the dashboard and, after the customer verifies the order number + phone
-- on /track, on the public order-tracking result. Internal admin notes
-- remain private.
-- ============================================================

alter table public.orders
  add column if not exists tracking_number text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'orders_tracking_number_length_check'
      and conrelid = 'public.orders'::regclass
  ) then
    alter table public.orders
      add constraint orders_tracking_number_length_check
      check (
        tracking_number is null
        or char_length(btrim(tracking_number)) between 1 and 100
      );
  end if;
end
$$;

comment on column public.orders.tracking_number is
  'Optional shipment/tracking number shown to admins and on verified /track results.';
