-- Hand out appointments. Local sends the eligibility result and the appointment of each booking; the volunteer
-- calls the person and records the answer. Only date, time, place and a short note come up: no identity number.
-- The round's service_date is the day age and eligibility were counted for; the appointment is what people attend.
alter table private.svc_bookings_v268 add column appt_date date,add column appt_time text check(appt_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  add column appt_place text,add column told text check(told in ('ok','change','unreached')),add column told_by uuid,add column told_at timestamptz,
  add constraint svc_bookings_appt_whole_v272 check(num_nulls(appt_date,appt_time,appt_place) in (0,3));

-- Read once per sign-in: is the button drawn, and how many people still have to be told their date.
create function public.svc_booking_home_v272() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_level integer:=private.svc_level_v268(); v_todo integer:=0;
begin
  if v_level>=2 and private.current_role()<>'admin' then
    select count(*) into v_todo from private.svc_bookings_v268 b cross join lateral private.svc_people_v268(b.source_pid) p
      where b.status='confirmed' and b.appt_date>=private.svc_today_v268() and coalesce(b.told,'unreached')='unreached' and p.source_pcucode=b.source_pcucode;
  end if;
  return jsonb_build_object('level',v_level,'todo',v_todo);
end $$;

create function public.svc_booking_told_v272(p_booking uuid,p_result text) returns text
language plpgsql security definer set search_path='' as $$
declare v_level integer:=private.svc_require_v268(2); b private.svc_bookings_v268%rowtype;
begin
  select * into b from private.svc_bookings_v268 x where x.id=p_booking for update;
  if not found or not exists(select 1 from private.svc_people_v268(b.source_pid) p where p.source_pcucode=b.source_pcucode) then
    raise exception 'ไม่พบรายการนี้ในพื้นที่ของท่าน' using errcode='42501'; end if;
  if b.status<>'confirmed' or b.appt_date is null or b.appt_date<private.svc_today_v268() then
    raise exception 'รายการนี้ไม่มีวันนัดที่ต้องแจ้งแล้ว กรุณาเปิดรายการใหม่อีกครั้ง' using errcode='22023'; end if;
  if p_result is null or p_result not in ('ok','change','unreached') then raise exception 'ผลการแจ้งนัดไม่ถูกต้อง' using errcode='22023'; end if;
  update private.svc_bookings_v268 set told=p_result,told_by=auth.uid(),told_at=now(),updated_by=auth.uid(),updated_at=now() where id=b.id;
  insert into private.svc_log_v268(actor,action,detail) values(auth.uid(),'told',jsonb_build_object('booking',b.id,'result',p_result));
  return p_result;
end $$;

-- p: [{id,status:'confirmed'|'rejected',date,time,place,note}]. A booking cancelled or finished meanwhile is left as it is and reported back.
create function public.svc_booking_appoint_v272(p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare x record; b private.svc_bookings_v268%rowtype; v_out jsonb:='[]'; v_ok boolean;
begin
  if jsonb_typeof(p) is distinct from 'array' or jsonb_array_length(p) not between 1 and 500 then raise exception 'APPOINT_INPUT' using errcode='22023'; end if;
  for x in select (e->>'id')::uuid id,e->>'status' status,(e->>'date')::date date,e->>'time' "time",nullif(btrim(e->>'place'),'') place,
      nullif(left(btrim(coalesce(e->>'note','')),200),'') note from jsonb_array_elements(p) e order by 1 loop
    if x.status is null or x.status not in ('confirmed','rejected') or (x.status='rejected' and (x.note is null or x.date is not null))
      or num_nulls(x.date,x.time,x.place) not in (0,3) or x.date<private.svc_today_v268() then raise exception 'APPOINT_INPUT' using errcode='22023'; end if;
    select * into b from private.svc_bookings_v268 s where s.id=x.id for update;
    if not found then v_out:=v_out||jsonb_build_object('id',x.id,'applied',false); continue; end if;
    v_ok:=b.status in ('pending','booked','confirmed') or (b.status='rejected' and not exists(select 1 from private.svc_bookings_v268 o
      where o.service_key=b.service_key and o.source_pcucode=b.source_pcucode and o.source_pid=b.source_pid and o.status in ('pending','booked','confirmed')));
    if v_ok then
      -- A changed appointment has to be told again.
      update private.svc_bookings_v268 s set status=x.status,appt_date=x.date,appt_time=x.time,appt_place=x.place,
        note=coalesce(x.note,case when b.status<>'rejected' then b.note end),updated_at=now(),
        told=case when (b.appt_date,b.appt_time,b.appt_place) is not distinct from (x.date,x.time,x.place) then b.told end,
        told_by=case when (b.appt_date,b.appt_time,b.appt_place) is not distinct from (x.date,x.time,x.place) then b.told_by end,
        told_at=case when (b.appt_date,b.appt_time,b.appt_place) is not distinct from (x.date,x.time,x.place) then b.told_at end
      where s.id=b.id returning * into b;
      insert into private.svc_log_v268(action,detail) values('appoint',jsonb_build_object('booking',b.id,'to',x.status,'date',x.date));
    end if;
    v_out:=v_out||jsonb_build_object('id',b.id,'applied',v_ok,'status',b.status,'told',b.told);
  end loop;
  return v_out;
end $$;

create or replace function public.svc_booking_list_v268(p_round integer default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_level integer:=private.svc_require_v268(1);
begin
  return coalesce((select jsonb_agg(to_jsonb(x)) from (
    select b.id,b.round_id,r.service_name,r.title,r.service_date,r.start_time,r.end_time,r.place,b.source_pid pid,p.full_name name,p.house_no,p.moo,p.community,
      b.status,b.note,b.override_reason,b.booked_at,coalesce(nullif(btrim(u.display_name),''),'ไม่ระบุ') booked_by_name,
      b.appt_date,b.appt_time,b.appt_place,b.told,
      -- Once a date is given, whoever looks after the house has to call.
      case when v_level=3 or b.booked_by=auth.uid() or (v_level=2 and b.status='confirmed' and b.appt_date is not null) then b.phone end phone,
      (b.status in ('pending','booked','confirmed') and v_level>=2 and (v_level=3 or b.appt_date is null or b.appt_date>private.svc_today_v268())) can_cancel
    from private.svc_bookings_v268 b join private.svc_rounds_v268 r on r.id=b.round_id
    join private.svc_people_v268() p on p.source_pcucode=b.source_pcucode and p.source_pid=b.source_pid
    left join public.profiles u on u.user_id=b.booked_by
    where (p_round is null or b.round_id=p_round) and (coalesce(b.appt_date,r.service_date)>=private.svc_today_v268()-30 or b.status in ('pending','booked','confirmed'))
    order by (b.status in ('cancelled','rejected')),b.appt_date nulls last,b.appt_time,r.service_date,r.id,(b.status<>'pending'),b.booked_at limit 500) x),'[]');
end $$;

create or replace function public.svc_booking_status_v268(p_booking uuid,p_status text,p_note text default null) returns text
language plpgsql security definer set search_path='' as $$
declare v_level integer:=private.svc_require_v268(2); b private.svc_bookings_v268%rowtype; v_date date;
  v_note text:=nullif(left(btrim(coalesce(p_note,'')),200),''); v_live boolean;
begin
  select * into b from private.svc_bookings_v268 x where x.id=p_booking for update;
  if not found or not exists(select 1 from private.svc_people_v268(b.source_pid) p where p.source_pcucode=b.source_pcucode) then
    raise exception 'ไม่พบรายการจองนี้ในพื้นที่ของท่าน' using errcode='42501'; end if;
  select coalesce(b.appt_date,r.service_date) into v_date from private.svc_rounds_v268 r where r.id=b.round_id;
  v_live:=b.status in ('pending','booked','confirmed');
  if v_level<3 and (p_status<>'cancelled' or b.appt_date<=private.svc_today_v268()) then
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

create or replace function public.svc_booking_sync_v268(p jsonb) returns jsonb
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
  update private.svc_bookings_v268 b set phone=null from private.svc_rounds_v268 r where r.id=b.round_id and b.phone is not null and greatest(r.service_date,b.appt_date)<private.svc_today_v268()-90;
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

create or replace function public.svc_booking_export_v268(p_round integer) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'pid',b.source_pid,'status',b.status,'phone',b.phone,'override_reason',b.override_reason,'note',b.note,
    'booked_at',b.booked_at,'updated_at',b.updated_at,'booked_by',p.display_name,
    'told',b.told,'told_at',b.told_at,'told_by',t.display_name) order by b.booked_at),'[]')
  from private.svc_bookings_v268 b left join public.profiles p on p.user_id=b.booked_by
  left join public.profiles t on t.user_id=b.told_by where b.round_id=p_round
$$;

revoke all on function public.svc_booking_home_v272(),public.svc_booking_told_v272(uuid,text),public.svc_booking_appoint_v272(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.svc_booking_home_v272(),public.svc_booking_told_v272(uuid,text) to authenticated;
grant execute on function public.svc_booking_appoint_v272(jsonb) to service_role;
