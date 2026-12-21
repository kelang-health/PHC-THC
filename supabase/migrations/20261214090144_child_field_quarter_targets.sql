set local search_path = public,pg_catalog;
set local lock_timeout='3s';
do $$ begin
 if md5(pg_get_viewdef('public.field_work_items_v200'::regclass,true))<>'340fb9131128c51920e3bd5120b27715'
 or (select md5(prosrc) from pg_proc where proname='field_work_list_v2033' and pronamespace='public'::regnamespace)<>'31ee09bc77a8aa29dd65570d99f48a5e'
 then raise exception 'Source changed, review migration'; end if;
end $$;
create or replace view public.field_work_items_v200 with (security_invoker=true) as
 WITH cfg AS (
         SELECT private.field_period_start_v200() AS period_start,
            private.field_period_mode_v200() AS period_mode
        ), base AS (
         SELECT p.source_pcucode,
            p.source_pid,
            p.display_name,
            p.birth_date,
            EXTRACT(year FROM age(CURRENT_DATE::timestamp with time zone, p.birth_date::timestamp with time zone))::integer AS age_years,
            EXTRACT(year FROM age(CURRENT_DATE::timestamp with time zone, p.birth_date::timestamp with time zone))::integer * 12 + EXTRACT(month FROM age(CURRENT_DATE::timestamp with time zone, p.birth_date::timestamp with time zone))::integer AS age_months,
            h.hcode,
            h.house_no,
            h.moo,
            h.community,
            h.volunteer_pid,
            p.has_ht,
            p.has_dm,
            p.service_population_eligible,
            p.ncd_base_eligible
           FROM health_persons p
             JOIN houses h ON h.source_pcucode = p.house_pcucode AND h.hcode = p.hcode
          WHERE p.active = true AND p.service_population_eligible = true AND p.birth_date IS NOT NULL
        ), work AS (
         SELECT b.source_pcucode,
            b.source_pid,
            b.display_name,
            b.birth_date,
            b.age_years,
            b.age_months,
            b.hcode,
            b.house_no,
            b.moo,
            b.community,
            b.volunteer_pid,
            b.has_ht,
            b.has_dm,
            b.service_population_eligible,
            b.ncd_base_eligible,
            'growth'::text AS task_type,
            'น้ำหนัก/ส่วนสูง'::text AS task_label,
            'age_screening'::text AS task_group,
                CASE
                    WHEN g.id IS NOT NULL THEN 'complete'::text
                    ELSE 'due'::text
                END AS status,
                CASE
                    WHEN g.id IS NOT NULL THEN 100
                    ELSE 0
                END AS progress_percent,
                CASE
                    WHEN g.id IS NOT NULL THEN 'normal'::text
                    ELSE 'yellow'::text
                END AS priority,
            g.screened_at AS last_activity_at,
            g.screened_at AS completed_at,
            date_trunc('quarter',now() at time zone 'Asia/Bangkok')::date as period_start,
            cfg.period_mode
           FROM base b
             CROSS JOIN cfg
             LEFT JOIN LATERAL ( SELECT x.id,
                    x.screened_at
                   FROM health_growth_screenings x
                  WHERE x.source_pcucode = b.source_pcucode AND x.source_pid = b.source_pid AND (x.screened_at at time zone 'Asia/Bangkok')::date between date_trunc('quarter',now() at time zone 'Asia/Bangkok')::date and (now() at time zone 'Asia/Bangkok')::date AND x.weight_kg between 0.1 and 300 AND x.height_cm between 30 and 250
                  ORDER BY x.screened_at DESC, x.created_at DESC, x.id DESC
                 LIMIT 1) g ON true
          WHERE b.birth_date > ((now() at time zone 'Asia/Bangkok')::date - interval '6 years')::date and b.birth_date <= (now() at time zone 'Asia/Bangkok')::date
        UNION ALL
         SELECT b.source_pcucode,
            b.source_pid,
            b.display_name,
            b.birth_date,
            b.age_years,
            b.age_months,
            b.hcode,
            b.house_no,
            b.moo,
            b.community,
            b.volunteer_pid,
            b.has_ht,
            b.has_dm,
            b.service_population_eligible,
            b.ncd_base_eligible,
            'child_development'::text AS text,
            'พัฒนาการเด็ก'::text AS text,
            'age_screening'::text AS text,
                CASE
                    WHEN d.id IS NULL THEN 'due'::text
                    WHEN d.assessed_domains < 5 THEN 'partial'::text
                    ELSE 'complete'::text
                END AS text,
                CASE
                    WHEN d.id IS NULL THEN 0
                    ELSE LEAST(100, COALESCE(d.assessed_domains, 0) * 20)
                END AS "least",
                CASE
                    WHEN d.id IS NULL AND milestone.due > (now() at time zone 'Asia/Bangkok')::date THEN 'normal'::text
                    WHEN d.id IS NULL AND milestone.due+30 < (now() at time zone 'Asia/Bangkok')::date THEN 'orange'::text
                    WHEN d.id IS NULL THEN 'yellow'::text
                    WHEN d.overall_status = 'needs_further_assessment'::text THEN 'orange'::text
                    WHEN d.assessed_domains < 5 THEN 'yellow'::text
                    ELSE 'normal'::text
                END AS text,
            d.screened_at,
                CASE
                    WHEN d.id IS NOT NULL AND d.assessed_domains = 5 THEN d.screened_at
                    ELSE NULL::timestamp with time zone
                END AS "case",
            date_trunc('quarter',now() at time zone 'Asia/Bangkok')::date,
            cfg.period_mode
           FROM base b
             CROSS JOIN cfg
             CROSS JOIN LATERAL (select (b.birth_date+make_interval(months=>a))::date due from unnest(array[9,18,30,42,60]) a) milestone
             LEFT JOIN LATERAL ( SELECT x.id,
                    x.screened_at,
                    x.overall_status,
                    ( SELECT count(*)::integer AS count
                           FROM jsonb_each_text(COALESCE(x.domains, '{}'::jsonb)) e(key, value)
                          WHERE e.key IN ('gross_motor','fine_motor_intelligence','receptive_language','expressive_language','personal_social') AND e.value = ANY (ARRAY['normal'::text, 'observation'::text])) AS assessed_domains
                   FROM child_development_screenings x
                  WHERE x.source_pcucode = b.source_pcucode AND x.source_pid = b.source_pid AND (x.screened_at at time zone 'Asia/Bangkok')::date between milestone.due and least(milestone.due+30,(now() at time zone 'Asia/Bangkok')::date)
                  ORDER BY x.screened_at DESC, x.created_at DESC, x.id DESC
                 LIMIT 1) d ON true
          WHERE milestone.due >= date_trunc('quarter',now() at time zone 'Asia/Bangkok')::date and milestone.due < (date_trunc('quarter',now() at time zone 'Asia/Bangkok')::date+interval '3 months')::date
        UNION ALL
         SELECT b.source_pcucode,
            b.source_pid,
            b.display_name,
            b.birth_date,
            b.age_years,
            b.age_months,
            b.hcode,
            b.house_no,
            b.moo,
            b.community,
            b.volunteer_pid,
            b.has_ht,
            b.has_dm,
            b.service_population_eligible,
            b.ncd_base_eligible,
            'ncd'::text AS text,
            'คัดกรอง NCD'::text AS text,
            'ncd'::text AS text,
                CASE
                    WHEN n.id IS NOT NULL THEN 'complete'::text
                    ELSE 'due'::text
                END AS text,
                CASE
                    WHEN n.id IS NOT NULL THEN 100
                    ELSE 0
                END AS int4,
                CASE
                    WHEN n.severity = ANY (ARRAY['urgent'::text, 'alert'::text]) THEN 'red'::text
                    WHEN n.severity = 'risk'::text THEN 'yellow'::text
                    WHEN n.id IS NOT NULL THEN 'normal'::text
                    ELSE 'yellow'::text
                END AS text,
            n.recorded_at,
                CASE
                    WHEN n.id IS NOT NULL THEN n.recorded_at
                    ELSE NULL::timestamp with time zone
                END AS "case",
            cfg.period_start,
            cfg.period_mode
           FROM base b
             CROSS JOIN cfg
             LEFT JOIN LATERAL ( SELECT x.id,
                    x.recorded_at,
                    x.severity
                   FROM health_ncd_screenings x
                  WHERE x.source_pcucode = b.source_pcucode AND x.source_pid = b.source_pid AND x.screened_on >= cfg.period_start AND (cfg.period_mode = 'test'::text OR COALESCE(x.record_mode, 'production'::text) = 'production'::text)
                  ORDER BY x.screened_on DESC, x.recorded_at DESC
                 LIMIT 1) n ON true
          WHERE b.birth_date IS NOT NULL AND EXTRACT(year FROM age(cfg.period_start::timestamp with time zone, b.birth_date::timestamp with time zone))::integer >= 35 AND NOT COALESCE(b.has_ht, false) AND NOT COALESCE(b.has_dm, false)
        UNION ALL
         SELECT b.source_pcucode,
            b.source_pid,
            b.display_name,
            b.birth_date,
            b.age_years,
            b.age_months,
            b.hcode,
            b.house_no,
            b.moo,
            b.community,
            b.volunteer_pid,
            b.has_ht,
            b.has_dm,
            b.service_population_eligible,
            b.ncd_base_eligible,
            'elderly9'::text AS text,
            'ผู้สูงอายุ 9 ด้าน'::text AS text,
            'elderly'::text AS text,
                CASE
                    WHEN es.id IS NULL THEN 'due'::text
                    WHEN es.elderly9_status = 'complete'::text THEN 'complete'::text
                    ELSE 'partial'::text
                END AS text,
                CASE
                    WHEN es.id IS NULL THEN 0
                    ELSE LEAST(100, round(cardinality(COALESCE(es.completed_domains, '{}'::text[]))::numeric * 100.0 / 9::numeric)::integer)
                END AS "least",
                CASE
                    WHEN es.id IS NULL THEN 'yellow'::text
                    WHEN COALESCE(er.observations, 0) > 0 THEN 'orange'::text
                    WHEN es.elderly9_status = 'complete'::text THEN 'normal'::text
                    ELSE 'yellow'::text
                END AS text,
            COALESCE(er.last_assessed_at, es.updated_at) AS "coalesce",
                CASE
                    WHEN es.elderly9_status = 'complete'::text THEN COALESCE(es.completed_at, es.updated_at)
                    ELSE NULL::timestamp with time zone
                END AS "case",
            cfg.period_start,
            cfg.period_mode
           FROM base b
             CROSS JOIN cfg
             LEFT JOIN LATERAL ( SELECT s.id,
                    s.source_pcucode,
                    s.source_pid,
                    s.house_pcucode,
                    s.hcode,
                    s.screening_date,
                    s.age_years,
                    s.age_months,
                    s.route,
                    s.ncd_screening_id,
                    s.ncd_status,
                    s.elderly9_status,
                    s.completed_domains,
                    s.started_by,
                    s.completed_at,
                    s.created_at,
                    s.updated_at
                   FROM screening_sessions s
                  WHERE s.source_pcucode = b.source_pcucode AND s.source_pid = b.source_pid AND s.route = 'elderly_60_plus'::text AND s.screening_date >= cfg.period_start
                  ORDER BY s.screening_date DESC, s.updated_at DESC
                 LIMIT 1) es ON true
             LEFT JOIN LATERAL ( SELECT count(*) FILTER (WHERE r.status = 'observation'::text)::integer AS observations,
                    max(r.assessed_at) AS last_assessed_at
                   FROM elderly9_domain_results r
                  WHERE es.id IS NOT NULL AND r.session_id = es.id) er ON true
          WHERE b.age_years >= 60
        )
 SELECT source_pcucode,
    source_pid,
    display_name,
    birth_date,
    age_years,
    age_months,
    hcode,
    house_no,
    moo,
    community,
    volunteer_pid,
    task_type,
    task_label,
    task_group,
    status,
    progress_percent,
    priority,
    last_activity_at,
    completed_at,
    period_start,
    period_mode
   FROM work;
