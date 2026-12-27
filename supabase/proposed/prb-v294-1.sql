-- Additive only: nothing that exists is altered or replaced.
-- Rights are the same as today: admin = all, staff = own community (or one volunteer in it), user = own houses.
-- Same scope decision as screening_followup_scope_v2195 and child_field_items_v241.
create function private.prb_scope_v294(p_scope text, p_owner_pid bigint,
  out r_role text, out r_scope text, out r_owner bigint, out r_key text)
language plpgsql stable security definer set search_path='' as $$
declare v_pid bigint;
begin
  if (select auth.uid()) is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  select p.role,private.community_key(p.community),p.volunteer_pid into r_role,r_key,v_pid
  from public.profiles p where p.user_id=(select auth.uid()) and p.active limit 1;
  if not found then raise exception 'PROFILE_NOT_ACTIVE' using errcode='42501'; end if;
  r_scope:=lower(btrim(coalesce(p_scope,'self')));
  if r_role='admin' then r_scope:='all';
  elsif r_role='user' then r_scope:='self';r_owner:=v_pid;
  elsif r_role='staff' then
    if r_scope='community' then
      if coalesce(r_key,'')='' then raise exception 'PROFILE_SCOPE_NOT_READY' using errcode='42501'; end if;
    elsif r_scope='volunteer' then
      if p_owner_pid is null or not exists(
        select 1 from public.profiles p join public.volunteers v on v.source_pid=p.volunteer_pid and v.active
        where p.active and p.role='user' and p.volunteer_pid=p_owner_pid and private.community_key(p.community)=r_key)
      then raise exception 'VOLUNTEER_SCOPE_NOT_ALLOWED' using errcode='42501'; end if;
      r_owner:=p_owner_pid;
    else r_scope:='self';r_owner:=v_pid; end if;
  else raise exception 'ROLE_NOT_ALLOWED' using errcode='42501'; end if;
  if r_scope<>'community' and r_scope<>'all' and r_owner is null then raise exception 'PROFILE_SCOPE_NOT_READY' using errcode='42501'; end if;
end $$;

create function private.prb_houses_v294(p_scope text, p_owner_pid bigint) returns setof public.houses
language sql stable security definer set search_path='' as $$
  select h.* from private.prb_scope_v294(p_scope,p_owner_pid) s join public.houses h
    on s.r_scope='all' or (s.r_scope='community' and private.community_key(h.community)=s.r_key)
       or (s.r_scope in ('self','volunteer') and h.volunteer_pid=s.r_owner)
  where h.superseded_by is null and h.verification_status='verified_jhcis'
$$;

-- One rule for every count and every list. Nothing here decides who is urgent: "red" comes from the stored follow-up.
-- A 9-domain result that is not red is something to watch, not a task: volunteers never close it. It has its own bucket and is in no task count.
create function private.prb_items_v294(p_scope text, p_owner_pid bigint) returns table(
  key text,kind text,task_type text,label text,reason text,priority text,due_on date,since date,
  source_pcucode text,source_pid bigint,display_name text,house_id uuid,house_no text,community text,volunteer_pid bigint,
  buckets text[],rank integer)
