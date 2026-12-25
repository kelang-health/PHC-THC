-- Telegram completeness, no polling added:
-- 1) urgent screening results go to Telegram at once (no name, PID or community)
-- 2) the noon summary carries what was recorded after yesterday's last summary
-- 3) an NCD integrity mismatch no longer blocks the whole summary
-- 4) dispatch runs 2 minutes after the hourly scan; the scan looks back a full hour

create or replace function private.emit_admin_notification_v190(p_event_type text, p_severity text, p_title text, p_body text, p_action_path text default ''::text, p_metadata jsonb default '{}'::jsonb, p_telegram boolean default true)
 returns uuid language plpgsql security definer set search_path to ''
as $function$
declare
  v_id uuid;
  v_send boolean:=coalesce(p_telegram,true);
  v_meta jsonb:=coalesce(p_metadata,'{}'::jsonb);
begin
  if not private.safe_notification_text_v190(p_title) or not private.safe_notification_text_v190(p_body) then
    raise exception 'UNSAFE_NOTIFICATION_CONTENT';
  end if;
  if p_severity='critical' and p_event_type='elderly9.urgent' then
    -- The same answer saved again within a day is one message, not several.
    v_send:=not exists(
      select 1 from public.notifications n
      join private.notification_outbox_v190 o on o.notification_id=n.id and o.channel='telegram'
      where n.admin_only and n.created_at>now()-interval '24 hours'
        and n.event_type=p_event_type and n.metadata=v_meta);
  elsif not (p_severity='critical' and p_event_type='health.urgent')
     and coalesce(p_event_type,'') like any(array['member_request.%','house.%','health.%','elderly9.%','screening.%']) then
    v_send:=false;
  end if;
  insert into public.notifications(event_type,severity,admin_only,title,body,action_path,metadata)
  values(left(coalesce(p_event_type,'system.event'),80),
         case when p_severity in ('info','success','warning','alert','critical') then p_severity else 'warning' end,
         true,left(coalesce(p_title,'OSM-PHC'),160),left(coalesce(p_body,''),500),
         left(coalesce(p_action_path,''),300),v_meta)
  returning id into v_id;
  if coalesce(v_send,false) then
    insert into private.notification_outbox_v190(notification_id,channel)
    values(v_id,'telegram') on conflict do nothing;
  end if;
  return v_id;
end;
$function$;
revoke all on function private.emit_admin_notification_v190(text,text,text,text,text,jsonb,boolean) from public,anon,authenticated;

create or replace function private.notify_urgent_ncd_v190()
 returns trigger language plpgsql security definer set search_path to ''
as $function$
begin
  if new.severity in ('alert','urgent') then
    perform private.emit_admin_notification_v190('health.urgent',case when new.severity='urgent' then 'critical' else 'alert' end,
      case when new.severity='urgent' then 'OSM-PHC: พบผลคัดกรองระดับเร่งด่วน' else 'OSM-PHC: พบผลคัดกรองที่ต้องติดตาม' end,
      case when new.severity='urgent' then 'มีผลคัดกรอง NCD ระดับเร่งด่วน 1 ราย กรุณาเปิดระบบเพื่อดูรายละเอียดและติดต่อโดยเร็ว'
        else 'มีผลคัดกรองที่ต้องติดตามในพื้นที่ กรุณาเปิดระบบเพื่อดูรายละเอียด' end,'?panel=health',
      jsonb_build_object('screening_id',new.id,'severity',new.severity),coalesce(new.record_mode,'production')='production');
  end if;
  return new;
end;
$function$;

-- Urgent people today, and work recorded after yesterday's last delivered summary.
create or replace function private.telegram_summary_extra_v288(p_day date,p_at timestamptz,p_ncd_ok boolean)
 returns jsonb language plpgsql stable security definer set search_path to ''
as $function$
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
revoke all on function private.telegram_summary_extra_v288(date,timestamptz,boolean) from public,anon,authenticated;

