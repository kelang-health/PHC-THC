create or replace function public.admin_followup_report_v225(p_kind text,p_start date,p_end date,p_filter text default '',p_community text default '',p_search text default '',p_page integer default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or not exists(select 1 from public.profiles where user_id=auth.uid() and active and role='admin') then raise exception 'ADMIN_REQUIRED' using errcode='42501'; end if;
 if p_kind is null or p_kind not in ('open','ncd','elderly','growth','child') or p_page is null or p_page<0 or p_start is null or p_end is null or p_end<p_start or p_end>(now() at time zone 'Asia/Bangkok')::date or p_end-p_start>365 then raise exception 'INVALID_RANGE'; end if;
 with events as (
 select f.source_pcucode,f.source_pid,(f.created_at at time zone 'Asia/Bangkok')::date event_day,
 f.status::text code,concat_ws(' · ',f.followup_type,f.domain_code,f.summary) reason
 from public.screening_followups f where p_kind='open' and f.status in ('open','in_progress')
 union all
 select n.source_pcucode,n.source_pid,n.screened_on,n.severity::text,
 concat_ws(' · ',case when n.sbp is not null then concat('ความดัน ',n.sbp,'/',n.dbp) end,case when n.glucose_mg_dl is not null then concat('น้ำตาล ',n.glucose_mg_dl) end)
 from public.health_ncd_screenings n join public.health_screening_target_cache_v2030 c using(source_pcucode,source_pid)
 join public.health_persons a using(source_pcucode,source_pid)
 where p_kind='ncd' and c.ncd_target and coalesce(n.record_mode,'production')='production' and n.severity in ('risk','alert','urgent') and date_part('year',age(n.screened_on,a.birth_date))>=35
 union all
 select e.source_pcucode,e.source_pid,s.screening_date,'observation',e.domain_code
 from public.elderly9_domain_results e join public.screening_sessions s on s.id=e.session_id
 where p_kind='elderly' and e.status='observation'
 union all
 select d.source_pcucode,d.source_pid,s.screening_date,'needs_further_assessment',concat('อายุ ',d.actual_age_months,' เดือน')
 from public.child_development_screenings d join public.screening_sessions s on s.id=d.session_id
 where p_kind='child' and d.overall_status='needs_further_assessment'
 union all
 select g.source_pcucode,g.source_pid,s.screening_date,g.interpretation_code,concat(g.weight_kg,' กก. / ',g.height_cm,' ซม.')
 from public.health_growth_screenings g join public.screening_sessions s on s.id=g.session_id
 where p_kind='growth' and g.weight_kg>0 and g.height_cm>0 and g.interpretation_code in ('monitor','needs_followup','reference_unavailable')
), people as (
 select e.source_pcucode,e.source_pid,max(event_day) last_day,
 jsonb_agg(distinct jsonb_build_array(event_day,code,reason)) findings
 from events e where (p_kind='open' or event_day between p_start and p_end) and (p_filter='' or code=p_filter)
 group by 1,2
), matched as materialized (
 select last_day,p.display_name,x.source_pid,jsonb_build_object('name',p.display_name,'pid',x.source_pid,'unit',x.source_pcucode,
 'community',coalesce(nullif(trim(h.community),''),'ยังไม่ระบุชุมชน'),'house',h.house_no,'moo',h.moo,
 'volunteer',h.volunteer_pid,'findings',x.findings) person
from people x join public.health_persons p using(source_pcucode,source_pid)
left join public.houses h on h.source_pcucode=p.house_pcucode and h.hcode=p.hcode
where p.active and p.service_population_eligible and p.jhcis_typelive in (1,3) and h.house_id_11::text is distinct from '52010046170'
 and (p_search='' or strpos(lower(concat_ws(' ',p.display_name,x.source_pid,h.house_no,h.volunteer_pid)),lower(p_search))>0)
 )
 select jsonb_build_object('communities',(select jsonb_agg(distinct person->>'community') from matched),
 'total',(select count(*) from matched where p_community='' or person->>'community'=p_community),
 'rows',(select jsonb_agg(person) from (select person from matched where p_community='' or person->>'community'=p_community order by last_day desc,display_name,source_pid,person->>'unit' limit 30 offset p_page::bigint*30) page_rows)) into result;
 return result;
end; $$;
revoke all on function public.admin_followup_report_v225(text,date,date,text,text,text,integer) from public,anon;
grant execute on function public.admin_followup_report_v225(text,date,date,text,text,text,integer) to authenticated;
