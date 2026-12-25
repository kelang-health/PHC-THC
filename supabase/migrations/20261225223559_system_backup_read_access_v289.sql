-- Read-only access for the backup that an admin starts on the Local computer. Service role only.
-- Left out on purpose: caches that rebuild themselves, short-lived login data, keys, and password hashes.

create function private.system_backup_table_list_v1()
returns table(schema_name text, table_name text, oid oid, skip_reason text)
language sql stable set search_path = '' as $$
  select n.nspname::text, c.relname::text, c.oid,
    case
      when n.nspname = 'auth' and c.relname not in ('users','identities') then 'login data'
      when c.relname in ('system_crypto_v190') then 'key'
      when c.relname in ('line_link_tokens_v190','line_login_requests_v201','line_oauth_requests_v2012') then 'short-lived login data'
      when c.relname in ('health_screening_target_cache_v2030','report_snapshot_cache_v2031','report_snapshot_runs_v2031',
        'report_refresh_requests_v2031','assignment_summary_cache_v2058','performance_monitor_samples_v2067') then 'rebuilt automatically'
    end
  from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where c.relkind = 'r' and n.nspname in ('public','private','auth')
$$;

create function public.system_backup_tables_v1()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r record; tables jsonb := '[]'; skipped jsonb := '[]';
begin
  for r in select * from private.system_backup_table_list_v1() order by schema_name, table_name loop
    if r.skip_reason is null then
      tables := tables || jsonb_build_object('schema', r.schema_name, 'table', r.table_name);
    elsif r.schema_name <> 'auth' then
      skipped := skipped || jsonb_build_object('table', r.schema_name || '.' || r.table_name, 'reason', r.skip_reason);
    end if;
  end loop;
  return jsonb_build_object('tables', tables, 'skipped', skipped);
end $$;

-- One page in primary-key order; the first page also says how many rows the table has. Rows go out as text so numbers keep every digit.
create function public.system_backup_page_v1(p_schema text, p_table text, p_after jsonb default null, p_limit integer default 2000)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare t record; keys text; after_keys text; key_object text; n bigint; body text; last_key jsonb; hidden text := ''; total bigint;
begin
  if p_limit is null or p_limit not between 1 and 5000 then raise exception 'BACKUP_LIMIT'; end if;
  select * into t from private.system_backup_table_list_v1() where schema_name = p_schema and table_name = p_table and skip_reason is null;
  if not found then raise exception 'BACKUP_TABLE_NOT_ALLOWED'; end if;
  select string_agg(format('t.%I', a.attname), ',' order by k.ord), string_agg(format('r.%I', a.attname), ',' order by k.ord),
    string_agg(format('%L,t.%I', a.attname, a.attname), ',' order by k.ord)
  into keys, after_keys, key_object
  from pg_catalog.pg_index i
  cross join lateral unnest(i.indkey::smallint[]) with ordinality k(attnum, ord)
  join pg_catalog.pg_attribute a on a.attrelid = i.indrelid and a.attnum = k.attnum
  where i.indrelid = t.oid and i.indisprimary;
  if keys is null then raise exception 'BACKUP_NO_PRIMARY_KEY %', p_table; end if;
  if p_schema = 'auth' and p_table = 'users' then
    hidden := ' - array[''encrypted_password'',''confirmation_token'',''recovery_token'',''email_change_token_new'',''email_change_token_current'',''phone_change_token'',''reauthentication_token'']';
  end if;
  execute format(
    'select count(*), string_agg(q.body, E''\n'' order by q.rn), (array_agg(q.k order by q.rn desc))[1] from ('
    || 'select row_number() over (order by %1$s) rn, (to_jsonb(t)%2$s)::text body, jsonb_build_object(%3$s) k from %4$I.%5$I t %6$s order by %1$s limit $1) q',
    keys, hidden, key_object, p_schema, p_table,
    case when p_after is null then '' else format(', jsonb_populate_record(null::%I.%I, $2) r where (%s) > (%s)', p_schema, p_table, keys, after_keys) end)
  into n, body, last_key using p_limit, p_after;
  if p_after is null then execute format('select count(*) from %I.%I', p_schema, p_table) into total; end if;
  return jsonb_build_object('total', total, 'count', n, 'rows', coalesce(body, ''), 'next', case when n = p_limit then last_key end);
end $$;

-- How the database is built: enough to recreate it beside the migration files.
create function public.system_backup_schema_v1()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'columns', (select jsonb_agg(jsonb_build_array(n.nspname, c.relname, a.attname, pg_catalog.format_type(a.atttypid, a.atttypmod), a.attnotnull,
        pg_catalog.pg_get_expr(d.adbin, d.adrelid), a.attidentity, a.attgenerated) order by n.nspname, c.relname, a.attnum)
      from pg_catalog.pg_attribute a join pg_catalog.pg_class c on c.oid = a.attrelid join pg_catalog.pg_namespace n on n.oid = c.relnamespace
      left join pg_catalog.pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
      where c.relkind = 'r' and a.attnum > 0 and not a.attisdropped and n.nspname in ('public','private')),
    'constraints', (select jsonb_agg(jsonb_build_array(o.conrelid::regclass::text, o.conname, pg_catalog.pg_get_constraintdef(o.oid)) order by o.conrelid::regclass::text, o.conname)
      from pg_catalog.pg_constraint o join pg_catalog.pg_namespace n on n.oid = o.connamespace where n.nspname in ('public','private') and o.conrelid <> 0),
    'indexes', (select jsonb_agg(i.indexdef order by i.schemaname, i.indexname) from pg_catalog.pg_indexes i where i.schemaname in ('public','private')),
    'views', (select jsonb_agg(jsonb_build_array(v.schemaname, v.viewname, v.definition)) from pg_catalog.pg_views v where v.schemaname in ('public','private')),
    'functions', (select jsonb_agg(jsonb_build_array(pg_catalog.pg_get_functiondef(p.oid), p.proacl::text) order by n.nspname, p.proname, p.oid)
      from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public','private') and p.prokind in ('f','p')),
    'triggers', (select jsonb_agg(pg_catalog.pg_get_triggerdef(g.oid) order by g.tgname) from pg_catalog.pg_trigger g
      join pg_catalog.pg_class c on c.oid = g.tgrelid join pg_catalog.pg_namespace n on n.oid = c.relnamespace
      where not g.tgisinternal and n.nspname in ('public','private','auth')),
    'policies', (select jsonb_agg(to_jsonb(p)) from pg_catalog.pg_policies p where p.schemaname in ('public','private','storage')),
    'table_access', (select jsonb_agg(jsonb_build_array(n.nspname, c.relname, c.relrowsecurity, c.relacl::text) order by n.nspname, c.relname)
      from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace where c.relkind in ('r','v') and n.nspname in ('public','private')),
    'cron', (select jsonb_agg(jsonb_build_array(j.jobname, j.schedule, j.active)) from cron.job j))
$$;

revoke all on function private.system_backup_table_list_v1() from public, anon, authenticated;
revoke all on function public.system_backup_tables_v1() from public, anon, authenticated;
revoke all on function public.system_backup_page_v1(text, text, jsonb, integer) from public, anon, authenticated;
revoke all on function public.system_backup_schema_v1() from public, anon, authenticated;
grant execute on function public.system_backup_tables_v1() to service_role;
grant execute on function public.system_backup_page_v1(text, text, jsonb, integer) to service_role;
grant execute on function public.system_backup_schema_v1() to service_role;
