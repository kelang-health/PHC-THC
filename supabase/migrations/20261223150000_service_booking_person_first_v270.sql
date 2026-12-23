-- Booking starts from the person: search, phone, then every service that person may book, in one step.
-- Admins also switch each service on or off. Replaces the round-first functions of v268; bookings,
-- targets and permissions are kept. No reason for a service being absent is ever returned.
-- Rollback: recreate svc_booking_rounds/people/book/access/access_set_v268 from 20261223140000,
-- then drop svc_booking_find_v270, svc_booking_book_v270 and private.svc_services_v270.
create table private.svc_services_v270(
  service_key text primary key, name text not null, position smallint not null,
  enabled boolean not null default false, updated_by uuid, updated_at timestamptz not null default now());
-- A service already open for booking stays visible; the others wait for an admin.
insert into private.svc_services_v270(service_key,name,position,enabled)
select k,n,p,exists(select 1 from private.svc_rounds_v268 r where r.service_key=k and r.open)
from (values ('fit','คัดกรองมะเร็งลำไส้ (FIT)',1),('hpv','คัดกรองมะเร็งปากมดลูก (HPV)',2),
  ('hepatitis','คัดกรองไวรัสตับอักเสบบี และซี',3),('flu','วัคซีนไข้หวัดใหญ่',4)) v(k,n,p);
alter table private.svc_services_v270 enable row level security;
revoke all on private.svc_services_v270 from public,anon,authenticated,service_role;
create index svc_bookings_phone_v270 on private.svc_bookings_v268(phone) where status in ('pending','booked','confirmed');

drop function public.svc_booking_rounds_v268();
drop function public.svc_booking_people_v268(integer,text);
drop function public.svc_booking_book_v268(integer,bigint,text,text);

