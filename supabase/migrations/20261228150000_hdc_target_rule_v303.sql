-- Screening targets counted the way HDC counts them, with JHCIS as the only source of who the people are.
--   Diabetes and blood pressure: 35 or older on 1 January inside the fiscal year; only people first diagnosed with
--   that disease before 1 October (the start of the fiscal year) are left out. Older people's 9 domains: 60 or older
--   on the same day. The target no longer grows because somebody has a birthday during the year.
-- Additive: three empty columns on health_persons and one on the target table. While the sync program does not send
-- the two flags, everyone with the disease counts as known before the year, as before this change.
-- To count age on another day, change private.screening_age_date_v303 only.
-- Undo: supabase/proposed/hdc-target-v303-rollback.sql. After this file, refresh the plan and the reports once.
begin;
set local lock_timeout='5s';
set local statement_timeout='120s';
set local check_function_bodies=off;

-- Stop when one of the three views is not the one this file was written against (server 17, then the test server 16).
do $$
begin
  if not exists(select 1 from information_schema.columns where table_schema='public' and table_name='health_persons' and column_name='dm_before_fy') and (
    select count(*) from (values ('field_work_items_v200','7559830e46b1f57734cfc6f6dbc5a326','83614fe2454efc5b46a26d3e46d06872'),('health_person_worklist','c847b3f671b2b5f489732f2008f37cae','ac8880fe66844a01392402fde96835ff'),('health_screening_target_worklist_v2026','24645df3720e5e6ff71ab93e19d0dd4a','24645df3720e5e6ff71ab93e19d0dd4a')) x(v,a,b) where md5(regexp_replace(pg_get_viewdef(('public.'||v)::regclass),'\s+','','g')) in (a,b))<>3 then
    raise exception 'VIEW_TEXT_CHANGED';
  end if;
end $$;

create or replace function private.screening_age_date_v303(p_day date) returns date
language sql immutable set search_path='' as $$
  -- 1 January inside the fiscal year (October to September) that p_day falls in.
  select make_date(extract(year from p_day+interval '3 months')::integer,1,1)
$$;
create or replace function private.known_before_fy_v303(p_has boolean,p_before boolean,p_flags_fy date,p_fy_start date) returns boolean
language sql immutable as $$
  -- Known before this year, unless this year's sync said the first diagnosis came after 1 October.
  -- No fixed search_path on purpose: it names nothing outside pg_catalog, and a plain body can be inlined in the views.
  select coalesce(p_has,false) and not (coalesce(p_before,true)=false and coalesce(p_flags_fy=p_fy_start,false))
$$;
create or replace function private.waiting_age_text_v303(p_job text,p_birth date) returns text
language sql stable set search_path='' as $$
  -- For someone in the target whose birthday is still to come (October to 1 January).
  select case when x.on_day>(now() at time zone 'Asia/Bangkok')::date then ' · รอครบ '||x.years||' ปี '||to_char(x.on_day,'DD/MM') else '' end
  from (select case p_job when 'ncd' then 35 when 'elderly9' then 60 end years) y
  cross join lateral (select y.years,(p_birth+make_interval(years=>y.years))::date on_day) x
$$;
revoke all on function private.screening_age_date_v303(date),private.known_before_fy_v303(boolean,boolean,date,date),private.waiting_age_text_v303(text,date) from public,anon;
grant execute on function private.screening_age_date_v303(date),private.known_before_fy_v303(boolean,boolean,date,date) to authenticated,service_role;

alter table public.health_persons
  add column if not exists dm_before_fy boolean,
  add column if not exists ht_before_fy boolean,
  add column if not exists known_flags_fy date;
comment on column public.health_persons.dm_before_fy is 'From JHCIS: first diagnosed with diabetes before 1 October of the current fiscal year. true, false, or null when not sent.';
comment on column public.health_persons.ht_before_fy is 'From JHCIS: first diagnosed with high blood pressure before 1 October of the current fiscal year. true, false, or null when not sent.';
comment on column public.health_persons.known_flags_fy is 'Start of the fiscal year the two flags are about. Set here, never by the sync program; older flags are not used.';
alter table public.health_screening_target_cache_v2030 add column if not exists elderly9_target boolean;

create or replace function private.stamp_known_flags_v303() returns trigger
language plpgsql set search_path='' as $$
begin
  new.known_flags_fy:=case when new.dm_before_fy is null and new.ht_before_fy is null then null else private.field_period_start_v200() end;
  return new;
end $$;
revoke all on function private.stamp_known_flags_v303() from public,anon,authenticated;
create or replace trigger stamp_known_flags_v303 before insert or update of dm_before_fy,ht_before_fy,known_flags_fy on public.health_persons
  for each row execute function private.stamp_known_flags_v303();

