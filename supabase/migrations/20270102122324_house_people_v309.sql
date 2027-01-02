-- Everybody registered in a house is shown; the rule for who is a target does not change. Additive, and small named changes to six functions.
-- Cloud already holds the people with JHCIS type 2 and 4, but hides them. They are shown with a grey label. Before somebody books or screens for
-- one of them, the person in charge confirms that they have lived here for more than 6 months. That opens booking and screening for that one
-- person and puts them in the officers' existing list "รายการรอตรวจ". Totals and reports change only when the officers put the type right in JHCIS.

-- The texts of the six functions as they are now, kept beside the undo file.
create table private.prb_backup_v309 as select p.oid::regprocedure::text fn,pg_get_functiondef(p.oid) body,md5(pg_get_functiondef(p.oid)) md5,now() saved_at from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where (n.nspname,p.proname) in (('private','health_can_access_person'),('public','screening_plan_for_person_v2023'),('public','start_age_screening_v190'),('public','save_health_ncd_screening'),('private','svc_people_v268'),('public','svc_booking_book_v270'));
alter table private.prb_backup_v309 enable row level security;
revoke all on private.prb_backup_v309 from public,anon,authenticated,service_role;

create table private.prb_residents_v309(
  source_pcucode text not null, source_pid bigint not null, house_pcucode text not null, hcode text not null,
  confirmed_by uuid not null, confirmed_role text not null, confirmed_at timestamptz not null default now(),
  primary key(source_pcucode,source_pid));
alter table private.prb_residents_v309 enable row level security;
revoke all on private.prb_residents_v309 from public,anon,authenticated,service_role;

-- True only for a confirmed person who is still in that house and was not taken out of service by an officer.
create function private.prb_resident_v309(p_pcucode text,p_pid bigint) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from private.prb_residents_v309 c join public.health_persons p on p.source_pcucode=c.source_pcucode and p.source_pid=c.source_pid
      and p.house_pcucode=c.house_pcucode and p.hcode=c.hcode and p.jhcis_typelive in (2,4)
    where c.source_pcucode=p_pcucode and c.source_pid=p_pid
      and not exists(select 1 from public.health_person_residence_status r where r.source_pcucode=c.source_pcucode and r.source_pid=c.source_pid and not r.service_target_active)) $$;

-- The hidden people of the houses the caller looks after. Schools keep no people. Same scope as booking: volunteer own houses, chair own community, officer all.
create function private.prb_away_v309() returns table(source_pcucode text,source_pid bigint,display_name text,gender text,birth_date date,
  house_id uuid,house_no text,moo text,community text,typelive smallint,excluded boolean,confirmed_at timestamptz,confirmed_by uuid)
language plpgsql stable security definer set search_path='' as $$
declare v_role text:=private.current_role(); v_key text:=private.community_key(private.current_community()); v_volunteer bigint:=private.current_volunteer_pid();
begin
  return query select p.source_pcucode,p.source_pid,p.display_name,p.gender,p.birth_date,h.id,h.house_no,h.moo,h.community,p.jhcis_typelive,
    coalesce(not r.service_target_active,false),c.confirmed_at,c.confirmed_by
  from public.houses h join public.health_persons p on p.house_pcucode=h.source_pcucode and p.hcode=h.hcode and not p.active and p.jhcis_typelive in (2,4)
  left join public.health_person_residence_status r on r.source_pcucode=p.source_pcucode and r.source_pid=p.source_pid
  left join private.prb_residents_v309 c on c.source_pcucode=p.source_pcucode and c.source_pid=p.source_pid and c.house_pcucode=p.house_pcucode and c.hcode=p.hcode and coalesce(r.service_target_active,true)
  where h.superseded_by is null and h.verification_status='verified_jhcis' and not private.house_is_school_only_v2225(h)
    and (v_role='admin' or (v_role='staff' and v_key<>'' and private.community_key(h.community)=v_key) or (v_role='user' and h.volunteer_pid=v_volunteer));
end $$;

