
-- A. Fix the two exposed worklist views without changing their columns or API paths.
-- PostgreSQL will now apply the caller's RLS instead of the view owner's privileges.
ALTER VIEW public.health_person_worklist_active_v1841 SET (security_invoker=true);
ALTER VIEW public.health_screening_target_worklist_v2026 SET (security_invoker=true);

REVOKE ALL ON TABLE public.health_person_worklist_active_v1841 FROM anon;
REVOKE ALL ON TABLE public.health_screening_target_worklist_v2026 FROM anon;
GRANT SELECT ON TABLE public.health_person_worklist_active_v1841 TO authenticated;
GRANT SELECT ON TABLE public.health_screening_target_worklist_v2026 TO authenticated;

-- B. Defence in depth: no SECURITY DEFINER RPC is callable by PUBLIC or anon.
-- Keep existing authenticated/service_role grants unchanged.
DO $hardening$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS signature
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.prosecdef
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', r.signature);
  END LOOP;
END
$hardening$;

-- C. Make the v2 NCD compatibility wrapper enforce authentication explicitly.
-- The canonical function still performs the full person/house scope validation.
CREATE OR REPLACE FUNCTION public.save_health_ncd_screening_v2(
  p_source_pcucode text,
  p_source_pid bigint,
  p_screened_on date,
  p_weight_kg numeric,
  p_height_cm numeric,
  p_waist_cm numeric,
  p_sbp integer,
  p_dbp integer,
  p_glucose_mg_dl integer,
  p_glucose_type text,
  p_danger_symptoms boolean,
  p_smoking_frequency text,
  p_alcohol_frequency text,
  p_exercise_frequency text,
  p_note text,
  p_request_id uuid
)
RETURNS public.health_ncd_screenings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
declare
  v_row public.health_ncd_screenings;
  v_smoker boolean;
  v_alcohol boolean;
  v_exercise_ok boolean;
  v_smoke text := coalesce(p_smoking_frequency,'');
  v_alcohol_text text := coalesce(p_alcohol_frequency,'');
  v_exercise text := coalesce(p_exercise_frequency,'');
begin
  if auth.uid() is null or private.current_role() is null then
    raise exception 'AUTH_REQUIRED' using errcode='42501';
  end if;

  if v_smoke not in (
    'ไม่สูบ','1-5 มวน/วัน','6-10 มวน/วัน','มากกว่า 10 มวน/วัน',
    '1-5 มวนต่อวัน','6-10 มวนต่อวัน','มากกว่า 10 มวนต่อวัน'
  ) then raise exception 'invalid smoking frequency'; end if;

  if v_alcohol_text not in (
    'ไม่ดื่ม','1-2 ครั้ง/สัปดาห์','3-5 ครั้ง/สัปดาห์','ทุกวัน',
    '1-2 ครั้งต่อสัปดาห์','3-5 ครั้งต่อสัปดาห์'
  ) then raise exception 'invalid alcohol frequency'; end if;

  if v_exercise not in (
    'อย่างน้อย 3 ครั้ง/สัปดาห์','1-2 ครั้ง/สัปดาห์','ไม่ได้ออกกำลังกาย',
    'เพียงพอ','1-2 ครั้งต่อสัปดาห์'
  ) then raise exception 'invalid exercise frequency'; end if;

  v_smoker := v_smoke <> 'ไม่สูบ';
  v_alcohol := v_alcohol_text <> 'ไม่ดื่ม';
  v_exercise_ok := v_exercise in ('อย่างน้อย 3 ครั้ง/สัปดาห์','เพียงพอ');

  v_row := public.save_health_ncd_screening(
    p_source_pcucode,p_source_pid,p_screened_on,
    p_weight_kg,p_height_cm,p_waist_cm,p_sbp,p_dbp,p_glucose_mg_dl,
    p_glucose_type,p_danger_symptoms,v_smoker,v_alcohol,v_exercise_ok,
    p_note,p_request_id
  );

  update public.health_ncd_screenings
  set smoking_frequency=v_smoke,
      alcohol_frequency=v_alcohol_text,
      exercise_frequency=v_exercise,
      calculation_version='osm-health-ncd-1.8.1'
  where id=v_row.id
  returning * into v_row;

  return v_row;