create or replace view public.health_person_worklist with(security_invoker=true) as
 WITH fy AS (
         SELECT GREATEST('2026-10-01'::date,
                CASE
                    WHEN EXTRACT(month FROM CURRENT_DATE) >= 10::numeric THEN make_date(EXTRACT(year FROM CURRENT_DATE)::integer, 10, 1)
                    ELSE make_date(EXTRACT(year FROM CURRENT_DATE)::integer - 1, 10, 1)
                END) AS fy_start
        ), rule AS (
         SELECT fy.fy_start,
            private.screening_age_date_v303(fy.fy_start) AS age_date
           FROM fy
        ), base AS (
         SELECT p.source_pcucode,
            p.source_pid,
            p.house_pcucode,
            p.hcode,
            p.display_name,
            p.gender,
            p.birth_date,
            p.active,
            p.has_ht,
            p.has_dm,
            p.source_updated_at,
            p.sync_token,
            p.synced_at,
            p.previous_screened_on,
            p.previous_weight_kg,
            p.previous_height_cm,
            p.previous_waist_cm,
            p.previous_sbp,
            p.previous_dbp,
            p.previous_glucose_mg_dl,
            p.previous_bmi,
            p.previous_source,
            p.ncd_base_eligible,
            private.known_before_fy_v303(p.has_dm, p.dm_before_fy, p.known_flags_fy, rule.fy_start) AND private.known_before_fy_v303(p.has_ht, p.ht_before_fy, p.known_flags_fy, rule.fy_start) AS known_both,
            h.house_no,
            h.moo,
            h.community,
            h.volunteer_pid,
                CASE
                    WHEN p.birth_date IS NULL THEN NULL::integer
                    ELSE EXTRACT(year FROM age(CURRENT_DATE::timestamp with time zone, p.birth_date::timestamp with time zone))::integer
                END AS age_years
           FROM health_persons p
             JOIN houses h ON h.source_pcucode = p.house_pcucode AND h.hcode = p.hcode
             CROSS JOIN rule
          WHERE p.active = true
        ), app_latest AS (
         SELECT DISTINCT ON (health_ncd_screenings.source_pcucode, health_ncd_screenings.source_pid) health_ncd_screenings.id,
            health_ncd_screenings.source_pcucode,
            health_ncd_screenings.source_pid,
            health_ncd_screenings.house_pcucode,
            health_ncd_screenings.hcode,
            health_ncd_screenings.screened_on,
            health_ncd_screenings.weight_kg,
            health_ncd_screenings.height_cm,
            health_ncd_screenings.waist_cm,
            health_ncd_screenings.sbp,
            health_ncd_screenings.dbp,
            health_ncd_screenings.glucose_mg_dl,
            health_ncd_screenings.glucose_type,
            health_ncd_screenings.danger_symptoms,
            health_ncd_screenings.smoker,
            health_ncd_screenings.alcohol_risk,
            health_ncd_screenings.exercise_sufficient,
            health_ncd_screenings.known_ncd,
            health_ncd_screenings.bmi,
            health_ncd_screenings.waist_risk,
            health_ncd_screenings.bp_status,
            health_ncd_screenings.glucose_status,
            health_ncd_screenings.ncd_status,
            health_ncd_screenings.severity,
            health_ncd_screenings.advice,
            health_ncd_screenings.note,
            health_ncd_screenings.calculation_version,
            health_ncd_screenings.request_id,
            health_ncd_screenings.recorded_by,
            health_ncd_screenings.recorded_at,
            health_ncd_screenings.smoking_frequency,
            health_ncd_screenings.alcohol_frequency,
            health_ncd_screenings.exercise_frequency,
            health_ncd_screenings.record_mode,
            health_ncd_screenings.mental_2q_q1,
            health_ncd_screenings.mental_2q_q2,
            health_ncd_screenings.mental_2q_status,
            health_ncd_screenings.mental_2q_result,
            health_ncd_screenings.cvd_risk_percent,
            health_ncd_screenings.cvd_risk_level,
            health_ncd_screenings.cvd_risk_eligible,
            health_ncd_screenings.cvd_risk_reason,
            health_ncd_screenings.cvd_full_score,
            health_ncd_screenings.cvd_model_version,
            health_ncd_screenings.sbp_first,
            health_ncd_screenings.dbp_first,
            health_ncd_screenings.sbp_repeat,
            health_ncd_screenings.dbp_repeat,
            health_ncd_screenings.bp_measurement_count,
            health_ncd_screenings.pulse
           FROM health_ncd_screenings
          WHERE COALESCE(health_ncd_screenings.record_mode, 'production'::text) = 'production'::text AND health_ncd_screenings.screened_on <= (now() AT TIME ZONE 'Asia/Bangkok'::text)::date
          ORDER BY health_ncd_screenings.source_pcucode, health_ncd_screenings.source_pid, health_ncd_screenings.screened_on DESC, health_ncd_screenings.recorded_at DESC NULLS LAST, health_ncd_screenings.id DESC
        ), ranked AS (
         SELECT b.source_pcucode,
            b.source_pid,
            b.house_pcucode,
            b.hcode,
            b.display_name,
            b.gender,
            b.birth_date,
            b.active,
            b.has_ht,
            b.has_dm,
            b.source_updated_at,
            b.sync_token,
            b.synced_at,
            b.previous_screened_on,
            b.previous_weight_kg,
            b.previous_height_cm,
            b.previous_waist_cm,
            b.previous_sbp,
            b.previous_dbp,
            b.previous_glucose_mg_dl,
            b.previous_bmi,
            b.previous_source,
            b.ncd_base_eligible,
            b.known_both,
            b.house_no,
            b.moo,
            b.community,
            b.volunteer_pid,
            b.age_years,
            a.screened_on AS app_screened_on,
            a.ncd_status AS app_ncd_status,
            a.severity AS app_severity,
            a.weight_kg AS app_weight_kg,
            a.height_cm AS app_height_cm,
            a.waist_cm AS app_waist_cm,
            a.sbp AS app_sbp,
            a.dbp AS app_dbp,
            a.glucose_mg_dl AS app_glucose_mg_dl,
            a.bmi AS app_bmi,
            a.smoker AS app_smoker,
            a.alcohol_risk AS app_alcohol_risk,
            a.exercise_sufficient AS app_exercise_sufficient,
            a.smoking_frequency AS app_smoking_frequency,
            a.alcohol_frequency AS app_alcohol_frequency,
            a.exercise_frequency AS app_exercise_frequency,
            a.screened_on IS NOT NULL AND (b.previous_screened_on IS NULL OR a.screened_on >= b.previous_screened_on) AS app_is_latest
           FROM base b
             LEFT JOIN app_latest a ON a.screened_on <= (now() AT TIME ZONE 'Asia/Bangkok'::text)::date AND a.source_pcucode = b.source_pcucode AND a.source_pid = b.source_pid
        )
 SELECT r.source_pcucode,
    r.source_pid,
    r.house_pcucode,
    r.hcode,
    r.house_no,
    r.moo,
    r.community,
    r.volunteer_pid,
    r.display_name,
    r.gender,
    r.birth_date,
    r.age_years,
        CASE
            WHEN r.age_years IS NULL THEN 'ไม่ทราบ'::text
            WHEN r.age_years <= 5 THEN 'เด็กปฐมวัย'::text
            WHEN r.age_years <= 14 THEN 'เด็กวัยเรียน'::text
            WHEN r.age_years <= 24 THEN 'วัยรุ่นและเยาวชน'::text
            WHEN r.age_years <= 59 THEN 'วัยทำงาน'::text
            ELSE 'ผู้สูงอายุ'::text
        END AS life_stage,
    r.has_ht,
    r.has_dm,
    r.has_ht OR r.has_dm AS known_ncd,
    r.ncd_base_eligible AND r.birth_date IS NOT NULL AND r.birth_date <= (fy.age_date - '35 years'::interval)::date AND NOT r.known_both AS ncd_target,
        CASE
            WHEN r.app_screened_on IS NOT NULL THEN r.app_screened_on
            ELSE r.previous_screened_on
        END AS latest_screened_on,
        CASE
            WHEN r.app_screened_on IS NOT NULL THEN r.app_ncd_status
            WHEN r.previous_screened_on IS NOT NULL THEN 'มีประวัติคัดกรองใน JHCIS'::text
            ELSE NULL::text
        END AS latest_ncd_status,
        CASE
            WHEN r.app_screened_on IS NOT NULL THEN r.app_severity
            ELSE NULL::text
        END AS latest_severity,
    (EXISTS ( SELECT 1
           FROM health_ncd_screenings s
          WHERE s.source_pcucode = r.source_pcucode AND s.source_pid = r.source_pid AND COALESCE(s.record_mode, 'production'::text) = 'production'::text AND s.screened_on >= fy.fy_start AND s.screened_on <= (now() AT TIME ZONE 'Asia/Bangkok'::text)::date)) AS screened_current_fy,
        CASE
            WHEN r.app_is_latest THEN r.app_screened_on
            ELSE r.previous_screened_on
        END AS previous_screened_on,
        CASE
            WHEN r.app_is_latest THEN r.app_weight_kg
            ELSE r.previous_weight_kg
        END AS previous_weight_kg,
        CASE
            WHEN r.app_is_latest THEN r.app_height_cm
            ELSE r.previous_height_cm
        END AS previous_height_cm,
        CASE
            WHEN r.app_is_latest THEN r.app_waist_cm
            ELSE r.previous_waist_cm
        END AS previous_waist_cm,
        CASE
            WHEN r.app_is_latest THEN r.app_sbp
            ELSE r.previous_sbp
        END AS previous_sbp,
        CASE
            WHEN r.app_is_latest THEN r.app_dbp
            ELSE r.previous_dbp
        END AS previous_dbp,
        CASE
            WHEN r.app_is_latest THEN r.app_glucose_mg_dl
            ELSE r.previous_glucose_mg_dl
        END AS previous_glucose_mg_dl,
        CASE
            WHEN r.app_is_latest THEN r.app_bmi
            ELSE r.previous_bmi
        END AS previous_bmi,
        CASE
            WHEN r.app_is_latest THEN 'อสม. พลัส'::text
            WHEN r.previous_screened_on IS NOT NULL THEN COALESCE(NULLIF(r.previous_source, ''::text), 'JHCIS / j-report NCD Export'::text)
            ELSE ''::text
        END AS previous_source,
        CASE
            WHEN r.app_is_latest THEN COALESCE(NULLIF(r.app_smoking_frequency, ''::text),
            CASE
                WHEN r.app_smoker THEN 'สูบ'::text
                ELSE 'ไม่สูบ'::text
            END)
            ELSE ''::text
        END AS previous_smoking,
        CASE
            WHEN r.app_is_latest THEN COALESCE(NULLIF(r.app_alcohol_frequency, ''::text),
            CASE
                WHEN r.app_alcohol_risk THEN 'ดื่ม'::text
                ELSE 'ไม่ดื่ม'::text
            END)
            ELSE ''::text
        END AS previous_alcohol,
        CASE
            WHEN r.app_is_latest THEN COALESCE(NULLIF(r.app_exercise_frequency, ''::text),
            CASE
                WHEN r.app_exercise_sufficient THEN 'เพียงพอ'::text
                ELSE 'ไม่เพียงพอ'::text
            END)
            ELSE ''::text
        END AS previous_exercise
   FROM ranked r
     CROSS JOIN rule fy;

