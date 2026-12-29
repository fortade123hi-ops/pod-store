-- ============================================================
-- 0011_admin_audit_log.sql — admin & MCP mutation audit trail
--
-- Append-only log of dashboard and MCP write operations (who did what, to
-- which entity, when). Written best-effort after the response by the app's
-- service-role client and read only through the protected /admin/audit page.
-- RLS is enabled with no anon/authenticated policies or grants, so the table
-- is unreachable with public API keys.
-- ============================================================

create table if not exists public.admin_audit_log (
  id          uuid primary key default gen_random_uuid(),
  actor_type  text not null check (actor_type in ('admin', 'mcp')),
  actor_id    uuid,
  actor_email text,
  actor_name  text not null check (char_length(actor_name) between 1 and 120),
  action      text not null check (char_length(action) between 1 and 64),
  entity_type text not null check (char_length(entity_type) between 1 and 32),
  entity_id   text check (
    entity_id is null or char_length(entity_id) between 1 and 200
  ),
  summary     text not null check (char_length(summary) between 1 and 500),
  created_at  timestamptz not null default now()
);

create index if not exists admin_audit_log_created_at_idx
  on public.admin_audit_log (created_at desc, id desc);

create index if not exists admin_audit_log_action_idx
  on public.admin_audit_log (action, created_at desc);

alter table public.admin_audit_log enable row level security;

-- 0005 granted ALL DML on public tables to anon/authenticated (and future
-- tables via default privileges). Revoke those here; keep service_role only.
revoke all on table public.admin_audit_log from public, anon, authenticated;
grant select, insert on table public.admin_audit_log to service_role;

comment on table public.admin_audit_log is
  'Append-only audit trail for admin and MCP mutations; service-role only via /admin/audit.';
