-- Third part of v294: pages for the chair, volunteers and officers. Additive only.
------------------------------------------------------------ B5: chair board. No score and no ranking.
create function public.prb_chair_board_v294() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v jsonb; s record;
begin
  if private.current_role() is distinct from 'staff' then raise exception 'ROLE_NOT_ALLOWED' using errcode='42501'; end if;
  select * into s from private.prb_scope_v294('community',null);
  with h as materialized (select * from private.prb_houses_v294('community',null)),
  p as materialized (select p.*,h.volunteer_pid from public.health_persons p join h on h.source_pcucode=p.house_pcucode and h.hcode=p.hcode where p.active),
  i as materialized (select * from private.prb_items_v294('community',null)),
  w as materialized (select t.pid,t.task_type,t.target,t.complete from jsonb_array_elements(public.field_volunteer_tasks_v289()->'rows') x
     cross join lateral (select (x->>0)::bigint pid,x->>1 task_type,(x->>2)::int target,(x->>3)::int complete) t),
  v as (select v.source_pid,v.display_name from public.volunteers v where v.active and private.community_key(v.community)=s.r_key)
  select jsonb_build_object('as_of',now(),'community',private.current_community(),
   'totals',jsonb_build_object('volunteers',(select count(*) from v),'houses',(select count(*) from h),'people',(select count(*) from p),
     'houses_without_volunteer',(select count(*) from h where volunteer_pid is null and exists(select 1 from p where p.house_pcucode=h.source_pcucode and p.hcode=h.hcode)),
     'requests_waiting',(select count(*) from public.household_member_requests r join h on h.id=r.house_id where r.status in ('pending','needs_correction')),
     'overdue',(select count(*) from i where 'overdue'=any(buckets)),
     'not_reached',(select count(*) from public.health_person_residence_status r join p on p.source_pcucode=r.source_pcucode and p.source_pid=r.source_pid where r.field_status='contact_unreachable')),
   'coverage',coalesce((select jsonb_agg(x) from (select f.value->>'task_type' task_type,f.value->>'task_label' task_label,(f.value->>'target')::int target,(f.value->>'complete')::int complete
      from jsonb_array_elements(coalesce(public.report_snapshot_v2033('field','community',null)->'tasks','[]')) f) x),'[]'),
   'volunteers',coalesce((select jsonb_agg(jsonb_build_object('volunteer_pid',v.source_pid,'display_name',v.display_name,
      'houses',(select count(*) from h where h.volunteer_pid=v.source_pid),'people',(select count(*) from p where p.volunteer_pid=v.source_pid),
      'older',(select count(*) from p where p.volunteer_pid=v.source_pid and p.birth_date<=((now() at time zone 'Asia/Bangkok')::date-interval '60 years')),
      'followups',(select count(*) from i where i.volunteer_pid=v.source_pid and i.kind<>'screen' and 'all'=any(i.buckets)),
      'due_now',(select count(*) from i where i.volunteer_pid=v.source_pid and i.buckets&&array['today','overdue','urgent']),
      'target',coalesce((select sum(target) from w where w.pid=v.source_pid),0),'complete',coalesce((select sum(complete) from w where w.pid=v.source_pid),0)) order by v.display_name) from v),'[]')) into v;
  return v;
end $$;

