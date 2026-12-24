-- Run as postgres on a disposable database that has the Supabase roles, before the migration is
-- applied there. Pass the migration path: psql -v migration=<file> -f tests/future-table-default-grants.sql
-- Everything is rolled back.
\set ON_ERROR_STOP on
begin;
alter default privileges for role postgres in schema public
  grant all privileges on tables to anon, authenticated, service_role;
create table public.dpg_before(id int);
create view public.dpg_view as select id from public.dpg_before;

\i :migration

create table public.dpg_after(id int);
create view public.dpg_after_view as select id from public.dpg_after;
create table public.dpg_granted(id int);
grant select on public.dpg_granted to authenticated;
create or replace view public.dpg_view as select id from public.dpg_before where id > 0;

do $$
declare r text; p text; t text;
begin
  foreach r in array array['anon','authenticated'] loop
    foreach p in array array['select','insert','update','delete','truncate','references','trigger'] loop
      foreach t in array array['public.dpg_after','public.dpg_after_view'] loop
        if has_table_privilege(r,t,p) then raise exception 'NEW_RELATION_OPEN % % %',r,t,p; end if;
      end loop;
      if not has_table_privilege(r,'public.dpg_before',p) then raise exception 'EXISTING_TABLE_CHANGED % %',r,p; end if;
    end loop;
    if not has_table_privilege(r,'public.dpg_view','select') then raise exception 'REPLACED_VIEW_CHANGED %',r; end if;
  end loop;
  if not has_table_privilege('service_role','public.dpg_after','select,insert,update,delete') then raise exception 'SERVICE_ROLE_LOST'; end if;
  if not has_table_privilege('authenticated','public.dpg_granted','select')
     or has_table_privilege('authenticated','public.dpg_granted','insert')
     or has_table_privilege('anon','public.dpg_granted','select') then raise exception 'EXPLICIT_GRANT_WRONG'; end if;
  raise notice 'PASS future table default grants';
end $$;
rollback;
