create or replace function public.service_jreport_delta_2211(p_source text,p_have text[] default null,p_after text default '')
returns jsonb language plpgsql stable security definer set search_path='' set timezone='UTC' as $$
declare result jsonb;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'service only'; end if;
 if p_source is null or p_source not in ('screening_sessions','health_ncd_screenings','health_growth_screenings','child_development_screenings','mental_health_2q_screenings_v206','elderly9_domain_results','screening_followups','field_work_items_v200','field_work_progress_v200','field_followup_progress_v200','field_export_ncd_v200','field_export_growth_v200','field_export_child_dev_v200','field_export_elderly9_v200','field_export_followup_v200','clinical_ncd_field','clinical_elderly_vitals') then raise exception 'unknown source';end if;
 with incoming as materialized (
select * from (select coalesce(j->>'id',j->>'session_id') sid,j from (select to_jsonb(r) j from public.screening_sessions r) data) src where p_source='screening_sessions'
union all
select * from (select coalesce(j->>'id',j->>'session_id') sid,j from (select to_jsonb(r) j from public.health_ncd_screenings r) data) src where p_source='health_ncd_screenings'
union all
select * from (select coalesce(j->>'id',j->>'session_id') sid,j from (select to_jsonb(r) j from public.health_growth_screenings r) data) src where p_source='health_growth_screenings'
union all
select * from (select coalesce(j->>'id',j->>'session_id') sid,j from (select to_jsonb(r) j from public.child_development_screenings r) data) src where p_source='child_development_screenings'
union all
select * from (select coalesce(j->>'id',j->>'session_id') sid,j from (select to_jsonb(r) j from public.mental_health_2q_screenings_v206 r) data) src where p_source='mental_health_2q_screenings_v206'
union all
select * from (select coalesce(j->>'id',j->>'session_id') sid,j from (select to_jsonb(r) j from public.elderly9_domain_results r) data) src where p_source='elderly9_domain_results'
union all
select * from (select coalesce(j->>'id',j->>'session_id') sid,j from (select to_jsonb(r) j from public.screening_followups r) data) src where p_source='screening_followups'
union all
select * from (select 'work:'||encode(sha256(convert_to(concat_ws('|',coalesce(nullif(j->>'source_pcucode','0'),''),coalesce(nullif(j->>'source_pid','0'),''),coalesce(nullif(j->>'task_type','0'),''),coalesce(nullif(j->>'period_start','0'),'')), 'UTF8')),'hex') sid,j from (select to_jsonb(r) j from public.field_work_items_v200 r) data) src where p_source='field_work_items_v200'
union all
select * from (select 'progress:'||encode(sha256(convert_to(concat_ws('|',coalesce(nullif(j->>'community','0'),''),coalesce(nullif(j->>'volunteer_pid','0'),''),coalesce(nullif(j->>'task_type','0'),''),coalesce(nullif(j->>'period_start','0'),''),coalesce(nullif(j->>'period_mode','0'),'')), 'UTF8')),'hex') sid,j from (select to_jsonb(r) j from public.field_work_progress_v200 r) data) src where p_source='field_work_progress_v200'
union all
select * from (select 'followprogress:'||encode(sha256(convert_to(concat_ws('|',coalesce(nullif(j->>'community','0'),''),coalesce(nullif(j->>'volunteer_pid','0'),''),coalesce(nullif(j->>'status','0'),''),coalesce(nullif(j->>'priority','0'),'')), 'UTF8')),'hex') sid,j from (select to_jsonb(r) j from public.field_followup_progress_v200 r) data) src where p_source='field_followup_progress_v200'
union all
select * from (select coalesce(j->>'id',j->>'session_id') sid,j from (select to_jsonb(r) j from public.field_export_ncd_v200 r) data) src where p_source='field_export_ncd_v200'
union all
select * from (select coalesce(j->>'id',j->>'session_id') sid,j from (select to_jsonb(r) j from public.field_export_growth_v200 r) data) src where p_source='field_export_growth_v200'
union all
select * from (select coalesce(j->>'id',j->>'session_id') sid,j from (select to_jsonb(r) j from public.field_export_child_dev_v200 r) data) src where p_source='field_export_child_dev_v200'
union all
select * from (select coalesce(j->>'id',j->>'session_id') sid,j from (select to_jsonb(r) j from public.field_export_elderly9_v200 r) data) src where p_source='field_export_elderly9_v200'
union all
select * from (select coalesce(j->>'id',j->>'session_id') sid,j from (select to_jsonb(r) j from public.field_export_followup_v200 r) data) src where p_source='field_export_followup_v200'
union all
select * from (select m.id::text sid,to_jsonb(m)-'recorded_by'-'request_id'||jsonb_build_object('source_pcucode',coalesce(t.source_pcucode,s.source_pcucode),'source_pid',coalesce(t.source_pid,s.source_pid)) j from private.ncd_field_results_v2203 m left join private.ncd_main_targets_v2201 t on t.id=m.main_target_id left join public.health_ncd_screenings s on s.id=m.source_screen_id where coalesce(t.source_pcucode,s.source_pcucode)='06116') src where p_source='clinical_ncd_field'
union all
select * from (select session_id::text sid,to_jsonb(v)-'measured_by' j from public.elderly9_basic_health_checks_v2140 v where source_pcucode='06116') src where p_source='clinical_elderly_vitals'
 ), hashes as materialized (
 select sid,encode(sha256(convert_to(sid||':'||(case when p_source in ('health_ncd_screenings','health_growth_screenings','field_export_ncd_v200','field_export_growth_v200','clinical_elderly_vitals','clinical_ncd_field') then (select jsonb_object_agg(key,case when jsonb_typeof(value)='number' then to_jsonb(trim_scale(value::numeric)) else value end) from jsonb_each(j)) else j end)::text,'UTF8')),'hex') h from incoming
 ), missing as materialized (
 select sid from hashes where p_have is not null and sid collate "C">p_after
 and not exists(select from unnest(p_have) k where k=hashes.h)
 order by sid collate "C" limit 501
 ), page as (select sid from missing order by sid collate "C" limit 500)
 select jsonb_build_object('n',count(*),'unique_n',count(distinct sid),
 'rev',encode(sha256(convert_to(coalesce(string_agg(h,'' order by h collate "C"),''),'UTF8')),'hex'),
 'more',(select count(*)>500 from missing),
 'rows',coalesce((select jsonb_agg(jsonb_build_array(i.sid,i.j) order by i.sid collate "C") from incoming i join page using(sid)),'[]'::jsonb))
 into result from hashes;
 return result;
end $$;
revoke all on function public.service_jreport_delta_2211(text,text[],text) from public,anon,authenticated;
grant execute on function public.service_jreport_delta_2211(text,text[],text) to service_role;
notify pgrst,'reload schema';