-- One house, or a search by name or house number. "unclear" counts names whose JHCIS record is closed for another reason (death included): a number only.
create function public.prb_away_people_v309(p_house_id uuid default null,p_query text default null) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare v_query text:=lower(btrim(coalesce(p_query,''))); h public.houses%rowtype; v jsonb; n integer; v_unclear integer:=0;
begin
  if auth.uid() is null or coalesce(private.current_role(),'') not in ('user','staff','admin') then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  if p_house_id is not null then
    select * into h from public.houses x where x.id=p_house_id;
    if h.id is null or not private.health_can_access_house(h.source_pcucode,h.hcode) then raise exception 'HOUSE_OUT_OF_SCOPE' using errcode='42501'; end if;
    select count(*) into v_unclear from public.health_persons p where p.house_pcucode=h.source_pcucode and p.hcode=h.hcode and not p.active
      and p.jhcis_typelive is distinct from 2 and p.jhcis_typelive is distinct from 4 and not private.house_is_school_only_v2225(h);
  elsif char_length(v_query)<2 and v_query !~ '^[0-9]' then return jsonb_build_object('total',0,'unclear',0,'rows','[]'::jsonb); end if;
  with f as materialized(select * from private.prb_away_v309() a where case when p_house_id is not null then a.house_id=p_house_id
    else strpos(lower(a.display_name),v_query)>0 or lower(a.house_no)=v_query end)
  select count(*),coalesce((select jsonb_agg(x) from (select source_pcucode,source_pid,display_name,gender,extract(year from age(current_date,birth_date))::int age_years,
      house_id,house_no,moo,community,excluded,confirmed_at is not null confirmed,confirmed_at,
      (confirmed_by=auth.uid() or private.current_role()<>'user') can_undo from f order by community,house_no,birth_date nulls last,source_pid limit 40) x),'[]')
  into n,v from f;
  if n>0 then
    insert into public.health_audit_log(operator_id,action,entity,entity_id,source_pcucode,hcode,severity,details)
    values(auth.uid(),'READ','house_away_people',coalesce(p_house_id::text,'search'),coalesce(h.source_pcucode,'-'),coalesce(h.hcode,'-'),'info',jsonb_build_object('count',n,'counted_as_target',false));
  end if;
  return jsonb_build_object('total',n,'unclear',v_unclear,'rows',v);
end $$;

