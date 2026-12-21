
CREATE TABLE IF NOT EXISTS private.telegram_policy_backup_20261016(
 key text PRIMARY KEY, original jsonb NOT NULL, captured_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE private.telegram_policy_backup_20261016 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.telegram_policy_backup_20261016 FROM PUBLIC,anon,authenticated;
INSERT INTO private.telegram_policy_backup_20261016(key,original)
SELECT 'function:'||n.nspname||'.'||p.proname,to_jsonb(pg_get_functiondef(p.oid))
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='private' AND p.proname IN ('emit_admin_notification_v190','invoke_daily_admin_summary_v2136')
ON CONFLICT DO NOTHING;
INSERT INTO private.telegram_policy_backup_20261016(key,original)
SELECT 'cron:'||jobid,to_jsonb(j) FROM cron.job j WHERE jobid IN(4,6,12) ON CONFLICT DO NOTHING;
CREATE OR REPLACE FUNCTION private.emit_admin_notification_v190(p_event_type text, p_severity text, p_title text, p_body text, p_action_path text DEFAULT ''::text, p_metadata jsonb DEFAULT '{}'::jsonb, p_telegram boolean DEFAULT true)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid;
begin
  if not private.safe_notification_text_v190(p_title) or not private.safe_notification_text_v190(p_body) then
    raise exception 'UNSAFE_NOTIFICATION_CONTENT';
  end if;
  insert into public.notifications(event_type,severity,admin_only,title,body,action_path,metadata)
  values(left(coalesce(p_event_type,'system.event'),80),
         case when p_severity in ('info','success','warning','alert','critical') then p_severity else 'warning' end,
         true,left(coalesce(p_title,'OSM-PHC'),160),left(coalesce(p_body,''),500),
         left(coalesce(p_action_path,''),300),coalesce(p_metadata,'{}'::jsonb))
  returning id into v_id;
  if coalesce(p_telegram,true)
     and not (coalesce(p_event_type,'') like any(array['member_request.%','house.%','health.%','elderly9.%','screening.%'])) then
    insert into private.notification_outbox_v190(notification_id,channel)
    values(v_id,'telegram') on conflict do nothing;
  end if;
  return v_id;
end;
$function$;

CREATE TABLE private.telegram_summary_deliveries_20261016(
 summary_date date NOT NULL,
 period text NOT NULL CHECK(period IN('noon','evening')),
 status text NOT NULL CHECK(status IN('sending','sent','failed')),
 claimed_at timestamptz NOT NULL DEFAULT now(),
 sent_at timestamptz,
 snapshot jsonb NOT NULL,
 delivered_chat_ids text[] NOT NULL DEFAULT '{}',
 last_error text,
 PRIMARY KEY(summary_date,period));
ALTER TABLE private.telegram_summary_deliveries_20261016 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.telegram_summary_deliveries_20261016 FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.telegram_summary_metrics_20261016(p_as_of timestamptz DEFAULT now())
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $fn$
DECLARE
 v_at timestamptz:=least(p_as_of,now());
 v_day date;
 v_start timestamptz;
 v_result jsonb;
 v_noon jsonb;
BEGIN
 IF coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'SERVICE_ROLE_REQUIRED' USING ERRCODE='42501'; END IF;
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
 WHERE n.screened_on=v_day AND n.recorded_at<=v_at AND p.active
 AND p.service_population_eligible AND p.jhcis_typelive IN(1,3) AND date_part('year',age(v_day,p.birth_date))>=35),
 'ncd_abnormal',(
 SELECT count(DISTINCT (n.source_pcucode,n.source_pid)) FROM public.health_ncd_screenings n
 JOIN public.health_persons p USING(source_pcucode,source_pid)
 WHERE n.screened_on=v_day AND n.recorded_at<=v_at AND p.active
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
 SELECT snapshot INTO v_noon FROM private.telegram_summary_deliveries_20261016
 WHERE summary_date=v_day AND period='noon' AND status='sent';
 RETURN v_result||jsonb_build_object('noon_baseline',v_noon);
END;
$fn$;
REVOKE ALL ON FUNCTION public.telegram_summary_metrics_20261016(timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_summary_metrics_20261016(timestamptz) TO service_role;

CREATE OR REPLACE FUNCTION public.telegram_summary_delivery_20261016(
 p_period text,p_action text,p_chat_id text DEFAULT NULL,p_error text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $fn$
DECLARE
 v_day date:=(now() AT TIME ZONE 'Asia/Bangkok')::date;
 v_hour int:=extract(hour FROM now() AT TIME ZONE 'Asia/Bangkok');
 v_minute int:=extract(minute FROM now() AT TIME ZONE 'Asia/Bangkok');
 v_row private.telegram_summary_deliveries_20261016%rowtype;
 v_snapshot jsonb;
BEGIN
 IF coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'SERVICE_ROLE_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_period NOT IN('noon','evening') OR p_action NOT IN('claim','recipient_sent','complete','failed') THEN RAISE EXCEPTION 'INVALID_ACTION'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('telegram-summary-'||v_day||'-'||p_period));
 SELECT * INTO v_row FROM private.telegram_summary_deliveries_20261016 WHERE summary_date=v_day AND period=p_period FOR UPDATE;
 IF p_action='claim' THEN
   IF v_hour<>(CASE WHEN p_period='noon' THEN 12 ELSE 18 END) OR v_minute>20 THEN RETURN jsonb_build_object('ok',true,'skipped','outside_delivery_window'); END IF;
   IF v_row.status='sent' THEN RETURN jsonb_build_object('ok',true,'skipped','already_sent'); END IF;
   IF v_row.status='sending' AND v_row.claimed_at>now()-interval '10 minutes' THEN RETURN jsonb_build_object('ok',true,'skipped','busy'); END IF;
   v_snapshot:=coalesce(v_row.snapshot,public.telegram_summary_metrics_20261016());
   INSERT INTO private.telegram_summary_deliveries_20261016(summary_date,period,status,snapshot)
   VALUES(v_day,p_period,'sending',v_snapshot)
   ON CONFLICT(summary_date,period) DO UPDATE SET status='sending',claimed_at=now(),last_error=NULL;
   SELECT * INTO v_row FROM private.telegram_summary_deliveries_20261016 WHERE summary_date=v_day AND period=p_period;
   RETURN jsonb_build_object('ok',true,'snapshot',v_row.snapshot,'delivered_chat_ids',v_row.delivered_chat_ids);
 END IF;
 IF v_row.summary_date IS NULL THEN RAISE EXCEPTION 'DELIVERY_NOT_CLAIMED'; END IF;
 IF p_action='recipient_sent' THEN
   IF p_chat_id IS NULL THEN RAISE EXCEPTION 'CHAT_REQUIRED'; END IF;
   UPDATE private.telegram_summary_deliveries_20261016 SET delivered_chat_ids=
     CASE WHEN p_chat_id=ANY(delivered_chat_ids) THEN delivered_chat_ids ELSE array_append(delivered_chat_ids,p_chat_id) END
   WHERE summary_date=v_day AND period=p_period;
 ELSIF p_action='complete' THEN
   UPDATE private.telegram_summary_deliveries_20261016 SET status='sent',sent_at=now(),last_error=NULL
   WHERE summary_date=v_day AND period=p_period;
 ELSE
   UPDATE private.telegram_summary_deliveries_20261016 SET status='failed',last_error=left(p_error,300)
   WHERE summary_date=v_day AND period=p_period;
 END IF;
 RETURN jsonb_build_object('ok',true);
END;
$fn$;
REVOKE ALL ON FUNCTION public.telegram_summary_delivery_20261016(text,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_summary_delivery_20261016(text,text,text,text) TO service_role;

UPDATE private.notification_outbox_v190 o SET status='cancelled',last_error='Suppressed by Telegram digest policy 2026-10-16'
FROM public.notifications n WHERE n.id=o.notification_id AND o.channel='telegram'
AND o.status IN('queued','failed') AND n.event_type LIKE ANY(ARRAY['member_request.%','house.%','health.%','elderly9.%','screening.%']);
