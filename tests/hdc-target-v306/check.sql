-- psql -v want="1:dh,3:h,..." : who must be in which target today. d diabetes, h blood pressure, e the 9 domains.
\set ON_ERROR_STOP 1
set client_min_messages=warning;
select set_config('t.want',:'want',false),set_config('t.wait',:'wait',false),set_config('t.waitrows',:'waitrows',false) \gset x
begin;
select set_config('request.jwt.claims','{"role":"service_role"}',true) \gset x
select public.refresh_health_screening_plan_v2023(current_date) \gset x
select private.refresh_report_snapshots_v2031('test')::text r \gset
select :'r'::jsonb->>'ok'='true' as refreshed,(select string_agg(details->>'cause',';') from private.ncd_integrity_runs_v2176 where not passed) as integrity_trouble;
commit;
-- the daily job and the officer's button must leave the same target table behind
create temp table before_daily as select source_pcucode,source_pid,ncd_target,dm_target,ht_target,elderly9_target,dm_screened_current_fy,ht_screened_current_fy,screened_current_fy,elderly9_completed_current_fy from public.health_screening_target_cache_v2030;
set request.jwt.claims='{"role":"service_role"}';
select private.refresh_screening_targets_daily_v2075() x \gset x
do $$ begin
  if exists((select * from before_daily except select source_pcucode,source_pid,ncd_target,dm_target,ht_target,elderly9_target,dm_screened_current_fy,ht_screened_current_fy,screened_current_fy,elderly9_completed_current_fy from public.health_screening_target_cache_v2030)
    union all (select source_pcucode,source_pid,ncd_target,dm_target,ht_target,elderly9_target,dm_screened_current_fy,ht_screened_current_fy,screened_current_fy,elderly9_completed_current_fy from public.health_screening_target_cache_v2030 except select * from before_daily)) then raise exception 'the daily job changes the target'; end if;
end $$;
do $$
declare want text:=current_setting('t.want'); got text; q text;
begin
  select string_agg(source_pid||':'||case when dm_target then 'd' else '' end||case when ht_target then 'h' else '' end||case when elderly9_target then 'e' else '' end,',' order by source_pid) into got
   from public.health_screening_target_cache_v2030 where dm_target or ht_target or elderly9_target;
  if got is distinct from want then raise exception 'target table: % wanted %',got,want; end if;
  select string_agg(source_pid||':'||t,',' order by source_pid) into got from (select source_pid,
    max(case when dm_target then 'd' else '' end)||max(case when ht_target then 'h' else '' end)||max(case when task_type='elderly9' then 'e' else '' end) t
    from public.field_work_items_v200 where task_type in ('ncd','elderly9') group by 1) x;
  if got is distinct from want then raise exception 'work items: % wanted %',got,want; end if;
  if exists(select 1 from public.health_person_worklist w left join public.health_screening_target_cache_v2030 c using(source_pcucode,source_pid)
    where w.ncd_target is distinct from (coalesce(c.dm_target,false) or coalesce(c.ht_target,false)) and w.source_pid not in (15,16)) then raise exception 'house view differs from the target table'; end if;
  if exists(select 1 from public.health_screening_target_cache_v2030 where ncd_target is distinct from (dm_target or ht_target)) then raise exception 'one NCD job per person broken'; end if;
