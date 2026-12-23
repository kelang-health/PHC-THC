-- Service queue booking by eligibility. Local decides who is a target and sends only the round and
-- JHCIS person numbers; no result, disease or reason leaves Local. Everything is in the private
-- schema and reached only through the functions below. Off by default: nobody but an admin sees it.
-- Rollback: drop the functions named svc_*_v268, then the tables private.svc_*_v268. No other object changes.
create table private.svc_config_v268(
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false,
  updated_by uuid, updated_at timestamptz not null default now());
insert into private.svc_config_v268 default values;

-- scope: 'role:user', 'role:staff', 'community:user:<key>', 'community:staff:<key>', 'person:<uuid>'
-- level: 0 hidden, 1 look, 2 book, 3 manage (staff only). The most specific scope wins.
create table private.svc_access_v268(
  scope text primary key, level smallint not null check(level between 0 and 3),
  updated_by uuid not null, updated_at timestamptz not null default now());

create table private.svc_rounds_v268(
  id integer primary key, source_pcucode text not null, service_key text not null, service_name text not null,
  title text not null, service_date date not null, start_time text not null, end_time text not null,
  place text not null, capacity integer not null check(capacity between 1 and 2000), community text,
  closes_on date not null, contact text not null default '', open boolean not null default false,
  synced_at timestamptz not null default now());

create table private.svc_targets_v268(
  round_id integer not null references private.svc_rounds_v268(id) on delete cascade,
  source_pid bigint not null, needs_confirm boolean not null,
  primary key(round_id,source_pid));

create table private.svc_bookings_v268(
  id uuid primary key default gen_random_uuid(),
  round_id integer not null references private.svc_rounds_v268(id),
  service_key text not null, source_pcucode text not null, source_pid bigint not null, house_key text not null,
  phone text, status text not null check(status in ('pending','booked','confirmed','attended','no_show','cancelled','rejected')),
  override_reason text, note text, booked_by uuid not null, booked_at timestamptz not null default now(),
  updated_by uuid not null, updated_at timestamptz not null default now());
create unique index svc_bookings_one_active_v268 on private.svc_bookings_v268(service_key,source_pcucode,source_pid)
  where status in ('pending','booked','confirmed');
create index svc_bookings_round_v268 on private.svc_bookings_v268(round_id,status);

create table private.svc_log_v268(
  id bigint generated always as identity primary key, at timestamptz not null default now(),
  actor uuid, action text not null, detail jsonb not null default '{}');

alter table private.svc_config_v268 enable row level security;
alter table private.svc_access_v268 enable row level security;
alter table private.svc_rounds_v268 enable row level security;
alter table private.svc_targets_v268 enable row level security;
alter table private.svc_bookings_v268 enable row level security;
alter table private.svc_log_v268 enable row level security;
revoke all on private.svc_config_v268,private.svc_access_v268,private.svc_rounds_v268,private.svc_targets_v268,
  private.svc_bookings_v268,private.svc_log_v268 from public,anon,authenticated,service_role;

create function private.svc_level_v268() returns integer
language plpgsql stable security definer set search_path='' as $$
declare v_role text; v_community text; v_level integer;
begin
  select p.role,private.community_key(p.community) into v_role,v_community
  from public.profiles p where p.user_id=auth.uid() and p.active;
  if v_role is null then return 0; end if;
  if v_role='admin' then return 3; end if;
  if not (select c.enabled from private.svc_config_v268 c) then return 0; end if;
  select a.level into v_level from private.svc_access_v268 a
  join (values ('person:'||auth.uid(),1),('community:'||v_role||':'||v_community,2),('role:'||v_role,3)) s(scope,rank)
    on s.scope=a.scope order by s.rank limit 1;
  return least(coalesce(v_level,0),case when v_role='staff' then 3 else 2 end);
end $$;

-- People this account may act for: admin all, staff own community, volunteer own houses.
create function private.svc_people_v268(p_pid bigint default null) returns table(source_pcucode text,source_pid bigint,full_name text,
  birth_date date,house_no text,moo text,community text)
language plpgsql stable security definer set search_path='' as $$
declare v_role text:=private.current_role(); v_key text:=private.community_key(private.current_community());
  v_volunteer bigint:=private.current_volunteer_pid();
