-- Staging candidate. Verify environment before applying; no application records are changed.

CREATE FUNCTION private.admin_ops_houses_base_v234()
RETURNS TABLE(hid text,label text,community text,community_id text,owner text,status text)
LANGUAGE sql STABLE SET search_path TO '' AS $$
  WITH v AS (
    SELECT source_pid,count(*) n,bool_and(active IS TRUE) active,min(nullif(btrim(display_name),'')) name
    FROM public.volunteers WHERE source_pid IS NOT NULL GROUP BY source_pid
  )
  SELECT h.id::text,concat_ws(' · ',nullif(h.house_no::text,''),CASE WHEN nullif(h.moo::text,'') IS NOT NULL THEN 'หมู่ '||h.moo::text END),
    coalesce(nullif(btrim(h.community),''),'ยังไม่ระบุชุมชน'),
    'c:'||private.community_key(h.community), CASE WHEN v.n=1 AND v.active THEN v.name END,
    CASE WHEN h.volunteer_pid IS NULL THEN 'unlinked' WHEN v.n=1 AND v.active AND v.name IS NOT NULL THEN 'linked' ELSE 'check_registry' END
  FROM public.houses h LEFT JOIN v ON h.volunteer_pid=v.source_pid
  WHERE h.superseded_by IS NULL AND h.verification_status='verified_jhcis';
$$;
REVOKE ALL ON FUNCTION private.admin_ops_houses_base_v234() FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.admin_ops_summary_v234(p_community text DEFAULT '')
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE result jsonb;
BEGIN
 IF auth.uid() IS NULL OR private.current_role() IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'ADMIN_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_community IS NULL OR length(p_community)>180 THEN RAISE EXCEPTION 'INVALID_FILTER' USING ERRCODE='22023'; END IF;
 WITH state AS MATERIALIZED (SELECT current_generation,generated_at FROM public.report_snapshot_state_v2031 WHERE singleton),
 h AS MATERIALIZED (
   SELECT community_id id,min(community) label,count(*) total,count(*) FILTER(WHERE status='linked') linked,
   count(*) FILTER(WHERE status='unlinked') unlinked,count(*) FILTER(WHERE status='check_registry') check_registry
   FROM private.admin_ops_houses_base_v234() GROUP BY community_id
 ), f AS MATERIALIZED (
   SELECT CASE WHEN scope_type='all' THEN '' ELSE 'c:'||scope_key END id,payload FROM state
   JOIN public.report_snapshot_cache_v2031 c ON c.generation=state.current_generation
   WHERE c.report_key='field' AND c.scope_type IN ('all','community')
 ), rows AS (
   SELECT coalesce(h.id,f.id) id,coalesce(h.label,nullif(substr(f.id,3),''),'ยังไม่ระบุชุมชน') label,
    total,linked,unlinked,check_registry,payload FROM h FULL JOIN (SELECT * FROM f WHERE id<>'') f USING(id)
 ), jobs AS (SELECT * FROM (VALUES ('nightly_00_05_bangkok','รายงาน 00:05 น.'),('daily_07_30_bangkok','รายงาน 07:30 น.')) v(reason,label))
 SELECT jsonb_build_object('authorized',true,'generatedAt',(SELECT generated_at FROM state),
  'communities',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'label',label) ORDER BY label,id),'[]'::jsonb) FROM rows),
  'login',jsonb_build_object('enabled',(SELECT count(*) FROM public.profiles WHERE active AND (p_community='' OR 'c:'||private.community_key(community)=p_community)),'active',NULL,'success',NULL,'failed',NULL),
  'work',(SELECT jsonb_build_object('target',payload->'target_tasks','complete',payload->'complete_tasks','partial',payload->'partial_tasks','due',payload->'due_tasks','periodStart',payload->'period_start') FROM f WHERE id=p_community LIMIT 1),
  'houses',(SELECT jsonb_build_object('total',coalesce(sum(total),0),'linked',coalesce(sum(linked),0),'unlinked',coalesce(sum(unlinked),0),'check_registry',coalesce(sum(check_registry),0)) FROM h WHERE p_community='' OR id=p_community),
  'jobs',(SELECT jsonb_agg(jsonb_build_object('label',j.label,'status',coalesce(r.status,'unknown'),'at',r.started_at) ORDER BY j.reason DESC)
   FROM jobs j LEFT JOIN LATERAL (SELECT status,started_at FROM public.report_snapshot_runs_v2031
     WHERE reason=j.reason AND started_at>=date_trunc('day',statement_timestamp() AT TIME ZONE 'Asia/Bangkok') AT TIME ZONE 'Asia/Bangkok'
     ORDER BY started_at DESC LIMIT 1) r ON true),
  'rows',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'label',label,'target',payload->'target_tasks','complete',payload->'complete_tasks','partial',payload->'partial_tasks','due',payload->'due_tasks','total',coalesce(total,0),'linked',coalesce(linked,0),'unlinked',coalesce(unlinked,0),'check_registry',coalesce(check_registry,0)) ORDER BY label,id),'[]'::jsonb) FROM rows WHERE p_community='' OR id=p_community)
 ) INTO result;
 RETURN result;
END $$;

CREATE FUNCTION public.admin_ops_houses_v234(p_community text DEFAULT '',p_kind text DEFAULT 'all',p_offset integer DEFAULT 0,p_limit integer DEFAULT 30)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE result jsonb;
BEGIN
 IF auth.uid() IS NULL OR private.current_role() IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'ADMIN_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_community IS NULL OR length(p_community)>180 OR p_kind IS NULL OR p_kind NOT IN ('all','linked','unlinked','check_registry')
   OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 30000 OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 50 THEN
   RAISE EXCEPTION 'INVALID_FILTER' USING ERRCODE='22023';
 END IF;
 WITH page AS MATERIALIZED (SELECT * FROM private.admin_ops_houses_base_v234() WHERE (p_community='' OR community_id=p_community) AND (p_kind='all' OR status=p_kind) ORDER BY community_id,label,hid LIMIT p_limit+1 OFFSET p_offset)
 SELECT jsonb_build_object('hasMore',(SELECT count(*)>p_limit FROM page),'items',coalesce((SELECT jsonb_agg(jsonb_build_object('label',label,'community',community,'owner',owner,'status',status) ORDER BY community_id,label,hid) FROM (SELECT * FROM page ORDER BY community_id,label,hid LIMIT p_limit) items),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.admin_ops_summary_v234(text),public.admin_ops_houses_v234(text,text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_ops_summary_v234(text),public.admin_ops_houses_v234(text,text,integer,integer) TO authenticated;

DO $verify$
BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role','authenticator') AND has_function_privilege(oid,'private.admin_ops_houses_base_v234()','EXECUTE')) THEN
  RAISE EXCEPTION 'Internal helper execute grant too broad';
 END IF;
 IF has_function_privilege('anon','public.admin_ops_summary_v234(text)','EXECUTE') OR has_function_privilege('anon','public.admin_ops_houses_v234(text,text,integer,integer)','EXECUTE') THEN
  RAISE EXCEPTION 'Anonymous dashboard grant';
 END IF;
END;
$verify$;
