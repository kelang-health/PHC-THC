-- Removes only what prb-v294.sql added. Set serverReady:false in prb-flags-v294.mjs first.
begin;
drop trigger if exists prb_followup_log_v294 on public.screening_followups;
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where p.proname like 'prb\_%\_v294' and n.nspname in ('public','private') loop execute format('drop function %s cascade',f.sig); end loop;
end $$;
drop table if exists private.prb_review_log_v294,private.prb_reviews_v294,private.prb_followup_log_v294,private.prb_line_sent_v294,private.prb_line_pref_v294;
delete from public.app_settings where key='prb_line_daily_v294';
notify pgrst,'reload schema';
commit;