-- "Lives here for more than 6 months." Opens booking and screening for this person and asks the officers to put JHCIS right.
create function public.prb_resident_confirm_v309(p_pcucode text,p_pid bigint,p_over_6_months boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a record; p public.health_persons%rowtype; c_note constant text:='ยืนยันว่าอยู่ในพื้นที่มากกว่า 6 เดือน ขอให้ตรวจสถานะการอยู่อาศัยใน JHCIS';
begin
  select * into p from public.health_persons x where x.source_pcucode=p_pcucode and x.source_pid=p_pid for update;
  select * into a from private.prb_away_v309() x where x.source_pcucode=p_pcucode and x.source_pid=p_pid;
  if not found then raise exception 'RESIDENT_NOT_ALLOWED' using errcode='42501'; end if;
  if p_over_6_months is not true then raise exception 'RESIDENT_6_MONTHS' using errcode='22023'; end if;
  if a.excluded then raise exception 'RESIDENT_EXCLUDED' using errcode='22023'; end if;
  if a.confirmed_at is not null then return jsonb_build_object('confirmed',true,'at',a.confirmed_at); end if;
  insert into private.prb_residents_v309 as r(source_pcucode,source_pid,house_pcucode,hcode,confirmed_by,confirmed_role) values(p_pcucode,p_pid,p.house_pcucode,p.hcode,auth.uid(),private.current_role())
  on conflict(source_pcucode,source_pid) do update set house_pcucode=excluded.house_pcucode,hcode=excluded.hcode,confirmed_by=excluded.confirmed_by,confirmed_role=excluded.confirmed_role,confirmed_at=now();
  insert into public.health_person_residence_status as r(source_pcucode,source_pid,house_pcucode,hcode,source_typelive,field_status,registration_status,review_state,service_target_active,report_note,reported_by,reported_at,updated_at)
  values(p_pcucode,p_pid,p.house_pcucode,p.hcode,p.jhcis_typelive,'present','registered_here','pending',true,c_note,auth.uid(),now(),now())
  on conflict(source_pcucode,source_pid) do update set house_pcucode=excluded.house_pcucode,hcode=excluded.hcode,source_typelive=excluded.source_typelive,field_status='present',
    review_state='pending',report_note=c_note,reported_by=auth.uid(),reported_at=now(),decision_note='',decided_by=null,decided_at=null,updated_at=now();
  insert into public.health_person_residence_events(source_pcucode,source_pid,house_pcucode,hcode,action,field_status,service_target_active,note,actor_id,actor_role)
  values(p_pcucode,p_pid,p.house_pcucode,p.hcode,'report_present','present',true,c_note,auth.uid(),private.current_role());
  return jsonb_build_object('confirmed',true,'at',now());
end $$;

-- A wrong confirmation is taken back by the one who made it, the chair or an officer. Nothing already saved is removed.
create function public.prb_resident_undo_v309(p_pcucode text,p_pid bigint) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a record; c_note constant text:='ยกเลิกคำยืนยันว่าอยู่ในพื้นที่มากกว่า 6 เดือน';
begin
  select * into a from private.prb_away_v309() x where x.source_pcucode=p_pcucode and x.source_pid=p_pid and x.confirmed_at is not null;
  if not found or (private.current_role()='user' and a.confirmed_by<>auth.uid()) then raise exception 'RESIDENT_NOT_ALLOWED' using errcode='42501'; end if;
  if exists(select 1 from private.svc_bookings_v268 b where b.source_pcucode=p_pcucode and b.source_pid=p_pid and b.status in ('pending','booked','confirmed')) then raise exception 'RESIDENT_HAS_BOOKING' using errcode='22023'; end if;
  delete from private.prb_residents_v309 r where r.source_pcucode=p_pcucode and r.source_pid=p_pid;
  update public.health_person_residence_status r set field_status='living_elsewhere',review_state='none',report_note=c_note,reported_by=auth.uid(),reported_at=now(),updated_at=now()
    where r.source_pcucode=p_pcucode and r.source_pid=p_pid;
  insert into public.health_person_residence_events(source_pcucode,source_pid,house_pcucode,hcode,action,field_status,service_target_active,note,actor_id,actor_role)
    select r.source_pcucode,r.source_pid,r.house_pcucode,r.hcode,'report_living_elsewhere','living_elsewhere',true,c_note,auth.uid(),private.current_role()
    from public.health_person_residence_status r where r.source_pcucode=p_pcucode and r.source_pid=p_pid;
  return jsonb_build_object('confirmed',false);
end $$;

-- Booking. The main machine never checked these people, so they get every open round of their community and the booking waits for an officer.
create function private.prb_resident_round_v309(p_round integer,p_pcucode text,p_pid bigint) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from private.svc_rounds_v268 r join public.health_persons p on p.source_pcucode=r.source_pcucode and p.source_pid=p_pid
    join public.houses h on h.source_pcucode=p.house_pcucode and h.hcode=p.hcode
    where r.id=p_round and r.source_pcucode=p_pcucode and (r.community is null or private.community_key(r.community)=private.community_key(h.community))) $$;

