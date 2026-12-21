
CREATE OR REPLACE FUNCTION private.invoke_daily_admin_summary_v2136(p_period text,p_test boolean DEFAULT false)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER
SET search_path='private','public','extensions','pg_temp'
AS $fn$
DECLARE v_status integer;v_body jsonb;
BEGIN
 IF p_test THEN RAISE EXCEPTION 'Use authenticated dry_run endpoint; test never sends Telegram'; END IF;
 IF p_period NOT IN('noon','evening') THEN RAISE EXCEPTION 'INVALID_PERIOD'; END IF;
 v_body:=jsonb_build_object('period',p_period);
 PERFORM extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS','15000');
 SELECT (extensions.http_post('https://tgeezbwbrovfyjbeykrj.supabase.co/functions/v1/daily-admin-summary',v_body::text,'application/json')).status INTO v_status;
 PERFORM extensions.http_reset_curlopt();
 IF v_status<>200 THEN RAISE EXCEPTION 'SUMMARY_HTTP_%',v_status; END IF;
 RETURN v_status;
EXCEPTION WHEN OTHERS THEN
 PERFORM extensions.http_reset_curlopt();
 RAISE;
END;
$fn$;
REVOKE ALL ON FUNCTION private.invoke_daily_admin_summary_v2136(text,boolean) FROM PUBLIC,anon,authenticated;