end;
$function$;

REVOKE ALL ON FUNCTION public.save_health_ncd_screening_v2(
  text,bigint,date,numeric,numeric,numeric,integer,integer,integer,text,boolean,text,text,text,text,uuid
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_health_ncd_screening_v2(
  text,bigint,date,numeric,numeric,numeric,integer,integer,integer,text,boolean,text,text,text,text,uuid
) TO authenticated, service_role;

-- D. Extend the existing security monitor with privilege-escalation checks.
CREATE OR REPLACE FUNCTION private.security_monitor_scan_v2066()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
declare
  v_out_scope integer:=0;
  v_dup_pid integer:=0;
  v_orphan_house integer:=0;
  v_locked integer:=0;
  v_review integer:=0;
  v_pending integer:=0;

  v_secdef_auth integer:=0;
  v_secdef_anon integer:=0;
  v_secdef_public integer:=0;
  v_secdef_missing_path integer:=0;
  v_admin_unguarded integer:=0;
  v_definer_views integer:=0;
begin
  select count(*)::int into v_out_scope
  from public.health_persons
  where active=true
    and (coalesce(jhcis_typelive,0) not in (1,3) or coalesce(service_population_eligible,false)=false);

  select count(*)::int into v_dup_pid
  from (
    select volunteer_pid
    from public.profiles
    where active=true and role in ('user','staff') and volunteer_pid is not null
    group by volunteer_pid
    having count(*)>1
  ) x;

  select count(*)::int into v_orphan_house
  from public.houses h
  where h.superseded_at is null
    and h.superseded_by is null
    and h.volunteer_pid is not null
    and not exists(
      select 1 from public.volunteers v
      where v.source_pid=h.volunteer_pid and v.active=true
    );

  select count(*)::int into v_locked
  from public.login_security_state
  where locked_until>now();

  select count(*) filter(where verification_status='review_required')::int,
         count(*) filter(where verification_status='pending_jhcis_create')::int
  into v_review,v_pending
  from public.houses
  where superseded_at is null and superseded_by is null;

  with f as (
    select p.oid,p.proname,p.proconfig,pg_get_functiondef(p.oid) def
    from pg_proc p
    join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.prosecdef
  )
  select
    count(*) filter(where has_function_privilege('authenticated',oid,'EXECUTE'))::int,
    count(*) filter(where has_function_privilege('anon',oid,'EXECUTE'))::int,
    count(*) filter(where has_function_privilege('public',oid,'EXECUTE'))::int,
    count(*) filter(where proconfig is null or not exists(
      select 1
      from unnest(coalesce(proconfig,array[]::text[])) x
      where x like 'search_path=%'
    ))::int,
    count(*) filter(
      where proname like 'admin_%'
        and has_function_privilege('authenticated',oid,'EXECUTE')
        and not (
          def ~* 'ADMIN_REQUIRED'
          or def ~* 'current_role\s*\(\)\s*<>\s*''admin'''
          or def ~* 'current_role\s*\(\)\s*=\s*''admin'''
        )
    )::int
  into v_secdef_auth,v_secdef_anon,v_secdef_public,v_secdef_missing_path,v_admin_unguarded
  from f;

  select count(*)::int into v_definer_views
  from pg_class c
  join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public'
    and c.relkind='v'
    and not ('security_invoker=true'=any(coalesce(c.reloptions,array[]::text[])));

  perform private.security_monitor_record_v2066(
    'population_out_of_scope_active','critical',v_out_scope,v_out_scope>0,
    '🔴 พบประชากรนอกนิยามยัง Active บน Cloud',
    format('พบ %s รายที่ไม่ผ่านนิยาม Type 1/3 + service population แต่ยัง active ต้องตรวจ Full Sync',v_out_scope),
    '',
    jsonb_build_object('definition','typelive 1/3 + nation 99')
  );

  perform private.security_monitor_record_v2066(
    'duplicate_active_volunteer_pid','critical',v_dup_pid,v_dup_pid>0,
    '🔴 พบ volunteer_pid ซ้ำในบัญชี Active',
    format('พบ %s PID ที่ถูกผูกกับบัญชี user/staff Active มากกว่า 1 บัญชี',v_dup_pid),
    '',
    '{}'::jsonb
  );

  perform private.security_monitor_record_v2066(
    'orphan_house_assignment','alert',v_orphan_house,v_orphan_house>0,
    '🟠 พบบ้านผูกกับ อสม.ที่ไม่ Active',
    format('พบ %s บ้านปัจจุบันที่ volunteer_pid ไม่ตรงกับทะเบียน อสม. Active',v_orphan_house),
    '',
    '{}'::jsonb
  );

  perform private.security_monitor_record_v2066(
    'account_locked','alert',v_locked,v_locked>0,
    '🟠 มีบัญชีถูกล็อกจากการ Login ผิดซ้ำ',
    format('ขณะนี้มี %s บัญชีอยู่ในสถานะล็อกชั่วคราว',v_locked),
    '',
    '{}'::jsonb
  );

  perform private.security_monitor_record_v2066(
    'secdef_anon_or_public_execute','critical',v_secdef_anon+v_secdef_public,
    (v_secdef_anon+v_secdef_public)>0,
    '🔴 SECURITY DEFINER เปิดให้ Anonymous/Public',
    format('anon=%s, public=%s; ต้อง revoke ทันที',v_secdef_anon,v_secdef_public),
    '',
    jsonb_build_object('anon',v_secdef_anon,'public',v_secdef_public)
  );

  perform private.security_monitor_record_v2066(
    'secdef_missing_fixed_search_path','critical',v_secdef_missing_path,
    v_secdef_missing_path>0,
    '🔴 SECURITY DEFINER ไม่มี fixed search_path',
    format('พบ %s ฟังก์ชันที่ต้องตรวจ search_path',v_secdef_missing_path),
    '',
    '{}'::jsonb
  );

  perform private.security_monitor_record_v2066(
    'admin_secdef_guard_missing','critical',v_admin_unguarded,
    v_admin_unguarded>0,
    '🔴 Admin RPC ขาด guard ภายใน',
    format('พบ %s admin RPC ที่ authenticated เรียกได้แต่ไม่พบ admin guard',v_admin_unguarded),
    '',
    '{}'::jsonb
  );

  perform private.security_monitor_record_v2066(
    'security_definer_views_public_schema','alert',v_definer_views,
    v_definer_views>0,
    '🟠 Public view ยังทำงานแบบ owner privilege',
    format('พบ %s public view ที่ยังไม่ได้ตั้ง security_invoker=true',v_definer_views),
    '',
    '{}'::jsonb
  );

  return jsonb_build_object(
    'ok',true,
    'out_of_scope_active',v_out_scope,
    'duplicate_active_volunteer_pid',v_dup_pid,
    'orphan_house_assignment',v_orphan_house,
    'locked_accounts',v_locked,
    'cloud_sync_stale',0,
    'cloud_sync_mode','manual_admin_only',
    'review_required_houses',v_review,
    'pending_jhcis_create_houses',v_pending,
    'secdef_authenticated',v_secdef_auth,
    'secdef_anon',v_secdef_anon,
    'secdef_public',v_secdef_public,
    'secdef_missing_fixed_search_path',v_secdef_missing_path,
    'admin_secdef_guard_missing',v_admin_unguarded,
    'security_definer_views',v_definer_views,
    'checked_at',now()
  );
end;
$function$;
