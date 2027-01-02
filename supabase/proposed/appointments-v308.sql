-- Appointments of JHCIS for the volunteers and the chair, in place of LINE messages. NOT installed. Additive only.
-- The sync program of the main machine sends them (service role). The pages never change a date: that is done in JHCIS.
-- No identity number, phone number, diagnosis or free text is taken. A kind of appointment is shown by name only when the centre said so.

create table private.prb_appt_config_v308(
  only_row boolean primary key default true check(only_row),
  enabled boolean not null default false,
  communities text[] not null default '{*}',             -- '{*}' = all (the centre's choice, 2 Jan 2027), or private.community_key() of each one
  as_of timestamptz, synced_at timestamptz);
insert into private.prb_appt_config_v308 default values;

create table private.prb_appt_kinds_v308(
  code text primary key check(code ~ '^[a-z0-9_]{1,30}$'), label text not null check(char_length(label) between 1 and 60),
  show_name boolean not null default false);
-- The kinds JHCIS has. None of them names a disease. The centre said every kind may be shown by name.
insert into private.prb_appt_kinds_v308 values('a1_medicine','รับยา',true),('a2_result','ฟังผล',true),('a3_wound','ทำแผล',true),('a4_blood','เจาะเลือด',true),
  ('a5_dtx','ตรวจน้ำตาลปลายนิ้ว',true),('a6_bp','วัดความดัน',true),('b_vaccine','รับวัคซีน',true);

create table private.prb_appts_v308(
  source_pcucode text not null, ref text not null check(ref ~ '^[A-Za-z0-9:_-]{1,80}$'),
  source_pid bigint not null, appt_date date not null, appt_time text check(appt_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  place text not null default '' check(char_length(place)<=80), kinds text[] not null default '{}',
  status text not null check(status in ('booked','attended','cancelled')),
  told text check(told in ('told','change','unreached','came')), told_by uuid, told_at timestamptz, want_date date,
  synced_at timestamptz not null default now(),
  primary key(source_pcucode,ref), check(num_nulls(told,told_at) in (0,2)));
create index prb_appts_date_v308 on private.prb_appts_v308(appt_date) where status='booked';
create index prb_appts_person_v308 on private.prb_appts_v308(source_pcucode,source_pid);

create table private.prb_appt_log_v308(
  id bigint generated always as identity primary key, at timestamptz not null default now(), actor uuid,
  action text not null, source_pcucode text, ref text, detail jsonb not null default '{}');

alter table private.prb_appt_config_v308 enable row level security;
alter table private.prb_appt_kinds_v308 enable row level security;
alter table private.prb_appts_v308 enable row level security;
alter table private.prb_appt_log_v308 enable row level security;
revoke all on private.prb_appt_config_v308,private.prb_appt_kinds_v308,private.prb_appts_v308,private.prb_appt_log_v308 from public,anon,authenticated,service_role;

create function private.prb_appt_on_v308(p_community text) returns boolean language sql stable security definer set search_path='' as $$
  select c.enabled and ('*'=any(c.communities) or private.community_key(p_community)=any(c.communities)) from private.prb_appt_config_v308 c $$;

-- One rule for every count and every list. Days are Thai days.
-- "late" needs data taken after the day of the appointment: until then nobody can know whether the person came.
-- What was noted before the day ("told", "not reached") says nothing about coming, so it is not kept for a late one.
create function private.prb_appt_items_v308(p_scope text,p_owner_pid bigint) returns table(
  source_pcucode text,ref text,source_pid bigint,display_name text,house_id uuid,house_no text,community text,volunteer_pid bigint,
  appt_date date,appt_time text,place text,label text,state text,told_by uuid,told_at timestamptz,want_date date,buckets text[])
language sql stable security definer set search_path='' as $$
  with clock as materialized (select (now() at time zone 'Asia/Bangkok')::date d,(c.as_of at time zone 'Asia/Bangkok')::date seen from private.prb_appt_config_v308 c),
  h as materialized (select * from private.prb_houses_v294(p_scope,p_owner_pid) x where private.prb_appt_on_v308(x.community)),
  a as (select a.*,p.display_name,h.id house_id,h.house_no,h.community,h.volunteer_pid,clock.d,clock.seen,
      coalesce((select string_agg(k.label,' · ' order by k.code) from private.prb_appt_kinds_v308 k where k.code=any(a.kinds) and k.show_name),'นัดรับบริการ') label,
      case when a.appt_date<clock.d and a.told in ('told','unreached') and (a.told_at at time zone 'Asia/Bangkok')::date<=a.appt_date then null else a.told end state
    from clock join private.prb_appts_v308 a on a.status='booked' and a.appt_date between clock.d-14 and clock.d+7
    join public.health_persons p on p.source_pcucode=a.source_pcucode and p.source_pid=a.source_pid and p.active
    join h on h.source_pcucode=p.house_pcucode and h.hcode=p.hcode)
  select source_pcucode,ref,source_pid,display_name,house_id,house_no,community,volunteer_pid,appt_date,appt_time,place,label,state,told_by,told_at,want_date,
    array_remove(array[case when appt_date=d then 'today' end,case when appt_date=d+1 then 'tomorrow' end,case when appt_date>=d then 'week' end,
      case when appt_date<d and seen>appt_date and (state is null or state='unreached') then 'late' end,
      case when state in ('change','came') then 'waiting' end,
      case when appt_date>=d and (state is null or state='unreached') then 'untold' end],null)
  from a $$;

create function private.prb_appt_mine_v308(p_volunteer_pid bigint) returns boolean language sql stable security definer set search_path='' as $$
  -- The volunteer of the house; the chair for a house nobody looks after; officers. A chair does not answer for another volunteer.
  select case private.current_role() when 'admin' then true when 'user' then p_volunteer_pid=private.current_volunteer_pid()
    when 'staff' then p_volunteer_pid is null or p_volunteer_pid=private.current_volunteer_pid() else false end $$;

create function public.prb_appt_counts_v308(p_scope text default 'self',p_owner_pid bigint default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v jsonb; v_on boolean; c private.prb_appt_config_v308%rowtype;
begin
  select exists(select 1 from private.prb_houses_v294(p_scope,p_owner_pid) h where private.prb_appt_on_v308(h.community)) into v_on; -- also checks the account
  select * into c from private.prb_appt_config_v308;
  if not v_on or c.as_of is null then return jsonb_build_object('enabled',false); end if;
  select jsonb_build_object('today',count(*) filter(where 'today'=any(buckets)),'tomorrow',count(*) filter(where 'tomorrow'=any(buckets)),
    'week',count(*) filter(where 'week'=any(buckets)),'untold',count(*) filter(where 'untold'=any(buckets)),'late',count(*) filter(where 'late'=any(buckets)),
    'waiting',count(*) filter(where 'waiting'=any(buckets)),'week_told',count(*) filter(where 'week'=any(buckets) and state in ('told','came')),
    'week_change',count(*) filter(where 'week'=any(buckets) and state='change'),'week_unreached',count(*) filter(where 'week'=any(buckets) and state='unreached'))
  into v from private.prb_appt_items_v308(p_scope,p_owner_pid);
  return v||jsonb_build_object('enabled',true,'as_of',c.as_of);
end $$;

create function public.prb_appt_list_v308(p_scope text,p_owner_pid bigint,p_bucket text,p_limit integer default 30,p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v jsonb;
begin
  if p_bucket is null or p_bucket not in ('today','tomorrow','week','late','waiting','untold') then raise exception 'APPT_BUCKET' using errcode='22023'; end if;
  with i as materialized (select i.*,v.display_name owner_name from private.prb_appt_items_v308(p_scope,p_owner_pid) i
      left join public.volunteers v on v.source_pcucode=i.source_pcucode and v.source_pid=i.volunteer_pid where p_bucket=any(i.buckets))
  select jsonb_build_object('total',(select count(*) from i),
    'owners',coalesce((select jsonb_agg(x order by x.name nulls last) from (select volunteer_pid pid,owner_name name,count(*) total,
      count(*) filter(where state in ('told','came')) told from i group by 1,2) x),'[]'),
    'rows',coalesce((select jsonb_agg(to_jsonb(r)-'n' order by r.n) from (
      select i.ref,i.source_pcucode,i.source_pid,i.display_name,i.house_id,i.house_no,i.community,i.volunteer_pid,i.owner_name,i.appt_date,i.appt_time,i.place,
        i.label,i.state,i.told_at,i.want_date,private.prb_appt_mine_v308(i.volunteer_pid) can_tell,
        row_number() over(order by i.owner_name nulls last,i.volunteer_pid,i.appt_date,i.appt_time nulls last,i.house_no,i.source_pid,i.ref) n from i
      order by n limit least(greatest(coalesce(p_limit,30),1),50) offset greatest(coalesce(p_offset,0),0)) r),'[]')) into v;
  return v;
end $$;

-- The house page. The right to the house is the same as for the lists.
create function public.prb_appt_house_v308(p_house_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('ref',i.ref,'source_pcucode',i.source_pcucode,'source_pid',i.source_pid,'display_name',i.display_name,'appt_date',i.appt_date,
    'appt_time',i.appt_time,'place',i.place,'label',i.label,'state',i.state,'told_at',i.told_at,'want_date',i.want_date,
    'can_tell',private.prb_appt_mine_v308(i.volunteer_pid)) order by i.appt_date,i.appt_time nulls last,i.ref),'[]')
  from private.prb_appt_items_v308(case private.current_role() when 'staff' then 'community' else 'self' end,null) i
  where i.house_id=p_house_id and i.buckets&&array['week','late','waiting'] $$;

-- p_date is the date the person was looking at: after a change in JHCIS the old page cannot answer for the new date.
create function public.prb_appt_tell_v308(p_pcucode text,p_ref text,p_date date,p_result text,p_want date default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_day date:=(now() at time zone 'Asia/Bangkok')::date; v_owner bigint; a private.prb_appts_v308%rowtype; v_role text:=private.current_role();
begin
  select i.volunteer_pid into v_owner from private.prb_appt_items_v308(case v_role when 'staff' then 'community' else 'self' end,null) i
    where i.source_pcucode=p_pcucode and i.ref=p_ref;
  if not found or not coalesce(private.prb_appt_mine_v308(v_owner),false) then raise exception 'APPT_NOT_ALLOWED' using errcode='42501'; end if;
  select * into a from private.prb_appts_v308 x where x.source_pcucode=p_pcucode and x.ref=p_ref for update;
  if a.status<>'booked' or a.appt_date is distinct from p_date then raise exception 'APPT_CHANGED' using errcode='22023'; end if;
  if p_result is null or not (p_result in ('change','unreached') or (p_result='told' and a.appt_date>=v_day) or (p_result='came' and a.appt_date<=v_day) or (p_result='reset' and v_role='admin'))
    or (p_want is not null and (p_result<>'change' or p_want<v_day or p_want>v_day+180)) then raise exception 'APPT_RESULT' using errcode='22023'; end if;
  update private.prb_appts_v308 x set told=nullif(p_result,'reset'),told_by=case when p_result<>'reset' then auth.uid() end,
    told_at=case when p_result<>'reset' then now() end,want_date=p_want where x.source_pcucode=p_pcucode and x.ref=p_ref;
  insert into private.prb_appt_log_v308(actor,action,source_pcucode,ref,detail)
    values(auth.uid(),'tell',p_pcucode,p_ref,jsonb_build_object('from',a.told,'to',p_result,'date',a.appt_date,'want',p_want));
  return jsonb_build_object('state',nullif(p_result,'reset'),'at',now());
end $$;

-- The main machine sends ALL appointments of the days from..to: what is missing was taken away in JHCIS.
-- p: {pcucode,as_of,from,to,force?,rows:[{ref,pid,date,time?,place?,kinds?,status}]}
create function public.prb_appt_sync_v308(p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare c private.prb_appt_config_v308%rowtype; v_pcu text:=p->>'pcucode'; v_as timestamptz:=(p->>'as_of')::timestamptz; v_from date:=(p->>'from')::date; v_to date:=(p->>'to')::date;
  v_day date:=(now() at time zone 'Asia/Bangkok')::date; v_sent integer; v_kept integer; v_old integer; v_gone integer;
begin
  select * into c from private.prb_appt_config_v308 for update;
  if not c.enabled then raise exception 'APPT_OFF' using errcode='22023'; end if;
  if coalesce(v_pcu,'')='' or num_nulls(v_as,v_from,v_to)>0 or jsonb_typeof(p->'rows') is distinct from 'array' or jsonb_array_length(p->'rows')>20000
    or v_from<v_day-31 or v_to>v_day+62 or v_to<v_from or v_as>now()+interval '5 minutes' then raise exception 'APPT_INPUT' using errcode='22023'; end if;
  if c.as_of is not null and v_as<=c.as_of then raise exception 'APPT_OLDER_THAN_LAST' using errcode='22023'; end if;
  create temp table if not exists prb_appt_in(ref text,pid bigint,d date,t text,place text,kinds text[],status text) on commit drop;
  truncate pg_temp.prb_appt_in;
  insert into pg_temp.prb_appt_in select r.ref,r.pid,r.date,nullif(btrim(r.time),''),left(btrim(coalesce(r.place,'')),80),coalesce(r.kinds,'{}'),r.status
    from jsonb_to_recordset(p->'rows') r(ref text,pid bigint,date date,"time" text,place text,kinds text[],status text);
  get diagnostics v_sent=row_count;
  if exists(select 1 from pg_temp.prb_appt_in r where r.ref is null or r.pid is null or r.d is null or r.d not between v_from and v_to or r.status is null or r.status not in ('booked','attended','cancelled'))
    or exists(select 1 from pg_temp.prb_appt_in r group by r.ref having count(*)>1) then raise exception 'APPT_INPUT' using errcode='22023'; end if;
  -- Only people of the communities taking part are kept on Cloud.
  delete from pg_temp.prb_appt_in r where not exists(select 1 from public.health_persons q join public.houses h on h.source_pcucode=q.house_pcucode and h.hcode=q.hcode
    where q.source_pcucode=v_pcu and q.source_pid=r.pid and q.active and h.superseded_by is null and h.verification_status='verified_jhcis' and private.prb_appt_on_v308(h.community));
  select count(*) into v_kept from pg_temp.prb_appt_in;
  -- A broken read on the main machine must not wipe the lists.
  select count(*),count(*) filter(where not exists(select 1 from pg_temp.prb_appt_in r where r.ref=a.ref)) into v_old,v_gone
    from private.prb_appts_v308 a where a.source_pcucode=v_pcu and a.status='booked' and a.appt_date between greatest(v_from,v_day) and v_to;
  if v_old>=20 and v_gone*2>v_old and coalesce((p->>'force')::boolean,false) is not true then raise exception 'APPT_TOO_MANY_GONE % of %',v_gone,v_old using errcode='22023'; end if;
  update private.prb_appts_v308 a set status='cancelled',synced_at=now() where a.source_pcucode=v_pcu and a.status='booked' and a.appt_date between v_from and v_to
    and not exists(select 1 from pg_temp.prb_appt_in r where r.ref=a.ref);
  get diagnostics v_gone=row_count;
  insert into private.prb_appts_v308 as a(source_pcucode,ref,source_pid,appt_date,appt_time,place,kinds,status)
    select v_pcu,r.ref,r.pid,r.d,r.t,r.place,array(select k.code from private.prb_appt_kinds_v308 k where k.code=any(r.kinds) order by 1),r.status from pg_temp.prb_appt_in r
  on conflict(source_pcucode,ref) do update set source_pid=excluded.source_pid,appt_date=excluded.appt_date,appt_time=excluded.appt_time,place=excluded.place,kinds=excluded.kinds,
    status=excluded.status,synced_at=now(),
    -- A new date, time or place has to be told again.
    told=case when (a.source_pid,a.appt_date,a.appt_time,a.place) is not distinct from (excluded.source_pid,excluded.appt_date,excluded.appt_time,excluded.place) then a.told end,
    told_by=case when (a.source_pid,a.appt_date,a.appt_time,a.place) is not distinct from (excluded.source_pid,excluded.appt_date,excluded.appt_time,excluded.place) then a.told_by end,
    told_at=case when (a.source_pid,a.appt_date,a.appt_time,a.place) is not distinct from (excluded.source_pid,excluded.appt_date,excluded.appt_time,excluded.place) then a.told_at end,
    want_date=case when (a.source_pid,a.appt_date,a.appt_time,a.place) is not distinct from (excluded.source_pid,excluded.appt_date,excluded.appt_time,excluded.place) then a.want_date end;
  delete from private.prb_appts_v308 a where a.appt_date<v_day-90;
  delete from private.prb_appt_log_v308 l where l.at<now()-interval '1 year';
  update private.prb_appt_config_v308 set as_of=v_as,synced_at=now();
  insert into private.prb_appt_log_v308(action,source_pcucode,detail) values('sync',v_pcu,jsonb_build_object('sent',v_sent,'kept',v_kept,'gone',v_gone,'from',v_from,'to',v_to));
  return jsonb_build_object('sent',v_sent,'kept',v_kept,'gone',v_gone);
end $$;

-- What the volunteers noted, for the officers' screen on the main machine. No names.
create function public.prb_appt_answers_v308(p_since timestamptz) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('pcucode',a.source_pcucode,'ref',a.ref,'date',a.appt_date,'result',a.told,'want',a.want_date,'at',a.told_at) order by a.told_at),'[]')
  from private.prb_appts_v308 a where a.told is not null and a.status='booked' and a.told_at>=coalesce(p_since,now()-interval '30 days') $$;

revoke all on function private.prb_appt_on_v308(text),private.prb_appt_items_v308(text,bigint),private.prb_appt_mine_v308(bigint) from public,anon,authenticated,service_role;
revoke all on function public.prb_appt_counts_v308(text,bigint),public.prb_appt_list_v308(text,bigint,text,integer,integer),public.prb_appt_house_v308(uuid),
  public.prb_appt_tell_v308(text,text,date,text,date),public.prb_appt_sync_v308(jsonb),public.prb_appt_answers_v308(timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.prb_appt_counts_v308(text,bigint),public.prb_appt_list_v308(text,bigint,text,integer,integer),public.prb_appt_house_v308(uuid),
  public.prb_appt_tell_v308(text,text,date,text,date) to authenticated;
grant execute on function public.prb_appt_sync_v308(jsonb),public.prb_appt_answers_v308(timestamptz) to service_role;
