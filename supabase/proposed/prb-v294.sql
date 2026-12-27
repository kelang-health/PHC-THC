-- PROPOSED, NOT INSTALLED. Additive only: nothing that exists is altered or replaced.
-- Rights are the same as today: admin = all, staff = own community (or one volunteer in it), user = own houses.
begin;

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
create function private.prb_items_v294(p_scope text, p_owner_pid bigint) returns table(
  key text,kind text,task_type text,label text,reason text,priority text,due_on date,since date,
  source_pcucode text,source_pid bigint,display_name text,house_id uuid,house_no text,community text,volunteer_pid bigint,
  buckets text[],rank integer)
language sql stable security definer set search_path='' as $$
  with clock as materialized (select (now() at time zone 'Asia/Bangkok')::date as d),
  h as materialized (select * from private.prb_houses_v294(p_scope,p_owner_pid)),
  f as (
    select 'followup:'||f.id,'followup',f.followup_type,'ติดตามผลคัดกรอง'||coalesce(' · '||case f.domain_code
        when 'vision' then 'การมองเห็น' when 'urinary' then 'การกลั้นปัสสาวะ' when 'hearing' then 'การได้ยิน' when 'adl' then 'กิจวัตรประจำวัน'
        when 'cognition' then 'ความจำ' when 'depression' then 'อารมณ์เศร้า' when 'mobility' then 'การเคลื่อนไหว/หกล้ม'
        when 'oral' then 'สุขภาพช่องปาก' when 'nutrition' then 'โภชนาการ' else nullif(f.domain_code,'') end,''),
      f.summary,f.priority,null::date,(f.created_at at time zone 'Asia/Bangkok')::date,f.source_pcucode,f.source_pid,f.display_name,
      h.id,f.house_no,f.community,f.volunteer_pid,
      case when f.priority='red' then array['all','urgent'] else array['all'] end,case when f.priority='red' then 0 else 4 end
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
               from unnest(array['urgent','overdue','today','unscreened','all']) k left join b on b.bucket=k),
    'coord_missing',h.missing,'coord_review',h.review,
    'target',v_field->'target_tasks','done',v_field->'complete_tasks','field_as_of',coalesce(v_field->'as_of',v_field->'snapshot_generated_at')) into v from h;
  return v;
end $$;