create or replace view public.health_screening_target_worklist_v2026 with(security_invoker=true) as
 SELECT p.source_pcucode,
    p.source_pid,
    p.hcode,
    h.house_no,
    h.moo,
    h.community,
    h.volunteer_pid,
    p.display_name,
    p.gender,
    p.birth_date,
    pl.age_years,
        CASE
            WHEN pl.age_years <= 5 THEN 'เด็กปฐมวัย'::text
            WHEN pl.age_years <= 14 THEN 'เด็กวัยเรียน'::text
            WHEN pl.age_years <= 24 THEN 'วัยรุ่นและเยาวชน'::text
            WHEN pl.age_years <= 59 THEN 'วัยทำงาน'::text
            ELSE 'ผู้สูงอายุ'::text
        END AS life_stage,
    p.has_ht,
    p.has_dm,
    p.has_ht OR p.has_dm AS known_ncd,
    p.birth_date <= (rule.age_date - '35 years'::interval)::date AND NOT (private.known_before_fy_v303(p.has_dm, p.dm_before_fy, p.known_flags_fy, rule.fy_start) AND private.known_before_fy_v303(p.has_ht, p.ht_before_fy, p.known_flags_fy, rule.fy_start)) AS ncd_target,
    p.previous_screened_on AS latest_screened_on,
        CASE
            WHEN p.previous_screened_on IS NOT NULL THEN 'มีประวัติคัดกรองเดิม'::text
            ELSE NULL::text
        END AS latest_ncd_status,
    NULL::text AS latest_severity,
    false AS screened_current_fy,
    p.previous_screened_on,
    p.previous_weight_kg,
    p.previous_height_cm,
    p.previous_waist_cm,
    p.previous_sbp,
    p.previous_dbp,
    p.previous_glucose_mg_dl,
    p.previous_bmi,
    p.previous_source,
    ''::text AS previous_smoking,
    ''::text AS previous_alcohol,
    ''::text AS previous_exercise,
    p.has_cvd,
    p.cvd_population_eligible,
    pl.plan_date AS screening_plan_date,
    pl.age_months AS screening_age_months,
    pl.route AS screening_route,
    pl.route_label AS screening_route_label,
    pl.dspm_target_months AS screening_dspm_target_months,
    true AS field_target_enabled,
    pl.updated_at AS screening_plan_updated_at
   FROM health_screening_plan_v2023 pl
     JOIN health_persons p ON p.source_pcucode = pl.source_pcucode AND p.source_pid = pl.source_pid
     JOIN houses h ON h.source_pcucode = p.house_pcucode AND h.hcode = p.hcode
     LEFT JOIN health_person_residence_status rs ON rs.source_pcucode = p.source_pcucode AND rs.source_pid = p.source_pid
     CROSS JOIN ( SELECT private.field_period_start_v200() AS fy_start,
            private.screening_age_date_v303(private.field_period_start_v200()) AS age_date) rule
  WHERE p.active = true AND p.service_population_eligible = true AND (pl.target_enabled = true OR pl.route = 'youth_15_34'::text AND p.birth_date <= (rule.age_date - '35 years'::interval)::date);

