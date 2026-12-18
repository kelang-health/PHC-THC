-- Keep future milestones in the source view for other consumers. Restrict reporting and its drill-down to milestones due today or earlier.
do $migration$
declare r record; original text; changed text; replacement text := $sql$(select src.* from public.field_work_items_v200 src where src.task_type <> 'child_development' or exists (select 1 from unnest(array[9,18,30,42,60]) m where (src.birth_date + make_interval(months => m))::date >= src.period_start and (src.birth_date + make_interval(months => m))::date < (src.period_start + interval '3 months')::date and (src.birth_date + make_interval(months => m))::date <= (now() at time zone 'Asia/Bangkok')::date)) w$sql$;
begin
 for r in select p.oid, n.nspname, p.proname, md5(p.prosrc) digest from pg_proc p join pg_namespace n on n.oid=p.pronamespace where (n.nspname,p.proname) in (('private','refresh_report_snapshots_v2031'),('public','field_work_dashboard_v200'),('public','field_work_list_v200'),('public','field_work_list_v2032'),('public','field_work_list_v2033'),('public','admin_community_summary_period_v1'),('public','admin_pending_field_report_v230')) loop
   if not (r.digest = any(array['67901318fb4f095ea944bf2fdda0e19d','c610b61ed5488371580f74cac4e26df5','d9715d8cc87f65592e103e0ed03a4e58','7fd7c513680626c55b92d55b1e766426','ce59cdab4bd932919fb0688162f2cd1f','36a920c3588fa3182aabccf6efcf9552','cca5e1cfe870c33b2235af99da9134a7'])) then raise exception 'Unexpected definition %.%',r.nspname,r.proname; end if;
   original := pg_get_functiondef(r.oid);
   changed := replace(original,'public.field_work_items_v200 w',replacement);
   if changed=original then raise exception 'Source reference missing %.%',r.nspname,r.proname; end if;
   if r.nspname='private' and r.proname='refresh_report_snapshots_v2031' then
     if position('-- Care dashboard: scan each base relation once' in changed)=0 then raise exception 'Report refresh insertion point missing'; end if;
     changed := replace(changed,'-- Care dashboard: scan each base relation once', 'perform public.refresh_screening_target_cache_v2030();' || chr(10) || '    -- Care dashboard: scan each base relation once');
   end if;
   execute changed;
 end loop;
 if (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where (n.nspname,p.proname) in (('private','refresh_report_snapshots_v2031'),('public','field_work_dashboard_v200'),('public','field_work_list_v200'),('public','field_work_list_v2032'),('public','field_work_list_v2033'),('public','admin_community_summary_period_v1'),('public','admin_pending_field_report_v230'))) <> 7 then raise exception 'Missing expected functions'; end if;
end $migration$;
