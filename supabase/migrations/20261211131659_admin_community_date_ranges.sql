-- Admin-only aggregate; denominator and home community are current as of query time.
create or replace function public.admin_community_summary_period_v1(p_start date,p_end date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; communities jsonb;
begin
 if auth.uid() is null or not exists(select 1 from public.profiles where user_id=auth.uid() and active and role='admin') then raise exception 'ADMIN_REQUIRED' using errcode='42501'; end if;
 if p_start is null or p_end is null or p_start>p_end or p_end>(now() at time zone 'Asia/Bangkok')::date or p_start<date '2000-01-01' then raise exception 'INVALID_DATE_RANGE'; end if;
 result:=public.admin_community_summary_v2228();
 with target as materialized (select w.source_pcucode,w.source_pid,w.task_type,private.community_key(coalesce(nullif(btrim(w.community),''),'ยังไม่ระบุชุมชน')) community_key from public.field_work_items_v200 w), statuses as (
 select t.*, case t.task_type
 when 'ncd' then case when exists(select 1 from public.health_ncd_screenings n where n.source_pcucode=t.source_pcucode and n.source_pid=t.source_pid and n.screened_on between p_start and p_end and coalesce(n.record_mode,'production')='production') then 'complete' else 'due' end
 when 'growth' then case when exists(select 1 from public.health_growth_screenings g where g.source_pcucode=t.source_pcucode and g.source_pid=t.source_pid and (g.screened_at at time zone 'Asia/Bangkok')::date between p_start and p_end) then 'complete' else 'due' end
 when 'child_development' then coalesce((select case when d.overall_status='incomplete' then 'partial' else 'complete' end from public.child_development_screenings d where d.source_pcucode=t.source_pcucode and d.source_pid=t.source_pid and (d.screened_at at time zone 'Asia/Bangkok')::date between p_start and p_end order by d.screened_at desc,d.id desc limit 1),'due')
 when 'elderly9' then coalesce((select case when e.elderly9_status='complete' then 'complete' else 'partial' end from public.screening_sessions e where e.source_pcucode=t.source_pcucode and e.source_pid=t.source_pid and e.route='elderly_60_plus' and e.screening_date between p_start and p_end order by e.screening_date desc,e.updated_at desc,e.id desc limit 1),'due') end status from target t
 ), counts as (select community_key,task_type,count(*) target,count(*) filter(where status='complete') complete,count(*) filter(where status='partial') partial,count(*) filter(where status='due') due from statuses group by 1,2), tasksets as (select community_key,jsonb_agg(jsonb_build_object('task_type',task_type,'target',target,'complete',complete,'partial',partial,'due',due) order by task_type) tasks from counts group by community_key)
 select coalesce(jsonb_agg(c.value||jsonb_build_object('field_available',true,'tasks',coalesce(t.tasks,'[]'::jsonb)) order by c.ordinality),'[]'::jsonb) into communities from jsonb_array_elements(result->'communities') with ordinality c(value,ordinality) left join tasksets t on t.community_key=c.value->>'key';
 return result||jsonb_build_object('communities',communities,'period_start',p_start,'period_end',p_end,'targets_counted_at',statement_timestamp(),'metric_note','ผลงานในช่วงวันที่เลือก เทียบเป้าหมายปัจจุบัน ณ วันที่ประมวลผล; ประชากรและทะเบียนบ้านเป็นข้อมูลปัจจุบัน ไม่ใช่ข้อมูลย้อนหลัง; ไม่ใช่ KPI HDC ทางการ');
end $$;
revoke all on function public.admin_community_summary_period_v1(date,date) from public,anon;
grant execute on function public.admin_community_summary_period_v1(date,date) to authenticated;
