-- Read-only counts of screening results by community, for the admin summary picture.
-- Same people, period and "latest record" rule as admin_community_summary_period_v1.
-- Groups come from the result saved with each screening; no clinical threshold is set here.
-- Returns rows of [community_key, job, item, group, people]; no person-level data.
create function public.admin_screening_result_groups_v281(p_start date,p_end date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_rows jsonb;
begin
 if auth.uid() is null or not exists (
   select 1 from public.profiles where user_id=auth.uid() and active and role='admin'
 ) then raise exception 'ADMIN_REQUIRED' using errcode='42501'; end if;
 if p_start is null or p_end is null or p_start>p_end or p_start<date '2000-01-01'
    or p_end>(now() at time zone 'Asia/Bangkok')::date then raise exception 'INVALID_DATE_RANGE'; end if;

 with target as materialized (
   select w.source_pcucode pcu,w.source_pid pid,w.task_type job,
     private.community_key(coalesce(nullif(btrim(w.community),''),'ยังไม่ระบุชุมชน')) k
   from public.field_work_items_v200 w
   where w.task_type<>'child_development' or exists (
     select 1 from unnest(array[9,18,30,42,60]) m
     where (w.birth_date+make_interval(months=>m))::date>=w.period_start
       and (w.birth_date+make_interval(months=>m))::date<(w.period_start+interval '3 months')::date
       and (w.birth_date+make_interval(months=>m))::date<=(now() at time zone 'Asia/Bangkok')::date)
 ), ncd as materialized (
   select t.k,n.bp_status bp,n.glucose_status glu
   from target t cross join lateral (
     select x.bp_status,x.glucose_status from public.health_ncd_screenings x
     where x.source_pcucode=t.pcu and x.source_pid=t.pid and x.screened_on between p_start and p_end
       and coalesce(x.record_mode,'production')='production'
     order by x.screened_on desc,x.recorded_at desc,x.id desc limit 1) n
   where t.job='ncd'
 ), growth as materialized (
   select t.k,g.nutrition_result r
   from target t cross join lateral (
     select x.nutrition_result from public.health_growth_screenings x
     where x.source_pcucode=t.pcu and x.source_pid=t.pid
       and (x.screened_at at time zone 'Asia/Bangkok')::date between p_start and p_end
     order by x.screened_at desc,x.created_at desc,x.id desc limit 1) g
   where t.job='growth'
 ), child as (
   select t.k,d.overall_status s
   from target t cross join lateral (
     select x.overall_status from public.child_development_screenings x
     where x.source_pcucode=t.pcu and x.source_pid=t.pid
       and (x.screened_at at time zone 'Asia/Bangkok')::date between p_start and p_end
     order by x.screened_at desc,x.id desc limit 1) d
   where t.job='child_development'
 ), elder as materialized (
   select t.k,e.id,e.elderly9_status s
   from target t cross join lateral (
     select x.id,x.elderly9_status from public.screening_sessions x
     where x.source_pcucode=t.pcu and x.source_pid=t.pid and x.route='elderly_60_plus'
       and x.screening_date between p_start and p_end
     order by x.screening_date desc,x.updated_at desc,x.id desc limit 1) e
   where t.job='elderly9'
 ), domains as materialized (
   select e.k,e.id,r.domain_code,r.status
   from elder e join public.elderly9_domain_results r on r.session_id=e.id
   where r.status in ('normal','observation')
 ), people as (
   select e.k,case when exists(select 1 from domains d where d.id=e.id and d.status='observation') then 'found'
     when e.s='complete' then 'clear' else 'partial' end g
   from elder e
 ), known as (
   select private.community_key(coalesce(nullif(btrim(h.community),''),'ยังไม่ระบุชุมชน')) k,
     case when p.has_dm and p.has_ht then 'both' when p.has_dm then 'dm' else 'ht' end g
   from public.health_persons p join public.houses h on h.source_pcucode=p.house_pcucode and h.hcode=p.hcode
   where p.active and p.service_population_eligible and (p.has_dm or p.has_ht)
     and p.birth_date is not null
     and extract(year from age(private.field_period_start_v200()::timestamp,p.birth_date::timestamp))>=35
 ), marks(k,job,item,g) as (
   select k,job,'target','all' from target
   union all select k,'ncd','screened','all' from ncd
   union all select k,'ncd','bp',case
     when bp like 'Optimal%' or bp like 'Normal%' then 'normal'
     when bp like 'BP at risk%' then 'risk'
     when bp like 'ความดันสูงระดับ%' or bp like 'พบค่าความดันระดับ 3%' then 'suspect'
     when bp like 'ความดันต่ำ%' then 'low' else 'unread' end from ncd
   union all select k,'ncd','dm',case
     when glu like 'อยู่ในช่วงคัดกรองปกติ%' or glu like 'น้ำตาลสุ่มอยู่ในช่วงคัดกรองปกติ%' then 'normal'
     when glu like 'น้ำตาลอดอาหาร 100-125%' or glu like 'น้ำตาลสุ่มตั้งแต่ 110%' then 'risk'
     when glu like 'น้ำตาลอดอาหารสูง%' or glu like 'น้ำตาลสุ่มสูงมาก%' then 'suspect'
     when glu like 'น้ำตาลต่ำ%' then 'low' else 'unread' end from ncd
   union all select k,'ncd','known',g from known
   union all select k,'growth','screened','all' from growth
   union all select k,'growth','overall',coalesce(r->>'overall_code','unread') from growth
   union all select k,'growth',i,coalesce(nullif(r->i->>'label',''),'unread')
     from growth cross join unnest(array['weight_for_height','height_for_age','weight_for_age']) i
   union all select k,'child_development','screened','all' from child
   union all select k,'child_development','overall',coalesce(s,'unread') from child
   union all select k,'elderly9','screened','all' from elder
   union all select k,'elderly9','people',g from people
   union all select k,'elderly9',domain_code,status from domains
 ), counts as (
   select k,job,item,g,count(*) n from marks group by 1,2,3,4
 )
 select coalesce(jsonb_agg(jsonb_build_array(k,job,item,g,n) order by k,job,item,g),'[]'::jsonb) into v_rows from counts;

 return jsonb_build_object('period_start',p_start,'period_end',p_end,'counted_at',statement_timestamp(),'rows',v_rows);
end $$;
revoke all on function public.admin_screening_result_groups_v281(date,date) from public,anon,authenticated,service_role;
grant execute on function public.admin_screening_result_groups_v281(date,date) to authenticated;