create function public.svc_booking_away_v309(p_query text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_level integer:=private.svc_require_v268(1); v_today date:=private.svc_today_v268(); v_query text:=lower(btrim(coalesce(p_query,''))); v jsonb;
begin
  if char_length(v_query)<2 and v_query !~ '^[0-9]' then return jsonb_build_object('matched',0,'items','[]'::jsonb); end if;
  with f as materialized(select * from private.prb_away_v309() a where strpos(lower(a.display_name),v_query)>0 or lower(a.house_no)=v_query),
  items as (select f.source_pcucode pcu,f.source_pid pid,f.display_name name,extract(year from age(v_today,f.birth_date))::int age,f.house_no,f.moo,f.community,f.excluded,f.confirmed_at is not null confirmed,
      (select jsonb_agg(jsonb_build_object('round',r.id,'needs_confirm',true,'status',b.status)) from private.svc_rounds_v268 r join private.svc_services_v270 s on s.service_key=r.service_key and s.enabled
        left join private.svc_bookings_v268 b on b.service_key=r.service_key and b.source_pcucode=r.source_pcucode and b.source_pid=f.source_pid
          and (b.status in ('pending','booked','confirmed') or (b.round_id=r.id and b.status in ('attended','no_show')))
        where r.open and r.closes_on>=v_today and r.service_date>=v_today and private.prb_resident_round_v309(r.id,f.source_pcucode,f.source_pid)) services
    from f order by f.community,f.house_no,f.display_name,f.source_pid limit 30)
  select jsonb_build_object('matched',(select count(*) from f),'items',coalesce((select jsonb_agg(to_jsonb(i)||jsonb_build_object('services',coalesce(i.services,'[]'))) from items i),'[]')) into v;
  return v||jsonb_build_object('level',v_level);
end $$;

revoke all on function private.prb_resident_v309(text,bigint),private.prb_away_v309(),private.prb_resident_round_v309(integer,text,bigint) from public,anon,authenticated,service_role;
revoke all on function public.prb_away_people_v309(uuid,text),public.prb_resident_confirm_v309(text,bigint,boolean),public.prb_resident_undo_v309(text,bigint),public.svc_booking_away_v309(text) from public,anon,authenticated,service_role;
grant execute on function public.prb_away_people_v309(uuid,text),public.prb_resident_confirm_v309(text,bigint,boolean),public.prb_resident_undo_v309(text,bigint),public.svc_booking_away_v309(text) to authenticated;

-- The gates that turn these people away let a confirmed one through. Each text must stand exactly once, or nothing is installed.
do $do$
declare x record; d text;
begin
  for x in select * from (values
    ('private.health_can_access_person(text,bigint)','p.active = true','(p.active = true or private.prb_resident_v309(p.source_pcucode,p.source_pid))'),
    ('public.screening_plan_for_person_v2023(text,bigint,date)','source_pid=p_source_pid and active=true;','source_pid=p_source_pid and (active=true or private.prb_resident_v309(source_pcucode,source_pid));'),
    ('public.screening_plan_for_person_v2023(text,bigint,date)','if p.jhcis_typelive not in (1,3) then','if p.jhcis_typelive not in (1,3) and not private.prb_resident_v309(p.source_pcucode,p.source_pid) then'),
    ('public.start_age_screening_v190(text,bigint,date)','source_pid=p_source_pid and active=true;','source_pid=p_source_pid and (active=true or private.prb_resident_v309(source_pcucode,source_pid));'),
    ('public.save_health_ncd_screening(text,bigint,date,numeric,numeric,numeric,integer,integer,integer,text,boolean,boolean,boolean,boolean,text,uuid)','source_pid=p_source_pid and active=true;','source_pid=p_source_pid and (active=true or private.prb_resident_v309(source_pcucode,source_pid));'),
    ('private.svc_people_v268(bigint)','hp.hcode=h.hcode and hp.active','hp.hcode=h.hcode and (hp.active or exists(select 1 from private.prb_residents_v309 c where c.source_pcucode=hp.source_pcucode and c.source_pid=hp.source_pid and c.house_pcucode=hp.house_pcucode and c.hcode=hp.hcode and hp.jhcis_typelive in (2,4)))'),
    ('public.svc_booking_book_v270(bigint,text,integer[],text)','if not found then raise exception ''ไม่พบบุคคลนี้ในกลุ่มที่ท่านจองให้ได้''','if not found and private.prb_resident_v309(v_pcu,p_pid) and private.prb_resident_round_v309(r.id,v_pcu,p_pid) then v_confirm:=true; elsif not found then raise exception ''ไม่พบบุคคลนี้ในกลุ่มที่ท่านจองให้ได้''')
  ) v(fn,was,now_is) loop
    d:=pg_get_functiondef(x.fn::regprocedure);
    if (length(d)-length(replace(d,x.was,'')))/length(x.was)<>1 then raise exception 'SOURCE_CHANGED %',x.fn; end if;
    execute replace(d,x.was,x.now_is);
  end loop;
end $do$;
