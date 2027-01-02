-- Takes the vulnerable-group survey away. Set frail:false in prb-flags-v294.mjs first. The answers are moved to a kept schema table, not lost.
begin;
create table if not exists private.prb_frail_kept_v310(kept_at timestamptz not null default now(),name text not null,body jsonb not null);
alter table private.prb_frail_kept_v310 enable row level security; revoke all on private.prb_frail_kept_v310 from public,anon,authenticated,service_role;
insert into private.prb_frail_kept_v310(name,body) select 'answers',to_jsonb(a) from private.prb_frail_answers_v310 a union all select 'surveys',to_jsonb(s) from private.prb_frail_surveys_v310 s union all select 'log',to_jsonb(l) from private.prb_frail_log_v310 l;
drop function public.prb_frail_sync_v310(jsonb),public.prb_frail_decide_v310(text,bigint,text,boolean),public.prb_frail_save_v310(uuid,jsonb,boolean),public.prb_frail_form_v310(uuid),
  public.prb_frail_map_v310(text,bigint,text),public.prb_frail_list_v310(text,bigint,text,text,integer,integer),public.prb_frail_counts_v310(text,bigint,text),private.prb_frail_house_v310(uuid),private.prb_frail_people_v310(text,bigint,text,uuid);
drop table private.prb_frail_log_v310,private.prb_frail_surveys_v310,private.prb_frail_answers_v310,private.prb_frail_source_v310,private.prb_frail_groups_v310,private.prb_frail_config_v310;
commit;