CREATE OR REPLACE FUNCTION public.field_work_list_v2033(p_scope text DEFAULT 'self'::text, p_task_type text DEFAULT ''::text, p_status text DEFAULT ''::text, p_volunteer_pid bigint DEFAULT NULL::bigint, p_community text DEFAULT ''::text, p_assignment text DEFAULT 'all'::text, p_owner_pid bigint DEFAULT NULL::bigint, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
 RETURNS TABLE(source_pcucode text, source_pid bigint, display_name text, age_years integer, hcode text, house_no text, moo text, community text, volunteer_pid bigint, task_type text, task_label text, status text, progress_percent integer, priority text, last_activity_at timestamp with time zone, completed_at timestamp with time zone, assignment_status text, assignment_reason text, assignment_label text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid:=auth.uid();v_role text;v_community text;v_pid bigint;v_owner bigint:=p_owner_pid;
  v_scope text:=lower(btrim(coalesce(p_scope,'self')));v_assignment text:=lower(btrim(coalesce(p_assignment,'all')));
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  select role,profiles.community,profiles.volunteer_pid into v_role,v_community,v_pid from public.profiles where user_id=v_uid and active=true limit 1;
  if not found then raise exception 'PROFILE_NOT_ACTIVE'; end if;
  if v_role='admin' then v_scope:='all';v_owner:=null;
  elsif v_role='user' then v_scope:='self';v_owner:=v_pid;
  elsif v_role='staff' then
    if v_scope='volunteer' then
      if v_owner is null or not exists(select 1 from public.profiles p join public.volunteers v on v.source_pid=p.volunteer_pid and v.active=true
        where p.active=true and p.role='user' and p.volunteer_pid=v_owner and private.community_key(p.community)=private.community_key(v_community))
      then raise exception 'VOLUNTEER_SCOPE_NOT_ALLOWED'; end if;
    elsif v_scope not in ('self','community') then v_scope:='self';v_owner:=v_pid;
    else v_owner:=case when v_scope='self' then v_pid else null end; end if;
  else raise exception 'ROLE_NOT_ALLOWED'; end if;
  if v_assignment not in ('all','assigned','fallback','unresolved') then v_assignment:='all'; end if;
  if v_scope<>'community' and v_role<>'admin' then v_assignment:='all'; end if;

  return query
  with active_vhv as materialized(select distinct v.source_pid from public.volunteers v where v.active=true),
  active_ops as materialized(select distinct v.source_pid from public.volunteers v join public.profiles p on p.volunteer_pid=v.source_pid where v.active=true and p.active=true and p.role in ('user','staff')),
  classified as(
    select w.*,case when nullif(private.community_key(w.community),'') is null then 'unresolved'
      when w.volunteer_pid is null or av.source_pid is null or ao.source_pid is null then 'staff_fallback' else 'assigned' end a_status,
      case when nullif(private.community_key(w.community),'') is null then 'missing_community' when w.volunteer_pid is null then 'no_volunteer'
      when av.source_pid is null then 'inactive_volunteer' when ao.source_pid is null then 'no_active_user' else 'assigned' end a_reason
    from public.field_work_items_v200 w left join active_vhv av on av.source_pid=w.volunteer_pid left join active_ops ao on ao.source_pid=w.volunteer_pid
    where (v_role='admin' or (v_scope in ('self','volunteer') and v_owner is not null and w.volunteer_pid=v_owner)
      or (v_role='staff' and v_scope='community' and private.community_key(w.community)=private.community_key(v_community)))
      and (coalesce(btrim(p_task_type),'')='' or w.task_type=p_task_type) and (coalesce(btrim(p_status),'')='' or w.status=p_status)
      and (p_volunteer_pid is null or w.volunteer_pid=p_volunteer_pid)
      and (coalesce(btrim(p_community),'')='' or private.community_key(w.community)=private.community_key(p_community))
  )
  select w.source_pcucode,w.source_pid,w.display_name,w.age_years,w.hcode,w.house_no,w.moo,w.community,w.volunteer_pid,
    w.task_type,case when w.task_type='child_development' then
      (select w.task_label||' · '||m||' เดือน · '||to_char(dt,'DD/MM')||'–'||to_char(dt+30,'DD/MM')||
       case when w.status='complete' then '' when dt>(now() at time zone 'Asia/Bangkok')::date then ' · ยังไม่ถึงกำหนด'
       when dt+30<(now() at time zone 'Asia/Bangkok')::date then ' · พ้นช่วง' else ' · ถึงกำหนด' end
       from (select m,(w.birth_date+make_interval(months=>m))::date dt from unnest(array[9,18,30,42,60]) m) dates
       where dt>=w.period_start and dt<w.period_start+interval '3 months')
      when w.task_type='growth' then w.task_label||' · ไตรมาส '||to_char(w.period_start,'MM/YYYY')
      else w.task_label end,w.status,w.progress_percent,w.priority,w.last_activity_at,w.completed_at,w.a_status::text,w.a_reason::text,
    case when w.a_reason='missing_community' then 'ไม่ระบุชุมชน · ส่งให้ Admin ตรวจสอบ'
      when w.a_reason='no_volunteer' then 'ยังไม่มี อสม.รับผิดชอบ · Staff ดูแลชั่วคราว'
      when w.a_reason='inactive_volunteer' then 'อสม.เดิมไม่ปฏิบัติงานแล้ว · Staff ดูแลชั่วคราว'
      when w.a_reason='no_active_user' then 'มี อสม.แต่ยังไม่มีบัญชีใช้งาน · Staff ดูแลชั่วคราว' else 'มีผู้รับผิดชอบ' end::text
  from classified w where v_assignment='all' or w.a_status=v_assignment
  order by case w.priority when 'red' then 0 when 'orange' then 1 when 'yellow' then 2 else 3 end,
    case w.status when 'due' then 0 when 'partial' then 1 else 2 end,w.community,w.house_no,w.display_name,w.task_type
  limit least(greatest(coalesce(p_limit,50),1),100) offset greatest(coalesce(p_offset,0),0);
end;
$function$;