begin
  return query select hp.source_pcucode,hp.source_pid,hp.display_name,hp.birth_date,h.house_no,h.moo,h.community
  from public.houses h join public.health_persons hp on hp.house_pcucode=h.source_pcucode and hp.hcode=h.hcode and hp.active
  where (p_pid is null or hp.source_pid=p_pid) and h.superseded_by is null and h.verification_status='verified_jhcis'
    and (v_role='admin' or (v_role='staff' and v_key<>'' and private.community_key(h.community)=v_key)
      or (v_role='user' and h.volunteer_pid=v_volunteer))
    and not exists(select 1 from public.health_person_residence_status r
      where r.source_pcucode=hp.source_pcucode and r.source_pid=hp.source_pid and not r.service_target_active);
end $$;

create function private.svc_require_v268(p_level integer) returns integer
language plpgsql stable security definer set search_path='' as $$
declare v integer:=private.svc_level_v268();
begin
  if v<p_level then raise exception 'บัญชีนี้ยังไม่ได้รับสิทธิทำรายการนี้' using errcode='42501'; end if;
  return v;
end $$;

create function private.svc_today_v268() returns date language sql stable set search_path='' as
$$select (now() at time zone 'Asia/Bangkok')::date$$;

-- One tiny call per sign-in decides whether the entry button is drawn.
create function public.svc_booking_level_v268() returns integer
language sql stable security definer set search_path='' as $$select private.svc_level_v268()$$;

create function public.svc_booking_rounds_v268() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_level integer:=private.svc_require_v268(1); v_role text:=private.current_role();
begin
  return jsonb_build_object('level',v_level,'role',v_role,'rounds',coalesce((
    select jsonb_agg(to_jsonb(x) order by x.service_date,x.id) from (
      with mine as materialized(select p.source_pcucode,p.source_pid from private.svc_people_v268() p)
      select r.id,r.service_key,r.service_name,r.title,r.service_date,r.start_time,r.end_time,r.place,r.community,r.closes_on,r.contact,
        r.capacity,(select count(*) from private.svc_bookings_v268 b where b.round_id=r.id and b.status not in ('cancelled','rejected')) taken,
        (r.open and r.closes_on>=private.svc_today_v268()) can_book,
        (select count(*) from private.svc_targets_v268 t join mine m on m.source_pid=t.source_pid and m.source_pcucode=r.source_pcucode where t.round_id=r.id) targets
      from private.svc_rounds_v268 r where r.open and r.service_date>=private.svc_today_v268()
    ) x where x.targets>0 or v_role='admin'),'[]'));
end $$;

create function public.svc_booking_people_v268(p_round integer,p_query text default '') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_query text:=lower(btrim(coalesce(p_query,''))); r private.svc_rounds_v268%rowtype;
begin
  perform private.svc_require_v268(1);
  select * into r from private.svc_rounds_v268 x where x.id=p_round and x.open;
  if not found then raise exception 'รอบบริการนี้ปิดแล้ว' using errcode='22023'; end if;
  return (with found as materialized(
      select p.source_pid pid,p.full_name name,extract(year from age(r.service_date,p.birth_date))::int age,p.house_no,p.moo,p.community,
        t.needs_confirm,b.id booking_id,b.status,b.round_id=r.id same_round
      from private.svc_people_v268() p
      join private.svc_targets_v268 t on t.round_id=r.id and t.source_pid=p.source_pid
      left join private.svc_bookings_v268 b on b.service_key=r.service_key and b.source_pcucode=p.source_pcucode
        and b.source_pid=p.source_pid and (b.status in ('pending','booked','confirmed') or (b.round_id=r.id and b.status in ('attended','no_show')))
      where p.source_pcucode=r.source_pcucode and (v_query='' or strpos(lower(p.full_name),v_query)>0 or p.house_no=v_query))
    select jsonb_build_object('matched',(select count(*) from found),'items',coalesce((
      select jsonb_agg(to_jsonb(f)) from (select * from found order by (booking_id is not null),community,house_no,name,pid limit 30) f),'[]')));
end $$;