------------------------------------------------------------ B7: what the screenings found: for the chair, the community; for a volunteer, the houses in their own care.
-- Same targets, period, "latest record" and groups as admin_screening_result_groups_v281, so both give the same numbers.
-- Groups come from the result saved with each screening; no clinical threshold is set here.
-- "refer" is an elderly result with a follow-up the system already marked red and that is still open. found + refer = "found" of v281.
-- These accounts may already read these records one by one (health_can_access_person); this only sorts them.
create function private.prb_results_v294(p_scope text,p_owner_pid bigint) returns table(job text,item text,g text,pcu text,pid bigint,screened_on date,detail text)
language sql stable security definer set search_path='' as $$
  with h as materialized (select * from private.prb_houses_v294(p_scope,p_owner_pid)),
  clock as materialized (select private.field_period_start_v200() d0,(now() at time zone 'Asia/Bangkok')::date d1),
  target as materialized (
    select distinct w.source_pcucode pcu,w.source_pid pid,w.task_type job from public.field_work_items_v200 w
    join h on h.source_pcucode=w.source_pcucode and h.hcode=w.hcode
    where w.task_type in ('ncd','growth','elderly9') or (w.task_type='child_development' and exists (
      select 1 from unnest(array[9,18,30,42,60]) m,clock
      where (w.birth_date+make_interval(months=>m))::date>=w.period_start
        and (w.birth_date+make_interval(months=>m))::date<(w.period_start+interval '3 months')::date
        and (w.birth_date+make_interval(months=>m))::date<=clock.d1))),
  ncd as materialized (select t.pcu,t.pid,n.* from target t cross join clock cross join lateral (
      select x.screened_on d,x.bp_status bp,x.glucose_status glu from public.health_ncd_screenings x
      where x.source_pcucode=t.pcu and x.source_pid=t.pid and x.screened_on between clock.d0 and clock.d1 and coalesce(x.record_mode,'production')='production'
      order by x.screened_on desc,x.recorded_at desc,x.id desc limit 1) n where t.job='ncd'),
  growth as materialized (select t.pcu,t.pid,n.* from target t cross join clock cross join lateral (
      select (x.screened_at at time zone 'Asia/Bangkok')::date d,x.nutrition_result r from public.health_growth_screenings x
      where x.source_pcucode=t.pcu and x.source_pid=t.pid and (x.screened_at at time zone 'Asia/Bangkok')::date between clock.d0 and clock.d1
      order by x.screened_at desc,x.created_at desc,x.id desc limit 1) n where t.job='growth'),
  child as materialized (select t.pcu,t.pid,n.* from target t cross join clock cross join lateral (
      select (x.screened_at at time zone 'Asia/Bangkok')::date d,x.overall_status s from public.child_development_screenings x
      where x.source_pcucode=t.pcu and x.source_pid=t.pid and (x.screened_at at time zone 'Asia/Bangkok')::date between clock.d0 and clock.d1
      order by x.screened_at desc,x.id desc limit 1) n where t.job='child_development'),
  elder as materialized (select t.pcu,t.pid,n.* from target t cross join clock cross join lateral (
      select x.screening_date d,x.id,x.elderly9_status s from public.screening_sessions x
      where x.source_pcucode=t.pcu and x.source_pid=t.pid and x.route='elderly_60_plus' and x.screening_date between clock.d0 and clock.d1
      order by x.screening_date desc,x.updated_at desc,x.id desc limit 1) n where t.job='elderly9'),
  red as materialized (select distinct f.source_pcucode pcu,f.source_pid pid,f.domain_code from public.screening_followups f where f.followup_type='elderly9' and f.priority='red' and f.status in ('open','in_progress')),
  dom as materialized (select e.pcu,e.pid,e.d,r.domain_code,case when red.pid is not null then 'refer' else r.status end status from elder e join public.elderly9_domain_results r on r.session_id=e.id
    left join red on red.pcu=e.pcu and red.pid=e.pid and red.domain_code=r.domain_code where r.status in ('normal','observation')),
  found as (select pcu,pid,string_agg(domain_code,',' order by domain_code) codes from dom where status<>'normal' group by 1,2),
  done as (select 'ncd' job,pcu,pid,d from ncd union all select 'growth',pcu,pid,d from growth union all select 'child_development',pcu,pid,d from child union all select 'elderly9',pcu,pid,d from elder)
  select t.job,'progress',case when o.pid is null then 'waiting' else 'screened' end,t.pcu,t.pid,o.d,null from target t left join done o on o.job=t.job and o.pcu=t.pcu and o.pid=t.pid
  union all select 'ncd','bp',case
      when bp like 'Optimal%' or bp like 'Normal%' then 'normal'
      when bp like 'BP at risk%' then 'risk'
      when bp like 'ความดันสูงระดับ%' or bp like 'พบค่าความดันระดับ 3%' then 'suspect'
      when bp like 'ความดันต่ำ%' then 'low' else 'unread' end,pcu,pid,d,bp from ncd
  union all select 'ncd','dm',case
      when glu like 'อยู่ในช่วงคัดกรองปกติ%' or glu like 'น้ำตาลสุ่มอยู่ในช่วงคัดกรองปกติ%' then 'normal'
      when glu like 'น้ำตาลอดอาหาร 100-125%' or glu like 'น้ำตาลสุ่มตั้งแต่ 110%' then 'risk'
      when glu like 'น้ำตาลอดอาหารสูง%' or glu like 'น้ำตาลสุ่มสูงมาก%' then 'suspect'
      when glu like 'น้ำตาลต่ำ%' then 'low' else 'unread' end,pcu,pid,d,glu from ncd
  union all select 'ncd','known',case when p.has_dm and p.has_ht then 'both' when p.has_dm then 'dm' else 'ht' end,p.source_pcucode,p.source_pid,null,null
    from public.health_persons p join h on h.source_pcucode=p.house_pcucode and h.hcode=p.hcode cross join clock
    where p.active and p.service_population_eligible and (p.has_dm or p.has_ht) and p.birth_date is not null and extract(year from age(clock.d0::timestamp,p.birth_date::timestamp))>=35
  union all select 'growth','overall',coalesce(r->>'overall_code','unread'),pcu,pid,d,concat_ws(' · ',r->'weight_for_height'->>'label',r->'height_for_age'->>'label',r->'weight_for_age'->>'label') from growth
  union all select 'growth',i,coalesce(nullif(r->i->>'label',''),'unread'),pcu,pid,d,null from growth cross join unnest(array['weight_for_height','height_for_age','weight_for_age']) i
  union all select 'child_development','overall',coalesce(s,'unread'),pcu,pid,d,null from child
  union all select 'elderly9','people',case when exists(select 1 from red where red.pcu=e.pcu and red.pid=e.pid) then 'refer' when f.pid is not null then 'found' when e.s='complete' then 'clear' else 'partial' end,e.pcu,e.pid,e.d,f.codes from elder e left join found f on f.pcu=e.pcu and f.pid=e.pid
  union all select 'elderly9',domain_code,status,pcu,pid,d,null from dom
