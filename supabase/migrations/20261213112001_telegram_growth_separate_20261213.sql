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
 v_noon jsonb;
BEGIN
 IF coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'SERVICE_ROLE_REQUIRED' USING ERRCODE='42501'; END IF;
 IF NOT coalesce((private.ncd_integrity_v2176((select current_generation from public.report_snapshot_state_v2031 where singleton))->>'passed')::boolean,false) THEN RAISE EXCEPTION 'NCD_INTEGRITY_FAILED'; END IF;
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
 RETURN v_result||jsonb_build_object('noon_baseline',v_noon);
END;
$function$;