create function public.prb_today_list_v294(p_scope text default 'self',p_owner_pid bigint default null,p_bucket text default 'all',
  p_limit integer default 30,p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v jsonb;
begin
  if p_bucket not in ('urgent','overdue','today','unscreened','all') then raise exception 'INVALID_BUCKET' using errcode='22023'; end if;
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
      count(*) filter(where 'today'=any(buckets)) today,count(*) filter(where 'unscreened'=any(buckets)) unscreened,count(*) total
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

------------------------------------------------------------ B2/B6: things a person must check. Never merges or deletes.
create table private.prb_reviews_v294(
  id uuid primary key default gen_random_uuid(),
  kind text not null check(kind in ('duplicate_person','person_without_house','volunteer_mismatch','duplicate_house','missing_birth','stale','moved','not_found','deceased')),
  ref text not null check(length(ref)<=120),
  house_id uuid references public.houses(id),source_pcucode text,source_pid bigint,
  community text not null default '',community_key text not null default '',note text not null default '' check(length(note)<=300),
  status text not null default 'waiting' check(status in ('waiting','checking','returned','resolved')),
  requested_by uuid not null,created_at timestamptz not null default now(),updated_at timestamptz not null default now());
create unique index prb_reviews_open_v294 on private.prb_reviews_v294(kind,ref) where status<>'resolved';
create index prb_reviews_scope_v294 on private.prb_reviews_v294(community_key,status,created_at);
create index prb_reviews_requester_v294 on private.prb_reviews_v294(requested_by,created_at);
create index prb_reviews_house_v294 on private.prb_reviews_v294(house_id);
create table private.prb_review_log_v294(
  id bigint generated always as identity primary key,review_id uuid not null references private.prb_reviews_v294(id) on delete cascade,
  status text not null,note text not null default '',actor uuid not null,at timestamptz not null default now());
create index prb_review_log_review_v294 on private.prb_review_log_v294(review_id,at);

create function private.prb_quality_v294(p_all boolean,p_key text) returns table(kind text,ref text,house_id uuid,house_no text,community text,source_pcucode text,source_pid bigint,display_name text,reason text)
language sql stable security definer set search_path='' as $$
  with h as materialized (select * from public.houses h where h.superseded_by is null and h.verification_status='verified_jhcis' and (p_all or private.community_key(h.community)=p_key)),
  p as materialized (select p.*,h.id hid,h.house_no hno,h.community hcom from public.health_persons p join h on h.source_pcucode=p.house_pcucode and h.hcode=p.hcode where p.active),
  sync as (select max(synced_at) at from public.health_persons where active)
  select 'duplicate_person','person:'||p.source_pcucode||':'||p.source_pid,p.hid,p.hno,p.hcom,p.source_pcucode,p.source_pid,p.display_name,
    'ชื่อและวันเกิดตรงกับอีก '||(d.n-1)||' รายการ ต้องตรวจว่าเป็นคนเดียวกันหรือไม่'
  from p join (select regexp_replace(lower(display_name),'\s+',' ','g') k,birth_date,count(*) n from p where birth_date is not null group by 1,2 having count(*)>1) d
    on d.k=regexp_replace(lower(p.display_name),'\s+',' ','g') and d.birth_date=p.birth_date
  union all
  -- The registry always needs a house code, so "no house" means a person tied to a replaced or unverified house.
  select 'person_without_house','person:'||q.source_pcucode||':'||q.source_pid,x.id,x.house_no,x.community,q.source_pcucode,q.source_pid,q.display_name,'ผูกกับบ้านที่ถูกแทนที่หรือยังไม่ยืนยันกับ JHCIS'
  from public.health_persons q join public.houses x on x.source_pcucode=q.house_pcucode and x.hcode=q.hcode
  where q.active and (x.superseded_by is not null or x.verification_status<>'verified_jhcis') and (p_all or private.community_key(x.community)=p_key)
  union all
  select 'volunteer_mismatch','house:'||h.id,h.id,h.house_no,h.community,null,null,null,
    case when h.volunteer_pid is null then 'บ้านยังไม่มี อสม. รับผิดชอบ' when v.source_pid is null then 'อสม. ที่ผูกไว้ไม่อยู่ในทะเบียนที่ใช้งาน' else 'ชุมชนของ อสม. ไม่ตรงกับชุมชนของบ้าน' end
  from h left join public.volunteers v on v.source_pid=h.volunteer_pid and v.active
  where exists(select 1 from p where p.hid=h.id) and (h.volunteer_pid is null or v.source_pid is null or private.community_key(v.community)<>private.community_key(h.community))
  union all
  select 'duplicate_house','house:'||h.id,h.id,h.house_no,h.community,null,null,null,'บ้านเลขที่ หมู่ และชุมชนตรงกับอีก '||(d.n-1)||' หลัง'
  from h join (select btrim(house_no) no,btrim(moo) moo,private.community_key(community) k,count(*) n from h where btrim(house_no) not in ('','0','-') group by 1,2,3 having count(*)>1) d
    on d.no=btrim(h.house_no) and d.moo=btrim(h.moo) and d.k=private.community_key(h.community)
  union all
  select 'missing_birth','person:'||p.source_pcucode||':'||p.source_pid,p.hid,p.hno,p.hcom,p.source_pcucode,p.source_pid,p.display_name,'ไม่มีวันเกิด ระบบจึงจัดกลุ่มอายุไม่ได้' from p where p.birth_date is null
  union all
  select 'stale','person:'||p.source_pcucode||':'||p.source_pid,p.hid,p.hno,p.hcom,p.source_pcucode,p.source_pid,p.display_name,
    'ไม่ได้ปรับปรุงพร้อมรอบล่าสุด (ครั้งล่าสุด '||to_char(p.synced_at at time zone 'Asia/Bangkok','DD/MM/YYYY')||')'
  from p cross join sync where p.synced_at<sync.at-interval '1 day'
$$;

create function private.prb_manager_v294(out r_all boolean,out r_key text) language plpgsql stable security definer set search_path='' as $$
declare v_role text;
begin
  v_role:=private.current_role();r_key:=private.community_key(private.current_community());r_all:=v_role='admin';
  if v_role is null or v_role not in ('admin','staff') or (v_role='staff' and coalesce(r_key,'')='') then raise exception 'ROLE_NOT_ALLOWED' using errcode='42501'; end if;
end $$;

create function public.prb_quality_v294(p_kind text default '',p_limit integer default 30,p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare s record; v jsonb;
begin
  select * into s from private.prb_manager_v294();
  with q as materialized (select * from private.prb_quality_v294(s.r_all,s.r_key)),
  page as (select q.*,exists(select 1 from private.prb_reviews_v294 r where r.kind=q.kind and r.ref=q.ref and r.status<>'resolved') queued
    from q where q.kind=p_kind order by community,house_no,ref limit least(greatest(coalesce(p_limit,30),1),100) offset greatest(coalesce(p_offset,0),0))
  select jsonb_build_object('as_of',now(),
    'counts',(select jsonb_object_agg(k,(select count(*) from q where q.kind=k)) from unnest(array['duplicate_person','person_without_house','volunteer_mismatch','duplicate_house','missing_birth','stale']) k),
    'total',(select count(*) from q where q.kind=p_kind),'rows',coalesce((select jsonb_agg(to_jsonb(page) order by community,house_no,ref) from page),'[]')) into v;
  return v;
end $$;

create function public.prb_review_add_v294(p_kind text,p_ref text,p_note text default '') returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare h public.houses%rowtype; p public.health_persons%rowtype; v_id uuid; v_note text:=btrim(coalesce(p_note,'')); v_role text:=private.current_role(); s record;
begin
  if v_role is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  if length(v_note)>300 or v_note~'[0-9]([ -]?[0-9]){12}' then raise exception 'NOTE_NOT_ALLOWED' using errcode='22023'; end if;
  if p_ref~'^house:[0-9a-f-]{36}$' then select * into h from public.houses where id=substr(p_ref,7)::uuid;
  elsif p_ref~'^person:[^:]{1,20}:[0-9]{1,15}$' then
    select * into p from public.health_persons where source_pcucode=split_part(p_ref,':',2) and source_pid=split_part(p_ref,':',3)::bigint and active;
    if found then select * into h from public.houses where source_pcucode=p.house_pcucode and hcode=p.hcode; end if;
  end if;
  if h.id is null then raise exception 'NOT_FOUND' using errcode='22023'; end if;
  if p_kind in ('moved','not_found','deceased') then
    if p.source_pid is null or not private.health_can_access_person(p.source_pcucode,p.source_pid) then raise exception 'ACCESS_DENIED' using errcode='42501'; end if;
  else
    select * into s from private.prb_manager_v294();
    if not s.r_all and private.community_key(h.community)<>s.r_key then raise exception 'ACCESS_DENIED' using errcode='42501'; end if;
    if not exists(select 1 from private.prb_quality_v294(s.r_all,s.r_key) q where q.kind=p_kind and q.ref=p_ref) then raise exception 'NOT_FOUND' using errcode='22023'; end if;
  end if;
  insert into private.prb_reviews_v294(kind,ref,house_id,source_pcucode,source_pid,community,community_key,note,requested_by)
  values(p_kind,p_ref,h.id,p.source_pcucode,p.source_pid,h.community,private.community_key(h.community),v_note,(select auth.uid()))
  on conflict(kind,ref) where status<>'resolved' do nothing returning id into v_id;
  if v_id is not null then insert into private.prb_review_log_v294(review_id,status,note,actor) values(v_id,'waiting',v_note,(select auth.uid())); end if;
  return jsonb_build_object('ok',true,'duplicate',v_id is null);
end $$;

create function public.prb_review_list_v294(p_status text default 'open',p_limit integer default 30,p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v jsonb; v_role text:=private.current_role(); v_key text:=private.community_key(private.current_community());
begin
  if v_role is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  with r as materialized (select r.* from private.prb_reviews_v294 r
    where (v_role='admin' or (v_role='staff' and coalesce(v_key,'')<>'' and r.community_key=v_key) or (v_role='user' and r.requested_by=(select auth.uid())))
      and (case when p_status='open' then r.status<>'resolved' when p_status='all' then true else r.status=p_status end)),
  page as (select r.id,r.kind,r.ref,r.house_id,h.house_no,r.community,r.note reason,r.status,r.created_at,r.updated_at,
      case when r.source_pid is not null and private.health_can_access_person(r.source_pcucode,r.source_pid) then p.display_name end display_name,
      (select coalesce(jsonb_agg(jsonb_build_object('at',l.at,'status',l.status,'note',l.note,'by',coalesce(a.display_name,'')) order by l.at),'[]') from private.prb_review_log_v294 l left join public.profiles a on a.user_id=l.actor where l.review_id=r.id) history
    from r left join public.houses h on h.id=r.house_id left join public.health_persons p on p.source_pcucode=r.source_pcucode and p.source_pid=r.source_pid
    order by r.created_at,r.id limit least(greatest(coalesce(p_limit,30),1),100) offset greatest(coalesce(p_offset,0),0))
  select jsonb_build_object('can_decide',v_role='admin','total',(select count(*) from r),'rows',coalesce((select jsonb_agg(to_jsonb(page) order by created_at,id) from page),'[]')) into v;
  return v;
end $$;

-- Member requests one has sent (or, for a chair, those of the community) with the officer's reason. Read only.
create function public.prb_member_requests_v294(p_limit integer default 50) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_role text:=private.current_role(); v_key text:=private.community_key(private.current_community());
begin
  if v_role is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.status='needs_correction' desc,x.created_at desc) from (
    select r.id,r.house_id,h.house_no,h.community,r.full_name,r.status,r.review_note,r.linked_person_id is not null linked,r.created_at
    from public.household_member_requests r join public.houses h on h.id=r.house_id
    where r.submitted_by=(select auth.uid()) or (v_role='staff' and coalesce(v_key,'')<>'' and private.community_key(h.community)=v_key)
    order by r.status='needs_correction' desc,r.created_at desc limit least(greatest(coalesce(p_limit,50),1),100)) x),'[]');
