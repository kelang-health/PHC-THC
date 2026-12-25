-- The refresh rewrote all 6,505 rows four times (about 2.4 million updates so far)
-- and passed the API's 8-second limit, although a run normally changes a few rows.
-- The formulas are unchanged; only rows that differ are now written.
set local lock_timeout='5s';

-- Result of the previous functions, compared at the end.
do $before$
begin
  perform private.rebuild_screening_target_cache_for_reports_v2030();
  create temp table target_cache_before_v288 on commit drop as
    select * from public.health_screening_target_cache_v2030;
end $before$;

create or replace function private.reconcile_ncd_cache_v2176(p_pcucode text default null::text, p_pid bigint default null::bigint)
returns bigint
language plpgsql
security definer
set search_path to ''
as $function$
declare v_rows bigint; v_today date:=(now() at time zone 'Asia/Bangkok')::date;
v_start date;
begin
  v_start:=make_date(extract(year from v_today)::int-case when extract(month from v_today)<10 then 1 else 0 end,10,1);
  with production as materialized (
    select s.* from public.health_ncd_screenings s
    where coalesce(s.record_mode,'production')='production'
      and s.screened_on<=v_today
      and (p_pcucode is null or s.source_pcucode=p_pcucode)
      and (p_pid is null or s.source_pid=p_pid)
  ), latest as (
    select distinct on(source_pcucode,source_pid) * from production
    order by source_pcucode,source_pid,screened_on desc,recorded_at desc nulls last,id desc
  ), done as (
    select source_pcucode,source_pid,bool_or(screened_on>=v_start) ncd,
      bool_or(screened_on>=v_start and glucose_mg_dl>0) dm,
      bool_or(screened_on>=v_start and sbp>0 and dbp>0) ht
    from production group by source_pcucode,source_pid
  ), source as (
    select c.source_pcucode,c.source_pid,c.dm_target,c.ht_target,s.id,s.screened_on,s.ncd_status,s.severity,
      coalesce(d.ncd,false) ncd,coalesce(d.dm,false) dm,coalesce(d.ht,false) ht,
      (s.id is not null and (p.previous_screened_on is null or s.screened_on>=p.previous_screened_on)) app_latest,
      s.weight_kg,s.height_cm,s.waist_cm,s.sbp,s.dbp,s.glucose_mg_dl,s.bmi,
      s.smoking_frequency,s.alcohol_frequency,s.exercise_frequency,
      p.previous_screened_on imported_on,p.previous_source imported_source,
      p.previous_weight_kg,p.previous_height_cm,p.previous_waist_cm,p.previous_sbp,p.previous_dbp,p.previous_glucose_mg_dl,p.previous_bmi
    from public.health_screening_target_cache_v2030 c
    join public.health_persons p using(source_pcucode,source_pid)
    left join latest s using(source_pcucode,source_pid)
    left join done d using(source_pcucode,source_pid)
    where (p_pcucode is null or c.source_pcucode=p_pcucode) and (p_pid is null or c.source_pid=p_pid)
  ), wanted as materialized (
    select s.source_pcucode,s.source_pid,
      case when s.id is not null then s.screened_on else s.imported_on end latest_screened_on,
      case when s.id is not null then s.ncd_status when s.imported_on is not null then 'มีประวัติคัดกรองเดิม' else null end latest_ncd_status,
      s.severity latest_severity,
      s.ncd screened_current_fy,
      s.dm_target and (s.dm or coalesce((s.imported_on between v_start and v_today and coalesce(s.previous_glucose_mg_dl,0)>0),false)) dm_screened_current_fy,
      s.ht_target and (s.ht or coalesce((s.imported_on between v_start and v_today and coalesce(s.previous_sbp,0)>0 and coalesce(s.previous_dbp,0)>0),false)) ht_screened_current_fy,
      case when s.app_latest then s.screened_on else s.imported_on end previous_screened_on,
      case when s.app_latest then 'อสม. พลัส' else s.imported_source end previous_source,
      (case when s.app_latest then s.weight_kg else s.previous_weight_kg end)::numeric(5,2) previous_weight_kg,
      (case when s.app_latest then s.height_cm else s.previous_height_cm end)::numeric(5,2) previous_height_cm,
      (case when s.app_latest then s.waist_cm else s.previous_waist_cm end)::numeric(5,2) previous_waist_cm,
      (case when s.app_latest then s.sbp else s.previous_sbp end)::integer previous_sbp,
      (case when s.app_latest then s.dbp else s.previous_dbp end)::integer previous_dbp,
      (case when s.app_latest then s.glucose_mg_dl else s.previous_glucose_mg_dl end)::integer previous_glucose_mg_dl,
      (case when s.app_latest then s.bmi else s.previous_bmi end)::numeric(5,2) previous_bmi,
      case when s.app_latest then coalesce(s.smoking_frequency,'') else '' end previous_smoking,
      case when s.app_latest then coalesce(s.alcohol_frequency,'') else '' end previous_alcohol,
      case when s.app_latest then coalesce(s.exercise_frequency,'') else '' end previous_exercise
    from source s
  ), written as (
    update public.health_screening_target_cache_v2030 c set
    latest_screened_on=s.latest_screened_on, latest_ncd_status=s.latest_ncd_status, latest_severity=s.latest_severity,
    screened_current_fy=s.screened_current_fy, dm_screened_current_fy=s.dm_screened_current_fy, ht_screened_current_fy=s.ht_screened_current_fy,
    previous_screened_on=s.previous_screened_on, previous_source=s.previous_source, previous_weight_kg=s.previous_weight_kg,
    previous_height_cm=s.previous_height_cm, previous_waist_cm=s.previous_waist_cm, previous_sbp=s.previous_sbp,
    previous_dbp=s.previous_dbp, previous_glucose_mg_dl=s.previous_glucose_mg_dl, previous_bmi=s.previous_bmi,
    previous_smoking=s.previous_smoking, previous_alcohol=s.previous_alcohol, previous_exercise=s.previous_exercise
    from wanted s
    where c.source_pcucode=s.source_pcucode and c.source_pid=s.source_pid
      and (c.latest_screened_on, c.latest_ncd_status, c.latest_severity, c.screened_current_fy, c.dm_screened_current_fy,
      c.ht_screened_current_fy, c.previous_screened_on, c.previous_source, c.previous_weight_kg, c.previous_height_cm,
      c.previous_waist_cm, c.previous_sbp, c.previous_dbp, c.previous_glucose_mg_dl, c.previous_bmi,
      c.previous_smoking, c.previous_alcohol, c.previous_exercise)
      is distinct from
      (s.latest_screened_on, s.latest_ncd_status, s.latest_severity, s.screened_current_fy, s.dm_screened_current_fy,
      s.ht_screened_current_fy, s.previous_screened_on, s.previous_source, s.previous_weight_kg, s.previous_height_cm,
      s.previous_waist_cm, s.previous_sbp, s.previous_dbp, s.previous_glucose_mg_dl, s.previous_bmi,
      s.previous_smoking, s.previous_alcohol, s.previous_exercise)
    returning 1
  )
  -- As before: how many people were reconciled, not how many rows were written.
  select count(*) into v_rows from wanted;
  return v_rows;