$$;

create function public.prb_results_v294(p_scope text default 'community',p_owner_pid bigint default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if coalesce(private.current_role(),'') not in ('staff','user') then raise exception 'ROLE_NOT_ALLOWED' using errcode='42501'; end if;
  return jsonb_build_object('as_of',now(),'community',private.current_community(),'since',private.field_period_start_v200(),
    'rows',(select coalesce(jsonb_agg(jsonb_build_array(q.job,q.item,q.g,q.n) order by q.job,q.item,q.g),'[]') from (select r.job,r.item,r.g,count(*) n from private.prb_results_v294(p_scope,p_owner_pid) r group by 1,2,3) q));
end $$;

create function public.prb_results_list_v294(p_job text,p_item text,p_group text,p_limit integer default 30,p_offset integer default 0,p_scope text default 'community',p_owner_pid bigint default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v jsonb;
begin
  if coalesce(private.current_role(),'') not in ('staff','user') then raise exception 'ROLE_NOT_ALLOWED' using errcode='42501'; end if;
  with r as materialized (select x.* from private.prb_results_v294(p_scope,p_owner_pid) x where x.job=p_job and x.item=p_item and x.g=p_group),
  page as (select row_number() over(order by substring(h.house_no from '^\d{1,9}')::bigint nulls last,h.house_no,p.display_name,r.pid) seq,r.pcu source_pcucode,r.pid source_pid,p.display_name,date_part('year',age((now() at time zone 'Asia/Bangkok')::date,p.birth_date))::int age_years,
      h.id house_id,h.house_no,o.display_name volunteer,r.screened_on,r.detail
    from r join public.health_persons p on p.source_pcucode=r.pcu and p.source_pid=r.pid
    join public.houses h on h.source_pcucode=p.house_pcucode and h.hcode=p.hcode
    left join lateral (select v.display_name from public.volunteers v where v.source_pid=h.volunteer_pid and v.active limit 1) o on true
    order by seq limit least(greatest(coalesce(p_limit,30),1),100) offset greatest(coalesce(p_offset,0),0))
  select jsonb_build_object('as_of',now(),'total',(select count(*) from r),'rows',coalesce((select jsonb_agg(to_jsonb(page)-'seq' order by page.seq) from page),'[]')) into v;
  return v;
end $$;

------------------------------------------------------------ C4: extra lines for the officers' existing Telegram summary (noon and evening).
-- Totals only: no name, condition, house number, address or community. Called by the daily-admin-summary function with service_role.
-- It counts exactly what an officer sees on the home page, by reading as one active officer inside this call.
create function public.prb_admin_digest_v294() returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare v_admin uuid; t jsonb; v jsonb; v_old text:=current_setting('request.jwt.claims',true);
begin
  select user_id into v_admin from public.profiles where role='admin' and active order by user_id limit 1;
  if v_admin is null then return null; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',v_admin,'role','authenticated')::text,true);
  t:=public.prb_today_v294('all',null);
  select jsonb_build_object('as_of',now(),'urgent',t->'buckets'->'urgent'->'tasks','overdue',t->'buckets'->'overdue'->'tasks','today',t->'buckets'->'today'->'tasks',
    'coord_missing',t->'coord_missing','no_volunteer',(select count(*) from private.prb_houses_v294('all',null) where volunteer_pid is null),
    'review_open',(select count(*) from private.prb_reviews_v294 where status<>'resolved')) into v;
  perform set_config('request.jwt.claims',coalesce(v_old,''),true);
  return v;
end $$;

------------------------------------------------------------ D1: officer accounts only. Counts, never names; groups under 10 people are not shown.
create function public.prb_insight_v294() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v jsonb; c_small constant integer:=10;
begin
  if private.current_role() is distinct from 'admin' then raise exception 'ROLE_NOT_ALLOWED' using errcode='42501'; end if;
  with h as materialized (select h.*,private.community_key(h.community) k from public.houses h where h.superseded_by is null and h.verification_status='verified_jhcis' and coalesce(btrim(h.community),'')<>''),
  c as (select k,min(community) name,count(*) houses,count(*) filter(where latitude is null or longitude is null) coord_missing from h group by k),
  i as materialized (select private.community_key(community) k,kind,buckets from private.prb_items_v294('all',null)),
  kids as (select private.community_key(community) k,task_type,min(task_label) label,count(*) d,count(*) filter(where status in ('complete','complete_late')) n from private.child_field_items_v241('all',null,'','',null,0) group by 1,2),
  g as (select private.community_key(community) k,task_type,min(task_label) label,count(*) d,count(*) filter(where status='complete') n from public.field_work_items_v200 where task_type in ('ncd','elderly9') group by 1,2 union all select * from kids),
  f as (select h.k,count(*) closed,percentile_cont(.5) within group(order by extract(epoch from f.completed_at-f.created_at)/86400) med
    from public.screening_followups f join public.health_persons p on p.source_pcucode=f.source_pcucode and p.source_pid=f.source_pid join h on h.source_pcucode=p.house_pcucode and h.hcode=p.hcode
    where f.status='done' and f.completed_at>=now()-interval '90 days' group by h.k),
  n as (select h.k,count(*) not_reached from public.health_person_residence_status r join h on h.source_pcucode=r.house_pcucode and h.hcode=r.hcode where r.field_status='contact_unreachable' group by h.k),
  b as (select h.k,count(*) filter(where b.status in ('attended','no_show')) finished,count(*) filter(where b.status='no_show') no_show from private.svc_bookings_v268 b
    join public.health_persons p on p.source_pcucode=b.source_pcucode and p.source_pid=b.source_pid join h on h.source_pcucode=p.house_pcucode and h.hcode=p.hcode where b.booked_at>=now()-interval '90 days' group by h.k),
  s as (select h.k,max(p.synced_at) synced from public.health_persons p join h on h.source_pcucode=p.house_pcucode and h.hcode=p.hcode group by h.k),
  -- Different people per month, per quarter and per Thai fiscal year (October to September). A person counts once inside each period,
  -- so quarters and years are counted from the rows and never added up from the months.
  t as (select u.unit,to_char(u.start,'YYYY-MM') period,h.k,count(distinct (n.source_pcucode,n.source_pid)) people
    from public.health_ncd_screenings n join h on h.source_pcucode=n.house_pcucode and h.hcode=n.hcode
    cross join (select date_trunc('month',now() at time zone 'Asia/Bangkok') as d) z
    cross join lateral (values ('month',date_trunc('month',n.screened_on::timestamp),z.d-interval '5 months'),
      ('quarter',date_trunc('quarter',n.screened_on::timestamp),date_trunc('quarter',z.d)-interval '9 months'),
      ('year',date_trunc('year',n.screened_on::timestamp+interval '3 months')-interval '3 months',date_trunc('year',z.d+interval '3 months')-interval '27 months')) u(unit,start,since)
    where u.start>=u.since group by 1,2,3)
  select jsonb_build_object('as_of',now(),'small_group',c_small,'communities',coalesce(jsonb_agg(jsonb_build_object('community',c.name,
     'groups',(select coalesce(jsonb_agg(jsonb_build_object('key',g.task_type,'label',g.label,'n',case when g.d between 1 and c_small-1 then null else g.n end,'d',g.d) order by array_position(array['ncd','elderly9','growth','child_development'],g.task_type)),'[]') from g where g.k=c.k),
     'overdue',(select count(*) from i where i.k=c.k and 'overdue'=any(i.buckets)),'repeat_open',(select count(*) from i where i.k=c.k and i.kind='repeat'),'followup_open',(select count(*) from i where i.k=c.k and i.kind='followup'),'closed',coalesce(f.closed,0),'close_days_median',case when coalesce(f.closed,0)>=c_small then round(f.med::numeric,1) end,
     'not_reached',coalesce(n.not_reached,0),'appointments',coalesce(b.finished,0),'no_show',case when coalesce(b.finished,0)>=c_small then b.no_show end,
     'houses',c.houses,'coord_missing',c.coord_missing,'volunteers',(select count(*) from public.volunteers v where v.active and private.community_key(v.community)=c.k),'stale_on',s.synced) order by c.name),'[]'),
     'trend',(select jsonb_object_agg(q.unit,q.rows) from (select x.unit,coalesce(jsonb_agg(jsonb_build_array(t.period,c2.name,case when t.people between 1 and c_small-1 then null else t.people end) order by t.period,c2.name) filter(where t.period is not null),'[]') rows
        from unnest(array['month','quarter','year']) x(unit) left join (t join c c2 on c2.k=t.k) on t.unit=x.unit group by x.unit) q)) into v
  from c left join f on f.k=c.k left join n on n.k=c.k left join b on b.k=c.k left join s on s.k=c.k;
  return v;
end $$;

-- New functions are open to everyone until this runs, so every part ends with it.
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig,n.nspname,p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where p.proname like 'prb\_%\_v294' and n.nspname in ('public','private') loop
    execute format('revoke all on function %s from public,anon,authenticated',f.sig);
    if f.nspname='public' then execute format('grant execute on function %s to %I',f.sig,case when f.proname='prb_admin_digest_v294' then 'service_role' else 'authenticated' end); end if;
  end loop;
end $$;
notify pgrst,'reload schema';
