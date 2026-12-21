create or replace function public.admin_ncd_report_v229(p_kind text,p_start date,p_end date,p_filter text default '',p_community text default '',p_search text default '',p_page integer default 0,p_export boolean default false)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or not exists(select 1 from public.profiles where user_id=auth.uid() and active and role='admin') then raise exception 'ADMIN_REQUIRED' using errcode='42501'; end if;
 if p_kind is null or p_kind not in ('external','tracking') or p_page is null or p_page<0 or p_start is null or p_end is null or p_end<p_start or p_end>(now() at time zone 'Asia/Bangkok')::date or p_end-p_start>365 then raise exception 'INVALID_RANGE'; end if;
 with events as (
 select d.source_pcucode,d.source_pid,(d.recorded_at at time zone 'Asia/Bangkok')::date event_day,d.kind code,
 concat_ws(' · ','แจ้งป่วยแล้ว','รักษาที่ '||d.treatment_site,'ผู้แจ้ง '||coalesce(a.display_name,'ไม่ระบุ'),'คัดกรอง '||t.screened_on) reason
 from private.ncd_external_diagnoses d
 join private.ncd_main_targets_v2201 t on t.id=d.target_id
 left join public.profiles a on a.user_id=d.recorded_by
 where p_kind='external'
 union all
 select c.source_pcucode,c.source_pid,c.screened_on,c.kind,
 concat_ws(' · ',case when c.kind='bp' then
   case when b.days>=7 then 'Home BP ครบ · รอเจ้าหน้าที่ตรวจ' else 'Home BP ครบ '||coalesce(b.days,0)||'/7 วันต่อเนื่อง' end
   when exists(select 1 from private.ncd_field_results_v2203 m where m.main_target_id=c.source_screen_id and m.kind='dtx' and m.fasting)
   then 'DTX หลังอดอาหารแล้ว · รอพิจารณา FPG' else 'รอ DTX หลังอดอาหาร' end,
   'ครบกำหนด '||c.due_on)
 from private.ncd_main_cases_v2201() c
 left join lateral (
   select count(*) days from (
    select m.measured_on-row_number() over(order by m.measured_on)::int streak
    from private.ncd_field_results_v2203 m where m.main_target_id=c.source_screen_id and m.kind='bp'
    group by m.measured_on having count(distinct (m.period,m.sequence))=4
   ) complete group by streak order by count(*) desc limit 1
 ) b on c.kind='bp'
 where p_kind='tracking'
), people as (
 select e.source_pcucode,e.source_pid,max(event_day) last_day,
 jsonb_agg(jsonb_build_array(event_day,code,reason) order by event_day,code,reason) findings
 from events e where (p_kind='tracking' or event_day between p_start and p_end) and (p_filter='' or code=p_filter)
 group by 1,2
), matched as materialized (
 select last_day,p.display_name,x.source_pid,jsonb_build_object('name',p.display_name,'pid',x.source_pid,'unit',x.source_pcucode,
 'community',coalesce(nullif(trim(h.community),''),'ยังไม่ระบุชุมชน'),'house',h.house_no,'moo',h.moo,
 'volunteer',h.volunteer_pid,'findings',x.findings) person
from people x join public.health_persons p using(source_pcucode,source_pid)
left join public.houses h on h.source_pcucode=p.house_pcucode and h.hcode=p.hcode
where h.house_id_11::text is distinct from '52010046170'
 and (p_search='' or strpos(lower(concat_ws(' ',p.display_name,x.source_pid,h.house_no,h.volunteer_pid)),lower(p_search))>0)
 )
 select jsonb_build_object('communities',case when p_page=0 and not p_export then (select jsonb_agg(distinct person->>'community') from matched) end,
 'revision',(select md5(string_agg(md5(person::text),'' order by source_pid,person->>'unit')) from matched where p_community='' or person->>'community'=p_community),
 'total',(select count(*) from matched where p_community='' or person->>'community'=p_community),
 'rows',(select jsonb_agg(person) from (select person from matched where p_community='' or person->>'community'=p_community order by last_day desc,display_name,source_pid,person->>'unit' limit (case when p_export then 300 else 30 end) offset p_page::bigint*(case when p_export then 300 else 30 end)) page_rows)) into result;
 return result;
end; $$;
revoke all on function public.admin_ncd_report_v229(text,date,date,text,text,text,integer,boolean) from public,anon;
grant execute on function public.admin_ncd_report_v229(text,date,date,text,text,text,integer,boolean) to authenticated;