end $$;

-- Only an officer moves an item on, and always with a reason when it goes back or closes.
create function public.prb_review_set_v294(p_id uuid,p_status text,p_note text default '') returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare v_note text:=btrim(coalesce(p_note,'')); v_old text;
begin
  if private.current_role() is distinct from 'admin' then raise exception 'ROLE_NOT_ALLOWED' using errcode='42501'; end if;
  if p_status not in ('checking','returned','resolved') then raise exception 'INVALID_STATUS' using errcode='22023'; end if;
  if length(v_note)>300 or v_note~'[0-9]([ -]?[0-9]){12}' then raise exception 'NOTE_NOT_ALLOWED' using errcode='22023'; end if;
  if p_status in ('returned','resolved') and length(v_note)<5 then raise exception 'REASON_REQUIRED' using errcode='22023'; end if;
  select status into v_old from private.prb_reviews_v294 where id=p_id for update;
  if not found then raise exception 'NOT_FOUND' using errcode='22023'; end if;
  if v_old='resolved' then raise exception 'ALREADY_RESOLVED' using errcode='22023'; end if;
  if v_old=p_status then return jsonb_build_object('ok',true,'changed',false); end if;
  update private.prb_reviews_v294 set status=p_status,updated_at=now() where id=p_id;
  insert into private.prb_review_log_v294(review_id,status,note,actor) values(p_id,p_status,v_note,(select auth.uid()));
  return jsonb_build_object('ok',true,'changed',true);
