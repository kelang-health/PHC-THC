-- New public tables and views created by postgres start closed to browser roles.
-- Existing tables, views, functions and sequences keep their current privileges.
-- service_role keeps its default: Edge Functions and backend jobs rely on it.
-- Tables created by supabase_admin are not covered; postgres cannot change that role's defaults.
--
-- After this, a migration that creates a public table or view the app reads directly must say so:
--   alter table public.<name> enable row level security;
--   grant select on public.<name> to authenticated;
-- The same applies to a view that is dropped and created again. "create or replace view" keeps grants.
alter default privileges for role postgres in schema public
  revoke all privileges on tables from anon, authenticated;