language sql stable security definer set search_path='' as $$
  with clock as materialized (select (now() at time zone 'Asia/Bangkok')::date as d),
  h as materialized (select * from private.prb_houses_v294(p_scope,p_owner_pid)),
  f as (
    select 'followup:'||f.id,'followup',f.followup_type,case when f.followup_type='elderly9' and f.priority='red' then 'ส่งต่อเจ้าหน้าที่' when f.followup_type='elderly9' then 'เฝ้าระวัง' else 'ติดตามผลคัดกรอง' end||coalesce(' · '||case f.domain_code
        when 'vision' then 'การมองเห็น' when 'urinary' then 'การกลั้นปัสสาวะ' when 'hearing' then 'การได้ยิน' when 'adl' then 'กิจวัตรประจำวัน'
        when 'cognition' then 'ความจำ' when 'depression' then 'อารมณ์เศร้า' when 'mobility' then 'การเคลื่อนไหว/หกล้ม'
        when 'oral' then 'สุขภาพช่องปาก' when 'nutrition' then 'โภชนาการ' else nullif(f.domain_code,'') end,''),
      f.summary,f.priority,null::date,(f.created_at at time zone 'Asia/Bangkok')::date,f.source_pcucode,f.source_pid,f.display_name,
      h.id,f.house_no,f.community,f.volunteer_pid,
      case when f.priority='red' then array['all','urgent'] when f.followup_type='elderly9' then array['watch'] else array['all'] end,
      case when f.priority='red' then 0 when f.followup_type='elderly9' then 6 else 4 end
    from private.screening_followup_scope_v2195(p_scope,p_owner_pid) f
    join public.health_persons p on p.source_pcucode=f.source_pcucode and p.source_pid=f.source_pid
    left join h on h.source_pcucode=p.house_pcucode and h.hcode=p.hcode
  ), r as (
    -- Same people as private.ncd_main_cases_v2201, but a case does not vanish the day after it is due.
    select 'repeat:'||t.id,'repeat',t.kind,case t.kind when 'bp' then 'วัดความดันซ้ำ' else 'เจาะน้ำตาลซ้ำ' end,
      case t.kind when 'bp' then 'ครั้งก่อน '||coalesce(t.sbp::int::text,'–')||'/'||coalesce(t.dbp::int::text,'–')||' มม.ปรอท'
        else 'ครั้งก่อน '||coalesce(t.glucose_mg_dl::int::text,'–')||' มก./ดล.'||case t.glucose_type when 'fasting' then ' (งดอาหาร)' when 'random' then ' (ไม่งดอาหาร)' else '' end end,
      null::text,t.due_on,t.screened_on,t.source_pcucode,t.source_pid,p.display_name,h.id,h.house_no,t.community,h.volunteer_pid,
      case when t.due_on<c.d then array['all','overdue'] when t.due_on=c.d then array['all','today'] else array['all'] end,
      case when t.due_on<c.d then 1 when t.due_on=c.d then 2 else 3 end
    from private.ncd_main_targets_v2201 t cross join clock c
    join public.health_persons p on p.source_pcucode=t.source_pcucode and p.source_pid=t.source_pid
    join h on h.source_pcucode=p.house_pcucode and h.hcode=p.hcode and h.hcode=t.hcode
    where t.active and p.active and p.service_population_eligible and p.jhcis_typelive in (1,3)
      and coalesce(h.house_id_11,'')<>'52010046170' and private.community_key(t.community)=private.community_key(h.community)
      and ((select r_scope from private.prb_scope_v294(p_scope,p_owner_pid)) in ('all','community') or t.owner_pid=h.volunteer_pid)
  ), w as materialized (
    select w.source_pcucode,w.source_pid,w.display_name,w.task_type,w.task_label,w.status,h.id house_id,h.house_no,h.community,h.volunteer_pid
    from public.field_work_items_v200 w join h on h.source_pcucode=w.source_pcucode and h.hcode=w.hcode
  ), s as (
    select 'screen:'||x.task_type||':'||x.source_pcucode||':'||x.source_pid,'screen',x.task_type,x.task_label,
      case x.status when 'partial' then 'ลงไว้บางส่วน ยังไม่ครบ' else 'ยังไม่มีผลในรอบนี้' end,
      null::text,null::date,null::date,x.source_pcucode,x.source_pid,x.display_name,x.house_id,x.house_no,x.community,x.volunteer_pid,array['all','unscreened'],5
    from (
      select * from w where w.task_type in ('ncd','elderly9') and w.status in ('due','partial')
      union all
      select w.source_pcucode,w.source_pid,w.display_name,w.task_type,w.task_label,c.status,w.house_id,w.house_no,w.community,w.volunteer_pid
      from private.child_field_items_v241(p_scope,p_owner_pid,'','',null,0) c join w using(source_pcucode,source_pid,task_type)
      where c.status in ('due','partial')
    ) x
  )
  select * from f union all select * from r union all select * from s
