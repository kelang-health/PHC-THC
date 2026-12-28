-- Undo of 20261228150000_hdc_target_rule_v306.sql: puts back the views and functions as they were on production
-- on 28 December 2026 (read from the live database, definitions only). Not a migration; run by hand if needed.
-- The new columns stay (they hurt nothing); the last lines, in a comment, remove them too.
-- After it, refresh the reports once: select private.refresh_report_snapshots_v2031('rollback_v306');
begin;
set local lock_timeout='5s';
set local check_function_bodies=off;

create or replace view public.health_person_worklist with(security_invoker=true) as
 WITH fy AS (
         SELECT GREATEST('2026-10-01'::date,
                CASE
                    WHEN EXTRACT(month FROM CURRENT_DATE) >= 10::numeric THEN make_date(EXTRACT(year FROM CURRENT_DATE)::integer, 10, 1)
                    ELSE make_date(EXTRACT(year FROM CURRENT_DATE)::integer - 1, 10, 1)
                END) AS fy_start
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
    r.ncd_base_eligible AND r.birth_date IS NOT NULL AND EXTRACT(year FROM age(fy.fy_start::timestamp with time zone, r.birth_date::timestamp with time zone))::integer >= 35 AND NOT (r.has_ht OR r.has_dm) AS ncd_target,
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
     CROSS JOIN fy;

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
    pl.age_years >= 35 AND NOT (p.has_ht OR p.has_dm) AS ncd_target,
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
    pl.target_enabled AS field_target_enabled,
    pl.updated_at AS screening_plan_updated_at
   FROM health_screening_plan_v2023 pl
     JOIN health_persons p ON p.source_pcucode = pl.source_pcucode AND p.source_pid = pl.source_pid
     JOIN houses h ON h.source_pcucode = p.house_pcucode AND h.hcode = p.hcode
     LEFT JOIN health_person_residence_status rs ON rs.source_pcucode = p.source_pcucode AND rs.source_pid = p.source_pid
  WHERE p.active = true AND p.service_population_eligible = true AND pl.target_enabled = true;

create or replace view public.field_work_items_v200 with(security_invoker=true) as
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
            NULL::boolean AS dm_target,
            NULL::boolean AS ht_target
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
            NULL::boolean AS dm_target,
            NULL::boolean AS ht_target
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
            cfg.period_mode,
            NULL::boolean AS dm_target,
            NULL::boolean AS ht_target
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
    period_mode,
    dm_target,
    ht_target
   FROM work;

CREATE OR REPLACE FUNCTION private.rebuild_screening_target_cache_for_reports_v2030()
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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

CREATE OR REPLACE FUNCTION public.screening_plan_for_person_v2023(p_source_pcucode text, p_source_pid bigint, p_screening_date date DEFAULT CURRENT_DATE)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  p public.health_persons%rowtype;
  pl public.health_screening_plan_v2023%rowtype;
  s public.screening_sessions%rowtype;
  n public.health_ncd_screenings%rowtype;
  v_day date:=coalesce(p_screening_date,current_date);
  v_years integer;v_months integer;v_route text;v_label text;v_target integer;v_source text:='precomputed';
  v_mode text;
  v_fy_start date;
  v_dm_target boolean:=false;
  v_ht_target boolean:=false;
  v_ncd_required boolean:=false;
begin
  if auth.uid() is null or coalesce(private.current_role(),'') not in ('user','staff','admin') then raise exception 'AUTH_REQUIRED'; end if;
  if v_day>current_date+1 then raise exception 'SCREENING_DATE_IN_FUTURE'; end if;

  select * into p from public.health_persons
  where source_pcucode=btrim(p_source_pcucode) and source_pid=p_source_pid and active=true;
  if not found then raise exception 'PERSON_NOT_FOUND'; end if;
  if p.jhcis_typelive not in (1,3) then raise exception 'PERSON_NOT_TYPE13_TARGET'; end if;
  if not private.health_can_access_person(p.source_pcucode,p.source_pid) then raise exception 'PERSON_OUT_OF_SCOPE'; end if;
  if p.birth_date is null or p.birth_date>v_day then raise exception 'BIRTH_DATE_REQUIRED'; end if;

  select * into pl from public.health_screening_plan_v2023
  where source_pcucode=p.source_pcucode and source_pid=p.source_pid and plan_date=v_day;
  if found then
    v_years:=pl.age_years;v_months:=pl.age_months;v_route:=pl.route;v_label:=pl.route_label;v_target:=pl.dspm_target_months;
  else
    v_source:='live_fallback';
    v_years:=extract(year from age(v_day,p.birth_date))::integer;
    v_months:=(v_years*12)+extract(month from age(v_day,p.birth_date))::integer;
    v_route:=private.screening_route_v190(v_months);
    v_target:=case when v_route='child_0_5' then private.closest_dspm_target_v190(v_months) else null end;
    v_label:=case v_route
      when 'child_0_5' then 'น้ำหนัก/ส่วนสูง + พัฒนาการเบื้องต้น'
      when 'school_6_14' then 'น้ำหนัก/ส่วนสูง'
      when 'youth_15_34' then 'คัดกรองเสริมตามช่วงที่ Admin เปิด'
      when 'ncd_35_59' then 'NCD Screening'
      else 'NCD Screening ก่อน แล้วทำผู้สูงอายุ 9 ด้าน'
    end;
  end if;

  v_dm_target:=v_years>=35 and not coalesce(p.has_dm,false);
  v_ht_target:=v_years>=35 and not coalesce(p.has_ht,false);
  v_ncd_required:=v_route in ('ncd_35_59','elderly_60_plus') and (v_dm_target or v_ht_target);
  v_fy_start:=greatest(date '2026-10-01',
    case when extract(month from v_day)>=10
      then make_date(extract(year from v_day)::int,10,1)
      else make_date(extract(year from v_day)::int-1,10,1) end);

  v_mode:=private.screening_record_mode_v208(v_day);
  if v_ncd_required then
    select * into n from public.health_ncd_screenings x
    where x.source_pcucode=p.source_pcucode and x.source_pid=p.source_pid
      and x.screened_on between v_fy_start and v_day and coalesce(x.record_mode,'production')=v_mode
    order by x.recorded_at desc limit 1;
  end if;

  if v_route='elderly_60_plus' then
    select * into s from public.screening_sessions x
    where x.source_pcucode=p.source_pcucode and x.source_pid=p.source_pid
      and x.route='elderly_60_plus'
      and x.screening_date between v_fy_start and v_day
      and x.elderly9_status in ('complete','in_progress')
    order by case when x.elderly9_status='complete' then 0 else 1 end,
             x.screening_date desc,x.updated_at desc
    limit 1;
    if not found then
      select * into s from public.screening_sessions x
      where x.source_pcucode=p.source_pcucode and x.source_pid=p.source_pid
        and x.screening_date=v_day and x.started_by=auth.uid()
      limit 1;
    end if;
  else
    select * into s from public.screening_sessions x
    where x.source_pcucode=p.source_pcucode and x.source_pid=p.source_pid
      and x.screening_date=v_day and x.started_by=auth.uid()
    limit 1;
  end if;

  return jsonb_build_object(
    'session_id',case when s.id is null then null else s.id end,
    'source_pcucode',p.source_pcucode,'source_pid',p.source_pid,'display_name',p.display_name,
    'age_years',v_years,'age_months',v_months,'route',v_route,'route_label',v_label,
    'dspm_target_months',v_target,'plan_date',v_day,'plan_source',v_source,
    'population_definition','jhcis_typelive_1_3',
    'record_mode',v_mode,'go_live_date','2026-10-01',
    'has_dm',coalesce(p.has_dm,false),'has_ht',coalesce(p.has_ht,false),
    'dm_target',v_dm_target,'ht_target',v_ht_target,
    'ncd_required',v_ncd_required,
    'ncd_screening_id',case when n.id is null then s.ncd_screening_id else n.id end,
    'ncd_status',case
      when v_route not in ('ncd_35_59','elderly_60_plus') then 'not_required'
      when not v_ncd_required then 'not_required'
      when n.id is not null or s.ncd_status='complete' then 'complete'
      else 'required'
    end,
    'elderly9_status',case
      when v_route<>'elderly_60_plus' then 'not_required'
      when s.elderly9_status='complete' then 'complete'
      when not v_ncd_required then coalesce(nullif(s.elderly9_status,'not_required'),'in_progress')
      when n.id is null and coalesce(s.ncd_status,'required')<>'complete' then 'blocked_by_ncd'
      else coalesce(nullif(s.elderly9_status,'not_required'),'in_progress')
    end,
    'elderly9_completed_current_fy',(v_route='elderly_60_plus' and s.elderly9_status='complete'),
    'elderly9_completed_domains_current_fy',case
      when v_route='elderly_60_plus' then greatest(coalesce(cardinality(s.completed_domains),0),case when s.elderly9_status='complete' then 9 else 0 end)
      else 0 end,
    'latest_elderly9_screened_on',case
      when v_route='elderly_60_plus' and s.elderly9_status in ('complete','in_progress') then s.screening_date
      else null end,
    'completed_domains',coalesce(s.completed_domains,'{}'::text[])
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.health_worklist_assignment_json_v2054(p_scope text DEFAULT 'self'::text, p_filter text DEFAULT 'field_targets'::text, p_stage text DEFAULT NULL::text, p_search text DEFAULT NULL::text, p_community text DEFAULT NULL::text, p_assignment text DEFAULT 'all'::text, p_owner_pid bigint DEFAULT NULL::bigint, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid:=auth.uid();
  v_role text;
  v_community text;
  v_pid bigint;
  v_owner bigint:=p_owner_pid;
  v_scope text:=lower(btrim(coalesce(p_scope,'self')));
  v_filter text:=lower(btrim(coalesce(p_filter,'field_targets')));
  v_assignment text:=lower(btrim(coalesce(p_assignment,'all')));
  v_stage text:=nullif(btrim(coalesce(p_stage,'')),'');
  v_search text:=left(regexp_replace(btrim(coalesce(p_search,'')),'[%_(),]','','g'),60);
  v_filter_community text:=nullif(btrim(coalesce(p_community,'')),'');
  v_limit integer:=least(greatest(coalesce(p_limit,50),1),100);
  v_offset integer:=greatest(coalesce(p_offset,0),0);
  v_result jsonb;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;

  select role,community,volunteer_pid
    into v_role,v_community,v_pid
  from public.profiles
  where user_id=v_uid and active=true
  limit 1;
  if not found then raise exception 'PROFILE_NOT_ACTIVE'; end if;

  if v_role='admin' then
    v_scope:='all'; v_owner:=null;
  elsif v_role='user' then
    v_scope:='self'; v_owner:=v_pid;
  elsif v_role='staff' then
    if v_scope='volunteer' then
      if v_owner is null or not exists(
        select 1
        from public.profiles p
        join public.volunteers v on v.source_pid=p.volunteer_pid and v.active=true
        where p.active=true and p.role='user' and p.volunteer_pid=v_owner
          and private.community_key(p.community)=private.community_key(v_community)
      ) then raise exception 'VOLUNTEER_SCOPE_NOT_ALLOWED'; end if;
    elsif v_scope not in ('self','community') then
      v_scope:='self'; v_owner:=v_pid;
    else
      v_owner:=case when v_scope='self' then v_pid else null end;
    end if;
  else
    raise exception 'ROLE_NOT_ALLOWED';
  end if;

  if v_filter not in ('field_targets','elderly_due') then
    return public.health_worklist_assignment_json_v2033(
      v_scope,v_filter,v_stage,v_search,v_filter_community,v_assignment,
      v_owner,v_limit,v_offset
    );
  end if;

  if v_assignment not in ('all','assigned','fallback','unresolved') then v_assignment:='all'; end if;
  if v_scope<>'community' and v_role<>'admin' then v_assignment:='all'; end if;

  -- Common mobile path: current user or one selected volunteer.
  -- No runtime joins are needed; the active authenticated profile already proves
  -- the operator is allowed to see this owner scope.
  if v_scope in ('self','volunteer') and v_owner is not null then
    with page as materialized (
      select c.*
      from public.health_screening_target_cache_v2030 c
      where c.volunteer_pid=v_owner
        and (
          (coalesce(c.screening_route,'')='ncd_35_59' and (
            (coalesce(c.dm_target,false) and not coalesce(c.dm_screened_current_fy,false))
            or (coalesce(c.ht_target,false) and not coalesce(c.ht_screened_current_fy,false))
          ))
          or (coalesce(c.screening_route,'')='elderly_60_plus' and (
            (coalesce(c.dm_target,false) and not coalesce(c.dm_screened_current_fy,false))
            or (coalesce(c.ht_target,false) and not coalesce(c.ht_screened_current_fy,false))
            or not coalesce(c.elderly9_completed_current_fy,false)
          ))
          or (coalesce(c.screening_route,'') not in ('ncd_35_59','elderly_60_plus')
              and coalesce(c.screened_current_fy,false)=false
              and (c.latest_screened_on is null or c.latest_screened_on::date<>current_date))
        )
        and (v_filter_community is null or private.community_key(c.community)=private.community_key(v_filter_community))
        and (v_stage is null or c.life_stage=v_stage)
        and (v_filter <> 'elderly_due' or (
          c.screening_route = 'elderly_60_plus'
          and not coalesce(c.elderly9_completed_current_fy, false)
          and coalesce(c.elderly9_status_current_fy, '') <> 'complete'
        ))
        
        and (v_search='' or c.display_name ilike('%'||v_search||'%'))
      order by c.community,c.hcode,c.display_name,c.source_pid
      limit v_limit+1 offset v_offset
    ), visible as (
      select p.*,'assigned'::text assignment_status,'assigned'::text assignment_reason,
             'มีผู้รับผิดชอบ'::text assignment_label
      from page p
      order by community,hcode,display_name,source_pid
      limit v_limit
    )
    select jsonb_build_object(
      'version','2.0.151','source','health_screening_target_cache_v2030',
      'rows',coalesce((select jsonb_agg(to_jsonb(v) order by community,hcode,display_name,source_pid) from visible v),'[]'::jsonb),
      'offset',v_offset,'limit',v_limit,'has_more',(select count(*)>v_limit from page)
    ) into v_result;
    return case when v_filter='elderly_due'
      then v_result||jsonb_build_object('filter',v_filter) else v_result end;
  end if;

  -- Staff community/admin default path: page the denormalized cache first,
  -- then classify assignment only for the <= 51 visible candidates.
  if v_assignment='all' then
    with candidates as materialized (
      select c.*
      from public.health_screening_target_cache_v2030 c
      where
        (v_role='admin'
          or (v_role='staff' and v_scope='community'
              and private.community_key(c.community)=private.community_key(v_community)))
        and (v_filter_community is null or private.community_key(c.community)=private.community_key(v_filter_community))
        and (v_stage is null or c.life_stage=v_stage)
        and (v_filter <> 'elderly_due' or (
          c.screening_route = 'elderly_60_plus'
          and not coalesce(c.elderly9_completed_current_fy, false)
          and coalesce(c.elderly9_status_current_fy, '') <> 'complete'
        ))
        
        and (v_search='' or c.display_name ilike('%'||v_search||'%'))
        and (
          (coalesce(c.screening_route,'')='ncd_35_59' and (
            (coalesce(c.dm_target,false) and not coalesce(c.dm_screened_current_fy,false))
            or (coalesce(c.ht_target,false) and not coalesce(c.ht_screened_current_fy,false))
          ))
          or (coalesce(c.screening_route,'')='elderly_60_plus' and (
            (coalesce(c.dm_target,false) and not coalesce(c.dm_screened_current_fy,false))
            or (coalesce(c.ht_target,false) and not coalesce(c.ht_screened_current_fy,false))
            or not coalesce(c.elderly9_completed_current_fy,false)
          ))
          or (coalesce(c.screening_route,'') not in ('ncd_35_59','elderly_60_plus')
              and coalesce(c.screened_current_fy,false)=false
              and (c.latest_screened_on is null or c.latest_screened_on::date<>current_date))
        )
      order by c.community,c.hcode,c.display_name,c.source_pid
      limit v_limit+1 offset v_offset
    ), classified as (
      select c.*,
        case
          when nullif(private.community_key(c.community),'') is null then 'unresolved'
          when c.volunteer_pid is null then 'staff_fallback'
          when not exists(select 1 from public.volunteers v where v.source_pid=c.volunteer_pid and v.active=true) then 'staff_fallback'
          when not exists(select 1 from public.profiles p where p.volunteer_pid=c.volunteer_pid and p.active=true and p.role in ('user','staff')) then 'staff_fallback'
          else 'assigned'
        end::text assignment_status,
        case
          when nullif(private.community_key(c.community),'') is null then 'missing_community'
          when c.volunteer_pid is null then 'no_volunteer'
          when not exists(select 1 from public.volunteers v where v.source_pid=c.volunteer_pid and v.active=true) then 'inactive_volunteer'
          when not exists(select 1 from public.profiles p where p.volunteer_pid=c.volunteer_pid and p.active=true and p.role in ('user','staff')) then 'no_active_user'
          else 'assigned'
        end::text assignment_reason
      from candidates c
    ), visible as (
      select x.*,
        case x.assignment_reason
          when 'missing_community' then 'ไม่ระบุชุมชน · ส่งให้ Admin ตรวจสอบ'
          when 'no_volunteer' then 'ยังไม่มี อสม.รับผิดชอบ · Staff ดูแลชั่วคราว'
          when 'inactive_volunteer' then 'อสม.เดิมไม่ปฏิบัติงานแล้ว · Staff ดูแลชั่วคราว'
          when 'no_active_user' then 'มี อสม.แต่ยังไม่มีบัญชีใช้งาน · Staff ดูแลชั่วคราว'
          else 'มีผู้รับผิดชอบ'
        end::text assignment_label
      from classified x
      order by community,hcode,display_name,source_pid
      limit v_limit
    )
    select jsonb_build_object(
      'version','2.0.151','source','health_screening_target_cache_v2030',
      'rows',coalesce((select jsonb_agg(to_jsonb(v) order by community,hcode,display_name,source_pid) from visible v),'[]'::jsonb),
      'offset',v_offset,'limit',v_limit,'has_more',(select count(*)>v_limit from candidates)
    ) into v_result;
    return case when v_filter='elderly_due'
      then v_result||jsonb_build_object('filter',v_filter) else v_result end;
  end if;

  -- Less common staff/admin assignment filters keep the validated v2033 path.
  return public.health_worklist_assignment_json_v2033(
    v_scope,v_filter,v_stage,v_search,v_filter_community,v_assignment,
    v_owner,v_limit,v_offset
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.health_worklist_assignment_json_v2033(p_scope text DEFAULT 'self'::text, p_filter text DEFAULT 'field_targets'::text, p_stage text DEFAULT NULL::text, p_search text DEFAULT NULL::text, p_community text DEFAULT NULL::text, p_assignment text DEFAULT 'all'::text, p_owner_pid bigint DEFAULT NULL::bigint, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid:=auth.uid();v_role text;v_community text;v_pid bigint;v_owner bigint:=p_owner_pid;
  v_scope text:=lower(btrim(coalesce(p_scope,'self')));v_filter text:=lower(btrim(coalesce(p_filter,'field_targets')));
  v_assignment text:=lower(btrim(coalesce(p_assignment,'all')));v_stage text:=nullif(btrim(coalesce(p_stage,'')),'');
  v_search text:=left(regexp_replace(btrim(coalesce(p_search,'')),'[%_(),]','','g'),60);
  v_filter_community text:=nullif(btrim(coalesce(p_community,'')),'');
  v_limit integer:=least(greatest(coalesce(p_limit,50),1),100);v_offset integer:=greatest(coalesce(p_offset,0),0);v_result jsonb;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  select role,community,volunteer_pid into v_role,v_community,v_pid from public.profiles where user_id=v_uid and active=true limit 1;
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
  if v_filter not in ('field_targets','elderly_due','due','targets','known','all') then v_filter:='field_targets'; end if;
  if v_assignment not in ('all','assigned','fallback','unresolved') then v_assignment:='all'; end if;
  if v_scope<>'community' and v_role<>'admin' then v_assignment:='all'; end if;

  if v_filter in ('field_targets','elderly_due') then
    with active_vhv as materialized(select distinct v.source_pid from public.volunteers v where v.active=true),
    active_ops as materialized(select distinct v.source_pid from public.volunteers v join public.profiles p on p.volunteer_pid=v.source_pid where v.active=true and p.active=true and p.role in ('user','staff')),
    base as(
      select c.*,
        case when nullif(private.community_key(c.community),'') is null then 'unresolved'
          when c.volunteer_pid is null or av.source_pid is null or ao.source_pid is null then 'staff_fallback' else 'assigned' end assignment_status,
        case when nullif(private.community_key(c.community),'') is null then 'missing_community'
          when c.volunteer_pid is null then 'no_volunteer' when av.source_pid is null then 'inactive_volunteer'
          when ao.source_pid is null then 'no_active_user' else 'assigned' end assignment_reason
      from public.health_screening_target_cache_v2030 c
      left join active_vhv av on av.source_pid=c.volunteer_pid left join active_ops ao on ao.source_pid=c.volunteer_pid
      where (v_role='admin' or (v_scope in ('self','volunteer') and v_owner is not null and c.volunteer_pid=v_owner)
        or (v_role='staff' and v_scope='community' and private.community_key(c.community)=private.community_key(v_community)))
        and (v_filter_community is null or private.community_key(c.community)=private.community_key(v_filter_community))
        and (v_stage is null or c.life_stage=v_stage)
        and (v_filter <> 'elderly_due' or (
          c.screening_route = 'elderly_60_plus'
          and not coalesce(c.elderly9_completed_current_fy, false)
          and coalesce(c.elderly9_status_current_fy, '') <> 'complete'
        ))
         and (v_search='' or c.display_name ilike('%'||v_search||'%'))
        and (
          (coalesce(c.screening_route,'')='ncd_35_59' and (
            (coalesce(c.dm_target,false) and not coalesce(c.dm_screened_current_fy,false))
            or (coalesce(c.ht_target,false) and not coalesce(c.ht_screened_current_fy,false))
          ))
          or (coalesce(c.screening_route,'')='elderly_60_plus' and (
            (coalesce(c.dm_target,false) and not coalesce(c.dm_screened_current_fy,false))
            or (coalesce(c.ht_target,false) and not coalesce(c.ht_screened_current_fy,false))
            or not coalesce(c.elderly9_completed_current_fy,false)
          ))
          or (coalesce(c.screening_route,'') not in ('ncd_35_59','elderly_60_plus')
              and coalesce(c.screened_current_fy,false)=false
              and (c.latest_screened_on is null or c.latest_screened_on::date<>current_date))
        )
    ), filtered as(
      select b.*,case when b.assignment_reason='missing_community' then 'ไม่ระบุชุมชน · ส่งให้ Admin ตรวจสอบ'
        when b.assignment_reason='no_volunteer' then 'ยังไม่มี อสม.รับผิดชอบ · Staff ดูแลชั่วคราว'
        when b.assignment_reason='inactive_volunteer' then 'อสม.เดิมไม่ปฏิบัติงานแล้ว · Staff ดูแลชั่วคราว'
        when b.assignment_reason='no_active_user' then 'มี อสม.แต่ยังไม่มีบัญชีใช้งาน · Staff ดูแลชั่วคราว'
        else 'มีผู้รับผิดชอบ' end assignment_label
      from base b where v_assignment='all' or b.assignment_status=v_assignment
    ), page as materialized(
      select * from filtered order by community,hcode,display_name,source_pid limit v_limit+1 offset v_offset
    ), visible as(select * from page order by community,hcode,display_name,source_pid limit v_limit)
    select jsonb_build_object('version','2.0.151','rows',coalesce((select jsonb_agg(to_jsonb(v) order by community,hcode,display_name,source_pid) from visible v),'[]'::jsonb),
      'offset',v_offset,'limit',v_limit,'has_more',(select count(*)>v_limit from page)) into v_result;
    return case when v_filter='elderly_due'
      then v_result||jsonb_build_object('filter',v_filter) else v_result end;
  end if;

  with active_vhv as materialized(select distinct v.source_pid from public.volunteers v where v.active=true),
  active_ops as materialized(select distinct v.source_pid from public.volunteers v join public.profiles p on p.volunteer_pid=v.source_pid where v.active=true and p.active=true and p.role in ('user','staff')),
  base as(
    select w.*,
      c.elderly9_status_current_fy,c.elderly9_completed_current_fy,
      c.elderly9_completed_domains_current_fy,c.latest_elderly9_screened_on,
      case when nullif(private.community_key(w.community),'') is null then 'unresolved'
        when w.volunteer_pid is null or av.source_pid is null or ao.source_pid is null then 'staff_fallback' else 'assigned' end assignment_status,
      case when nullif(private.community_key(w.community),'') is null then 'missing_community'
        when w.volunteer_pid is null then 'no_volunteer' when av.source_pid is null then 'inactive_volunteer'
        when ao.source_pid is null then 'no_active_user' else 'assigned' end assignment_reason
    from public.health_person_worklist_active_v1847 w
    left join public.health_screening_target_cache_v2030 c
      on c.source_pcucode=w.source_pcucode and c.source_pid=w.source_pid
    left join active_vhv av on av.source_pid=w.volunteer_pid left join active_ops ao on ao.source_pid=w.volunteer_pid
    where (v_role='admin' or (v_scope in ('self','volunteer') and v_owner is not null and w.volunteer_pid=v_owner)
      or (v_role='staff' and v_scope='community' and private.community_key(w.community)=private.community_key(v_community)))
      and (v_filter_community is null or private.community_key(w.community)=private.community_key(v_filter_community))
      and (v_stage is null or w.life_stage=v_stage) and (v_search='' or w.display_name ilike('%'||v_search||'%'))
      and (v_filter='all' or (v_filter='due' and coalesce(w.age_years,0)>=35 and (not coalesce(w.has_dm,false) or not coalesce(w.has_ht,false)) and not coalesce(w.screened_current_fy,false))
        or (v_filter='targets' and coalesce(w.age_years,0)>=35 and (not coalesce(w.has_dm,false) or not coalesce(w.has_ht,false))) or (v_filter='known' and coalesce(w.known_ncd,false)))
  ), filtered as(
    select b.*,case when b.assignment_reason='missing_community' then 'ไม่ระบุชุมชน · ส่งให้ Admin ตรวจสอบ'
      when b.assignment_reason='no_volunteer' then 'ยังไม่มี อสม.รับผิดชอบ · Staff ดูแลชั่วคราว'
      when b.assignment_reason='inactive_volunteer' then 'อสม.เดิมไม่ปฏิบัติงานแล้ว · Staff ดูแลชั่วคราว'
      when b.assignment_reason='no_active_user' then 'มี อสม.แต่ยังไม่มีบัญชีใช้งาน · Staff ดูแลชั่วคราว'
      else 'มีผู้รับผิดชอบ' end assignment_label
    from base b where v_assignment='all' or b.assignment_status=v_assignment
  ), page as materialized(
    select * from filtered order by community,hcode,display_name,source_pid limit v_limit+1 offset v_offset
  ), visible as(select * from page order by community,hcode,display_name,source_pid limit v_limit)
  select jsonb_build_object('version','2.0.151','rows',coalesce((select jsonb_agg(to_jsonb(v) order by community,hcode,display_name,source_pid) from visible v),'[]'::jsonb),
    'offset',v_offset,'limit',v_limit,'has_more',(select count(*)>v_limit from page)) into v_result;
  return case when v_filter='elderly_due'
      then v_result||jsonb_build_object('filter',v_filter) else v_result end;
end;
$function$;

CREATE OR REPLACE FUNCTION private.capture_daily_screening_kpis_v1()
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare d date := (now() at time zone 'Asia/Bangkok')::date;
begin
 insert into public.daily_screening_kpi_snapshots_v1(snapshot_date,metric,target_count,completed_count,in_progress_count,cache_count,source_name)
 select d,'ncd35',count(*) filter(where ncd_target is true)::int,
 count(*) filter(where ncd_target is true and screened_current_fy is true)::int,
 null,count(*)::int,'health_screening_target_cache_v2030'
 from public.health_screening_target_cache_v2030
 on conflict(snapshot_date,metric) do nothing;
 insert into public.daily_screening_kpi_snapshots_v1(snapshot_date,metric,target_count,completed_count,in_progress_count,cache_count,source_name)
 select d,'elderly9',
 count(*) filter(where age_years>=60)::int,
 count(*) filter(where elderly9_completed_current_fy is true)::int,
 count(*) filter(where elderly9_status_current_fy='in_progress')::int,
 count(*)::int,'health_screening_target_cache_v2030'
 from public.health_screening_target_cache_v2030
 on conflict(snapshot_date,metric) do nothing;
end $function$;

CREATE OR REPLACE FUNCTION public.health_parity_snapshot_v2120()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_health_hash text;
  v_reference date:=greatest(current_date,date '2026-10-01');
begin
  if auth.role() IS DISTINCT FROM 'service_role'
     and (auth.uid() is null or private.current_role() IS DISTINCT FROM 'admin') then
    raise exception 'ADMIN_OR_SERVICE_REQUIRED';
  end if;

  select md5(coalesce(string_agg(
    concat_ws('|',
      p.source_pcucode,p.source_pid::text,coalesce(p.hcode,''),coalesce(p.jhcis_typelive::text,''),
      coalesce(p.has_dm::text,'false'),coalesce(p.has_ht::text,'false'),coalesce(p.birth_date::text,''),
      coalesce(p.source_updated_at,'')
    ), E'\n' order by p.source_pcucode,p.source_pid
  ),'')) into v_health_hash
  from public.health_persons p
  where p.active=true and p.service_population_eligible=true;

  return jsonb_build_object(
    'version','2.1.60','as_of',now(),'target_reference_date',v_reference,
    'health_state_hash',v_health_hash,
    'health_active_service',(select count(*) from public.health_persons p where p.active=true and p.service_population_eligible=true),
    'age35',(select count(*) from public.health_persons p where p.active=true and p.service_population_eligible=true and p.birth_date is not null and extract(year from age(v_reference,p.birth_date))::int>=35),
    'none_age35',(select count(*) from public.health_persons p where p.active=true and p.service_population_eligible=true and p.birth_date is not null and extract(year from age(v_reference,p.birth_date))::int>=35 and not coalesce(p.has_dm,false) and not coalesce(p.has_ht,false)),
    'dm_only_age35',(select count(*) from public.health_persons p where p.active=true and p.service_population_eligible=true and p.birth_date is not null and extract(year from age(v_reference,p.birth_date))::int>=35 and coalesce(p.has_dm,false) and not coalesce(p.has_ht,false)),
    'ht_only_age35',(select count(*) from public.health_persons p where p.active=true and p.service_population_eligible=true and p.birth_date is not null and extract(year from age(v_reference,p.birth_date))::int>=35 and not coalesce(p.has_dm,false) and coalesce(p.has_ht,false)),
    'both_age35',(select count(*) from public.health_persons p where p.active=true and p.service_population_eligible=true and p.birth_date is not null and extract(year from age(v_reference,p.birth_date))::int>=35 and coalesce(p.has_dm,false) and coalesce(p.has_ht,false)),
    'dm_target_expected',(select count(*) from public.health_persons p where p.active=true and p.service_population_eligible=true and p.birth_date is not null and extract(year from age(v_reference,p.birth_date))::int>=35 and not coalesce(p.has_dm,false)),
    'ht_target_expected',(select count(*) from public.health_persons p where p.active=true and p.service_population_eligible=true and p.birth_date is not null and extract(year from age(v_reference,p.birth_date))::int>=35 and not coalesce(p.has_ht,false)),
    'target_cache_rows',(select count(*) from public.health_screening_target_cache_v2030),
    'target_cache_age35',(select count(*) from public.health_screening_target_cache_v2030 where age_years>=35),
    'target_cache_dm_target',(select count(*) from public.health_screening_target_cache_v2030 where dm_target),
    'target_cache_ht_target',(select count(*) from public.health_screening_target_cache_v2030 where ht_target),
    'verified_houses',(select count(*) from public.houses h where h.source_pcucode='06116' and h.verification_status='verified_jhcis' and h.superseded_by is null)
  );
end;
$function$;

CREATE OR REPLACE FUNCTION private.queue_report_snapshot_if_changed_v2074()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_changed boolean:=false;
BEGIN
  IF TG_OP='INSERT' THEN
    SELECT EXISTS(SELECT 1 FROM report_new_rows) INTO v_changed;
  ELSIF TG_OP='DELETE' THEN
    SELECT EXISTS(SELECT 1 FROM report_old_rows) INTO v_changed;
  ELSIF TG_OP='UPDATE' THEN
    IF TG_TABLE_NAME='houses' THEN
      SELECT EXISTS(
        SELECT 1 FROM report_new_rows n JOIN report_old_rows o USING(id)
        WHERE ROW(n.source_pcucode,n.hcode,n.community,n.latitude,n.longitude,n.volunteer_pid,n.review_required,n.superseded_by,n.verification_status)
          IS DISTINCT FROM ROW(o.source_pcucode,o.hcode,o.community,o.latitude,o.longitude,o.volunteer_pid,o.review_required,o.superseded_by,o.verification_status)
      ) INTO v_changed;
    ELSIF TG_TABLE_NAME='health_persons' THEN
      SELECT EXISTS(
        SELECT 1 FROM report_new_rows n FULL JOIN report_old_rows o
          ON n.source_pcucode=o.source_pcucode AND n.source_pid=o.source_pid
        WHERE n.source_pid IS NULL OR o.source_pid IS NULL
          OR ROW(n.source_pcucode,n.source_pid,n.house_pcucode,n.hcode,n.display_name,n.gender,n.birth_date,n.active,n.has_ht,n.has_dm,n.previous_screened_on,n.previous_weight_kg,n.previous_height_cm,n.previous_waist_cm,n.previous_sbp,n.previous_dbp,n.previous_glucose_mg_dl,n.previous_bmi,n.previous_source,n.ncd_base_eligible,n.jhcis_typelive,n.has_cvd,n.cvd_population_eligible,n.is_student,n.is_disabled,n.care_group_code,n.service_population_eligible,n.adl_group_code,n.adl_assessed_on,n.growth_previous_on,n.growth_previous_weight_kg,n.growth_previous_height_cm,n.growth_previous_source,n.growth_previous_synced_at)
          IS DISTINCT FROM ROW(o.source_pcucode,o.source_pid,o.house_pcucode,o.hcode,o.display_name,o.gender,o.birth_date,o.active,o.has_ht,o.has_dm,o.previous_screened_on,o.previous_weight_kg,o.previous_height_cm,o.previous_waist_cm,o.previous_sbp,o.previous_dbp,o.previous_glucose_mg_dl,o.previous_bmi,o.previous_source,o.ncd_base_eligible,o.jhcis_typelive,o.has_cvd,o.cvd_population_eligible,o.is_student,o.is_disabled,o.care_group_code,o.service_population_eligible,o.adl_group_code,o.adl_assessed_on,o.growth_previous_on,o.growth_previous_weight_kg,o.growth_previous_height_cm,o.growth_previous_source,o.growth_previous_synced_at)
      ) INTO v_changed;
    ELSIF TG_TABLE_NAME='volunteers' THEN
      SELECT EXISTS(
        SELECT 1 FROM report_new_rows n JOIN report_old_rows o USING(id)
        WHERE ROW(n.id,n.source_pcucode,n.source_pid,n.display_name,n.community,n.moo,n.active)
          IS DISTINCT FROM ROW(o.id,o.source_pcucode,o.source_pid,o.display_name,o.community,o.moo,o.active)
      ) INTO v_changed;
    ELSE
      RAISE EXCEPTION 'UNSUPPORTED_REPORT_SOURCE_%',TG_TABLE_NAME;
    END IF;
  END IF;
  IF v_changed THEN
    PERFORM private.enqueue_report_refresh_v2074(TG_TABLE_SCHEMA||'.'||TG_TABLE_NAME);
  END IF;
  RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION private.prb_results_v294(p_scope text, p_owner_pid bigint)
 RETURNS TABLE(job text, item text, g text, pcu text, pid bigint, screened_on date, detail text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with h as materialized (select * from private.prb_houses_v294(p_scope,p_owner_pid)),
  clock as materialized (select private.field_period_start_v200() d0,(now() at time zone 'Asia/Bangkok')::date d1),
  target as materialized (
    select distinct w.source_pcucode pcu,w.source_pid pid,w.task_type job from public.field_work_items_v200 w
    join h on h.source_pcucode=w.source_pcucode and h.hcode=w.hcode
    where w.task_type in ('ncd','growth','elderly9') or (w.task_type='child_development' and exists (
      select 1 from unnest(array[9,18,30,42,60]) m,clock
      where (w.birth_date+make_interval(months=>m))::date>=w.period_start
        and (w.birth_date+make_interval(months=>m))::date<(w.period_start+interval '3 months')::date
        and (w.birth_date+make_interval(months=>m))::date<=clock.d1))),
  ncd as materialized (select t.pcu,t.pid,n.* from target t cross join clock cross join lateral (
      select x.screened_on d,x.bp_status bp,x.glucose_status glu from public.health_ncd_screenings x
      where x.source_pcucode=t.pcu and x.source_pid=t.pid and x.screened_on between clock.d0 and clock.d1 and coalesce(x.record_mode,'production')='production'
      order by x.screened_on desc,x.recorded_at desc,x.id desc limit 1) n where t.job='ncd'),
  growth as materialized (select t.pcu,t.pid,n.* from target t cross join clock cross join lateral (
      select (x.screened_at at time zone 'Asia/Bangkok')::date d,x.nutrition_result r from public.health_growth_screenings x
      where x.source_pcucode=t.pcu and x.source_pid=t.pid and (x.screened_at at time zone 'Asia/Bangkok')::date between clock.d0 and clock.d1
      order by x.screened_at desc,x.created_at desc,x.id desc limit 1) n where t.job='growth'),
  child as materialized (select t.pcu,t.pid,n.* from target t cross join clock cross join lateral (
      select (x.screened_at at time zone 'Asia/Bangkok')::date d,x.overall_status s from public.child_development_screenings x
      where x.source_pcucode=t.pcu and x.source_pid=t.pid and (x.screened_at at time zone 'Asia/Bangkok')::date between clock.d0 and clock.d1
      order by x.screened_at desc,x.id desc limit 1) n where t.job='child_development'),
  elder as materialized (select t.pcu,t.pid,n.* from target t cross join clock cross join lateral (
      select x.screening_date d,x.id,x.elderly9_status s from public.screening_sessions x
      where x.source_pcucode=t.pcu and x.source_pid=t.pid and x.route='elderly_60_plus' and x.screening_date between clock.d0 and clock.d1
      order by x.screening_date desc,x.updated_at desc,x.id desc limit 1) n where t.job='elderly9'),
  red as materialized (select distinct f.source_pcucode pcu,f.source_pid pid,f.domain_code from public.screening_followups f where f.followup_type='elderly9' and f.priority='red' and f.status in ('open','in_progress')),
  dom as materialized (select e.pcu,e.pid,e.d,r.domain_code,case when red.pid is not null then 'refer' else r.status end status from elder e join public.elderly9_domain_results r on r.session_id=e.id
    left join red on red.pcu=e.pcu and red.pid=e.pid and red.domain_code=r.domain_code where r.status in ('normal','observation')),
  found as (select pcu,pid,string_agg(domain_code,',' order by domain_code) codes from dom where status<>'normal' group by 1,2),
  done as (select 'ncd' job,pcu,pid,d from ncd union all select 'growth',pcu,pid,d from growth union all select 'child_development',pcu,pid,d from child union all select 'elderly9',pcu,pid,d from elder)
  select t.job,'progress',case when o.pid is null then 'waiting' else 'screened' end,t.pcu,t.pid,o.d,null from target t left join done o on o.job=t.job and o.pcu=t.pcu and o.pid=t.pid
  union all select 'ncd','bp',case
      when bp like 'Optimal%' or bp like 'Normal%' then 'normal'
      when bp like 'BP at risk%' then 'risk'
      when bp like 'ความดันสูงระดับ%' or bp like 'พบค่าความดันระดับ 3%' then 'suspect'
      when bp like 'ความดันต่ำ%' then 'low' else 'unread' end,pcu,pid,d,bp from ncd
  union all select 'ncd','dm',case
      when glu like 'อยู่ในช่วงคัดกรองปกติ%' or glu like 'น้ำตาลสุ่มอยู่ในช่วงคัดกรองปกติ%' then 'normal'
      when glu like 'น้ำตาลอดอาหาร 100-125%' or glu like 'น้ำตาลสุ่มตั้งแต่ 110%' then 'risk'
      when glu like 'น้ำตาลอดอาหารสูง%' or glu like 'น้ำตาลสุ่มสูงมาก%' then 'suspect'
      when glu like 'น้ำตาลต่ำ%' then 'low' else 'unread' end,pcu,pid,d,glu from ncd
  union all select 'ncd','known',case when p.has_dm and p.has_ht then 'both' when p.has_dm then 'dm' else 'ht' end,p.source_pcucode,p.source_pid,null,null
    from public.health_persons p join h on h.source_pcucode=p.house_pcucode and h.hcode=p.hcode cross join clock
    where p.active and p.service_population_eligible and (p.has_dm or p.has_ht) and p.birth_date is not null and extract(year from age(clock.d0::timestamp,p.birth_date::timestamp))>=35
  union all select 'growth','overall',coalesce(r->>'overall_code','unread'),pcu,pid,d,concat_ws(' · ',r->'weight_for_height'->>'label',r->'height_for_age'->>'label',r->'weight_for_age'->>'label') from growth
  union all select 'growth',i,coalesce(nullif(r->i->>'label',''),'unread'),pcu,pid,d,null from growth cross join unnest(array['weight_for_height','height_for_age','weight_for_age']) i
  union all select 'child_development','overall',coalesce(s,'unread'),pcu,pid,d,null from child
  union all select 'elderly9','people',case when exists(select 1 from red where red.pcu=e.pcu and red.pid=e.pid) then 'refer' when f.pid is not null then 'found' when e.s='complete' then 'clear' else 'partial' end,e.pcu,e.pid,e.d,f.codes from elder e left join found f on f.pcu=e.pcu and f.pid=e.pid
  union all select 'elderly9',domain_code,status,pcu,pid,d,null from dom
$function$;

CREATE OR REPLACE FUNCTION public.admin_screening_result_groups_v281(p_start date, p_end date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_rows jsonb;
begin
 if auth.uid() is null or not exists (
   select 1 from public.profiles where user_id=auth.uid() and active and role='admin'
 ) then raise exception 'ADMIN_REQUIRED' using errcode='42501'; end if;
 if p_start is null or p_end is null or p_start>p_end or p_start<date '2000-01-01'
    or p_end>(now() at time zone 'Asia/Bangkok')::date then raise exception 'INVALID_DATE_RANGE'; end if;

 with target as materialized (
   select w.source_pcucode pcu,w.source_pid pid,w.task_type job,
     private.community_key(coalesce(nullif(btrim(w.community),''),'ยังไม่ระบุชุมชน')) k
   from public.field_work_items_v200 w
   where w.task_type<>'child_development' or exists (
     select 1 from unnest(array[9,18,30,42,60]) m
     where (w.birth_date+make_interval(months=>m))::date>=w.period_start
       and (w.birth_date+make_interval(months=>m))::date<(w.period_start+interval '3 months')::date
       and (w.birth_date+make_interval(months=>m))::date<=(now() at time zone 'Asia/Bangkok')::date)
 ), ncd as materialized (
   select t.k,n.bp_status bp,n.glucose_status glu
   from target t cross join lateral (
     select x.bp_status,x.glucose_status from public.health_ncd_screenings x
     where x.source_pcucode=t.pcu and x.source_pid=t.pid and x.screened_on between p_start and p_end
       and coalesce(x.record_mode,'production')='production'
     order by x.screened_on desc,x.recorded_at desc,x.id desc limit 1) n
   where t.job='ncd'
 ), growth as materialized (
   select t.k,g.nutrition_result r
   from target t cross join lateral (
     select x.nutrition_result from public.health_growth_screenings x
     where x.source_pcucode=t.pcu and x.source_pid=t.pid
       and (x.screened_at at time zone 'Asia/Bangkok')::date between p_start and p_end
     order by x.screened_at desc,x.created_at desc,x.id desc limit 1) g
   where t.job='growth'
 ), child as (
   select t.k,d.overall_status s
   from target t cross join lateral (
     select x.overall_status from public.child_development_screenings x
     where x.source_pcucode=t.pcu and x.source_pid=t.pid
       and (x.screened_at at time zone 'Asia/Bangkok')::date between p_start and p_end
     order by x.screened_at desc,x.id desc limit 1) d
   where t.job='child_development'
 ), elder as materialized (
   select t.k,e.id,e.elderly9_status s
   from target t cross join lateral (
     select x.id,x.elderly9_status from public.screening_sessions x
     where x.source_pcucode=t.pcu and x.source_pid=t.pid and x.route='elderly_60_plus'
       and x.screening_date between p_start and p_end
     order by x.screening_date desc,x.updated_at desc,x.id desc limit 1) e
   where t.job='elderly9'
 ), domains as materialized (
   select e.k,e.id,r.domain_code,r.status
   from elder e join public.elderly9_domain_results r on r.session_id=e.id
   where r.status in ('normal','observation')
 ), people as (
   select e.k,case when exists(select 1 from domains d where d.id=e.id and d.status='observation') then 'found'
     when e.s='complete' then 'clear' else 'partial' end g
   from elder e
 ), known as (
   select private.community_key(coalesce(nullif(btrim(h.community),''),'ยังไม่ระบุชุมชน')) k,
     case when p.has_dm and p.has_ht then 'both' when p.has_dm then 'dm' else 'ht' end g
   from public.health_persons p join public.houses h on h.source_pcucode=p.house_pcucode and h.hcode=p.hcode
   where p.active and p.service_population_eligible and (p.has_dm or p.has_ht)
     and p.birth_date is not null
     and extract(year from age(private.field_period_start_v200()::timestamp,p.birth_date::timestamp))>=35
 ), marks(k,job,item,g) as (
   select k,job,'target','all' from target
   union all select k,'ncd','screened','all' from ncd
   union all select k,'ncd','bp',case
     when bp like 'Optimal%' or bp like 'Normal%' then 'normal'
     when bp like 'BP at risk%' then 'risk'
     when bp like 'ความดันสูงระดับ%' or bp like 'พบค่าความดันระดับ 3%' then 'suspect'
     when bp like 'ความดันต่ำ%' then 'low' else 'unread' end from ncd
   union all select k,'ncd','dm',case
     when glu like 'อยู่ในช่วงคัดกรองปกติ%' or glu like 'น้ำตาลสุ่มอยู่ในช่วงคัดกรองปกติ%' then 'normal'
     when glu like 'น้ำตาลอดอาหาร 100-125%' or glu like 'น้ำตาลสุ่มตั้งแต่ 110%' then 'risk'
     when glu like 'น้ำตาลอดอาหารสูง%' or glu like 'น้ำตาลสุ่มสูงมาก%' then 'suspect'
     when glu like 'น้ำตาลต่ำ%' then 'low' else 'unread' end from ncd
   union all select k,'ncd','known',g from known
   union all select k,'growth','screened','all' from growth
   union all select k,'growth','overall',coalesce(r->>'overall_code','unread') from growth
   union all select k,'growth',i,coalesce(nullif(r->i->>'label',''),'unread')
     from growth cross join unnest(array['weight_for_height','height_for_age','weight_for_age']) i
   union all select k,'child_development','screened','all' from child
   union all select k,'child_development','overall',coalesce(s,'unread') from child
   union all select k,'elderly9','screened','all' from elder
   union all select k,'elderly9','people',g from people
   union all select k,'elderly9',domain_code,status from domains
 ), counts as (
   select k,job,item,g,count(*) n from marks group by 1,2,3,4
 )
 select coalesce(jsonb_agg(jsonb_build_array(k,job,item,g,n) order by k,job,item,g),'[]'::jsonb) into v_rows from counts;

 return jsonb_build_object('period_start',p_start,'period_end',p_end,'counted_at',statement_timestamp(),'rows',v_rows);
end $function$;

CREATE OR REPLACE FUNCTION public.field_work_dashboard_v200(p_scope text DEFAULT 'self'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid:=auth.uid(); v_role text; v_community text; v_pid bigint;
  v_scope text:=lower(btrim(coalesce(p_scope,'self'))); v_result jsonb;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  select role,community,volunteer_pid into v_role,v_community,v_pid
  from public.profiles where user_id=v_uid and active=true;
  if not found then raise exception 'PROFILE_NOT_ACTIVE'; end if;
  if v_role='admin' then v_scope:='all';
  elsif v_role='user' then v_scope:='self';
  elsif v_role='staff' and v_scope not in ('self','community') then v_scope:='self';
  end if;

  with scoped as (
    select w.* from (select src.* from public.field_work_items_v200 src where src.task_type <> 'child_development' or exists (select 1 from unnest(array[9,18,30,42,60]) m where (src.birth_date + make_interval(months => m))::date >= src.period_start and (src.birth_date + make_interval(months => m))::date < (src.period_start + interval '3 months')::date and (src.birth_date + make_interval(months => m))::date <= (now() at time zone 'Asia/Bangkok')::date)) w
    where v_role='admin'
       or (v_scope='self' and v_pid is not null and w.volunteer_pid=v_pid)
       or (v_role='staff' and v_scope='community' and private.community_key(w.community)=private.community_key(v_community))
  ), base_summary as (
    select count(*)::bigint total,
           count(*) filter(where status='complete')::bigint complete,
           count(*) filter(where status='partial')::bigint partial,
           count(*) filter(where status='due')::bigint due,
           count(*) filter(where priority='red')::bigint red,
           count(*) filter(where priority='orange')::bigint orange
    from scoped
  ), task_rows as (
    select task_type,max(task_label) task_label,count(*)::bigint target,
           count(*) filter(where status='complete')::bigint complete,
           count(*) filter(where status='partial')::bigint partial,
           count(*) filter(where status='due')::bigint due
    from scoped group by task_type
  ), task_json as (
    select coalesce(jsonb_agg(jsonb_build_object(
      'task_type',task_type,'task_label',task_label,'target',target,'complete',complete,'partial',partial,'due',due,
      'percent',case when target>0 then round(complete*100.0/target,1) else 0 end
    ) order by task_type),'[]'::jsonb) value from task_rows
  ), person_keys as (
    select distinct source_pcucode,source_pid from scoped
  ), follow_stat as (
    select count(*) filter(where f.status in ('open','in_progress'))::bigint open_count,
           count(*) filter(where f.status='done')::bigint done_count,
           count(*) filter(where f.status in ('open','in_progress') and f.priority='red')::bigint red_count,
           count(*) filter(where f.status in ('open','in_progress') and f.priority='orange')::bigint orange_count
    from public.screening_followups f
    join person_keys p on p.source_pcucode=f.source_pcucode and p.source_pid=f.source_pid
  ), volunteer_rows as (
    select s.volunteer_pid,max(v.display_name) display_name,max(s.community) community,
           count(*)::bigint target,count(*) filter(where s.status='complete')::bigint complete,
           count(*) filter(where s.status='partial')::bigint partial,
           count(*) filter(where s.status='due')::bigint due
    from scoped s left join public.volunteers v on v.source_pid=s.volunteer_pid
    where s.volunteer_pid is not null group by s.volunteer_pid
  ), volunteer_json as (
    select case when v_role in ('staff','admin') then coalesce(jsonb_agg(jsonb_build_object(
      'volunteer_pid',volunteer_pid,'display_name',coalesce(display_name,'ไม่ระบุ'),'community',community,
      'target',target,'complete',complete,'partial',partial,'due',due,
      'percent',case when target>0 then round(complete*100.0/target,1) else 0 end
    ) order by (case when target>0 then complete*100.0/target else 0 end),display_name),'[]'::jsonb) else '[]'::jsonb end value
    from volunteer_rows
  ), community_rows as (
    select community,count(*)::bigint target,count(*) filter(where status='complete')::bigint complete,
           count(*) filter(where status='partial')::bigint partial,count(*) filter(where status='due')::bigint due,
           count(distinct volunteer_pid) filter(where volunteer_pid is not null)::bigint volunteers
    from scoped group by community
  ), community_json as (
    select case when v_role='admin' then coalesce(jsonb_agg(jsonb_build_object(
      'community',community,'target',target,'complete',complete,'partial',partial,'due',due,'volunteers',volunteers,
      'percent',case when target>0 then round(complete*100.0/target,1) else 0 end
    ) order by (case when target>0 then complete*100.0/target else 0 end),community),'[]'::jsonb) else '[]'::jsonb end value
    from community_rows
  )
  select jsonb_build_object(
    'version','2.0.0','role',v_role,'scope',v_scope,
    'scope_label',case when v_role='admin' then 'ทุกชุมชน'
      when v_role='staff' and v_scope='community' then 'ชุมชน '||coalesce(v_community,'')
      else 'งานที่ฉันรับผิดชอบ' end,
    'period_start',private.field_period_start_v200(),'period_mode',private.field_period_mode_v200(),
    'target_tasks',coalesce(b.total,0),'complete_tasks',coalesce(b.complete,0),'partial_tasks',coalesce(b.partial,0),'due_tasks',coalesce(b.due,0),
    'coverage_percent',case when coalesce(b.total,0)>0 then round(b.complete*100.0/b.total,1) else 0 end,
    'red_tasks',coalesce(b.red,0),'orange_tasks',coalesce(b.orange,0),
    'followup_open',coalesce(f.open_count,0),'followup_done',coalesce(f.done_count,0),'followup_red',coalesce(f.red_count,0),'followup_orange',coalesce(f.orange_count,0),
    'tasks',t.value,'volunteers',vj.value,'communities',cj.value,
    'metric_note','เปอร์เซ็นต์รวมเป็น Operational Task Completion; ไม่ใช้แทน KPI HDC ทางการ และรายการติดตามไม่ถูกนำมาหัก Coverage'
  ) into v_result
  from base_summary b cross join task_json t cross join follow_stat f cross join volunteer_json vj cross join community_json cj;
  return v_result;
end;
$function$;

CREATE OR REPLACE FUNCTION private.refresh_report_snapshots_v2031(p_reason text DEFAULT 'manual'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET work_mem TO '16MB'
AS $function$
declare
  v_generation uuid:=gen_random_uuid();
  v_started timestamptz:=clock_timestamp();
  v_rows bigint:=0;
  v_added bigint:=0;
  v_reason text:=left(coalesce(nullif(btrim(p_reason),''),'manual'),80);
begin
  if not pg_try_advisory_xact_lock(hashtext('osm_phc_report_snapshot_v2031')) then
    if v_reason='nightly_00_05_bangkok' then
      insert into private.nightly_snapshot_outcomes_v2077
        (day_bkk,status,started_at,finished_at,error_message)
      values ((v_started at time zone 'Asia/Bangkok')::date,'busy',v_started,clock_timestamp(),
              'A concurrent report refresh held the snapshot lock')
      on conflict(day_bkk) do update set
        status=case when private.nightly_snapshot_outcomes_v2077.status='success' then 'success' else excluded.status end,
        checked_at=clock_timestamp();
    end if;
    return jsonb_build_object('ok',false,'status','busy','version','2.0.31');
  end if;

  insert into public.report_snapshot_runs_v2031(id,status,reason,started_at)
  values(v_generation,'running',v_reason,v_started);
  update public.report_snapshot_state_v2031
  set status='running',last_reason=v_reason,last_error=''
  where singleton=true;

  begin
    perform private.rebuild_screening_target_cache_for_reports_v2030();
    -- Care dashboard: scan each base relation once and fan rows into all/community/volunteer scopes.
    with house_scoped as materialized (
      select s.scope_type,s.scope_key,h.latitude,h.longitude,h.review_required
      from public.houses h
      cross join lateral (values
        ('all'::text,'*'::text),
        ('community'::text,private.community_key(coalesce(nullif(btrim(h.community),''),'ยังไม่ระบุชุมชน'))),
        ('volunteer'::text,h.volunteer_pid::text)
      ) s(scope_type,scope_key)
      where h.superseded_by is null and h.verification_status='verified_jhcis' and s.scope_key is not null
    ), hagg as (
      select scope_type,scope_key,count(*)::bigint houses,
        count(*) filter(where latitude is not null and longitude is not null)::bigint mapped_houses,
        count(*) filter(where latitude is null or longitude is null)::bigint missing_coordinates,
        count(*) filter(where review_required=true)::bigint review_houses
      from house_scoped group by scope_type,scope_key
    ), person_base as materialized (
      select w.source_pcucode,w.source_pid,w.life_stage,coalesce(c.ncd_target,false) ncd_target,coalesce(c.screened_current_fy,false) screened_current_fy,w.known_ncd,c.latest_severity,
        p.is_student,p.is_disabled,p.service_population_eligible,p.adl_group_code,
        h.community,h.volunteer_pid
      from public.health_person_worklist_active_v1847 w
      left join public.health_screening_target_cache_v2030 c on c.source_pcucode=w.source_pcucode and c.source_pid=w.source_pid
      join public.health_persons p on p.source_pcucode=w.source_pcucode and p.source_pid=w.source_pid
      join public.houses h on h.source_pcucode=w.house_pcucode and h.hcode=w.hcode and h.superseded_by is null and h.verification_status='verified_jhcis'
    ), person_scoped as materialized (
      select s.scope_type,s.scope_key,p.*
      from person_base p
      cross join lateral (values
        ('all'::text,'*'::text),
        ('community'::text,private.community_key(coalesce(nullif(btrim(p.community),''),'ยังไม่ระบุชุมชน'))),
        ('volunteer'::text,p.volunteer_pid::text)
      ) s(scope_type,scope_key)
      where s.scope_key is not null
    ), pagg as (
      select scope_type,scope_key,count(*)::bigint household_people,
        count(*) filter(where service_population_eligible)::bigint service_people,
        count(*) filter(where service_population_eligible and ncd_target)::bigint ncd_targets,
        count(*) filter(where service_population_eligible and ncd_target and coalesce(screened_current_fy,false))::bigint ncd_done,
        count(*) filter(where service_population_eligible and ncd_target and not coalesce(screened_current_fy,false))::bigint ncd_due,
        count(*) filter(where service_population_eligible and known_ncd)::bigint known_ncd,
        count(*) filter(where service_population_eligible and life_stage='เด็กปฐมวัย')::bigint early_child,
        count(*) filter(where service_population_eligible and life_stage='เด็กวัยเรียน')::bigint school_age,
        count(*) filter(where service_population_eligible and life_stage='วัยรุ่นและเยาวชน')::bigint youth,
        count(*) filter(where service_population_eligible and life_stage='วัยทำงาน')::bigint working_age,
        count(*) filter(where service_population_eligible and life_stage='ผู้สูงอายุ')::bigint older_people,
        count(*) filter(where service_population_eligible and is_student)::bigint students,
        count(*) filter(where service_population_eligible and is_disabled)::bigint disabled_people,
        count(*) filter(where service_population_eligible and life_stage='ผู้สูงอายุ' and adl_group_code<>'')::bigint adl_assessed_people,
        count(*) filter(where service_population_eligible and life_stage='ผู้สูงอายุ' and adl_group_code='1B1280')::bigint social_people,
        count(*) filter(where service_population_eligible and life_stage='ผู้สูงอายุ' and adl_group_code='1B1281')::bigint homebound_people,
        count(*) filter(where service_population_eligible and life_stage='ผู้สูงอายุ' and adl_group_code='1B1282')::bigint bedridden_people,
        count(*) filter(where service_population_eligible and latest_severity in ('alert','urgent'))::bigint urgent_attention
      from person_scoped group by scope_type,scope_key
    ), latest_2q as materialized (
      select distinct on (s.source_pcucode,s.source_pid)
        s.source_pcucode,s.source_pid,s.mental_2q_status,s.mental_2q_result
      from public.health_ncd_screenings s
      join person_base p on p.source_pcucode=s.source_pcucode and p.source_pid=s.source_pid
      where p.service_population_eligible=true and coalesce(s.record_mode,'production')='production'
      order by s.source_pcucode,s.source_pid,s.screened_on desc,s.recorded_at desc
    ), qagg as (
      select ps.scope_type,ps.scope_key,
        count(*) filter(where q.mental_2q_status='assessed')::bigint mental_2q_assessed,
        count(*) filter(where q.mental_2q_status='not_assessed')::bigint mental_2q_not_assessed,
        count(*) filter(where q.mental_2q_status='incomplete')::bigint mental_2q_incomplete,
        count(*) filter(where q.mental_2q_status='assessed' and q.mental_2q_result=true)::bigint mental_2q_positive
      from person_scoped ps join latest_2q q on q.source_pcucode=ps.source_pcucode and q.source_pid=ps.source_pid
      group by ps.scope_type,ps.scope_key
    ), scopes as (
      select scope_type,scope_key from hagg union select scope_type,scope_key from pagg union select scope_type,scope_key from qagg
    )
    insert into public.report_snapshot_cache_v2031(generation,report_key,scope_type,scope_key,payload,generated_at)
    select v_generation,'care',s.scope_type,s.scope_key,jsonb_build_object(
      'houses',coalesce(h.houses,0),'mapped_houses',coalesce(h.mapped_houses,0),
      'missing_coordinates',coalesce(h.missing_coordinates,0),'review_houses',coalesce(h.review_houses,0),
      'household_people',coalesce(p.household_people,0),'people',coalesce(p.service_people,0),'service_people',coalesce(p.service_people,0),
      'ncd_targets',coalesce(p.ncd_targets,0),'ncd_done',coalesce(p.ncd_done,0),'ncd_due',coalesce(p.ncd_due,0),'known_ncd',coalesce(p.known_ncd,0),
      'early_child',coalesce(p.early_child,0),'school_age',coalesce(p.school_age,0),'youth',coalesce(p.youth,0),
      'working_age',coalesce(p.working_age,0),'older_people',coalesce(p.older_people,0),'students',coalesce(p.students,0),
      'disabled_people',coalesce(p.disabled_people,0),'adl_assessed_people',coalesce(p.adl_assessed_people,0),
      'social_people',coalesce(p.social_people,0),'homebound_people',coalesce(p.homebound_people,0),'bedridden_people',coalesce(p.bedridden_people,0),
      'urgent_attention',coalesce(p.urgent_attention,0),'mental_2q_assessed',coalesce(q.mental_2q_assessed,0),
      'mental_2q_not_assessed',coalesce(q.mental_2q_not_assessed,0),'mental_2q_incomplete',coalesce(q.mental_2q_incomplete,0),
      'mental_2q_positive',coalesce(q.mental_2q_positive,0),
      'metric_sources',jsonb_build_object(
        'person_level','JHCIS read-only / J-Report operational definition',
        'service_population','typelive 1,3 + nation 99 + alive + non-00 village',
        'ncd','J-Report operational worklist; official HDC DM/HT denominators are separate',
        'adl','latest JHCIS f43specialpp 1B1280/1B1281/1B1282',
        'official_comparator','MoPH Open Data via hdc-app; aggregate only'
      )
    ),clock_timestamp()
    from scopes s
    left join hagg h using(scope_type,scope_key)
    left join pagg p using(scope_type,scope_key)
    left join qagg q using(scope_type,scope_key);
    get diagnostics v_added=row_count; v_rows:=v_rows+v_added;

    -- Field-work dashboard: materialize once, then aggregate the same rows for each permitted scope.
    with work_scoped as materialized (
      select s.scope_type,s.scope_key,w.*
      from (select src.* from public.field_work_items_v200 src where src.task_type <> 'child_development' or exists (select 1 from unnest(array[9,18,30,42,60]) m where (src.birth_date + make_interval(months => m))::date >= src.period_start and (src.birth_date + make_interval(months => m))::date < (src.period_start + interval '3 months')::date and (src.birth_date + make_interval(months => m))::date <= (now() at time zone 'Asia/Bangkok')::date)) w
      cross join lateral (values
        ('all'::text,'*'::text),
        ('community'::text,private.community_key(coalesce(nullif(btrim(w.community),''),'ยังไม่ระบุชุมชน'))),
        ('volunteer'::text,w.volunteer_pid::text)
      ) s(scope_type,scope_key)
      where s.scope_key is not null
    ), base_summary as (
      select scope_type,scope_key,count(*)::bigint total,
        count(*) filter(where status='complete')::bigint complete,
        count(*) filter(where status='partial')::bigint partial,
        count(*) filter(where status='due')::bigint due,
        count(*) filter(where priority='red')::bigint red,
        count(*) filter(where priority='orange')::bigint orange
      from work_scoped group by scope_type,scope_key
    ), task_rows as (
      select scope_type,scope_key,task_type,max(task_label) task_label,count(*)::bigint target,
        count(*) filter(where status='complete')::bigint complete,
        count(*) filter(where status='partial')::bigint partial,
        count(*) filter(where status='due')::bigint due
      from work_scoped group by scope_type,scope_key,task_type
    ), task_json as (
      select scope_type,scope_key,jsonb_agg(jsonb_build_object(
        'task_type',task_type,'task_label',task_label,'target',target,'complete',complete,'partial',partial,'due',due,
        'percent',case when target>0 then round(complete*100.0/target,1) else 0 end
      ) order by task_type) value from task_rows group by scope_type,scope_key
    ), person_keys as (
      select distinct scope_type,scope_key,source_pcucode,source_pid from work_scoped
    ), follow_stat as (
      select p.scope_type,p.scope_key,
        count(*) filter(where f.status in ('open','in_progress'))::bigint open_count,
        count(*) filter(where f.status='done')::bigint done_count,
        count(*) filter(where f.status in ('open','in_progress') and f.priority='red')::bigint red_count,
        count(*) filter(where f.status in ('open','in_progress') and f.priority='orange')::bigint orange_count
      from person_keys p join public.screening_followups f on f.source_pcucode=p.source_pcucode and f.source_pid=p.source_pid
      group by p.scope_type,p.scope_key
    ), volunteer_rows as (
      select s.scope_type,s.scope_key,s.volunteer_pid,max(v.display_name) display_name,max(s.community) community,
        count(*)::bigint target,count(*) filter(where s.status='complete')::bigint complete,
        count(*) filter(where s.status='partial')::bigint partial,count(*) filter(where s.status='due')::bigint due
      from work_scoped s left join public.volunteers v on v.source_pid=s.volunteer_pid
      where s.volunteer_pid is not null group by s.scope_type,s.scope_key,s.volunteer_pid
    ), volunteer_json as (
      select scope_type,scope_key,jsonb_agg(jsonb_build_object(
        'volunteer_pid',volunteer_pid,'display_name',coalesce(display_name,'ไม่ระบุ'),'community',coalesce(nullif(btrim(community),''),'ยังไม่ระบุชุมชน'),
        'target',target,'complete',complete,'partial',partial,'due',due,
        'percent',case when target>0 then round(complete*100.0/target,1) else 0 end
      ) order by (case when target>0 then complete*100.0/target else 0 end),display_name) value
      from volunteer_rows group by scope_type,scope_key
    ), community_rows as (
      select scope_type,scope_key,community,count(*)::bigint target,
        count(*) filter(where status='complete')::bigint complete,count(*) filter(where status='partial')::bigint partial,
        count(*) filter(where status='due')::bigint due,count(distinct volunteer_pid) filter(where volunteer_pid is not null)::bigint volunteers
      from work_scoped group by scope_type,scope_key,community
    ), community_json as (
      select scope_type,scope_key,jsonb_agg(jsonb_build_object(
        'community',coalesce(nullif(btrim(community),''),'ยังไม่ระบุชุมชน'),'target',target,'complete',complete,'partial',partial,'due',due,'volunteers',volunteers,
        'percent',case when target>0 then round(complete*100.0/target,1) else 0 end
      ) order by (case when target>0 then complete*100.0/target else 0 end),community) value
      from community_rows group by scope_type,scope_key
    )
    insert into public.report_snapshot_cache_v2031(generation,report_key,scope_type,scope_key,payload,generated_at)
    select v_generation,'field',b.scope_type,b.scope_key,jsonb_build_object(
      'period_start',private.field_period_start_v200(),'period_mode',private.field_period_mode_v200(),
      'target_tasks',coalesce(b.total,0),'complete_tasks',coalesce(b.complete,0),'partial_tasks',coalesce(b.partial,0),'due_tasks',coalesce(b.due,0),
      'coverage_percent',case when coalesce(b.total,0)>0 then round(b.complete*100.0/b.total,1) else 0 end,
      'red_tasks',coalesce(b.red,0),'orange_tasks',coalesce(b.orange,0),
      'followup_open',coalesce(f.open_count,0),'followup_done',coalesce(f.done_count,0),
      'followup_red',coalesce(f.red_count,0),'followup_orange',coalesce(f.orange_count,0),
      'tasks',coalesce(t.value,'[]'::jsonb),'volunteers',coalesce(v.value,'[]'::jsonb),'communities',coalesce(c.value,'[]'::jsonb),
      'metric_note','เปอร์เซ็นต์รวมเป็น Operational Task Completion; ไม่ใช้แทน KPI HDC ทางการ และรายการติดตามไม่ถูกนำมาหัก Coverage'
    ),clock_timestamp()
    from base_summary b
    left join task_json t using(scope_type,scope_key)
    left join follow_stat f using(scope_type,scope_key)
    left join volunteer_json v using(scope_type,scope_key)
    left join community_json c using(scope_type,scope_key);
    get diagnostics v_added=row_count; v_rows:=v_rows+v_added;


    -- Fail closed: a new generation is never published with mismatched NCD totals.
    if not coalesce((private.ncd_integrity_v2176(v_generation)->>'passed')::boolean,false) then
      raise exception 'NCD_INTEGRITY_FAILED: %',private.ncd_integrity_v2176(v_generation);
    end if;
    insert into private.ncd_integrity_runs_v2176(generation,passed,details)
    values(v_generation,true,private.ncd_integrity_v2176(v_generation));
    update public.report_snapshot_cache_v2031 set payload=payload||jsonb_build_object(
      'ncd_integrity',jsonb_build_object('passed',true,'checked_at',clock_timestamp(),'version','2.0.176'),
      'ncd_activity',private.ncd_activity_v2176(scope_type,scope_key))
    where generation=v_generation;

    update public.report_snapshot_runs_v2031 set status='success',finished_at=clock_timestamp(),
      duration_ms=round(extract(epoch from (clock_timestamp()-v_started))*1000),cache_rows=v_rows
    where id=v_generation;
    update public.report_snapshot_state_v2031 set current_generation=v_generation,generated_at=clock_timestamp(),
      status='ready',last_reason=v_reason,last_error='' where singleton=true;

    -- Requests pending before this snapshot began are included.
    -- Later changes remain pending for the next refresh.
    update public.report_refresh_requests_v2031
    set processed_at=clock_timestamp(),result_status='success'
    where processed_at is null and requested_at<=v_started;


    -- Persist the nightly outcome independently of four-generation cache pruning.
    if v_reason='nightly_00_05_bangkok' then
      insert into private.nightly_snapshot_outcomes_v2077
        (day_bkk,status,started_at,finished_at,generation,cache_rows,error_message)
      values ((v_started at time zone 'Asia/Bangkok')::date,'success',v_started,
        clock_timestamp(),v_generation,v_rows,null)
      on conflict(day_bkk) do update set
        status='success',started_at=excluded.started_at,
        finished_at=excluded.finished_at,generation=excluded.generation,
        cache_rows=excluded.cache_rows,error_message=null,checked_at=clock_timestamp();
    end if;

    -- Retain the current and three previous successful cache generations only.
    -- Failed/running run metadata is kept for diagnosis; FK cascade removes only redundant derived cache.
    delete from public.report_snapshot_runs_v2031 r
    where r.status='success'
      and r.id <> (select current_generation from public.report_snapshot_state_v2031 where singleton=true)
      and r.id not in (
        select id from public.report_snapshot_runs_v2031
        where status='success' order by finished_at desc nulls last limit 4
      );

    return jsonb_build_object('ok',true,'status','ready','generation',v_generation,'cache_rows',v_rows,
      'duration_ms',round(extract(epoch from (clock_timestamp()-v_started))*1000),'generated_at',clock_timestamp(),'version','2.0.31');
  exception when others then
    insert into private.ncd_integrity_runs_v2176(generation,passed,details) values(v_generation,false,jsonb_build_object('passed',false,'checked_at',clock_timestamp(),'cause',left(sqlerrm,500)));
    update public.report_snapshot_runs_v2031 set status='failed',finished_at=clock_timestamp(),
      duration_ms=round(extract(epoch from (clock_timestamp()-v_started))*1000),error_message=left(sqlerrm,500)
    where id=v_generation;
    update public.report_snapshot_state_v2031 set status=case when current_generation is null then 'failed' else 'ready' end,
      last_reason=v_reason,last_error=left(sqlerrm,500) where singleton=true;
    if v_reason='nightly_00_05_bangkok' then
      insert into private.nightly_snapshot_outcomes_v2077
        (day_bkk,status,started_at,finished_at,generation,cache_rows,error_message)
      values ((v_started at time zone 'Asia/Bangkok')::date,'failed',v_started,
        clock_timestamp(),v_generation,0,left(sqlerrm,500))
      on conflict(day_bkk) do update set
        status='failed',started_at=excluded.started_at,
        finished_at=excluded.finished_at,generation=excluded.generation,
        cache_rows=excluded.cache_rows,error_message=excluded.error_message,
        checked_at=clock_timestamp();
    end if;
    return jsonb_build_object('ok',false,'status','failed','error',left(sqlerrm,500),'version','2.0.31');
  end;
end;
$function$;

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
    from (select src.* from public.field_work_items_v200 src where src.task_type <> 'child_development' or exists (select 1 from unnest(array[9,18,30,42,60]) m where (src.birth_date + make_interval(months => m))::date >= src.period_start and (src.birth_date + make_interval(months => m))::date < (src.period_start + interval '3 months')::date and (src.birth_date + make_interval(months => m))::date <= (now() at time zone 'Asia/Bangkok')::date)) w left join active_vhv av on av.source_pid=w.volunteer_pid left join active_ops ao on ao.source_pid=w.volunteer_pid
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

CREATE OR REPLACE FUNCTION public.field_work_list_v243(p_scope text DEFAULT 'self'::text, p_task_type text DEFAULT ''::text, p_status text DEFAULT ''::text, p_volunteer_pid bigint DEFAULT NULL::bigint, p_community text DEFAULT ''::text, p_assignment text DEFAULT 'all'::text, p_owner_pid bigint DEFAULT NULL::bigint, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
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

  if v_assignment='fallback' then v_assignment:='staff_fallback'; end if;
  return query
  with active_vhv as materialized(select distinct v.source_pid from public.volunteers v where v.active=true),
  active_ops as materialized(select distinct v.source_pid from public.volunteers v join public.profiles p on p.volunteer_pid=v.source_pid where v.active=true and p.active=true and p.role in ('user','staff')),
  children as materialized (
    select * from private.child_field_items_v241(v_scope,v_owner,coalesce(btrim(p_task_type),''),p_community,null,0)
  ), classified as(
    select w.*,coalesce(c.status,w.status) field_status,coalesce(c.task_label,w.task_label) field_label,case when nullif(private.community_key(w.community),'') is null then 'unresolved'
      when w.volunteer_pid is null or av.source_pid is null or ao.source_pid is null then 'staff_fallback' else 'assigned' end a_status,
      case when nullif(private.community_key(w.community),'') is null then 'missing_community' when w.volunteer_pid is null then 'no_volunteer'
      when av.source_pid is null then 'inactive_volunteer' when ao.source_pid is null then 'no_active_user' else 'assigned' end a_reason
    from public.field_work_items_v200 w left join children c using(source_pcucode,source_pid,task_type)
    left join active_vhv av on av.source_pid=w.volunteer_pid left join active_ops ao on ao.source_pid=w.volunteer_pid
    where (v_role='admin' or (v_scope in ('self','volunteer') and v_owner is not null and w.volunteer_pid=v_owner)
      or (v_role='staff' and v_scope='community' and private.community_key(w.community)=private.community_key(v_community)))
      and (coalesce(btrim(p_task_type),'')='' or w.task_type=p_task_type) and (w.task_type not in ('growth','child_development') or c.status is not null)
      and (p_volunteer_pid is null or w.volunteer_pid=p_volunteer_pid)
      and (coalesce(btrim(p_community),'')='' or private.community_key(w.community)=private.community_key(p_community))
  )
  select w.source_pcucode,w.source_pid,w.display_name,w.age_years,w.hcode,w.house_no,w.moo,w.community,w.volunteer_pid,
    w.task_type,w.field_label,w.field_status,
    case when w.field_status in ('complete','complete_late') and w.task_type in ('growth','child_development') then 100
         when w.field_status='due' and w.task_type in ('growth','child_development') then 0 else w.progress_percent end,w.priority,w.last_activity_at,w.completed_at,w.a_status::text,w.a_reason::text,
    case when w.a_reason='missing_community' then 'ไม่ระบุชุมชน · ส่งให้ Admin ตรวจสอบ'
      when w.a_reason='no_volunteer' then 'ยังไม่มี อสม.รับผิดชอบ · Staff ดูแลชั่วคราว'
      when w.a_reason='inactive_volunteer' then 'อสม.เดิมไม่ปฏิบัติงานแล้ว · Staff ดูแลชั่วคราว'
      when w.a_reason='no_active_user' then 'มี อสม.แต่ยังไม่มีบัญชีใช้งาน · Staff ดูแลชั่วคราว' else 'มีผู้รับผิดชอบ' end::text
  from classified w where (v_assignment='all' or w.a_status=v_assignment)
    and (coalesce(p_status,'')='' or w.field_status=p_status
      or (p_status='complete' and w.field_status='complete_late')
      or (p_status='pending' and w.field_status in ('partial','due')))
  order by case w.priority when 'red' then 0 when 'orange' then 1 when 'yellow' then 2 else 3 end,
    case w.field_status when 'due' then 0 when 'partial' then 1 else 2 end,w.community,w.house_no,w.display_name,w.task_type,w.source_pcucode,w.source_pid
  limit least(greatest(coalesce(p_limit,50),1),100) offset greatest(coalesce(p_offset,0),0);
end;
$function$;

CREATE OR REPLACE FUNCTION private.prb_items_v294(p_scope text, p_owner_pid bigint)
 RETURNS TABLE(key text, kind text, task_type text, label text, reason text, priority text, due_on date, since date, source_pcucode text, source_pid bigint, display_name text, house_id uuid, house_no text, community text, volunteer_pid bigint, buckets text[], rank integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with clock as materialized (select (now() at time zone 'Asia/Bangkok')::date as d),
  h as materialized (select * from private.prb_houses_v294(p_scope,p_owner_pid)),
  f as (
    select 'followup:'||f.id,'followup',f.followup_type,case when f.followup_type='elderly9' and f.priority='red' then 'ส่งต่อเจ้าหน้าที่' when f.followup_type='elderly9' then 'เฝ้าระวัง' else 'ติดตามผลคัดกรอง' end||coalesce(' · '||case f.domain_code
        when 'vision' then 'การมองเห็น' when 'urinary' then 'การกลั้นปัสสาวะ' when 'hearing' then 'การได้ยิน' when 'adl' then 'กิจวัตรประจำวัน'
        when 'cognition' then 'ความจำ' when 'depression' then 'อารมณ์เศร้า' when 'mobility' then 'การเคลื่อนไหว/หกล้ม'
        when 'oral' then 'สุขภาพช่องปาก' when 'nutrition' then 'โภชนาการ' else nullif(f.domain_code,'') end,''),
      f.summary,f.priority,null::date,(f.created_at at time zone 'Asia/Bangkok')::date,f.source_pcucode,f.source_pid,f.display_name,
      h.id,f.house_no,f.community,f.volunteer_pid,
      case when f.priority='red' then array['all','urgent'] when f.followup_type='elderly9' then array['watch'] else array['all'] end,
      case when f.priority='red' then 0 when f.followup_type='elderly9' then 6 else 4 end
    from private.screening_followup_scope_v2195(p_scope,p_owner_pid) f
    join public.health_persons p on p.source_pcucode=f.source_pcucode and p.source_pid=f.source_pid
    left join h on h.source_pcucode=p.house_pcucode and h.hcode=p.hcode
  ), r as (
    -- Same people as private.ncd_main_cases_v2201, but a case does not vanish the day after it is due.
    select 'repeat:'||t.id,'repeat',t.kind,case t.kind when 'bp' then 'วัดความดันซ้ำ' else 'เจาะน้ำตาลซ้ำ' end,
      case t.kind when 'bp' then 'ครั้งก่อน '||coalesce(t.sbp::int::text,'–')||'/'||coalesce(t.dbp::int::text,'–')||' มม.ปรอท'
        else 'ครั้งก่อน '||coalesce(t.glucose_mg_dl::int::text,'–')||' มก./ดล.'||case t.glucose_type when 'fasting' then ' (งดอาหาร)' when 'random' then ' (ไม่งดอาหาร)' else '' end end,
      null::text,t.due_on,t.screened_on,t.source_pcucode,t.source_pid,p.display_name,h.id,h.house_no,t.community,h.volunteer_pid,
      case when t.due_on<c.d then array['all','overdue'] when t.due_on=c.d then array['all','today'] else array['all'] end,
      case when t.due_on<c.d then 1 when t.due_on=c.d then 2 else 3 end
    from private.ncd_main_targets_v2201 t cross join clock c
    join public.health_persons p on p.source_pcucode=t.source_pcucode and p.source_pid=t.source_pid
    join h on h.source_pcucode=p.house_pcucode and h.hcode=p.hcode and h.hcode=t.hcode
    where t.active and p.active and p.service_population_eligible and p.jhcis_typelive in (1,3)
      and coalesce(h.house_id_11,'')<>'52010046170' and private.community_key(t.community)=private.community_key(h.community)
      and ((select r_scope from private.prb_scope_v294(p_scope,p_owner_pid)) in ('all','community') or t.owner_pid=h.volunteer_pid)
  ), w as materialized (
    select w.source_pcucode,w.source_pid,w.display_name,w.task_type,w.task_label,w.status,h.id house_id,h.house_no,h.community,h.volunteer_pid
    from public.field_work_items_v200 w join h on h.source_pcucode=w.source_pcucode and h.hcode=w.hcode
  ), s as (
    select 'screen:'||x.task_type||':'||x.source_pcucode||':'||x.source_pid,'screen',x.task_type,x.task_label,
      case x.status when 'partial' then 'ลงไว้บางส่วน ยังไม่ครบ' else 'ยังไม่มีผลในรอบนี้' end,
      null::text,null::date,null::date,x.source_pcucode,x.source_pid,x.display_name,x.house_id,x.house_no,x.community,x.volunteer_pid,array['all','unscreened'],5
    from (
      select * from w where w.task_type in ('ncd','elderly9') and w.status in ('due','partial')
      union all
      select w.source_pcucode,w.source_pid,w.display_name,w.task_type,w.task_label,c.status,w.house_id,w.house_no,w.community,w.volunteer_pid
      from private.child_field_items_v241(p_scope,p_owner_pid,'','',null,0) c join w using(source_pcucode,source_pid,task_type)
      where c.status in ('due','partial')
    ) x
  )
  select * from f union all select * from r union all select * from s
$function$;

CREATE OR REPLACE FUNCTION public.admin_today_v227()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result jsonb; d0 date:=(now() at time zone 'Asia/Bangkok')::date;
begin
 if auth.uid() is null or not exists(select from public.profiles where user_id=auth.uid() and active and role='admin') then raise exception 'ADMIN_REQUIRED' using errcode='42501'; end if;
 with events as (
 select 'open' as kind, f.source_pcucode,f.source_pid,(f.created_at at time zone 'Asia/Bangkok')::date event_day,
 f.status::text code,null::text reason
 from public.screening_followups f where f.status in ('open','in_progress')
 union all
 select 'ncd' as kind, n.source_pcucode,n.source_pid,n.screened_on,n.severity::text,
 null
 from public.health_ncd_screenings n join public.health_screening_target_cache_v2030 c using(source_pcucode,source_pid)
 join public.health_persons a using(source_pcucode,source_pid)
 where c.ncd_target and coalesce(n.record_mode,'production')='production' and n.severity in ('risk','alert','urgent') and date_part('year',age(n.screened_on,a.birth_date))>=35
 union all
 select 'elderly' as kind, e.source_pcucode,e.source_pid,s.screening_date,'observation',e.domain_code
 from public.elderly9_domain_results e join public.screening_sessions s on s.id=e.session_id
 where e.status='observation'
 union all
 select 'child' as kind, d.source_pcucode,d.source_pid,s.screening_date,'needs_further_assessment',concat('อายุ ',d.actual_age_months,' เดือน')
 from public.child_development_screenings d join public.screening_sessions s on s.id=d.session_id
 where d.overall_status='needs_further_assessment'
 union all
 select 'growth' as kind, g.source_pcucode,g.source_pid,s.screening_date,g.interpretation_code,concat(g.weight_kg,' กก. / ',g.height_cm,' ซม.')
 from public.health_growth_screenings g join public.screening_sessions s on s.id=g.session_id
 where g.weight_kg>0 and g.height_cm>0 and g.interpretation_code in ('monitor','needs_followup','reference_unavailable')
), valid as (
 select e.kind,e.code,e.source_pid,e.source_pcucode from events e
 join public.health_persons p using(source_pcucode,source_pid)
 left join public.houses h on h.source_pcucode=p.house_pcucode and h.hcode=p.hcode
 where p.active and p.service_population_eligible and p.jhcis_typelive in (1,3) and h.house_id_11::text is distinct from '52010046170'
 and (kind='open' or event_day between date_trunc('quarter',d0::timestamp)::date and d0)
 )
 select jsonb_build_object('pending_houses',(
 SELECT count(*) FROM public.houses h WHERE h.entry_source='field' AND h.superseded_by IS NULL
 AND h.verification_status NOT IN('verified_jhcis','rejected')),
 'pending_members',(
 SELECT count(*) FROM public.household_member_requests r
 JOIN public.houses h ON h.id=r.house_id
 WHERE r.status IN('pending','needs_correction','verified')
 AND r.linked_person_id IS NULL AND r.linked_person_pcucode IS NULL
 AND r.jhcis_verification_status<>'verified_jhcis'),
 
 'as_of',now(),'day',d0,'stats',(select jsonb_object_agg(k,n) from (
 select case when kind='growth' then kind||':'||code else kind end k,count(distinct (source_pcucode,source_pid)) n from valid group by 1) counts))
 into result;
 return result;
end; $function$;

CREATE OR REPLACE FUNCTION public.admin_followup_report_v227(p_kind text, p_start date, p_end date, p_filter text DEFAULT ''::text, p_community text DEFAULT ''::text, p_search text DEFAULT ''::text, p_page integer DEFAULT 0, p_export boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result jsonb;
begin
 if auth.uid() is null or not exists(select 1 from public.profiles where user_id=auth.uid() and active and role='admin') then raise exception 'ADMIN_REQUIRED' using errcode='42501'; end if;
 if p_kind is null or p_kind not in ('open','ncd','elderly','growth','child') or p_page is null or p_page<0 or p_start is null or p_end is null or p_end<p_start or p_end>(now() at time zone 'Asia/Bangkok')::date or p_end-p_start>365 then raise exception 'INVALID_RANGE'; end if;
 with events as (
 select f.source_pcucode,f.source_pid,(f.created_at at time zone 'Asia/Bangkok')::date event_day,
 f.status::text code,concat_ws(' · ',f.followup_type,f.domain_code,f.summary) reason
 from public.screening_followups f where p_kind='open' and f.status in ('open','in_progress')
 union all
 select n.source_pcucode,n.source_pid,n.screened_on,n.severity::text,
 concat_ws(' · ',case when n.sbp is not null then concat('ความดัน ',n.sbp,'/',n.dbp) end,case when n.glucose_mg_dl is not null then concat('น้ำตาล ',n.glucose_mg_dl) end)
 from public.health_ncd_screenings n join public.health_screening_target_cache_v2030 c using(source_pcucode,source_pid)
 join public.health_persons a using(source_pcucode,source_pid)
 where p_kind='ncd' and c.ncd_target and coalesce(n.record_mode,'production')='production' and n.severity in ('risk','alert','urgent') and date_part('year',age(n.screened_on,a.birth_date))>=35
 union all
 select e.source_pcucode,e.source_pid,s.screening_date,'observation',e.domain_code
 from public.elderly9_domain_results e join public.screening_sessions s on s.id=e.session_id
 where p_kind='elderly' and e.status='observation'
 union all
 select d.source_pcucode,d.source_pid,s.screening_date,'needs_further_assessment',concat('อายุ ',d.actual_age_months,' เดือน')
 from public.child_development_screenings d join public.screening_sessions s on s.id=d.session_id
 where p_kind='child' and d.overall_status='needs_further_assessment'
 union all
 select g.source_pcucode,g.source_pid,s.screening_date,g.interpretation_code,concat(g.weight_kg,' กก. / ',g.height_cm,' ซม.')
 from public.health_growth_screenings g join public.screening_sessions s on s.id=g.session_id
 where p_kind='growth' and g.weight_kg>0 and g.height_cm>0 and g.interpretation_code in ('monitor','needs_followup','reference_unavailable')
), people as (
 select e.source_pcucode,e.source_pid,max(event_day) last_day,
 jsonb_agg(distinct jsonb_build_array(event_day,code,reason)) findings
 from events e where (p_kind='open' or event_day between p_start and p_end) and (p_filter='' or code=p_filter)
 group by 1,2
), matched as materialized (
 select last_day,p.display_name,x.source_pid,jsonb_build_object('name',p.display_name,'pid',x.source_pid,'unit',x.source_pcucode,
 'community',coalesce(nullif(trim(h.community),''),'ยังไม่ระบุชุมชน'),'house',h.house_no,'moo',h.moo,
 'volunteer',h.volunteer_pid,'findings',x.findings) person
from people x join public.health_persons p using(source_pcucode,source_pid)
left join public.houses h on h.source_pcucode=p.house_pcucode and h.hcode=p.hcode
where p.active and p.service_population_eligible and p.jhcis_typelive in (1,3) and h.house_id_11::text is distinct from '52010046170'
 and (p_search='' or strpos(lower(concat_ws(' ',p.display_name,x.source_pid,h.house_no,h.volunteer_pid)),lower(p_search))>0)
 )
 select jsonb_build_object('communities',case when p_page=0 and not p_export then (select jsonb_agg(distinct person->>'community') from matched) end,
 'revision',(select md5(string_agg(md5(person::text),'' order by source_pid,person->>'unit')) from matched where p_community='' or person->>'community'=p_community),
 'total',(select count(*) from matched where p_community='' or person->>'community'=p_community),
 'rows',(select jsonb_agg(person) from (select person from matched where p_community='' or person->>'community'=p_community order by last_day desc,display_name,source_pid,person->>'unit' limit (case when p_export then 300 else 30 end) offset p_page::bigint*(case when p_export then 300 else 30 end)) page_rows)) into result;
 return result;
end; $function$;

CREATE OR REPLACE FUNCTION public.telegram_summary_metrics_20261016(p_as_of timestamp with time zone DEFAULT now())
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 v_at timestamptz:=least(p_as_of,now());
 v_day date;
 v_start timestamptz;
 v_result jsonb;
 v_noon jsonb; v_ncd_ok boolean;
BEGIN
 IF coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'SERVICE_ROLE_REQUIRED' USING ERRCODE='42501'; END IF;
 v_ncd_ok:=coalesce((private.ncd_integrity_v2176((select current_generation from public.report_snapshot_state_v2031 where singleton))->>'passed')::boolean,false);
 v_day:=(v_at AT TIME ZONE 'Asia/Bangkok')::date;
 v_start:=v_day::timestamp AT TIME ZONE 'Asia/Bangkok';
 SELECT jsonb_build_object(
 'as_of',v_at,'day',v_day,'timezone','Asia/Bangkok',
 'houses_added',(
 SELECT count(*) FROM public.houses h
 WHERE h.field_created_at>=v_start AND h.field_created_at<=v_at
 AND h.superseded_by IS NULL AND h.superseded_at IS NULL
 AND h.verification_status='verified_jhcis'),
 'members_completed',(
 SELECT count(DISTINCT (r.linked_person_pcucode,r.linked_person_id))
 FROM public.household_member_requests r
 WHERE r.reviewed_at>=v_start AND r.reviewed_at<=v_at
 AND r.status='verified' AND r.linked_person_id IS NOT NULL AND r.linked_person_pcucode IS NOT NULL),
 'ncd_screened',(
 SELECT count(DISTINCT (n.source_pcucode,n.source_pid)) FROM public.health_ncd_screenings n
 JOIN public.health_persons p USING(source_pcucode,source_pid)
 JOIN public.health_screening_target_cache_v2030 c USING(source_pcucode,source_pid)
 WHERE c.ncd_target AND coalesce(n.record_mode,'production')='production' AND n.screened_on=v_day AND n.recorded_at<=v_at AND p.active
 AND p.service_population_eligible AND p.jhcis_typelive IN(1,3) AND date_part('year',age(v_day,p.birth_date))>=35),
 'ncd_abnormal',(
 SELECT count(DISTINCT (n.source_pcucode,n.source_pid)) FROM public.health_ncd_screenings n
 JOIN public.health_persons p USING(source_pcucode,source_pid)
 JOIN public.health_screening_target_cache_v2030 c USING(source_pcucode,source_pid)
 WHERE c.ncd_target AND coalesce(n.record_mode,'production')='production' AND n.screened_on=v_day AND n.recorded_at<=v_at AND p.active
 AND p.service_population_eligible AND p.jhcis_typelive IN(1,3) AND date_part('year',age(v_day,p.birth_date))>=35
 AND n.severity IN('risk','alert','urgent')),
 'elderly_abnormal',(
 SELECT count(DISTINCT (e.source_pcucode,e.source_pid))
 FROM public.elderly9_domain_results e JOIN public.screening_sessions s ON s.id=e.session_id
 JOIN public.health_persons p ON p.source_pcucode=e.source_pcucode AND p.source_pid=e.source_pid
 WHERE s.screening_date=v_day AND e.assessed_at<=v_at AND e.status='observation'
 AND p.active AND p.service_population_eligible AND p.jhcis_typelive IN(1,3)),
 'pending_houses',(
 SELECT count(*) FROM public.houses h WHERE h.superseded_by IS NULL
 AND h.verification_status NOT IN('verified_jhcis','rejected')),
 'pending_members',(
 SELECT count(*) FROM public.household_member_requests r
 JOIN public.houses h ON h.id=r.house_id
 WHERE r.status IN('pending','needs_correction','verified')
 AND r.linked_person_id IS NULL AND r.linked_person_pcucode IS NULL
 AND r.jhcis_verification_status<>'verified_jhcis'),
 'nightly',coalesce((
 SELECT jsonb_build_object('status',o.status,'started_at',o.started_at,'finished_at',o.finished_at)
 FROM private.nightly_snapshot_outcomes_v2077 o WHERE o.day_bkk=v_day),'{"status":"missing"}'::jsonb),
 'counting_basis','บ้านภาคสนามยืนยันแล้ว; สมาชิกคือคำขอที่เชื่อมสำเร็จ; คัดกรองวันที่วันนี้; ผิดปกติ NCD=risk/alert/urgent, elderly=observation; งานค้าง ณ เวลาตรวจ'
 ) INTO v_result;
 SELECT v_result || jsonb_build_object(
 'child_quarter_start',date_trunc('quarter',v_day::timestamp)::date,
 'child_screened',count(distinct (d.source_pcucode,d.source_pid)) filter(where s.screening_date=v_day),
 'child_follow',count(distinct (d.source_pcucode,d.source_pid)) filter(where s.screening_date=v_day and d.overall_status='needs_further_assessment'),
 'child_q_screened',count(distinct (d.source_pcucode,d.source_pid)),
 'child_q_follow',count(distinct (d.source_pcucode,d.source_pid)) filter(where d.overall_status='needs_further_assessment')
 ) INTO v_result
 FROM public.child_development_screenings d
 JOIN public.screening_sessions s ON s.id=d.session_id
 JOIN public.health_persons p ON p.source_pcucode=d.source_pcucode AND p.source_pid=d.source_pid
 WHERE s.screening_date BETWEEN date_trunc('quarter',v_day::timestamp)::date AND v_day
 AND d.screened_at<=v_at AND d.created_at<=v_at
 AND d.overall_status IN ('preliminary_normal','needs_further_assessment')
 AND p.active AND p.service_population_eligible AND p.jhcis_typelive IN(1,3)
 AND NOT EXISTS (SELECT 1 FROM public.houses h WHERE h.source_pcucode=p.house_pcucode AND h.hcode=p.hcode AND h.house_id_11::text='52010046170');
 SELECT v_result || jsonb_build_object(
 'growth_measured',count(distinct (d.source_pcucode,d.source_pid)) filter(where s.screening_date=v_day),
 'growth_monitor',count(distinct (d.source_pcucode,d.source_pid)) filter(where s.screening_date=v_day and d.interpretation_code='monitor'),
 'growth_needs_followup',count(distinct (d.source_pcucode,d.source_pid)) filter(where s.screening_date=v_day and d.interpretation_code='needs_followup'),
 'growth_reference_unavailable',count(distinct (d.source_pcucode,d.source_pid)) filter(where s.screening_date=v_day and d.interpretation_code='reference_unavailable'),
 'growth_q_measured',count(distinct (d.source_pcucode,d.source_pid)),
 'growth_q_monitor',count(distinct (d.source_pcucode,d.source_pid)) filter(where d.interpretation_code='monitor'),
 'growth_q_needs_followup',count(distinct (d.source_pcucode,d.source_pid)) filter(where d.interpretation_code='needs_followup'),
 'growth_q_reference_unavailable',count(distinct (d.source_pcucode,d.source_pid)) filter(where d.interpretation_code='reference_unavailable')
 ) INTO v_result
 FROM public.health_growth_screenings d
 JOIN public.screening_sessions s ON s.id=d.session_id
 JOIN public.health_persons p ON p.source_pcucode=d.source_pcucode AND p.source_pid=d.source_pid
 WHERE s.screening_date BETWEEN date_trunc('quarter',v_day::timestamp)::date AND v_day
 AND d.screened_at<=v_at AND d.created_at<=v_at
 AND d.weight_kg>0 AND d.height_cm>0
 AND p.active AND p.service_population_eligible AND p.jhcis_typelive IN(1,3)
 AND NOT EXISTS (SELECT 1 FROM public.houses h WHERE h.source_pcucode=p.house_pcucode AND h.hcode=p.hcode AND h.house_id_11::text='52010046170');
 SELECT snapshot INTO v_noon FROM private.telegram_summary_deliveries_20261016
 WHERE summary_date=v_day AND period='noon' AND status='sent';
 RETURN v_result||private.telegram_summary_extra_v288(v_day,v_at,v_ncd_ok)||jsonb_build_object('noon_baseline',v_noon);
END;
$function$;

CREATE OR REPLACE FUNCTION private.telegram_summary_extra_v288(p_day date, p_at timestamp with time zone, p_ncd_ok boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_start timestamptz:=p_day::timestamp at time zone 'Asia/Bangkok';
  v_prev date:=p_day-1;
  v_since timestamptz;
  v_out jsonb;
begin
  select max((d.snapshot->>'as_of')::timestamptz) into v_since
  from private.telegram_summary_deliveries_20261016 d where d.summary_date=v_prev and d.status='sent';
  v_since:=coalesce(v_since,v_prev::timestamp at time zone 'Asia/Bangkok');

  v_out:=jsonb_build_object(
    'ncd_ok',p_ncd_ok,
    'ncd_urgent',(select count(distinct (n.source_pcucode,n.source_pid)) from public.health_ncd_screenings n
      where n.screened_on=p_day and n.recorded_at<=p_at and n.severity='urgent' and coalesce(n.record_mode,'production')='production'),
    'elderly_urgent',(select count(distinct (s.source_pcucode,s.source_pid)) from public.notifications n
      join public.screening_sessions s on s.id::text=n.metadata->>'session_id'
      where n.admin_only and n.created_at>=v_start and n.created_at<=p_at and n.event_type='elderly9.urgent'),
    'late_since',v_since,
    'late_houses',(select count(*) from public.houses h where h.field_created_at>v_since and h.field_created_at<v_start
      and h.superseded_by is null and h.superseded_at is null and h.verification_status='verified_jhcis'),
    'late_members',(select count(distinct (r.linked_person_pcucode,r.linked_person_id)) from public.household_member_requests r
      where r.reviewed_at>v_since and r.reviewed_at<v_start and r.status='verified'
      and r.linked_person_id is not null and r.linked_person_pcucode is not null));

  -- "late" = the day's people minus the people the last summary already counted.
  select v_out||jsonb_build_object(
    'late_ncd_screened',count(*) filter(where q.first_at>v_since),
    'late_ncd_abnormal',count(*) filter(where q.first_abnormal>v_since))
  into v_out from (
    select min(n.recorded_at) first_at,min(n.recorded_at) filter(where n.severity in('risk','alert','urgent')) first_abnormal
    from public.health_ncd_screenings n
    join public.health_persons p using(source_pcucode,source_pid)
    join public.health_screening_target_cache_v2030 c using(source_pcucode,source_pid)
    where c.ncd_target and coalesce(n.record_mode,'production')='production' and n.screened_on=v_prev
      and p.active and p.service_population_eligible and p.jhcis_typelive in(1,3)
      and date_part('year',age(v_prev,p.birth_date))>=35
    group by n.source_pcucode,n.source_pid) q;

  select v_out||jsonb_build_object('late_elderly_abnormal',count(*) filter(where q.first_at>v_since))
  into v_out from (
    select min(e.assessed_at) first_at
    from public.elderly9_domain_results e join public.screening_sessions s on s.id=e.session_id
    join public.health_persons p on p.source_pcucode=e.source_pcucode and p.source_pid=e.source_pid
    where s.screening_date=v_prev and e.status='observation'
      and p.active and p.service_population_eligible and p.jhcis_typelive in(1,3)
    group by e.source_pcucode,e.source_pid) q;

  select v_out||jsonb_build_object('late_child_screened',count(distinct (d.source_pcucode,d.source_pid)))
  into v_out from public.child_development_screenings d
  join public.screening_sessions s on s.id=d.session_id
  join public.health_persons p on p.source_pcucode=d.source_pcucode and p.source_pid=d.source_pid
  where s.screening_date=v_prev and d.created_at>v_since
    and d.overall_status in ('preliminary_normal','needs_further_assessment')
    and p.active and p.service_population_eligible and p.jhcis_typelive in(1,3);

  select v_out||jsonb_build_object('late_growth_measured',count(distinct (d.source_pcucode,d.source_pid)))
  into v_out from public.health_growth_screenings d
  join public.screening_sessions s on s.id=d.session_id
  join public.health_persons p on p.source_pcucode=d.source_pcucode and p.source_pid=d.source_pid
  where s.screening_date=v_prev and d.created_at>v_since and d.weight_kg>0 and d.height_cm>0
    and p.active and p.service_population_eligible and p.jhcis_typelive in(1,3);

  if not p_ncd_ok then
    v_out:=v_out||'{"ncd_screened":null,"ncd_abnormal":null,"late_ncd_screened":null,"late_ncd_abnormal":null}'::jsonb;
  end if;
  return v_out;
end;
$function$;

drop trigger if exists stamp_known_flags_v306 on public.health_persons;
commit;
-- Only when the columns are to go as well (the sync program must have stopped sending them first):
-- alter table public.health_persons drop column dm_before_fy,drop column ht_before_fy,drop column known_flags_fy;
-- alter table public.health_screening_target_cache_v2030 drop column elderly9_target;
-- drop function private.stamp_known_flags_v306(),private.waiting_age_text_v306(text,date);