create or replace view public.field_work_items_v200 with(security_invoker=true) as
 WITH cfg AS (
         SELECT private.field_period_start_v200() AS period_start,
            private.screening_age_date_v303(private.field_period_start_v200()) AS age_date,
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
            p.ncd_base_eligible,
            p.birth_date <= (cfg.age_date - '35 years'::interval)::date AND NOT private.known_before_fy_v303(p.has_dm, p.dm_before_fy, p.known_flags_fy, cfg.period_start) AS dm_target,
            p.birth_date <= (cfg.age_date - '35 years'::interval)::date AND NOT private.known_before_fy_v303(p.has_ht, p.ht_before_fy, p.known_flags_fy, cfg.period_start) AS ht_target,
            p.birth_date <= (cfg.age_date - '60 years'::interval)::date AS elderly9_target
           FROM health_persons p
             JOIN houses h ON h.source_pcucode = p.house_pcucode AND h.hcode = p.hcode
             CROSS JOIN cfg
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
            date_trunc('quarter'::text, (now() AT TIME ZONE 'Asia/Bangkok'::text))::date AS period_start,
            cfg.period_mode,
            NULL::boolean AS dm_target,
            NULL::boolean AS ht_target
           FROM base b
             CROSS JOIN cfg
             LEFT JOIN LATERAL ( SELECT x.id,
                    x.screened_at
                   FROM health_growth_screenings x
                  WHERE x.source_pcucode = b.source_pcucode AND x.source_pid = b.source_pid AND (x.screened_at AT TIME ZONE 'Asia/Bangkok'::text)::date >= date_trunc('quarter'::text, (now() AT TIME ZONE 'Asia/Bangkok'::text))::date AND (x.screened_at AT TIME ZONE 'Asia/Bangkok'::text)::date <= (now() AT TIME ZONE 'Asia/Bangkok'::text)::date AND x.weight_kg >= 0.1 AND x.weight_kg <= 300::numeric AND x.height_cm >= 30::numeric AND x.height_cm <= 250::numeric
                  ORDER BY x.screened_at DESC, x.created_at DESC, x.id DESC
                 LIMIT 1) g ON true
          WHERE b.birth_date > ((now() AT TIME ZONE 'Asia/Bangkok'::text)::date - '6 years'::interval)::date AND b.birth_date <= (now() AT TIME ZONE 'Asia/Bangkok'::text)::date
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
                    WHEN d.id IS NULL AND milestone.due > (now() AT TIME ZONE 'Asia/Bangkok'::text)::date THEN 'normal'::text
                    WHEN d.id IS NULL AND (milestone.due + 30) < (now() AT TIME ZONE 'Asia/Bangkok'::text)::date THEN 'orange'::text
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
            date_trunc('quarter'::text, (now() AT TIME ZONE 'Asia/Bangkok'::text))::date AS date_trunc,
            cfg.period_mode,
            NULL::boolean AS bool,
            NULL::boolean AS bool
           FROM base b
             CROSS JOIN cfg
             CROSS JOIN LATERAL ( SELECT (b.birth_date + make_interval(months => a.a))::date AS due
                   FROM unnest(ARRAY[9, 18, 30, 42, 60]) a(a)) milestone
             LEFT JOIN LATERAL ( SELECT x.id,
                    x.screened_at,
                    x.overall_status,
                    ( SELECT count(*)::integer AS count
                           FROM jsonb_each_text(COALESCE(x.domains, '{}'::jsonb)) e(key, value)
                          WHERE (e.key = ANY (ARRAY['gross_motor'::text, 'fine_motor_intelligence'::text, 'receptive_language'::text, 'expressive_language'::text, 'personal_social'::text])) AND (e.value = ANY (ARRAY['normal'::text, 'observation'::text]))) AS assessed_domains
                   FROM child_development_screenings x
                  WHERE x.source_pcucode = b.source_pcucode AND x.source_pid = b.source_pid AND (x.screened_at AT TIME ZONE 'Asia/Bangkok'::text)::date >= milestone.due AND (x.screened_at AT TIME ZONE 'Asia/Bangkok'::text)::date <= LEAST(milestone.due + 30, (now() AT TIME ZONE 'Asia/Bangkok'::text)::date)
                  ORDER BY x.screened_at DESC, x.created_at DESC, x.id DESC
                 LIMIT 1) d ON true
          WHERE milestone.due >= date_trunc('quarter'::text, (now() AT TIME ZONE 'Asia/Bangkok'::text))::date AND milestone.due < (date_trunc('quarter'::text, (now() AT TIME ZONE 'Asia/Bangkok'::text))::date + '3 mons'::interval)::date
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
            cfg.period_mode,
            b.dm_target,
            b.ht_target
           FROM base b
             CROSS JOIN cfg
             LEFT JOIN LATERAL ( SELECT x.id,
                    x.recorded_at,
                    x.severity
                   FROM health_ncd_screenings x
                  WHERE x.source_pcucode = b.source_pcucode AND x.source_pid = b.source_pid AND x.screened_on >= cfg.period_start AND (cfg.period_mode = 'test'::text OR COALESCE(x.record_mode, 'production'::text) = 'production'::text)
                  ORDER BY x.screened_on DESC, x.recorded_at DESC
                 LIMIT 1) n ON true
          WHERE b.dm_target OR b.ht_target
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
            cfg.period_mode,
            NULL::boolean AS bool,
            NULL::boolean AS bool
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
          WHERE b.elderly9_target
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
    period_mode,
    dm_target,
    ht_target
   FROM work;

-- The functions below are changed in place, so everything else in the live text is kept. A text that is not
-- there as many times as expected stops the whole file and nothing is changed.
create function private.patch_v303(p_fn text,p_pairs text[],p_times integer[]) returns void
language plpgsql set search_path='' as $$
declare d text:=replace(pg_get_functiondef(p_fn::regprocedure),E'\r',''); n integer;
begin
  for i in 1..array_length(p_times,1) loop
    n:=(length(d)-length(replace(d,p_pairs[i*2-1],'')))/length(p_pairs[i*2-1]);
    if n<>p_times[i] then raise exception 'PATCH_TEXT_CHANGED % #% found % times',p_fn,i,n; end if;
    d:=replace(d,p_pairs[i*2-1],p_pairs[i*2]);
  end loop;
  execute d;
end $$;
do $do$
begin
  perform private.patch_v303('private.rebuild_screening_target_cache_for_reports_v2030()',array[$p$  v_fy_start date;
begin$p$,$p$  v_fy_start date;
  v_age_date date;
begin$p$,
    $p$  drop table if exists pg_temp.screening_target_wanted_v288;$p$,$p$  v_age_date:=private.screening_age_date_v303(v_fy_start);

  drop table if exists pg_temp.screening_target_wanted_v288;$p$,
    $p$    (w.birth_date is not null and extract(year from age(v_fy_start,w.birth_date))::int>=35
      and not coalesce(w.has_dm,false) and not coalesce(w.has_ht,false)) as ncd_target,
    (coalesce(w.age_years,0)>=35 and not coalesce(w.has_dm,false)) as dm_target,
    (coalesce(w.age_years,0)>=35 and not coalesce(w.has_ht,false)) as ht_target
  from public.health_screening_target_worklist_v2026 w;$p$,$p$    (r.old35 and not (r.known_dm and r.known_ht)) as ncd_target,
    (r.old35 and not r.known_dm) as dm_target,
    (r.old35 and not r.known_ht) as ht_target,
    coalesce(w.birth_date<=(v_age_date-interval '60 years')::date,false) as elderly9_target
  from public.health_screening_target_worklist_v2026 w
  join public.health_persons p on p.source_pcucode=w.source_pcucode and p.source_pid=w.source_pid
  cross join lateral (select coalesce(w.birth_date<=(v_age_date-interval '35 years')::date,false) as old35,
    private.known_before_fy_v303(p.has_dm,p.dm_before_fy,p.known_flags_fy,v_fy_start) as known_dm,
    private.known_before_fy_v303(p.has_ht,p.ht_before_fy,p.known_flags_fy,v_fy_start) as known_ht) r;$p$,
    $p$    ht_target=s.ht_target
  from$p$,$p$    ht_target=s.ht_target, elderly9_target=s.elderly9_target
  from$p$,
    $p$c.dm_target, c.ht_target)
$p$,$p$c.dm_target, c.ht_target, c.elderly9_target)
$p$,
    $p$s.dm_target, s.ht_target);$p$,$p$s.dm_target, s.ht_target, s.elderly9_target);$p$,
    $p$screening_plan_updated_at, dm_target, ht_target,
     dm_screened$p$,$p$screening_plan_updated_at, dm_target, ht_target, elderly9_target,
     dm_screened$p$,
    $p$s.dm_target, s.ht_target,
    false, false,$p$,$p$s.dm_target, s.ht_target, s.elderly9_target,
    false, false,$p$],array[1,1,1,1,1,1,1,1]);
  perform private.patch_v303('public.screening_plan_for_person_v2023(text,bigint,date)',array[$p$  v_fy_start date;
$p$,$p$  v_fy_start date;
  v_age_date date;
  v_old35 boolean;
  v_known_dm boolean;
  v_known_ht boolean;
  v_elderly9_target boolean;
$p$,
    $p$  v_dm_target:=v_years>=35 and not coalesce(p.has_dm,false);
  v_ht_target:=v_years>=35 and not coalesce(p.has_ht,false);
  v_ncd_required:=v_route in ('ncd_35_59','elderly_60_plus') and (v_dm_target or v_ht_target);
$p$,$p$$p$,
    $p$      else make_date(extract(year from v_day)::int-1,10,1) end);
$p$,$p$      else make_date(extract(year from v_day)::int-1,10,1) end);
  v_age_date:=private.screening_age_date_v303(v_fy_start);
  v_old35:=p.birth_date<=(v_age_date-interval '35 years')::date;
  v_known_dm:=private.known_before_fy_v303(p.has_dm,p.dm_before_fy,p.known_flags_fy,v_fy_start);
  v_known_ht:=private.known_before_fy_v303(p.has_ht,p.ht_before_fy,p.known_flags_fy,v_fy_start);
  v_dm_target:=v_old35 and not v_known_dm;
  v_ht_target:=v_old35 and not v_known_ht;
  v_elderly9_target:=p.birth_date<=(v_age_date-interval '60 years')::date;
  v_ncd_required:=v_route in ('ncd_35_59','elderly_60_plus') and (v_dm_target or v_ht_target);