$$;

create function public.prb_today_v294(p_scope text default 'self',p_owner_pid bigint default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v jsonb; s record; v_field jsonb;
begin
  select * into s from private.prb_scope_v294(p_scope,p_owner_pid);
  v_field:=public.report_snapshot_v2033('field',p_scope,p_owner_pid);
  with i as materialized (select * from private.prb_items_v294(p_scope,p_owner_pid)),
  b as (select x.bucket,count(*) t,count(distinct (i.source_pcucode,i.source_pid)) p,count(distinct i.house_id) h
        from i cross join lateral unnest(i.buckets) x(bucket) group by x.bucket),
  h as (select count(*) filter(where latitude is null or longitude is null) missing,
               count(*) filter(where latitude is not null and longitude is not null and review_required) review
        from private.prb_houses_v294(p_scope,p_owner_pid))
  select jsonb_build_object('as_of',now(),'day',(now() at time zone 'Asia/Bangkok')::date,'scope',s.r_scope,
    'buckets',(select jsonb_object_agg(k,jsonb_build_object('tasks',coalesce(b.t,0),'people',coalesce(b.p,0),'houses',coalesce(b.h,0)))
               from unnest(array['urgent','overdue','today','unscreened','all','watch']) k left join b on b.bucket=k),
    'coord_missing',h.missing,'coord_review',h.review,
    'target',v_field->'target_tasks','done',v_field->'complete_tasks','field_as_of',coalesce(v_field->'as_of',v_field->'snapshot_generated_at')) into v from h;
  return v;
end $$;

create function public.prb_today_list_v294(p_scope text default 'self',p_owner_pid bigint default null,p_bucket text default 'all',
  p_limit integer default 30,p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v jsonb;
begin
  if p_bucket not in ('urgent','overdue','today','unscreened','all','watch') then raise exception 'INVALID_BUCKET' using errcode='22023'; end if;
  with i as materialized (select * from private.prb_items_v294(p_scope,p_owner_pid) x where p_bucket=any(x.buckets)),
  page as (select * from i order by rank,due_on nulls last,since nulls last,display_name,key
           limit least(greatest(coalesce(p_limit,30),1),100) offset greatest(coalesce(p_offset,0),0))
  select jsonb_build_object('as_of',now(),'total',(select count(*) from i),
    'rows',coalesce((select jsonb_agg(to_jsonb(page) order by rank,due_on nulls last,since nulls last,display_name,key) from page),'[]')) into v;
  return v;
end $$;

create function public.prb_house_tasks_v294(p_house_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare h public.houses%rowtype; v_scope text;
begin
  select * into h from public.houses where id=p_house_id;
  if not found or not private.health_can_access_house(h.source_pcucode,h.hcode) then raise exception 'HOUSE_ACCESS_DENIED' using errcode='42501'; end if;
  v_scope:=case private.current_role() when 'user' then 'self' else 'community' end;
  return jsonb_build_object('as_of',now(),'rows',coalesce((select jsonb_agg(to_jsonb(i) order by i.rank,i.due_on nulls last,i.key)
    from private.prb_items_v294(v_scope,null) i where i.house_id=p_house_id),'[]'));
end $$;

create function public.prb_field_map_v294(p_scope text default 'self',p_owner_pid bigint default null,p_community text default '') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v jsonb; s record;
begin
  select * into s from private.prb_scope_v294(p_scope,p_owner_pid);
  -- An officer picks one community at a time; the whole registry is never sent to a phone.
  if s.r_scope='all' and coalesce(private.community_key(p_community),'')='' then raise exception 'COMMUNITY_REQUIRED' using errcode='22023'; end if;
  with h as materialized (select * from private.prb_houses_v294(p_scope,p_owner_pid) x
      where coalesce(private.community_key(p_community),'')='' or private.community_key(x.community)=private.community_key(p_community)),
  t as (select i.house_id,count(*) filter(where 'urgent'=any(buckets)) urgent,count(*) filter(where 'overdue'=any(buckets)) overdue,
      count(*) filter(where 'today'=any(buckets)) today,count(*) filter(where 'unscreened'=any(buckets)) unscreened,count(*) filter(where 'all'=any(buckets)) total
      from private.prb_items_v294(p_scope,p_owner_pid) i group by i.house_id),
  m as (select p.house_pcucode,p.hcode,count(*) n,bool_or(w.source_pid is not null) target from public.health_persons p
      left join lateral (select w.source_pid from public.field_work_items_v200 w where w.source_pcucode=p.source_pcucode and w.source_pid=p.source_pid limit 1) w on true
      where p.active and exists(select 1 from h where h.source_pcucode=p.house_pcucode and h.hcode=p.hcode) group by 1,2),
  d as (select round(latitude::numeric,6) la,round(longitude::numeric,6) lo from h where latitude is not null and longitude is not null group by 1,2 having count(*)>1),
  lastfix as (select distinct on (a.house_id) a.house_id,a.source,a.accuracy_m,a.created_at from public.house_coordinate_audit a join h on h.id=a.house_id order by a.house_id,a.created_at desc)
  select jsonb_build_object('as_of',now(),'houses',coalesce(jsonb_agg(jsonb_build_object('id',h.id,'house_no',h.house_no,'moo',h.moo,'community',h.community,
    'latitude',h.latitude,'longitude',h.longitude,'members',coalesce(m.n,0),'target',coalesce(m.target,false),'volunteer',h.volunteer_pid is not null,
    'urgent',coalesce(t.urgent,0),'overdue',coalesce(t.overdue,0),'today',coalesce(t.today,0),'unscreened',coalesce(t.unscreened,0),'other',coalesce(t.total-t.urgent-t.overdue-t.today-t.unscreened,0),
    'coord_issue',case when h.latitude is null or h.longitude is null then 'missing' when h.review_required then 'review' end,'dup_point',d.la is not null,
    'fix_source',l.source,'fix_accuracy_m',l.accuracy_m,'fix_at',l.created_at) order by h.house_no),'[]')) into v
  from h left join t on t.house_id=h.id left join m on m.house_pcucode=h.source_pcucode and m.hcode=h.hcode
    left join d on d.la=round(h.latitude::numeric,6) and d.lo=round(h.longitude::numeric,6) left join lastfix l on l.house_id=h.id;
  return v;
end $$;

-- B4/C2: who moved a pin, when and how. Names only; no citizen data.
create function public.prb_pin_history_v294(p_house_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare h public.houses%rowtype;
begin
  select * into h from public.houses where id=p_house_id;
  if not found or not private.health_can_access_house(h.source_pcucode,h.hcode) then raise exception 'HOUSE_ACCESS_DENIED' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('at',a.created_at,'source',a.source,'accuracy_m',a.accuracy_m,'by',coalesce(p.display_name,'ไม่ทราบ'),'role',a.role,
      'moved_m',case when a.old_latitude is null or a.old_longitude is null then null else round((111320*sqrt(power(a.new_latitude-a.old_latitude,2)
        +power((a.new_longitude-a.old_longitude)*cos(radians(a.new_latitude)),2)))::numeric) end) order by a.created_at desc)
    from (select * from public.house_coordinate_audit where house_id=p_house_id order by created_at desc limit 20) a left join public.profiles p on p.user_id=a.user_id),'[]');
end $$;

-- New functions are open to everyone until this runs, so every part ends with it.
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig,n.nspname,p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where p.proname like 'prb\_%\_v294' and n.nspname in ('public','private') loop
    execute format('revoke all on function %s from public,anon,authenticated',f.sig);
    if f.nspname='public' then execute format('grant execute on function %s to %I',f.sig,case when f.proname='prb_admin_digest_v294' then 'service_role' else 'authenticated' end); end if;
  end loop;
end $$;
notify pgrst,'reload schema';