end $$;

------------------------------------------------------------ B3: status history of a follow-up. The follow-up itself keeps its own rules.
create table private.prb_followup_log_v294(id bigint generated always as identity primary key,followup_id uuid not null,old_status text,new_status text not null,actor uuid,at timestamptz not null default now());
create index prb_followup_log_id_v294 on private.prb_followup_log_v294(followup_id,at);
create function private.prb_followup_log_write_v294() returns trigger language plpgsql security definer set search_path='' as $$
begin
  -- History must never stop a health record from being saved.
  begin
    insert into private.prb_followup_log_v294(followup_id,old_status,new_status,actor) values(new.id,case when tg_op='UPDATE' then old.status end,new.status,(select auth.uid()));
  exception when others then raise warning 'prb followup log skipped: %',sqlstate; end;
  return null;
end $$;
create trigger prb_followup_log_v294 after insert or update of status on public.screening_followups for each row execute function private.prb_followup_log_write_v294();

create function public.prb_followup_history_v294(p_followup_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare f public.screening_followups%rowtype;
begin
  select * into f from public.screening_followups where id=p_followup_id;
  if not found or not private.health_can_access_person(f.source_pcucode,f.source_pid) then raise exception 'ACCESS_DENIED' using errcode='42501'; end if;
  return jsonb_build_object('created_at',f.created_at,'status',f.status,'completed_at',f.completed_at,'rows',coalesce((select jsonb_agg(jsonb_build_object('at',l.at,'from',l.old_status,'to',l.new_status,'by',coalesce(p.display_name,'ระบบ')) order by l.at,l.id)
    from private.prb_followup_log_v294 l left join public.profiles p on p.user_id=l.actor where l.followup_id=p_followup_id),'[]'));
end $$;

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
      'followups',(select count(*) from i where i.volunteer_pid=v.source_pid and i.kind<>'screen'),
      'due_now',(select count(*) from i where i.volunteer_pid=v.source_pid and i.buckets&&array['today','overdue','urgent']),
      'target',coalesce((select sum(target) from w where w.pid=v.source_pid),0),'complete',coalesce((select sum(complete) from w where w.pid=v.source_pid),0)) order by v.display_name) from v),'[]')) into v;
  return v;