$p$,
    $p$    'ncd_required',v_ncd_required,
$p$,$p$    'ncd_required',v_ncd_required,
    'target_age_date',v_age_date,'elderly9_target',v_elderly9_target,
    'ncd_next_year',(v_years>=35 and not v_old35 and not (v_known_dm and v_known_ht)),
    'elderly9_next_year',(v_years>=60 and not v_elderly9_target),
    'ncd_waiting_on',case when v_years<35 and (v_dm_target or v_ht_target) then (p.birth_date+interval '35 years')::date end,
    'elderly9_waiting_on',case when v_years<60 and v_elderly9_target then (p.birth_date+interval '60 years')::date end,
$p$],array[1,1,1,1]);
  perform private.patch_v303('public.health_worklist_assignment_json_v2054(text,text,text,text,text,text,bigint,integer,integer)',array[$p$            or not coalesce(c.elderly9_completed_current_fy,false)
$p$,$p$            or (coalesce(c.elderly9_target,true) and not coalesce(c.elderly9_completed_current_fy,false))
$p$,
    $p$          and not coalesce(c.elderly9_completed_current_fy, false)
$p$,$p$          and coalesce(c.elderly9_target, true)
          and not coalesce(c.elderly9_completed_current_fy, false)
$p$,
    $p$          or (coalesce(c.screening_route,'') not in ('ncd_35_59','elderly_60_plus')
$p$,$p$          or (coalesce(c.screening_route,'') not in ('ncd_35_59','elderly_60_plus')
              and not coalesce(c.ncd_target,false)
$p$],array[2,2,2]);
  perform private.patch_v303('public.health_worklist_assignment_json_v2033(text,text,text,text,text,text,bigint,integer,integer)',array[$p$            or not coalesce(c.elderly9_completed_current_fy,false)
$p$,$p$            or (coalesce(c.elderly9_target,true) and not coalesce(c.elderly9_completed_current_fy,false))
$p$,
    $p$          and not coalesce(c.elderly9_completed_current_fy, false)
$p$,$p$          and coalesce(c.elderly9_target, true)
          and not coalesce(c.elderly9_completed_current_fy, false)
$p$,
    $p$          or (coalesce(c.screening_route,'') not in ('ncd_35_59','elderly_60_plus')
$p$,$p$          or (coalesce(c.screening_route,'') not in ('ncd_35_59','elderly_60_plus')
              and not coalesce(c.ncd_target,false)
$p$,
    $p$      c.elderly9_status_current_fy,c.elderly9_completed_current_fy,
$p$,$p$      c.dm_target,c.ht_target,c.elderly9_target,c.elderly9_status_current_fy,c.elderly9_completed_current_fy,
$p$,
    $p$(v_filter='due' and coalesce(w.age_years,0)>=35 and (not coalesce(w.has_dm,false) or not coalesce(w.has_ht,false)) and not coalesce(w.screened_current_fy,false))$p$,$p$(v_filter='due' and coalesce(c.ncd_target,false) and not coalesce(c.screened_current_fy,false))$p$,
    $p$(v_filter='targets' and coalesce(w.age_years,0)>=35 and (not coalesce(w.has_dm,false) or not coalesce(w.has_ht,false)))$p$,$p$(v_filter='targets' and coalesce(c.ncd_target,false))$p$],array[1,1,1,1,1,1]);
  perform private.patch_v303('private.capture_daily_screening_kpis_v1()',array[$p$count(*) filter(where age_years>=60)::int$p$,$p$count(*) filter(where elderly9_target is true)::int$p$,
    $p$count(*) filter(where elderly9_completed_current_fy is true)::int$p$,$p$count(*) filter(where elderly9_target is true and elderly9_completed_current_fy is true)::int$p$,
    $p$count(*) filter(where elderly9_status_current_fy='in_progress')::int$p$,$p$count(*) filter(where elderly9_target is true and elderly9_status_current_fy='in_progress')::int$p$],array[1,1,1]);
  perform private.patch_v303('public.health_parity_snapshot_v2120()',array[$p$'dm_target_expected',(select count(*) from public.health_persons p where p.active=true and p.service_population_eligible=true and p.birth_date is not null and extract(year from age(v_reference,p.birth_date))::int>=35 and not coalesce(p.has_dm,false))$p$,$p$'dm_target_expected',(select count(*) from public.health_persons p where p.active=true and p.service_population_eligible=true and p.birth_date<=(private.screening_age_date_v303(private.field_period_start_v200())-interval '35 years')::date and not private.known_before_fy_v303(p.has_dm,p.dm_before_fy,p.known_flags_fy,private.field_period_start_v200()))$p$,
    $p$'ht_target_expected',(select count(*) from public.health_persons p where p.active=true and p.service_population_eligible=true and p.birth_date is not null and extract(year from age(v_reference,p.birth_date))::int>=35 and not coalesce(p.has_ht,false))$p$,$p$'ht_target_expected',(select count(*) from public.health_persons p where p.active=true and p.service_population_eligible=true and p.birth_date<=(private.screening_age_date_v303(private.field_period_start_v200())-interval '35 years')::date and not private.known_before_fy_v303(p.has_ht,p.ht_before_fy,p.known_flags_fy,private.field_period_start_v200()))$p$],array[1,1]);
  perform private.patch_v303('private.queue_report_snapshot_if_changed_v2074()',array[$p$n.has_ht,n.has_dm,$p$,$p$n.has_ht,n.has_dm,n.dm_before_fy,n.ht_before_fy,n.known_flags_fy,$p$,
    $p$o.has_ht,o.has_dm,$p$,$p$o.has_ht,o.has_dm,o.dm_before_fy,o.ht_before_fy,o.known_flags_fy,$p$],array[1,1]);
  perform private.patch_v303('private.prb_results_v294(text,bigint)',array[$p$select distinct w.source_pcucode pcu,w.source_pid pid,w.task_type job from$p$,$p$select distinct w.source_pcucode pcu,w.source_pid pid,w.task_type job,w.dm_target,w.ht_target from$p$,
    $p$ncd as materialized (select t.pcu,t.pid,n.* from$p$,$p$ncd as materialized (select t.pcu,t.pid,t.dm_target,t.ht_target,n.* from$p$,
    $p$when bp like 'ความดันต่ำ%' then 'low' else 'unread' end,pcu,pid,d,bp from ncd
$p$,$p$when bp like 'ความดันต่ำ%' then 'low' else 'unread' end,pcu,pid,d,bp from ncd where ht_target
$p$,
    $p$when glu like 'น้ำตาลต่ำ%' then 'low' else 'unread' end,pcu,pid,d,glu from ncd
$p$,$p$when glu like 'น้ำตาลต่ำ%' then 'low' else 'unread' end,pcu,pid,d,glu from ncd where dm_target
$p$,
    $p$  union all select 'ncd','bp',case
$p$,$p$  union all select 'ncd','target_dm',case when o.pid is null then 'waiting' else 'screened' end,t.pcu,t.pid,o.d,null from target t left join ncd o on o.pcu=t.pcu and o.pid=t.pid where t.job='ncd' and t.dm_target
  union all select 'ncd','target_ht',case when o.pid is null then 'waiting' else 'screened' end,t.pcu,t.pid,o.d,null from target t left join ncd o on o.pcu=t.pcu and o.pid=t.pid where t.job='ncd' and t.ht_target
  union all select 'ncd','bp',case
$p$,
    $p$case when p.has_dm and p.has_ht then 'both' when p.has_dm then 'dm' else 'ht' end$p$,$p$case when k0.dm and k0.ht then 'both' when k0.dm then 'dm' else 'ht' end$p$,
    $p$h.hcode=p.hcode cross join clock
    where p.active and p.service_population_eligible and (p.has_dm or p.has_ht) and p.birth_date is not null and extract(year from age(clock.d0::timestamp,p.birth_date::timestamp))>=35$p$,$p$h.hcode=p.hcode cross join lateral (select private.known_before_fy_v303(p.has_dm,p.dm_before_fy,p.known_flags_fy,private.field_period_start_v200()) dm,private.known_before_fy_v303(p.has_ht,p.ht_before_fy,p.known_flags_fy,private.field_period_start_v200()) ht) k0
    where p.active and p.service_population_eligible and (k0.dm or k0.ht) and p.birth_date<=(private.screening_age_date_v303(private.field_period_start_v200())-interval '35 years')::date$p$],array[1,1,1,1,1,1,1]);
  perform private.patch_v303('public.admin_screening_result_groups_v281(date,date)',array[$p$select w.source_pcucode pcu,w.source_pid pid,w.task_type job,
$p$,$p$select w.source_pcucode pcu,w.source_pid pid,w.task_type job,w.dm_target,w.ht_target,
$p$,
    $p$select t.k,n.bp_status bp,n.glucose_status glu
$p$,$p$select t.k,t.dm_target,t.ht_target,n.bp_status bp,n.glucose_status glu
$p$,
    $p$when bp like 'ความดันต่ำ%' then 'low' else 'unread' end from ncd
$p$,$p$when bp like 'ความดันต่ำ%' then 'low' else 'unread' end from ncd where ht_target
$p$,
    $p$when glu like 'น้ำตาลต่ำ%' then 'low' else 'unread' end from ncd
$p$,$p$when glu like 'น้ำตาลต่ำ%' then 'low' else 'unread' end from ncd where dm_target
$p$,
    $p$case when p.has_dm and p.has_ht then 'both' when p.has_dm then 'dm' else 'ht' end$p$,$p$case when k0.dm and k0.ht then 'both' when k0.dm then 'dm' else 'ht' end$p$,
    $p$h.hcode=p.hcode
   where p.active and p.service_population_eligible and (p.has_dm or p.has_ht)
     and p.birth_date is not null
     and extract(year from age(private.field_period_start_v200()::timestamp,p.birth_date::timestamp))>=35$p$,$p$h.hcode=p.hcode
     cross join lateral (select private.known_before_fy_v303(p.has_dm,p.dm_before_fy,p.known_flags_fy,private.field_period_start_v200()) dm,private.known_before_fy_v303(p.has_ht,p.ht_before_fy,p.known_flags_fy,private.field_period_start_v200()) ht) k0
   where p.active and p.service_population_eligible and (k0.dm or k0.ht)
     and p.birth_date<=(private.screening_age_date_v303(private.field_period_start_v200())-interval '35 years')::date$p$],array[1,1,1,1,1,1]);
  perform private.patch_v303('public.field_work_dashboard_v200(text)',array[$p$select task_type,max(task_label) task_label,count(*)::bigint target,$p$,$p$select task_type,max(task_label) task_label,count(*)::bigint target,
        count(*) filter(where dm_target)::bigint dm_n,count(*) filter(where dm_target and status='complete')::bigint dm_done,
        count(*) filter(where ht_target)::bigint ht_n,count(*) filter(where ht_target and status='complete')::bigint ht_done,$p$,
    $p$'task_type',task_type,'task_label',task_label,'target',target,$p$,$p$'dm_target',case when task_type='ncd' then dm_n end,'dm_complete',case when task_type='ncd' then dm_done end,'ht_target',case when task_type='ncd' then ht_n end,'ht_complete',case when task_type='ncd' then ht_done end,
        'task_type',task_type,'task_label',task_label,'target',target,$p$],array[1,1]);
  perform private.patch_v303('private.refresh_report_snapshots_v2031(text)',array[$p$select scope_type,scope_key,task_type,max(task_label) task_label,count(*)::bigint target,$p$,$p$select scope_type,scope_key,task_type,max(task_label) task_label,count(*)::bigint target,
        count(*) filter(where dm_target)::bigint dm_n,count(*) filter(where dm_target and status='complete')::bigint dm_done,
        count(*) filter(where ht_target)::bigint ht_n,count(*) filter(where ht_target and status='complete')::bigint ht_done,$p$,
    $p$'task_type',task_type,'task_label',task_label,'target',target,$p$,$p$'dm_target',case when task_type='ncd' then dm_n end,'dm_complete',case when task_type='ncd' then dm_done end,'ht_target',case when task_type='ncd' then ht_n end,'ht_complete',case when task_type='ncd' then ht_done end,
        'task_type',task_type,'task_label',task_label,'target',target,$p$],array[1,1]);
  perform private.patch_v303('public.field_work_list_v2033(text,text,text,bigint,text,text,bigint,integer,integer)',array[$p$      else w.task_label end,w.status,$p$,$p$      else w.task_label||private.waiting_age_text_v303(w.task_type,w.birth_date) end,w.status,$p$],array[1]);
  perform private.patch_v303('public.field_work_list_v243(text,text,text,bigint,text,text,bigint,integer,integer)',array[$p$    w.task_type,w.field_label,w.field_status,$p$,$p$    w.task_type,w.field_label||private.waiting_age_text_v303(w.task_type,w.birth_date),w.field_status,$p$],array[1]);
  perform private.patch_v303('private.prb_items_v294(text,bigint)',array[$p$h.id house_id,h.house_no,h.community,h.volunteer_pid
    from public.field_work_items_v200 w join h$p$,$p$h.id house_id,h.house_no,h.community,h.volunteer_pid,w.birth_date
    from public.field_work_items_v200 w join h$p$,
    $p$else 'ยังไม่มีผลในรอบนี้' end,
$p$,$p$else 'ยังไม่มีผลในรอบนี้' end||private.waiting_age_text_v303(x.task_type,x.birth_date),
$p$,
    $p$c.status,w.house_id,w.house_no,w.community,w.volunteer_pid
      from private.child_field_items_v241$p$,$p$c.status,w.house_id,w.house_no,w.community,w.volunteer_pid,w.birth_date
      from private.child_field_items_v241$p$],array[1,1,1]);
  perform private.patch_v303('public.admin_today_v227()',array[$p$c.ncd_target and coalesce(n.record_mode,'production')='production' and n.severity in ('risk','alert','urgent')$p$,$p$c.ncd_target and not coalesce(c.known_ncd,false) and coalesce(n.record_mode,'production')='production' and n.severity in ('risk','alert','urgent')$p$],array[1]);
  perform private.patch_v303('public.admin_followup_report_v227(text,date,date,text,text,text,integer,boolean)',array[$p$c.ncd_target and coalesce(n.record_mode,'production')='production' and n.severity in ('risk','alert','urgent')$p$,$p$c.ncd_target and not coalesce(c.known_ncd,false) and coalesce(n.record_mode,'production')='production' and n.severity in ('risk','alert','urgent')$p$],array[1]);
  perform private.patch_v303('public.telegram_summary_metrics_20261016(timestamptz)',array[$p$
 AND n.severity IN('risk','alert','urgent'))$p$,$p$
 AND NOT coalesce(c.known_ncd,false) AND n.severity IN('risk','alert','urgent'))$p$],array[1]);
  perform private.patch_v303('private.telegram_summary_extra_v288(date,timestamptz,boolean)',array[$p$filter(where n.severity in('risk','alert','urgent')) first_abnormal$p$,$p$filter(where not c.known_ncd and n.severity in('risk','alert','urgent')) first_abnormal$p$],array[1]);
end $do$;
drop function private.patch_v303(text,text[],integer[]);

commit;
