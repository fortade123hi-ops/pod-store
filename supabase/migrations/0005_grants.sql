-- ============================================================
-- 0005_grants.sql — explicit API role grants
-- Grants only open the door to Postgres; RLS policies decide
-- which rows each role may read or write. The service role
-- bypasses RLS but still needs table privileges.
-- ============================================================
grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on all tables in schema public
  to anon, authenticated, service_role;

grant usage, select on all sequences in schema public
  to anon, authenticated, service_role;

grant execute on all functions in schema public
  to anon, authenticated, service_role;

-- Future tables/sequences/functions created in public by this role
alter default privileges in schema public
  grant select, insert, update, delete on tables to anon, authenticated, service_role;
alter default privileges in schema public
  grant usage, select on sequences to anon, authenticated, service_role;
alter default privileges in schema public
  grant execute on functions to anon, authenticated, service_role;
