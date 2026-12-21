-- Additive reporting only. No tables, auth flows, task status rules, or schedules change.
CREATE FUNCTION private.admin_ops_work_events_v236(p_lo timestamptz,p_hi timestamptz,p_community text)
RETURNS TABLE(operator_id uuid,created_at timestamptz,entity text,action text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO '' AS $$
  SELECT a.operator_id,a.created_at,a.entity::text,a.action::text
  FROM public.health_audit_log a JOIN public.profiles p ON p.user_id=a.operator_id
  WHERE p.active AND (p_community='' OR 'c:'||private.community_key(p.community)=p_community)
    AND a.created_at>=p_lo AND a.created_at<p_hi
    AND a.action IN ('CREATE','UPSERT','UPDATE','REVIEW','SERVICE_LINK');
$$;
REVOKE ALL ON FUNCTION private.admin_ops_work_events_v236(timestamptz,timestamptz,text) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.admin_ops_usage_v236(p_start date,p_end date,p_community text DEFAULT '')
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE d date := (now() AT TIME ZONE 'Asia/Bangkok')::date; lo timestamptz; hi timestamptz; result jsonb;
BEGIN
 IF auth.uid() IS NULL OR private.current_role() IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'ADMIN_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_start IS NULL OR p_end IS NULL OR p_start>p_end OR p_end>d OR p_start<d-92 OR p_community IS NULL OR length(p_community)>180 THEN RAISE EXCEPTION 'INVALID_FILTER' USING ERRCODE='22023'; END IF;
 lo:=p_start::timestamp AT TIME ZONE 'Asia/Bangkok'; hi:=(p_end+1)::timestamp AT TIME ZONE 'Asia/Bangkok';
 WITH members AS MATERIALIZED (SELECT user_id FROM public.profiles WHERE active AND (p_community='' OR 'c:'||private.community_key(community)=p_community)),
 sessions AS MATERIALIZED (SELECT s.user_id,(s.created_at AT TIME ZONE 'Asia/Bangkok')::date AS stat_date FROM auth.sessions s JOIN members m USING(user_id) WHERE s.created_at>=lo AND s.created_at<hi),
 activity AS MATERIALIZED (
 SELECT a.operator_id,(a.created_at AT TIME ZONE 'Asia/Bangkok')::date AS stat_date,
 CASE WHEN a.entity='health_ncd_screening' THEN 'บันทึกคัดกรอง NCD'
 WHEN a.entity IN ('elderly9_community_screening','elderly9_basic_health') THEN 'บันทึกประเมินผู้สูงอายุ'
 WHEN a.entity='household_member_request' AND a.action='REVIEW' THEN 'ตรวจคำขอสมาชิกบ้าน'
 WHEN a.entity='household_member_request' AND a.action='SERVICE_LINK' THEN 'เชื่อมสมาชิกบ้าน'
 WHEN a.entity='household_member_request' AND a.action='CREATE' THEN 'ส่งคำขอสมาชิกบ้าน'
 ELSE 'บันทึกงานอื่นที่ระบบตรวจสอบไว้' END label
 FROM private.admin_ops_work_events_v236(lo,hi,p_community) a
 ), t AS (SELECT p_start+i AS stat_date FROM generate_series(0,p_end-p_start) i),
 ss AS (SELECT stat_date,count(*) success,count(DISTINCT user_id) active FROM sessions GROUP BY stat_date),
 aa AS (SELECT stat_date,count(*) actions,count(DISTINCT operator_id) workers FROM activity GROUP BY stat_date),
 tasks AS (
 SELECT c.payload->'tasks' task_array,c.generated_at
 FROM public.report_snapshot_state_v2031 s JOIN public.report_snapshot_cache_v2031 c ON c.generation=s.current_generation
 WHERE s.singleton AND c.report_key='field' AND ((p_community='' AND c.scope_type='all') OR (p_community<>'' AND c.scope_type='community' AND 'c:'||c.scope_key=p_community))
 ORDER BY c.generated_at DESC LIMIT 1
 )
 SELECT jsonb_build_object(
  'active',(SELECT count(DISTINCT user_id) FROM sessions),'success',(SELECT count(*) FROM sessions),
  'workers',(SELECT count(DISTINCT operator_id) FROM activity),
  'sourceNote','นับจากเซสชันที่ยังมีหลักฐานในระบบ ไม่รวมเซสชันที่หมดอายุและถูกลบ และไม่ใช่จำนวนครั้งเข้าดูหน้าเว็บ',
  'activityNote','เฉพาะกิจกรรมที่ระบบบันทึก ไม่ใช่ประวัติการเปิดทุกหน้า และกรองตามชุมชนปัจจุบันของบัญชี',
  'trend',(SELECT jsonb_agg(jsonb_build_object('day',t.stat_date,'active',coalesce(ss.active,0),'success',coalesce(ss.success,0),'actions',coalesce(aa.actions,0),'workers',coalesce(aa.workers,0)) ORDER BY t.stat_date) FROM t LEFT JOIN ss USING(stat_date) LEFT JOIN aa USING(stat_date)),
  'actions',(SELECT coalesce(jsonb_agg(jsonb_build_object('label',label,'count',n) ORDER BY n DESC,label),'[]'::jsonb) FROM (SELECT label,count(*) n FROM activity GROUP BY label) q),
  'lineConfirmed',(SELECT count(*) FROM (SELECT o.app_user_id,o.consumed_at FROM private.line_oauth_requests_v2012 o WHERE o.status='consumed' UNION ALL SELECT o.app_user_id,o.consumed_at FROM private.line_login_requests_v201 o WHERE o.status='consumed') l JOIN members m ON m.user_id=l.app_user_id WHERE l.consumed_at>=lo AND l.consumed_at<hi),
  'lineFailedRows',CASE WHEN p_community='' THEN (SELECT count(*) FROM private.line_oauth_requests_v2012 l WHERE l.failed_at>=lo AND l.failed_at<hi AND l.status='failed') ELSE NULL END,
  'emailFailureWindows',CASE WHEN p_community='' THEN (SELECT count(*) FROM private.cloud_login_failures_v2046 f WHERE f.last_failed_at>=lo AND f.last_failed_at<hi) ELSE NULL END,
  'failureScopeAvailable',p_community='',
  'tasks',(SELECT task_array FROM tasks)
 ) INTO result;
 RETURN result;
END $$;

CREATE FUNCTION public.admin_ops_work_accounts_v236(p_start date,p_end date,p_community text DEFAULT '',p_offset integer DEFAULT 0,p_limit integer DEFAULT 30)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE d date := (now() AT TIME ZONE 'Asia/Bangkok')::date; result jsonb;
BEGIN
 IF auth.uid() IS NULL OR private.current_role() IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'ADMIN_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_start IS NULL OR p_end IS NULL OR p_start>p_end OR p_end>d OR p_start<d-92 OR p_community IS NULL OR length(p_community)>180 OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 30000 OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 50 THEN RAISE EXCEPTION 'INVALID_FILTER' USING ERRCODE='22023'; END IF;
 WITH work AS (
  SELECT operator_id,max(created_at) last_work,count(*) events
  FROM private.admin_ops_work_events_v236(p_start::timestamp AT TIME ZONE 'Asia/Bangkok',(p_end+1)::timestamp AT TIME ZONE 'Asia/Bangkok',p_community)
  GROUP BY operator_id
 ), page AS MATERIALIZED (
  SELECT w.operator_id,p.display_name label,p.community,w.last_work,w.events
  FROM work w JOIN public.profiles p ON p.user_id=w.operator_id
  ORDER BY w.last_work DESC,w.operator_id LIMIT p_limit+1 OFFSET p_offset
 )
 SELECT jsonb_build_object('hasMore',(SELECT count(*)>p_limit FROM page),'items',(SELECT coalesce(jsonb_agg(jsonb_build_object('label',coalesce(nullif(btrim(label),''),'ไม่ระบุชื่อ'),'community',community,'lastWorkAt',last_work,'events',events) ORDER BY last_work DESC,operator_id),'[]'::jsonb) FROM (SELECT * FROM page ORDER BY last_work DESC,operator_id LIMIT p_limit) p)) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.admin_ops_usage_v236(date,date,text),public.admin_ops_work_accounts_v236(date,date,text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_ops_usage_v236(date,date,text),public.admin_ops_work_accounts_v236(date,date,text,integer,integer) TO authenticated;