end $$;
-- the form gives the same answer, person by person, and the work lists hold exactly what the numbers say
set request.jwt.claims='{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000001"}';
do $$
declare r record; p jsonb; d jsonb; n integer; m integer; wait integer:=current_setting('t.wait')::integer;
begin
  for r in select * from public.health_screening_target_cache_v2030 loop
    p:=public.screening_plan_for_person_v2023(r.source_pcucode,r.source_pid,current_date);
    if (p->>'dm_target')::boolean is distinct from r.dm_target or (p->>'ht_target')::boolean is distinct from r.ht_target or (p->>'elderly9_target')::boolean is distinct from r.elderly9_target then raise exception 'form differs for %: %',r.source_pid,p; end if;
  end loop;
  d:=public.field_work_dashboard_v200('all');
  if jsonb_path_query_array(d,'$.tasks[*] ? (@.task_type=="ncd" || @.task_type=="elderly9")') is distinct from jsonb_path_query_array((select public.report_snapshot_v2033('field','all',null)),'$.tasks[*] ? (@.task_type=="ncd" || @.task_type=="elderly9")') then raise exception 'saved report differs'; end if;
  for r in select x->>'task_type' k,(x->>'target')::int target,(x->>'complete')::int complete,x from jsonb_array_elements(d->'tasks') x where x->>'task_type' in ('ncd','elderly9') loop
    select count(*),count(*) filter(where status='complete') into n,m from public.field_work_list_v2033('all',r.k,'',null,'','all',null,100,0);
    if (n,m) is distinct from (r.target,r.complete) then raise exception 'list of % holds %/% but the number says %/%',r.k,m,n,r.complete,r.target; end if;
    if r.k='ncd' then
      select count(*) filter(where dm_target),count(*) filter(where ht_target) into n,m from public.health_screening_target_cache_v2030;
      if (n,m) is distinct from ((r.x->>'dm_target')::int,(r.x->>'ht_target')::int) then raise exception 'per disease % %, %',n,m,r.x; end if;
    end if;
  end loop;
  select jsonb_array_length(public.health_worklist_assignment_json_v2054('all','targets')->'rows') into n;
  select jsonb_array_length(public.health_worklist_assignment_json_v2054('all','due')->'rows') into m;
  if exists(select 1 from (select count(*) a,count(*) filter(where not screened_current_fy) b from public.health_screening_target_cache_v2030 where ncd_target) x where (a,b) is distinct from (n::bigint,m::bigint)) then raise exception 'health lists % %',n,m; end if;
  select jsonb_array_length(public.health_worklist_assignment_json_v2054('all','field_targets')->'rows') into n;
  select count(*) into m from public.health_screening_target_cache_v2030 c where (ncd_target and not screened_current_fy) or (elderly9_target and not elderly9_completed_current_fy);
  if n is distinct from m-wait then raise exception 'open work list holds %, wanted % less % who wait for a birthday',n,m,wait; end if;
  select count(*) into n from public.field_work_list_v2033('all','','',null,'','all',null,100,0) where task_label like '%รอครบ%';
  if n is distinct from current_setting('t.waitrows')::integer then raise exception '% jobs wait for a birthday, wanted %',n,current_setting('t.waitrows'); end if;
  p:=public.health_parity_snapshot_v2120();
  if p->>'dm_target_expected' is distinct from p->>'target_cache_dm_target' or p->>'ht_target_expected' is distinct from p->>'target_cache_ht_target' then raise exception 'parity %',p; end if;
end $$;
-- what the results page counts: groups hold only people in the target of that disease; people known before the year stand apart
do $$
declare d jsonb:=public.admin_screening_result_groups_v281(private.field_period_start_v200(),current_date); r record; n integer; f jsonb;
begin
  for r in select 'dm' item,count(*) filter(where dm_target and screened_current_fy) done from public.health_screening_target_cache_v2030 union all select 'bp',count(*) filter(where ht_target and screened_current_fy) from public.health_screening_target_cache_v2030 loop
    select coalesce(sum((x->>4)::int),0) into n from jsonb_array_elements(d->'rows') x where x->>1='ncd' and x->>2=r.item;
    if n is distinct from r.done then raise exception 'result groups of % hold %, done is %',r.item,n,r.done; end if;
  end loop;
  select coalesce(sum((x->>4)::int),0) into n from jsonb_array_elements(d->'rows') x where x->>1='ncd' and x->>2='known';
  if n is distinct from (select count(*)::int from public.health_screening_target_cache_v2030 c join public.health_persons p using(source_pcucode,source_pid) where (c.has_dm and not c.dm_target or c.has_ht and not c.ht_target) and p.birth_date<=private.screening_age_date_v306(current_date)-interval '35 years') then raise exception 'known people %',n; end if;
  -- the list of findings to follow up is as before: nobody who already has one of the diseases
  f:=public.admin_followup_report_v227('ncd',current_date-30,current_date);
  if (f->>'total')::int<>1 then raise exception 'follow-up list %',f->>'total'; end if;
end $$;
-- a chair and a volunteer: only their own people, by the same rule; nobody else may call it
set request.jwt.claims='{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000003"}';
set role authenticated;
do $$
declare v jsonb:=public.prb_results_v294('self',null); d jsonb:=public.field_work_dashboard_v200('community'); n integer; t text;
begin
  select sum((x->>3)::int) into n from jsonb_array_elements(v->'rows') x where x->>0='ncd' and x->>1='target_dm';
  select x->>'dm_target' into t from jsonb_array_elements(d->'tasks') x where x->>'task_type'='ncd';
  if n::text is distinct from t then raise exception 'volunteer: results % but progress %',n,t; end if;
  if exists(select 1 from public.field_work_list_v2033('community','','',null,'','all',null,100,0) where volunteer_pid<>101) then raise exception 'volunteer sees others'; end if;
  begin update public.health_persons set dm_before_fy=true; raise exception 'a user wrote the flag'; exception when insufficient_privilege then null; end;
end $$;
reset role;
select 'ok '||current_date||' '||:'want' as result;