create function public.svc_booking_book_v268(p_round integer,p_pid bigint,p_phone text,p_override text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_level integer:=private.svc_require_v268(2); r private.svc_rounds_v268%rowtype; v_confirm boolean; v_house text;
  v_phone text:=regexp_replace(coalesce(p_phone,''),'[^0-9]','','g'); v_same integer; v_other integer; v_taken integer;
  v_override text:=nullif(btrim(coalesce(p_override,'')),''); v_id uuid; v_status text;
begin
  if v_phone !~ '^0[0-9]{8,9}$' then raise exception 'กรุณากรอกเบอร์โทร 9–10 หลัก ขึ้นต้นด้วย 0' using errcode='22023'; end if;
  if v_override is not null and (v_level<3 or length(v_override) not between 5 and 200) then
    raise exception 'การอนุมัติใช้เบอร์ซ้ำทำได้เฉพาะเจ้าหน้าที่ และต้องระบุเหตุผล 5–200 ตัวอักษร' using errcode='42501'; end if;
  -- The round row lock makes capacity and phone counts correct when several people book at once.
  select * into r from private.svc_rounds_v268 x where x.id=p_round for update;
  if not found or not r.open or r.closes_on<private.svc_today_v268() or r.service_date<private.svc_today_v268() then
    raise exception 'รอบบริการนี้ปิดรับจองแล้ว' using errcode='22023'; end if;
  select t.needs_confirm into v_confirm from private.svc_targets_v268 t where t.round_id=r.id and t.source_pid=p_pid;
  if not found or not exists(select 1 from private.svc_people_v268(p_pid) p where p.source_pcucode=r.source_pcucode) then
    raise exception 'ไม่พบบุคคลนี้ในกลุ่มที่ท่านจองให้ได้' using errcode='42501'; end if;
  if exists(select 1 from private.svc_bookings_v268 b where b.service_key=r.service_key and b.source_pcucode=r.source_pcucode and b.source_pid=p_pid
    and (b.status in ('pending','booked','confirmed') or (b.round_id=r.id and b.status='attended'))) then
    raise exception 'บุคคลนี้มีคิวบริการนี้อยู่แล้ว' using errcode='22023'; end if;
  select count(*) into v_taken from private.svc_bookings_v268 b where b.round_id=r.id and b.status not in ('cancelled','rejected');
  if v_taken>=r.capacity then raise exception 'รอบนี้เต็มแล้ว' using errcode='22023'; end if;
  select hp.house_pcucode||':'||hp.hcode into v_house from public.health_persons hp where hp.source_pcucode=r.source_pcucode and hp.source_pid=p_pid;
  select count(*),count(*) filter(where b.house_key<>v_house) into v_same,v_other from private.svc_bookings_v268 b
    where b.round_id=r.id and b.phone=v_phone and b.source_pid<>p_pid and b.status not in ('cancelled','rejected');
  if v_override is null then
    if v_other>0 then raise exception 'เบอร์นี้ใช้จองให้คนต่างบ้านแล้ว กรุณาใช้เบอร์ของผู้รับบริการหรือคนในบ้าน' using errcode='22023'; end if;
    if v_same>=2 then raise exception 'เบอร์นี้ใช้ครบ 2 คนในรอบนี้แล้ว กรุณาใช้เบอร์อื่นหรือแจ้งเจ้าหน้าที่' using errcode='22023'; end if;
  elsif v_other=0 and v_same<2 then v_override:=null; end if;
  v_status:=case when v_confirm then 'pending' else 'booked' end;
  begin
    insert into private.svc_bookings_v268(round_id,service_key,source_pcucode,source_pid,house_key,phone,status,override_reason,booked_by,updated_by)
    values(r.id,r.service_key,r.source_pcucode,p_pid,v_house,v_phone,v_status,v_override,auth.uid(),auth.uid()) returning id into v_id;
  exception when unique_violation then raise exception 'บุคคลนี้มีคิวบริการนี้อยู่แล้ว' using errcode='22023'; end;
  insert into private.svc_log_v268(actor,action,detail) values(auth.uid(),'book',jsonb_build_object('booking',v_id,'override',v_override is not null));
  return jsonb_build_object('id',v_id,'status',v_status,'remaining',r.capacity-v_taken-1);
end $$;

create function public.svc_booking_list_v268(p_round integer default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_level integer:=private.svc_require_v268(1);
begin
  return coalesce((select jsonb_agg(to_jsonb(x)) from (
    select b.id,b.round_id,r.service_name,r.title,r.service_date,r.start_time,r.end_time,r.place,b.source_pid pid,p.full_name name,p.house_no,p.moo,p.community,
      b.status,b.note,b.override_reason,b.booked_at,coalesce(nullif(btrim(u.display_name),''),'ไม่ระบุ') booked_by_name,
      case when v_level=3 or b.booked_by=auth.uid() then b.phone end phone,
      (b.status in ('pending','booked','confirmed') and v_level>=2 and (v_level=3 or r.service_date>private.svc_today_v268())) can_cancel
    from private.svc_bookings_v268 b join private.svc_rounds_v268 r on r.id=b.round_id
    join private.svc_people_v268() p on p.source_pcucode=b.source_pcucode and p.source_pid=b.source_pid
    left join public.profiles u on u.user_id=b.booked_by
    where (p_round is null or b.round_id=p_round) and r.service_date>=private.svc_today_v268()-30
    order by (b.status in ('cancelled','rejected')),r.service_date,r.id,(b.status<>'pending'),b.booked_at limit 500) x),'[]');
end $$;

create function public.svc_booking_status_v268(p_booking uuid,p_status text,p_note text default null) returns text
language plpgsql security definer set search_path='' as $$
declare v_level integer:=private.svc_require_v268(2); b private.svc_bookings_v268%rowtype; v_date date;
  v_note text:=nullif(left(btrim(coalesce(p_note,'')),200),''); v_live boolean;
begin
  select * into b from private.svc_bookings_v268 x where x.id=p_booking for update;
  if not found or not exists(select 1 from private.svc_people_v268(b.source_pid) p where p.source_pcucode=b.source_pcucode) then
    raise exception 'ไม่พบรายการจองนี้ในพื้นที่ของท่าน' using errcode='42501'; end if;
  select r.service_date into v_date from private.svc_rounds_v268 r where r.id=b.round_id;
  v_live:=b.status in ('pending','booked','confirmed');
  if v_level<3 and (p_status<>'cancelled' or v_date<=private.svc_today_v268()) then
    raise exception 'รายการนี้ต้องให้เจ้าหน้าที่ดำเนินการ' using errcode='42501'; end if;
  if not coalesce(case p_status when 'cancelled' then v_live when 'rejected' then v_live and v_note is not null
      when 'confirmed' then b.status in ('pending','booked')
      when 'attended' then b.status in ('booked','confirmed','no_show') and v_date<=private.svc_today_v268()
      when 'no_show' then b.status in ('booked','confirmed','attended') and v_date<=private.svc_today_v268() end,false) then
    raise exception 'เปลี่ยนสถานะนี้ไม่ได้ กรุณาตรวจวันบริการ สถานะเดิม และเหตุผล' using errcode='22023'; end if;
  update private.svc_bookings_v268 set status=p_status,note=coalesce(v_note,note),updated_by=auth.uid(),updated_at=now() where id=b.id;
  insert into private.svc_log_v268(actor,action,detail) values(auth.uid(),'status',jsonb_build_object('booking',b.id,'from',b.status,'to',p_status));
  return p_status;
end $$;

create function public.svc_booking_access_v268(p_query text default '') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_query text:=lower(btrim(coalesce(p_query,'')));
begin
  if private.current_role() is distinct from 'admin' then raise exception 'เฉพาะผู้ดูแลระบบ' using errcode='42501'; end if;
  if length(v_query)>=2 then
    return jsonb_build_object('people',coalesce((select jsonb_agg(to_jsonb(x)) from (select p.user_id,p.display_name name,p.role,p.community
      from public.profiles p where p.active and p.role in ('user','staff') and strpos(lower(p.display_name),v_query)>0 order by p.display_name limit 20) x),'[]'));
  end if;
  return jsonb_build_object('enabled',(select c.enabled from private.svc_config_v268 c),
    'communities',coalesce((select jsonb_agg(jsonb_build_object('key',x.key,'name',x.name,'users',x.users,'staff',x.staff) order by x.name) from (
      select private.community_key(p.community) key,min(p.community) name,count(*) filter(where p.role='user') users,count(*) filter(where p.role='staff') staff
      from public.profiles p where p.active and p.role in ('user','staff') and private.community_key(p.community)<>'' group by 1) x),'[]'),
    'rules',coalesce((select jsonb_agg(jsonb_build_object('scope',a.scope,'level',a.level,'updated_at',a.updated_at,'name',p.display_name,'role',p.role,'community',p.community) order by a.scope)
      from private.svc_access_v268 a left join public.profiles p on a.scope='person:'||p.user_id),'[]'));
end $$;

-- p_scope 'switch' turns the whole system on (1) or off (0); a null level removes the rule.
create function public.svc_booking_access_set_v268(p_scope text,p_level integer) returns void
language plpgsql security definer set search_path='' as $$
declare v_max integer;
begin
  if private.current_role() is distinct from 'admin' then raise exception 'เฉพาะผู้ดูแลระบบ' using errcode='42501'; end if;
  if p_scope='switch' then
    if p_level is null or p_level not in (0,1) then raise exception 'ค่าไม่ถูกต้อง' using errcode='22023'; end if;
    update private.svc_config_v268 set enabled=(p_level=1),updated_by=auth.uid(),updated_at=now() where singleton;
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

-- Local only (service role): send one round with its targets, and read its bookings back.
create function public.svc_booking_sync_v268(p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_id integer:=(p->>'id')::integer; o private.svc_rounds_v268%rowtype; v_active integer; v_open boolean:=(p->>'open')::boolean; v_found integer;
begin
  select * into o from private.svc_rounds_v268 r where r.id=v_id for update;
  select count(*) into v_active from private.svc_bookings_v268 b where b.round_id=v_id and b.status not in ('cancelled','rejected');
  if v_active>0 and (o.service_key<>p->>'service_key' or o.service_date<>(p->>'service_date')::date) then
    raise exception 'ROUND_HAS_BOOKINGS' using errcode='22023'; end if;
  if v_active>(p->>'capacity')::integer then raise exception 'CAPACITY_BELOW_BOOKINGS' using errcode='22023'; end if;
  insert into private.svc_rounds_v268 values(v_id,p->>'source_pcucode',p->>'service_key',p->>'service_name',p->>'title',(p->>'service_date')::date,
    p->>'start_time',p->>'end_time',p->>'place',(p->>'capacity')::integer,nullif(p->>'community',''),(p->>'closes_on')::date,coalesce(p->>'contact',''),v_open,now())
  on conflict(id) do update set service_key=excluded.service_key,service_name=excluded.service_name,title=excluded.title,service_date=excluded.service_date,
    start_time=excluded.start_time,end_time=excluded.end_time,place=excluded.place,capacity=excluded.capacity,community=excluded.community,
    closes_on=excluded.closes_on,contact=excluded.contact,open=excluded.open,synced_at=now();
  -- Targets of closed or past rounds are not needed on Cloud; phone numbers are dropped 90 days after the service.
  delete from private.svc_targets_v268 t using private.svc_rounds_v268 r where r.id=t.round_id and (r.id=v_id or not r.open or r.service_date<private.svc_today_v268());
  update private.svc_bookings_v268 b set phone=null from private.svc_rounds_v268 r where r.id=b.round_id and b.phone is not null and r.service_date<private.svc_today_v268()-90;
  if v_open then
    insert into private.svc_targets_v268(round_id,source_pid,needs_confirm)
    select v_id,x.pid,bool_or(x.c) from (select value::bigint pid,false c from jsonb_array_elements_text(p->'eligible')
      union all select value::bigint,true from jsonb_array_elements_text(p->'confirm')) x group by x.pid;
  end if;
  select count(*) into v_found from private.svc_targets_v268 t join public.health_persons h on h.source_pcucode=p->>'source_pcucode' and h.source_pid=t.source_pid and h.active
    where t.round_id=v_id;
  insert into private.svc_log_v268(action,detail) values('sync',jsonb_build_object('round',v_id,'open',v_open,'targets',v_found));
  return jsonb_build_object('targets',v_found,'bookings',v_active);
end $$;

create function public.svc_booking_export_v268(p_round integer) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'pid',b.source_pid,'status',b.status,'phone',b.phone,'override_reason',b.override_reason,'note',b.note,
    'booked_at',b.booked_at,'updated_at',b.updated_at,'booked_by',p.display_name) order by b.booked_at),'[]')
  from private.svc_bookings_v268 b left join public.profiles p on p.user_id=b.booked_by where b.round_id=p_round
$$;

revoke all on function private.svc_level_v268(),private.svc_people_v268(bigint),private.svc_require_v268(integer),private.svc_today_v268(),
  public.svc_booking_level_v268(),public.svc_booking_rounds_v268(),public.svc_booking_people_v268(integer,text),
  public.svc_booking_book_v268(integer,bigint,text,text),public.svc_booking_list_v268(integer),public.svc_booking_status_v268(uuid,text,text),
  public.svc_booking_access_v268(text),public.svc_booking_access_set_v268(text,integer),
  public.svc_booking_sync_v268(jsonb),public.svc_booking_export_v268(integer) from public,anon,authenticated,service_role;
grant execute on function public.svc_booking_level_v268(),public.svc_booking_rounds_v268(),public.svc_booking_people_v268(integer,text),
  public.svc_booking_book_v268(integer,bigint,text,text),public.svc_booking_list_v268(integer),public.svc_booking_status_v268(uuid,text,text),
  public.svc_booking_access_v268(text),public.svc_booking_access_set_v268(text,integer) to authenticated;
grant execute on function public.svc_booking_sync_v268(jsonb),public.svc_booking_export_v268(integer) to service_role;
