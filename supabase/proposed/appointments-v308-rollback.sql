-- Takes away exactly what appointments-v308.sql added. First set appts:false in prb-flags-v294.mjs and stop the sync program.
-- What the volunteers noted goes too: save private.prb_appt_log_v308 first if it is wanted.
drop function public.prb_appt_counts_v308(text,bigint),public.prb_appt_list_v308(text,bigint,text,integer,integer),public.prb_appt_house_v308(uuid),
  public.prb_appt_tell_v308(text,text,date,text,date),public.prb_appt_sync_v308(jsonb),public.prb_appt_answers_v308(timestamptz);
drop function private.prb_appt_items_v308(text,bigint),private.prb_appt_mine_v308(bigint),private.prb_appt_on_v308(text);
drop table private.prb_appt_log_v308,private.prb_appts_v308,private.prb_appt_kinds_v308,private.prb_appt_config_v308;
