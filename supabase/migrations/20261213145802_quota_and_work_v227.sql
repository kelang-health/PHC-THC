create or replace function public.admin_followup_report_v227(p_kind text,p_start date,p_end date,p_filter text default '',p_community text default '',p_search text default '',p_page integer default 0,p_export boolean default false)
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
 select jsonb_build_object('communities',case when p_page=0 and not p_export then (select jsonb_agg(distinct person->>'community') from matched) end,
 'revision',(select md5(string_agg(md5(person::text),'' order by source_pid,person->>'unit')) from matched where p_community='' or person->>'community'=p_community),
 'total',(select count(*) from matched where p_community='' or person->>'community'=p_community),
 'rows',(select jsonb_agg(person) from (select person from matched where p_community='' or person->>'community'=p_community order by last_day desc,display_name,source_pid,person->>'unit' limit (case when p_export then 300 else 30 end) offset p_page::bigint*(case when p_export then 300 else 30 end)) page_rows)) into result;
 return result;
end; $$;
revoke all on function public.admin_followup_report_v227(text,date,date,text,text,text,integer,boolean) from public,anon;
grant execute on function public.admin_followup_report_v227(text,date,date,text,text,text,integer,boolean) to authenticated;

create or replace function public.admin_today_v227()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; d0 date:=(now() at time zone 'Asia/Bangkok')::date;
begin
 if auth.uid() is null or not exists(select from public.profiles where user_id=auth.uid() and active and role='admin') then raise exception 'ADMIN_REQUIRED' using errcode='42501'; end if;
 with events as (
 select 'open' as kind, f.source_pcucode,f.source_pid,(f.created_at at time zone 'Asia/Bangkok')::date event_day,
 f.status::text code,null::text reason
 from public.screening_followups f where f.status in ('open','in_progress')
 union all
 select 'ncd' as kind, n.source_pcucode,n.source_pid,n.screened_on,n.severity::text,
 null
 from public.health_ncd_screenings n join public.health_screening_target_cache_v2030 c using(source_pcucode,source_pid)
 join public.health_persons a using(source_pcucode,source_pid)
 where c.ncd_target and coalesce(n.record_mode,'production')='production' and n.severity in ('risk','alert','urgent') and date_part('year',age(n.screened_on,a.birth_date))>=35
 union all
 select 'elderly' as kind, e.source_pcucode,e.source_pid,s.screening_date,'observation',e.domain_code
 from public.elderly9_domain_results e join public.screening_sessions s on s.id=e.session_id
 where e.status='observation'
 union all
 select 'child' as kind, d.source_pcucode,d.source_pid,s.screening_date,'needs_further_assessment',concat('อายุ ',d.actual_age_months,' เดือน')
 from public.child_development_screenings d join public.screening_sessions s on s.id=d.session_id
 where d.overall_status='needs_further_assessment'
 union all
 select 'growth' as kind, g.source_pcucode,g.source_pid,s.screening_date,g.interpretation_code,concat(g.weight_kg,' กก. / ',g.height_cm,' ซม.')
 from public.health_growth_screenings g join public.screening_sessions s on s.id=g.session_id
 where g.weight_kg>0 and g.height_cm>0 and g.interpretation_code in ('monitor','needs_followup','reference_unavailable')
), valid as (
 select e.kind,e.code,e.source_pid,e.source_pcucode from events e
 join public.health_persons p using(source_pcucode,source_pid)
 left join public.houses h on h.source_pcucode=p.house_pcucode and h.hcode=p.hcode
 where p.active and p.service_population_eligible and p.jhcis_typelive in (1,3) and h.house_id_11::text is distinct from '52010046170'
 and (kind='open' or event_day between date_trunc('quarter',d0::timestamp)::date and d0)
 )
 select jsonb_build_object('pending_houses',(
 SELECT count(*) FROM public.houses h WHERE h.superseded_by IS NULL
 AND h.verification_status NOT IN('verified_jhcis','rejected')),
 'pending_members',(
 SELECT count(*) FROM public.household_member_requests r
 JOIN public.houses h ON h.id=r.house_id
 WHERE r.status IN('pending','needs_correction','verified')
 AND r.linked_person_id IS NULL AND r.linked_person_pcucode IS NULL
 AND r.jhcis_verification_status<>'verified_jhcis'),
 
 'as_of',now(),'day',d0,'stats',(select jsonb_object_agg(k,n) from (
 select case when kind='growth' then kind||':'||code else kind end k,count(distinct (source_pcucode,source_pid)) n from valid group by 1) counts))
 into result;
 return result;
end; $$;
revoke all on function public.admin_today_v227() from public,anon;
grant execute on function public.admin_today_v227() to authenticated;

create or replace function public.service_registry_diff_v227(p_dataset text,p_revision bigint,p_hashes text[])
returns jsonb language plpgsql security definer stable set search_path='' set timezone='UTC' as $$
declare rev bigint; body jsonb;
begin
 if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED' using errcode='42501'; end if;
 if p_dataset not in ('houses','health_persons') or p_hashes is null or cardinality(p_hashes)>100000 then raise exception 'INVALID_DATASET'; end if;
 select revision into rev from private.cloud_registry_revision_v2201 where key=p_dataset;
 if rev is null or rev is distinct from p_revision then raise exception 'REGISTRY_CHANGED_RETRY'; end if;
 with source as (
 select to_jsonb(x) obj from (select id,source_pcucode,hcode,house_no,moo,community,house_id_11,volunteer_pid,verification_status,superseded_by,updated_at from public.houses where source_pcucode='06116' and p_dataset='houses') x
 union all
 select to_jsonb(x) from (select source_pcucode,source_pid,house_pcucode,hcode,jhcis_typelive,active,service_population_eligible,ncd_base_eligible,display_name,gender,birth_date,synced_at from public.health_persons where source_pcucode='06116' and p_dataset='health_persons') x
 ), current_set as materialized (
 select obj, encode(sha256(convert_to(obj::text,'UTF8')),'hex') h from source
 ), prior as materialized (select unnest(p_hashes) h), changes as materialized (
 select c.obj from current_set c where not exists(select from prior p where p.h=c.h)
 ), removed as (select p.h from prior p where not exists(select from current_set c where c.h=p.h))
 select jsonb_build_object('revision',rev,'count',count(*),
 'digest',encode(sha256(convert_to(coalesce(string_agg(h,'' order by h collate "C"),''),'UTF8')),'hex'),
 'changed',coalesce((select jsonb_agg(obj) from changes),'[]'::jsonb),
 'removed',coalesce((select jsonb_agg(h) from removed),'[]'::jsonb)) into body from current_set;
 return body;
end; $$;
revoke all on function public.service_registry_diff_v227(text,bigint,text[]) from public,anon,authenticated;
grant execute on function public.service_registry_diff_v227(text,bigint,text[]) to service_role;
