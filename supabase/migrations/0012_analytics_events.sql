-- ============================================================
-- 0012_analytics_events.sql — first-party, cookieless funnel analytics
--
-- Anonymous funnel events written by POST /api/analytics/events (service role)
-- and, for `order_placed` only, by the server action after a successful order.
-- No personal data is stored: visitor/session ids are random 32-char hex values
-- kept in the browser, IP addresses are only HMAC-hashed for rate limiting,
-- and the raw User-Agent is reduced to a device class.
--
-- RLS is enabled with no anon/authenticated policies or grants, so the table
-- is unreachable with public API keys.
-- ============================================================

create table if not exists public.analytics_events (
  id            bigint generated always as identity primary key,
  event_name    text not null check (
    event_name in (
      'page_view',
      'product_view',
      'add_to_cart',
      'begin_checkout',
      'order_placed'
    )
  ),
  visitor_id    text not null check (visitor_id ~ '^[0-9a-f]{32}$'),
  session_id    text not null check (session_id ~ '^[0-9a-f]{32}$'),
  path          text not null check (
    char_length(path) between 1 and 300 and left(path, 1) = '/'
  ),
  product_id    uuid,
  product_slug  text check (
    product_slug is null or char_length(product_slug) between 1 and 120
  ),
  value_cents   integer check (
    value_cents is null or value_cents between 0 and 10000000
  ),
  quantity      integer check (
    quantity is null or quantity between 1 and 1000
  ),
  properties    jsonb not null default '{}'::jsonb,
  -- Only set for `order_placed`; UNIQUE makes the server-side order event
  -- idempotent without blocking unrelated events (NULLs are distinct).
  order_id      uuid unique,
  referrer_host text check (
    referrer_host is null or char_length(referrer_host) between 1 and 120
  ),
  utm_source    text check (
    utm_source is null or char_length(utm_source) between 1 and 80
  ),
  utm_medium    text check (
    utm_medium is null or char_length(utm_medium) between 1 and 80
  ),
  utm_campaign  text check (
    utm_campaign is null or char_length(utm_campaign) between 1 and 80
  ),
  device        text check (
    device is null or device in ('mobile', 'tablet', 'desktop')
  ),
  created_at    timestamptz not null default now()
);

create index if not exists analytics_events_created_at_idx
  on public.analytics_events (created_at desc, id desc);

create index if not exists analytics_events_event_created_at_idx
  on public.analytics_events (event_name, created_at desc);

create index if not exists analytics_events_session_created_at_idx
  on public.analytics_events (session_id, created_at);

create index if not exists analytics_events_product_created_at_idx
  on public.analytics_events (product_slug, event_name, created_at desc);

alter table public.analytics_events enable row level security;

-- 0005 granted ALL DML on public tables to anon/authenticated (and future
-- tables via default privileges). Revoke those here; keep service_role only.
revoke all on table public.analytics_events from public, anon, authenticated;
revoke all on sequence public.analytics_events_id_seq
  from public, anon, authenticated;
grant select, insert, delete on table public.analytics_events to service_role;
grant usage, select on sequence public.analytics_events_id_seq to service_role;

comment on table public.analytics_events is
  'Cookieless first-party funnel analytics (anonymous ids only); service role via /api/analytics/events and admin analytics.';
