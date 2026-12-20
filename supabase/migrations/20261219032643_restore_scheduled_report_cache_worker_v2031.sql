DO $deploy$
DECLARE p text; s text; body text; h constant text := 'private.rebuild_screening_target_cache_for_reports_v2030()'; gate constant text := $old_gate$  if auth.role() IS DISTINCT FROM 'service_role' and (auth.uid() is null or private.current_role() IS DISTINCT FROM 'admin') then
    raise exception 'ADMIN_OR_SERVICE_REQUIRED';
  end if;

$old_gate$; r record;
BEGIN
 IF to_regprocedure(h) IS NOT NULL THEN RAISE EXCEPTION 'Unexpected existing helper'; END IF;
 SELECT pg_get_functiondef('public.refresh_screening_target_cache_v2030()'::regprocedure), pg_get_functiondef('private.refresh_report_snapshots_v2031(text)'::regprocedure) INTO p,s;
 IF md5(p) <> 'ffa7fd789b9424b376ea18b8a9608b2c' OR md5(s) <> '5a8aec5ed5a3511d8158917ed9bc70e4' THEN RAISE EXCEPTION 'Live definitions differ from tested baseline'; END IF;
 IF EXISTS (SELECT 1 FROM pg_proc WHERE oid IN ('public.refresh_screening_target_cache_v2030()'::regprocedure,'private.refresh_report_snapshots_v2031(text)'::regprocedure) AND pg_get_userbyid(proowner)<>'postgres') THEN RAISE EXCEPTION 'Unexpected owner'; END IF;
 p:=replace(p,chr(13),'');
 IF strpos(p,gate)=0 OR strpos(s,'perform public.refresh_screening_target_cache_v2030();')=0 THEN RAISE EXCEPTION 'Patch anchors absent'; END IF;
 body:=replace(replace(replace(p,'public.refresh_screening_target_cache_v2030()',h),'SECURITY DEFINER','SECURITY INVOKER'),gate,'');
 EXECUTE body;
 EXECUTE 'ALTER FUNCTION '||h||' OWNER TO postgres';
 EXECUTE 'REVOKE ALL ON FUNCTION '||h||' FROM PUBLIC';
 FOR r IN SELECT DISTINCT pg_get_userbyid(a.grantee) AS name FROM pg_proc f CROSS JOIN LATERAL aclexplode(f.proacl) a WHERE f.oid=to_regprocedure(h) AND a.grantee <> 0 AND a.grantee <> f.proowner LOOP
   EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %I',h,r.name);
 END LOOP;
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role','authenticator') AND has_function_privilege(oid,h,'EXECUTE')) THEN RAISE EXCEPTION 'Internal worker privileges too broad'; END IF;
 EXECUTE split_part(p,'AS $function$',1)||'AS $function$'||chr(10)||'begin'||chr(10)||gate||'  return '||h||';'||chr(10)||'end;'||chr(10)||'$function$';
 EXECUTE replace(s,'perform public.refresh_screening_target_cache_v2030();','perform '||h||';');
END
$deploy$;
