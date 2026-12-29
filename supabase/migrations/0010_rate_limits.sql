-- ============================================================
-- 0010_rate_limits.sql — DB-backed fixed-window rate limiting
--
-- Used by server actions and API routes for abuse protection (checkout,
-- contact, reviews, tracking, admin login, invalid API auth). Rows are keyed
-- by an opaque HMAC identifier (never a raw IP/email/phone), written and read
-- only through the security-definer `consume_rate_limit` RPC, and reachable
-- solely by the service role.
-- ============================================================

create table if not exists public.rate_limits (
  bucket        text not null check (char_length(bucket) between 1 and 64),
  identifier    text not null check (char_length(identifier) between 1 and 128),
  window_start  timestamptz not null,
  count         integer not null default 0 check (count >= 0),
  updated_at    timestamptz not null default now(),
  primary key (bucket, identifier)
);

alter table public.rate_limits enable row level security;

-- 0005 granted ALL DML on public tables to anon/authenticated (and future
-- tables via default privileges). Revoke those here; keep service_role only.
revoke all on table public.rate_limits from public, anon, authenticated;
grant select, insert, update, delete on table public.rate_limits to service_role;

create or replace function public.consume_rate_limit(
  p_bucket text,
  p_identifier text,
  p_limit integer,
  p_window_seconds integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now             timestamptz := now();
  v_window_interval interval;
  v_window_start    timestamptz;
  v_count           integer;
  v_allowed         boolean;
  v_retry_after     integer := 0;
begin
  if p_bucket is null
     or char_length(btrim(p_bucket)) not between 1 and 64
     or p_identifier is null
     or char_length(p_identifier) not between 1 and 128
     or p_limit is null
     or p_limit < 1
     or p_limit > 10000
     or p_window_seconds is null
     or p_window_seconds < 1
     or p_window_seconds > 86400 then
    raise exception 'invalid_rate_limit_arguments';
  end if;

  v_window_interval := make_interval(secs => p_window_seconds);
  v_window_start := to_timestamp(
    floor(
      (extract(epoch from v_now)::double precision) / p_window_seconds
    ) * p_window_seconds
  );

  insert into public.rate_limits (bucket, identifier, window_start, count, updated_at)
  values (p_bucket, p_identifier, v_window_start, 1, v_now)
  on conflict (bucket, identifier) do update
    set count = case
          when public.rate_limits.window_start = excluded.window_start
            then public.rate_limits.count + 1
          else 1
        end,
        window_start = excluded.window_start,
        updated_at = excluded.updated_at
  returning count into v_count;

  v_allowed := v_count <= p_limit;
  if not v_allowed then
    v_retry_after := greatest(
      1,
      ceil(
        extract(
          epoch from (v_window_start + v_window_interval - v_now)
        )
      )::integer
    );
  end if;

  -- Occasional best-effort cleanup of stale identifiers (no activity for 2
  -- days). The random gate keeps the cost off the hot path.
  if random() < 0.01 then
    delete from public.rate_limits
    where window_start < v_now - interval '2 days';
  end if;

  return jsonb_build_object(
    'allowed', v_allowed,
    'limit', p_limit,
    'count', v_count,
    'remaining', greatest(p_limit - v_count, 0),
    'retry_after_seconds', v_retry_after
  );
end;
$$;

revoke all on function public.consume_rate_limit(text, text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text, text, integer, integer)
  to service_role;

comment on table public.rate_limits is
  'Opaque-keyed fixed-window counters used by consume_rate_limit(); service-role only.';
comment on function public.consume_rate_limit(text, text, integer, integer) is
  'Atomic fixed-window rate limit counter. Service-role only; identifiers must be opaque hashes.';