end $$;

------------------------------------------------------------ C4: daily LINE summary. Off for everyone until each person turns it on AND an officer turns sending on.
create table private.prb_line_pref_v294(user_id uuid primary key references auth.users(id) on delete cascade,enabled boolean not null default false,
  send_hour smallint not null default 7 check(send_hour between 6 and 19),updated_at timestamptz not null default now());
create table private.prb_line_sent_v294(user_id uuid not null,day date not null,made_at timestamptz not null default now(),primary key(user_id,day));
insert into public.app_settings(key,value) values('prb_line_daily_v294',jsonb_build_object('sending_on',false)) on conflict(key) do nothing;

create function public.prb_line_daily_pref_v294(p_enabled boolean default null,p_hour integer default null) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare v_linked boolean; v_row private.prb_line_pref_v294%rowtype;
begin
  if private.current_role() is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  select exists(select 1 from public.user_line_links where app_user_id=(select auth.uid()) and active) into v_linked;
  if p_enabled is not null then
    if p_hour not between 6 and 19 then raise exception 'INVALID_HOUR' using errcode='22023'; end if;
    if p_enabled and not v_linked then raise exception 'LINE_NOT_LINKED' using errcode='22023'; end if;
    insert into private.prb_line_pref_v294(user_id,enabled,send_hour) values((select auth.uid()),p_enabled,coalesce(p_hour,7))
    on conflict(user_id) do update set enabled=excluded.enabled,send_hour=excluded.send_hour,updated_at=now();
  end if;
  select * into v_row from private.prb_line_pref_v294 where user_id=(select auth.uid());
  return jsonb_build_object('linked',v_linked,'enabled',coalesce(v_row.enabled,false),'send_hour',coalesce(v_row.send_hour,7),
    'sending_on',coalesce((select (value->>'sending_on')::boolean from public.app_settings where key='prb_line_daily_v294'),false));