do $patch$
declare v_def text; v_old text; v_new text;
begin
  -- Metrics: remember the integrity result instead of stopping; add the extra figures.
  v_def:=pg_get_functiondef('public.telegram_summary_metrics_20261016(timestamptz)'::regprocedure);
  v_old:=$q$ IF NOT coalesce((private.ncd_integrity_v2176((select current_generation from public.report_snapshot_state_v2031 where singleton))->>'passed')::boolean,false) THEN RAISE EXCEPTION 'NCD_INTEGRITY_FAILED'; END IF;$q$;
  v_new:=$q$ v_ncd_ok:=coalesce((private.ncd_integrity_v2176((select current_generation from public.report_snapshot_state_v2031 where singleton))->>'passed')::boolean,false);$q$;
  if strpos(v_def,v_old)=0 then raise exception 'METRICS_INTEGRITY_LINE_CHANGED'; end if;
  v_def:=replace(v_def,v_old,v_new);
  if strpos(v_def,' v_noon jsonb;')=0 then raise exception 'METRICS_DECLARE_CHANGED'; end if;
  v_def:=replace(v_def,' v_noon jsonb;',' v_noon jsonb; v_ncd_ok boolean;');
  v_old:=$q$RETURN v_result||jsonb_build_object('noon_baseline',v_noon);$q$;
  if strpos(v_def,v_old)=0 then raise exception 'METRICS_RETURN_CHANGED'; end if;
  v_def:=replace(v_def,v_old,$q$RETURN v_result||private.telegram_summary_extra_v288(v_day,v_at,v_ncd_ok)||jsonb_build_object('noon_baseline',v_noon);$q$);
  execute v_def;

  -- Delivery: give NCD figures 15 minutes to settle, then send without them.
  v_def:=pg_get_functiondef('public.telegram_summary_delivery_20261016(text,text,text,text)'::regprocedure);
  v_old:=$q$v_snapshot:=coalesce(v_row.snapshot,public.telegram_summary_metrics_20261016());$q$;
  if strpos(v_def,v_old)=0 then raise exception 'DELIVERY_SNAPSHOT_LINE_CHANGED'; end if;
  v_def:=replace(v_def,v_old,v_old||$q$
   IF v_row.snapshot IS NULL AND v_minute<15 AND (v_snapshot->>'ncd_ok')='false' THEN RETURN jsonb_build_object('ok',true,'skipped','waiting_ncd_check'); END IF;$q$);
  execute v_def;

  -- Hourly scan: every failed job since the previous scan, by name.
  v_def:=pg_get_functiondef('private.performance_monitor_scan_v2067()'::regprocedure);
  v_old:='select count(*)::int into v_cron_fail';
  if strpos(v_def,v_old)=0 or strpos(v_def,$q$interval '15 minutes'$q$)=0
     or strpos(v_def,'v_cron_fail integer:=0;')=0
     or strpos(v_def,$q$format('พบ Cron job สถานะ failed %s ครั้งใน 15 นาทีล่าสุด',v_cron_fail)$q$)=0
    then raise exception 'PERFORMANCE_SCAN_CHANGED'; end if;
  v_def:=replace(v_def,'v_cron_fail integer:=0;','v_cron_fail integer:=0; v_cron_names text;');
  v_def:=replace(v_def,v_old,$q$select count(*)::int,string_agg(distinct j.jobname,', ') into v_cron_fail,v_cron_names$q$);
  v_def:=replace(v_def,$q$interval '15 minutes'$q$,$q$interval '60 minutes'$q$);
  v_def:=replace(v_def,$q$format('พบ Cron job สถานะ failed %s ครั้งใน 15 นาทีล่าสุด',v_cron_fail)$q$,
    $q$format('งานอัตโนมัติล้มเหลว %s ครั้งใน 1 ชั่วโมงล่าสุด: %s',v_cron_fail,left(coalesce(v_cron_names,'-'),300))$q$);
  v_def:=replace(v_def,$q$'cron_failed_15m'$q$,$q$'cron_failed_60m'$q$);
  execute v_def;
end;
$patch$;

-- The scan runs at minute 7. The job still makes no network call when nothing is due.
select cron.alter_job(jobid,schedule:='9 * * * *') from cron.job where jobname='osm-phc-telegram-dispatch-v2066';
