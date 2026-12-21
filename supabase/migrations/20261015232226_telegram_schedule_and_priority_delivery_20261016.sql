
CREATE EXTENSION IF NOT EXISTS pg_net;
REVOKE ALL ON ALL TABLES IN SCHEMA net FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION private.wake_critical_telegram_20261016()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $fn$
DECLARE v_priority boolean;
BEGIN
 SELECT n.severity='critical' OR n.event_type IN('sync.failed','database.timeout','operations.nightly_snapshot.missing')
 INTO v_priority FROM public.notifications n WHERE n.id=NEW.notification_id;
 IF NEW.channel='telegram' AND NEW.status='queued' AND coalesce(v_priority,false) THEN
  BEGIN
   PERFORM net.http_post(
    url:='https://tgeezbwbrovfyjbeykrj.supabase.co/functions/v1/telegram-outbox-dispatch',
    body:='{}'::jsonb,timeout_milliseconds:=5000);
  EXCEPTION WHEN OTHERS THEN
   -- Hourly dispatch remains the fallback; an alert must never break the originating operation.
   RAISE WARNING 'Priority Telegram wake failed; hourly dispatch will retry';
  END;
 END IF;
 RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION private.wake_critical_telegram_20261016() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER wake_critical_telegram_20261016 AFTER INSERT ON private.notification_outbox_v190
FOR EACH ROW EXECUTE FUNCTION private.wake_critical_telegram_20261016();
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
 SELECT (extensions.http_post('https://tgeezbwbrovfyjbeykrj.supabase.co/functions/v1/daily-admin-summary',v_body)).status INTO v_status;
 PERFORM extensions.http_reset_curlopt();
 IF v_status<>200 THEN RAISE EXCEPTION 'SUMMARY_HTTP_%',v_status; END IF;
 RETURN v_status;
EXCEPTION WHEN OTHERS THEN
 PERFORM extensions.http_reset_curlopt();
 RAISE;
END;
$fn$;
SELECT cron.alter_job(6,schedule:='2 * * * *');
SELECT cron.alter_job(12,schedule:='0 5 * * *',command:='select private.invoke_daily_admin_summary_v2136(''noon'',false);');
SELECT cron.alter_job(4,schedule:='0 11 * * *',command:='select private.invoke_daily_admin_summary_v2136(''evening'',false);');