end $$;

-- For the existing sender only (service_role). Totals and a link to the sign-in page; no name, condition, number or address.
-- One row per person and day, so a repeated run gives nothing new. Nothing calls this yet.
create function public.prb_line_daily_take_v294(p_hour integer,p_limit integer default 50) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare r record; t jsonb; v_out jsonb:='[]'; v_day date:=(now() at time zone 'Asia/Bangkok')::date; v_old text:=current_setting('request.jwt.claims',true);
begin
  if not coalesce((select (value->>'sending_on')::boolean from public.app_settings where key='prb_line_daily_v294'),false) then return v_out; end if;
  for r in select l.user_id from private.prb_line_pref_v294 l join public.profiles p on p.user_id=l.user_id and p.active and p.role in ('user','staff')
      join public.user_line_links u on u.app_user_id=l.user_id and u.active
    where l.enabled and l.send_hour=p_hour and not exists(select 1 from private.prb_line_sent_v294 s where s.user_id=l.user_id and s.day=v_day)
    order by l.user_id limit least(greatest(coalesce(p_limit,50),1),200) for update of l skip locked
  loop
    begin
      perform set_config('request.jwt.claims',jsonb_build_object('sub',r.user_id,'role','authenticated')::text,true);
      t:=public.prb_today_v294(case when private.current_volunteer_pid() is null then 'community' else 'self' end,null)->'buckets';
      insert into private.prb_line_sent_v294(user_id,day) values(r.user_id,v_day) on conflict do nothing;
      if found then v_out:=v_out||jsonb_build_object('user_id',r.user_id,'text','งานวันนี้ พระบาท พลัส'||chr(10)||
        'เร่งด่วน '||(t->'urgent'->>'tasks')||' เรื่อง'||chr(10)||'เลยกำหนด '||(t->'overdue'->>'tasks')||' งาน'||chr(10)||'ครบกำหนดวันนี้ '||(t->'today'->>'tasks')||' งาน'||chr(10)||
        'เปิดดูรายชื่อหลังเข้าสู่ระบบ'); end if;
    exception when insufficient_privilege then null; end;
  end loop;
  perform set_config('request.jwt.claims',coalesce(v_old,''),true);
  return v_out;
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

alter table private.prb_reviews_v294 enable row level security;
alter table private.prb_review_log_v294 enable row level security;
alter table private.prb_followup_log_v294 enable row level security;
alter table private.prb_line_pref_v294 enable row level security;
alter table private.prb_line_sent_v294 enable row level security;
revoke all on private.prb_reviews_v294,private.prb_review_log_v294,private.prb_followup_log_v294,private.prb_line_pref_v294,private.prb_line_sent_v294 from public,anon,authenticated;
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig,n.nspname,p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where p.proname like 'prb\_%\_v294' and n.nspname in ('public','private') loop
    execute format('revoke all on function %s from public,anon,authenticated',f.sig);
    if f.nspname='public' then execute format('grant execute on function %s to %I',f.sig,case when f.proname='prb_line_daily_take_v294' then 'service_role' else 'authenticated' end); end if;
  end loop;
end $$;
notify pgrst,'reload schema';
commit;