end $function$;

create or replace function private.rebuild_screening_target_cache_for_reports_v2030()
returns jsonb
language plpgsql
set search_path to ''
as $function$
declare
  v_production_merged bigint:=0;
  v_fy_start date;
begin
  v_fy_start:=greatest(
    date '2026-10-01',
    case when extract(month from current_date)>=10
      then make_date(extract(year from current_date)::int,10,1)
      else make_date(extract(year from current_date)::int-1,10,1)
    end
  );

  drop table if exists pg_temp.screening_target_wanted_v288;
  create temp table screening_target_wanted_v288 on commit drop as
  select w.source_pcucode, w.source_pid, w.hcode, w.house_no, w.moo, w.community, w.volunteer_pid, w.display_name, w.gender, w.birth_date, w.age_years, w.life_stage, w.has_ht, w.has_dm, w.known_ncd, w.latest_screened_on, w.latest_ncd_status, w.latest_severity, w.screened_current_fy, w.previous_screened_on, w.previous_weight_kg, w.previous_height_cm, w.previous_waist_cm, w.previous_sbp, w.previous_dbp, w.previous_glucose_mg_dl, w.previous_bmi, w.previous_source, w.previous_smoking, w.previous_alcohol, w.previous_exercise, w.has_cvd, w.cvd_population_eligible, w.screening_plan_date, w.screening_age_months, w.screening_route, w.screening_route_label, w.screening_dspm_target_months, w.field_target_enabled, w.screening_plan_updated_at,
    (w.birth_date is not null and extract(year from age(v_fy_start,w.birth_date))::int>=35
      and not coalesce(w.has_dm,false) and not coalesce(w.has_ht,false)) as ncd_target,
    (coalesce(w.age_years,0)>=35 and not coalesce(w.has_dm,false)) as dm_target,
    (coalesce(w.age_years,0)>=35 and not coalesce(w.has_ht,false)) as ht_target
  from public.health_screening_target_worklist_v2026 w;
  analyze pg_temp.screening_target_wanted_v288;

  delete from public.health_screening_target_cache_v2030 c
    where c.source_pcucode is not null and c.source_pid is not null
      and not exists(select 1 from pg_temp.screening_target_wanted_v288 s
        where s.source_pcucode=c.source_pcucode and s.source_pid=c.source_pid);

  -- Screening results and the elderly columns are left to the two steps below.
  update public.health_screening_target_cache_v2030 c set
    hcode=s.hcode, house_no=s.house_no, moo=s.moo,
    community=s.community, volunteer_pid=s.volunteer_pid, display_name=s.display_name,
    gender=s.gender, birth_date=s.birth_date, age_years=s.age_years,
    life_stage=s.life_stage, has_ht=s.has_ht, has_dm=s.has_dm,
    known_ncd=s.known_ncd, ncd_target=s.ncd_target, has_cvd=s.has_cvd,
    cvd_population_eligible=s.cvd_population_eligible, screening_plan_date=s.screening_plan_date, screening_age_months=s.screening_age_months,
    screening_route=s.screening_route, screening_route_label=s.screening_route_label, screening_dspm_target_months=s.screening_dspm_target_months,
    field_target_enabled=s.field_target_enabled, screening_plan_updated_at=s.screening_plan_updated_at, dm_target=s.dm_target,
    ht_target=s.ht_target
  from pg_temp.screening_target_wanted_v288 s
  where c.source_pcucode=s.source_pcucode and c.source_pid=s.source_pid
    and (c.hcode, c.house_no, c.moo, c.community, c.volunteer_pid,
      c.display_name, c.gender, c.birth_date, c.age_years, c.life_stage,
      c.has_ht, c.has_dm, c.known_ncd, c.ncd_target, c.has_cvd,
      c.cvd_population_eligible, c.screening_plan_date, c.screening_age_months, c.screening_route, c.screening_route_label,
      c.screening_dspm_target_months, c.field_target_enabled, c.screening_plan_updated_at, c.dm_target, c.ht_target)
    is distinct from
    (s.hcode, s.house_no, s.moo, s.community, s.volunteer_pid,
      s.display_name, s.gender, s.birth_date, s.age_years, s.life_stage,
      s.has_ht, s.has_dm, s.known_ncd, s.ncd_target, s.has_cvd,
      s.cvd_population_eligible, s.screening_plan_date, s.screening_age_months, s.screening_route, s.screening_route_label,
      s.screening_dspm_target_months, s.field_target_enabled, s.screening_plan_updated_at, s.dm_target, s.ht_target);

  insert into public.health_screening_target_cache_v2030
    (source_pcucode, source_pid, hcode, house_no, moo, community, volunteer_pid, display_name, gender, birth_date, age_years, life_stage, has_ht, has_dm, known_ncd, ncd_target, latest_screened_on, latest_ncd_status, latest_severity, screened_current_fy, previous_screened_on, previous_weight_kg, previous_height_cm, previous_waist_cm, previous_sbp, previous_dbp, previous_glucose_mg_dl, previous_bmi, previous_source, previous_smoking, previous_alcohol, previous_exercise, has_cvd, cvd_population_eligible, screening_plan_date, screening_age_months, screening_route, screening_route_label, screening_dspm_target_months, field_target_enabled, screening_plan_updated_at, dm_target, ht_target,
     dm_screened_current_fy, ht_screened_current_fy, elderly9_status_current_fy,
     elderly9_completed_current_fy, elderly9_completed_domains_current_fy, latest_elderly9_screened_on)
  select s.source_pcucode, s.source_pid, s.hcode, s.house_no, s.moo, s.community, s.volunteer_pid, s.display_name, s.gender, s.birth_date, s.age_years, s.life_stage, s.has_ht, s.has_dm, s.known_ncd, s.ncd_target, s.latest_screened_on, s.latest_ncd_status, s.latest_severity, s.screened_current_fy, s.previous_screened_on, s.previous_weight_kg, s.previous_height_cm, s.previous_waist_cm, s.previous_sbp, s.previous_dbp, s.previous_glucose_mg_dl, s.previous_bmi, s.previous_source, s.previous_smoking, s.previous_alcohol, s.previous_exercise, s.has_cvd, s.cvd_population_eligible, s.screening_plan_date, s.screening_age_months, s.screening_route, s.screening_route_label, s.screening_dspm_target_months, s.field_target_enabled, s.screening_plan_updated_at, s.dm_target, s.ht_target,
    false, false, case when coalesce(s.screening_route,'')='elderly_60_plus' then 'not_started' else 'not_required' end,
    false, 0::smallint, null::date
  from pg_temp.screening_target_wanted_v288 s
  where not exists(select 1 from public.health_screening_target_cache_v2030 c
    where c.source_pcucode=s.source_pcucode and c.source_pid=s.source_pid);

  v_production_merged:=private.reconcile_ncd_cache_v2176();

  with e as (
    select s.source_pcucode,s.source_pid,
      coalesce(bool_or(s.elderly9_status='complete'),false) as is_complete,
      coalesce(bool_or(s.elderly9_status='in_progress'),false) as is_progress,
      max(s.screening_date) filter(where s.elderly9_status='complete') as complete_on,
      max(s.screening_date) filter(where s.elderly9_status='in_progress') as progress_on,
      greatest(coalesce(max(cardinality(coalesce(s.completed_domains,'{}'::text[]))),0),
        case when coalesce(bool_or(s.elderly9_status='complete'),false) then 9 else 0 end)::smallint as completed_domains
    from public.screening_sessions s
    where s.route='elderly_60_plus'
      and s.screening_date between v_fy_start and current_date
      and s.elderly9_status in ('complete','in_progress')
    group by s.source_pcucode,s.source_pid
  ), wanted as (
    -- Left join: someone whose session is gone goes back to "not started".
    select c.source_pcucode,c.source_pid,
      case when coalesce(c.screening_route,'')<>'elderly_60_plus' then 'not_required'
        when coalesce(e.is_complete,false) then 'complete'
        when coalesce(e.is_progress,false) then 'in_progress' else 'not_started' end as status,
      case when coalesce(c.screening_route,'')='elderly_60_plus' then coalesce(e.is_complete,false) else false end as completed,
      case when coalesce(c.screening_route,'')='elderly_60_plus' then coalesce(e.completed_domains,0) else 0 end::smallint as domains,
      case when coalesce(c.screening_route,'')<>'elderly_60_plus' then null
        when coalesce(e.is_complete,false) then e.complete_on
        when coalesce(e.is_progress,false) then e.progress_on else null end as screened_on
    from public.health_screening_target_cache_v2030 c
    left join e on e.source_pcucode=c.source_pcucode and e.source_pid=c.source_pid
  )
  update public.health_screening_target_cache_v2030 c set
    elderly9_status_current_fy=s.status, elderly9_completed_current_fy=s.completed,
    elderly9_completed_domains_current_fy=s.domains, latest_elderly9_screened_on=s.screened_on
  from wanted s
  where c.source_pcucode=s.source_pcucode and c.source_pid=s.source_pid
    and (c.elderly9_status_current_fy,c.elderly9_completed_current_fy,c.elderly9_completed_domains_current_fy,c.latest_elderly9_screened_on)
      is distinct from (s.status,s.completed,s.domains,s.screened_on);

  return jsonb_build_object(
    'ok',true,
    'cached_rows',(select count(*) from public.health_screening_target_cache_v2030),
    'dm_targets',(select count(*) from public.health_screening_target_cache_v2030 where dm_target),
    'ht_targets',(select count(*) from public.health_screening_target_cache_v2030 where ht_target),
    'production_screenings_restored',v_production_merged,
    'version','2.0.176'
  );
end;
$function$;

-- Same rows as the previous functions, or nothing is kept.
do $after$
begin
  perform private.rebuild_screening_target_cache_for_reports_v2030();
  if exists((select to_jsonb(a) from target_cache_before_v288 a except select to_jsonb(b) from public.health_screening_target_cache_v2030 b)
      union all
      (select to_jsonb(b) from public.health_screening_target_cache_v2030 b except select to_jsonb(a) from target_cache_before_v288 a)) then
    raise exception 'TARGET_CACHE_RESULT_CHANGED';
  end if;
end $after$;