-- Null query: only the open rounds. Otherwise people with at least one service on offer, 30 at most.
create function public.svc_booking_find_v270(p_query text default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_level integer:=private.svc_require_v268(1); v_role text:=private.current_role(); v_today date:=private.svc_today_v268();
  v_query text:=lower(btrim(p_query)); v_rounds jsonb; v_people jsonb:=jsonb_build_object('matched',0,'items','[]'::jsonb);
begin
  select coalesce(jsonb_agg(to_jsonb(x) order by x.position,x.service_date,x.id),'[]') into v_rounds from (
    select r.id,r.service_key,s.name service_name,s.position,r.title,r.service_date,r.start_time,r.end_time,r.place,r.contact,r.closes_on,
      greatest(0,r.capacity-(select count(*) from private.svc_bookings_v268 b where b.round_id=r.id and b.status not in ('cancelled','rejected'))) free
    from private.svc_rounds_v268 r join private.svc_services_v270 s on s.service_key=r.service_key and s.enabled
    where r.open and r.closes_on>=v_today and r.service_date>=v_today
      and (v_role='admin' or r.community is null or private.community_key(r.community)=private.community_key(private.current_community())
        or exists(select 1 from private.svc_targets_v268 t join private.svc_people_v268() p on p.source_pid=t.source_pid and p.source_pcucode=r.source_pcucode where t.round_id=r.id))) x;
  if v_query is not null then
    with offer as materialized(
      select t.source_pid,r.source_pcucode,r.service_date,jsonb_build_object('round',r.id,'needs_confirm',t.needs_confirm,'status',b.status) entry
      from private.svc_rounds_v268 r join private.svc_services_v270 s on s.service_key=r.service_key and s.enabled
      join private.svc_targets_v268 t on t.round_id=r.id
      left join private.svc_bookings_v268 b on b.service_key=r.service_key and b.source_pcucode=r.source_pcucode and b.source_pid=t.source_pid
        and (b.status in ('pending','booked','confirmed') or (b.round_id=r.id and b.status in ('attended','no_show')))
      where r.open and r.closes_on>=v_today and r.service_date>=v_today),
    found as materialized(
      select p.source_pid pid,p.full_name name,extract(year from age(v_today,p.birth_date))::int age,p.house_no,p.moo,p.community,
        jsonb_agg(o.entry) services
      from private.svc_people_v268() p join offer o on o.source_pid=p.source_pid and o.source_pcucode=p.source_pcucode
      where v_query='' or strpos(lower(p.full_name),v_query)>0 or lower(p.house_no)=v_query
      group by p.source_pcucode,p.source_pid,p.full_name,p.birth_date,p.house_no,p.moo,p.community)
    select jsonb_build_object('matched',(select count(*) from found),'items',coalesce((
      select jsonb_agg(to_jsonb(f)) from (select * from found order by community,house_no,name,pid limit 30) f),'[]')) into v_people;
  end if;
  return jsonb_build_object('level',v_level,'role',v_role,'rounds',v_rounds)||v_people;
end $$;

-- Books one person into one or more rounds, all or nothing. A phone serves at most two people of the
-- same house, counted as people, over every booking still waiting for its service day.
create function public.svc_booking_book_v270(p_pid bigint,p_phone text,p_rounds integer[],p_override text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_level integer:=private.svc_require_v268(2); v_today date:=private.svc_today_v268(); r record; v_confirm boolean; v_house text; v_pcu text;
  v_phone text:=regexp_replace(coalesce(p_phone,''),'[^0-9]','','g'); v_same integer; v_other integer; v_taken integer;
  v_override text:=nullif(btrim(coalesce(p_override,'')),''); v_id uuid; v_status text; v_out jsonb:='[]';
begin
  if v_phone !~ '^0[0-9]{8,9}$' then raise exception 'กรุณากรอกเบอร์โทร 9–10 หลัก ขึ้นต้นด้วย 0' using errcode='22023'; end if;
  if coalesce(cardinality(p_rounds),0) not between 1 and 10 or array_position(p_rounds,null) is not null
    or cardinality(p_rounds)<>(select count(distinct x) from unnest(p_rounds) x) then
    raise exception 'กรุณาเลือกบริการอย่างน้อย 1 อย่าง' using errcode='22023'; end if;
  if v_override is not null and (v_level<3 or length(v_override) not between 5 and 200) then
    raise exception 'การอนุมัติใช้เบอร์ซ้ำทำได้เฉพาะเจ้าหน้าที่ และต้องระบุเหตุผล 5–200 ตัวอักษร' using errcode='42501'; end if;
  -- Rounds are locked in id order and the phone last, so capacity and phone counts hold and no two callers can deadlock.
  perform 1 from private.svc_rounds_v268 x where x.id=any(p_rounds) order by x.id for update;
  perform pg_advisory_xact_lock(hashtextextended('svc-phone:'||v_phone,0));
  if (select count(*) from private.svc_rounds_v268 x join private.svc_services_v270 s on s.service_key=x.service_key and s.enabled
      where x.id=any(p_rounds) and x.open and x.closes_on>=v_today and x.service_date>=v_today)<>cardinality(p_rounds) then
    raise exception 'บริการที่เลือกปิดรับจองแล้ว กรุณาค้นหาใหม่' using errcode='22023'; end if;
  if (select count(distinct x.source_pcucode) from private.svc_rounds_v268 x where x.id=any(p_rounds))<>1 then
    raise exception 'เลือกรอบของหน่วยบริการเดียวกันเท่านั้น' using errcode='22023'; end if;
  select x.source_pcucode into v_pcu from private.svc_rounds_v268 x where x.id=p_rounds[1];
  if not exists(select 1 from private.svc_people_v268(p_pid) p where p.source_pcucode=v_pcu) then
    raise exception 'ไม่พบบุคคลนี้ในกลุ่มที่ท่านจองให้ได้' using errcode='42501'; end if;
  select hp.house_pcucode||':'||hp.hcode into v_house from public.health_persons hp where hp.source_pcucode=v_pcu and hp.source_pid=p_pid;
  select count(distinct b.source_pid),count(*) filter(where b.house_key<>v_house) into v_same,v_other
    from private.svc_bookings_v268 b join private.svc_rounds_v268 x on x.id=b.round_id and x.service_date>=v_today
    where b.phone=v_phone and (b.source_pid<>p_pid or b.source_pcucode<>v_pcu) and b.status in ('pending','booked','confirmed');
  -- Someone already booked with this phone adds a service, not a person.
  if exists(select 1 from private.svc_bookings_v268 b join private.svc_rounds_v268 x on x.id=b.round_id and x.service_date>=v_today
      where b.phone=v_phone and b.source_pid=p_pid and b.source_pcucode=v_pcu and b.status in ('pending','booked','confirmed')) then v_override:=null;
  elsif v_override is null then
    if v_other>0 then raise exception 'เบอร์นี้ใช้จองให้คนต่างบ้านแล้ว กรุณาใช้เบอร์ของผู้รับบริการหรือคนในบ้าน' using errcode='22023'; end if;
    if v_same>=2 then raise exception 'เบอร์นี้ใช้ครบ 2 คนแล้ว กรุณาใช้เบอร์อื่นหรือแจ้งเจ้าหน้าที่' using errcode='22023'; end if;
  elsif v_other=0 and v_same<2 then v_override:=null; end if;
  for r in select x.id,x.service_key,x.capacity,s.name from private.svc_rounds_v268 x join private.svc_services_v270 s on s.service_key=x.service_key
      where x.id=any(p_rounds) order by s.position,x.id loop
    select t.needs_confirm into v_confirm from private.svc_targets_v268 t where t.round_id=r.id and t.source_pid=p_pid;
    if not found then raise exception 'ไม่พบบุคคลนี้ในกลุ่มที่ท่านจองให้ได้' using errcode='42501'; end if;
    if exists(select 1 from private.svc_bookings_v268 b where b.service_key=r.service_key and b.source_pcucode=v_pcu and b.source_pid=p_pid
      and (b.status in ('pending','booked','confirmed') or (b.round_id=r.id and b.status='attended'))) then
      raise exception '%: บุคคลนี้มีคิวบริการนี้อยู่แล้ว',r.name using errcode='22023'; end if;
    select count(*) into v_taken from private.svc_bookings_v268 b where b.round_id=r.id and b.status not in ('cancelled','rejected');
    if v_taken>=r.capacity then raise exception '%: รอบนี้เต็มแล้ว',r.name using errcode='22023'; end if;
    v_status:=case when v_confirm then 'pending' else 'booked' end;
    begin
      insert into private.svc_bookings_v268(round_id,service_key,source_pcucode,source_pid,house_key,phone,status,override_reason,booked_by,updated_by)
      values(r.id,r.service_key,v_pcu,p_pid,v_house,v_phone,v_status,v_override,auth.uid(),auth.uid()) returning id into v_id;
    exception when unique_violation then raise exception '%: บุคคลนี้มีคิวบริการนี้อยู่แล้ว',r.name using errcode='22023'; end;
    v_out:=v_out||jsonb_build_object('id',v_id,'round',r.id,'status',v_status,'free',r.capacity-v_taken-1);
  end loop;
  insert into private.svc_log_v268(actor,action,detail) values(auth.uid(),'book',jsonb_build_object('bookings',v_out,'override',v_override is not null));
  return v_out;
end $$;

create or replace function public.svc_booking_access_v268(p_query text default '') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_query text:=lower(btrim(coalesce(p_query,'')));
begin
  if private.current_role() is distinct from 'admin' then raise exception 'เฉพาะผู้ดูแลระบบ' using errcode='42501'; end if;
  if length(v_query)>=2 then
    return jsonb_build_object('people',coalesce((select jsonb_agg(to_jsonb(x)) from (select p.user_id,p.display_name name,p.role,p.community
      from public.profiles p where p.active and p.role in ('user','staff') and strpos(lower(p.display_name),v_query)>0 order by p.display_name limit 20) x),'[]'));
  end if;
  return jsonb_build_object('enabled',(select c.enabled from private.svc_config_v268 c),
    'services',(select jsonb_agg(jsonb_build_object('key',s.service_key,'name',s.name,'enabled',s.enabled,
        'rounds',(select count(*) from private.svc_rounds_v268 r where r.service_key=s.service_key and r.open
          and r.closes_on>=private.svc_today_v268() and r.service_date>=private.svc_today_v268())) order by s.position) from private.svc_services_v270 s),
    'communities',coalesce((select jsonb_agg(jsonb_build_object('key',x.key,'name',x.name,'users',x.users,'staff',x.staff) order by x.name) from (
      select private.community_key(p.community) key,min(p.community) name,count(*) filter(where p.role='user') users,count(*) filter(where p.role='staff') staff
      from public.profiles p where p.active and p.role in ('user','staff') and private.community_key(p.community)<>'' group by 1) x),'[]'),
    'rules',coalesce((select jsonb_agg(jsonb_build_object('scope',a.scope,'level',a.level,'updated_at',a.updated_at,'name',p.display_name,'role',p.role,'community',p.community) order by a.scope)
      from private.svc_access_v268 a left join public.profiles p on a.scope='person:'||p.user_id),'[]'));
end $$;

-- 'switch' is the whole system, 'service:<key>' one service (1 on, 0 off); any other scope is a permission rule.
create or replace function public.svc_booking_access_set_v268(p_scope text,p_level integer) returns void
language plpgsql security definer set search_path='' as $$
declare v_max integer;
begin
  if private.current_role() is distinct from 'admin' then raise exception 'เฉพาะผู้ดูแลระบบ' using errcode='42501'; end if;
  if p_scope='switch' or p_scope like 'service:%' then
    if p_level is null or p_level not in (0,1) then raise exception 'ค่าไม่ถูกต้อง' using errcode='22023'; end if;
    if p_scope='switch' then update private.svc_config_v268 set enabled=(p_level=1),updated_by=auth.uid(),updated_at=now() where singleton;
    else update private.svc_services_v270 set enabled=(p_level=1),updated_by=auth.uid(),updated_at=now() where service_key=substr(p_scope,9); end if;
    if not found then raise exception 'ไม่พบบริการนี้' using errcode='22023'; end if;
  else
    v_max:=case when p_scope='role:staff' or p_scope like 'community:staff:_%' then 3 when p_scope='role:user' or p_scope like 'community:user:_%' then 2
      else (select case p.role when 'staff' then 3 when 'user' then 2 end from public.profiles p where p_scope='person:'||p.user_id and p.active) end;
    if v_max is null or p_level not between 0 and v_max then raise exception 'กำหนดสิทธินี้ให้บัญชีนี้ไม่ได้' using errcode='22023'; end if;
    if p_level is null then delete from private.svc_access_v268 a where a.scope=p_scope;
    else insert into private.svc_access_v268(scope,level,updated_by) values(p_scope,p_level,auth.uid())
      on conflict(scope) do update set level=excluded.level,updated_by=excluded.updated_by,updated_at=now(); end if;
  end if;
  insert into private.svc_log_v268(actor,action,detail) values(auth.uid(),'access',jsonb_build_object('scope',p_scope,'level',p_level));
end $$;

revoke all on function public.svc_booking_find_v270(text),public.svc_booking_book_v270(bigint,text,integer[],text) from public,anon,authenticated,service_role;
grant execute on function public.svc_booking_find_v270(text),public.svc_booking_book_v270(bigint,text,integer[],text) to authenticated;
