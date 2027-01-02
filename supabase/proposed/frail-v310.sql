-- Survey of vulnerable groups, after the definitions of PinHouse (Chiang Mai Provincial Public Health Office, JHCIS catalogue v1). NOT installed. Additive only.
-- Counted from the register: age groups and people over 60 who live alone. From JHCIS (sent by the main machine): third trimester, physical disability, COPD/asthma.
-- Bedridden, dialysis and oxygen at home are noted by the volunteer and count only after an officer confirmed them.
-- No level of urgency is made up here: the manual has none. A group whose source is not connected has no number, never zero.

create table private.prb_frail_config_v310(only_row boolean primary key default true check(only_row), as_of timestamptz, synced_at timestamptz);
insert into private.prb_frail_config_v310 default values;

create table private.prb_frail_groups_v310(code text primary key, pos integer not null, label text not null, kind text not null check(kind in ('register','alone','jhcis','staff')), enabled boolean not null default true);
insert into private.prb_frail_groups_v310 values('child_under5',1,'เด็กอายุน้อยกว่า 5 ปี','register',true),('elder70',2,'ผู้สูงอายุ 70 ปีขึ้นไป','register',true),
  ('elder60_alone',3,'ผู้สูงอายุ 60 ปีขึ้นไปที่อยู่ลำพัง','alone',true),('pregnant_t3',4,'หญิงตั้งครรภ์ไตรมาส 3','jhcis',true),('mobility_disab',5,'พิการด้านการเคลื่อนไหว','jhcis',true),
  ('resp_chronic',6,'โรคทางเดินหายใจเรื้อรัง','jhcis',true),('bedbound',7,'ผู้ป่วยติดเตียง','staff',true),('dialysis',8,'ผู้ป่วยฟอกไต','staff',true),('oxygen',9,'ผู้ป่วยใช้ออกซิเจน','staff',true),
  -- Tenth group of the catalogue (26 Dec 2026). Off until the centre decides.
  ('cardio_stroke',10,'โรคหัวใจและหลอดเลือดสมอง','jhcis',false);

-- What JHCIS says. Only the group and, for a pregnancy, the days it lasts. No diagnosis code.
create table private.prb_frail_source_v310(source_pcucode text not null, source_pid bigint not null, code text not null references private.prb_frail_groups_v310,
  from_on date, to_on date, first_seen timestamptz not null default now(), primary key(source_pcucode,source_pid,code));

-- What was heard at the house (answer) and what the officer decided (member). closed = the officer has dealt with the answer.
create table private.prb_frail_answers_v310(source_pcucode text not null, source_pid bigint not null, code text not null references private.prb_frail_groups_v310,
  answer boolean, answered_by uuid, answered_at timestamptz, member boolean, decided_by uuid, decided_at timestamptz, closed boolean not null default false,
  primary key(source_pcucode,source_pid,code));

create table private.prb_frail_surveys_v310(house_id uuid primary key references public.houses(id) on delete cascade, surveyed_at timestamptz not null, surveyed_by uuid not null, people integer not null);
create table private.prb_frail_log_v310(id bigint generated always as identity primary key, at timestamptz not null default now(), actor uuid, action text not null,
  house_id uuid, source_pcucode text, source_pid bigint, code text, detail jsonb not null default '{}');

do $$ declare t text; begin foreach t in array array['config','groups','source','answers','surveys','log'] loop
  execute format('alter table private.prb_frail_%s_v310 enable row level security',t);
  execute format('revoke all on private.prb_frail_%s_v310 from public,anon,authenticated,service_role',t); end loop; end $$;

-- jit=off: compiling these queries takes about a second, running them a fraction of it.
-- One rule for every number, list and pin: one row for each person who is in a group or has something to check. Days are Thai days; the age is that of today.
-- codes = counted. asks = waiting for an officer, or a question nobody has answered yet ("source": vhv, adl or register).
create function private.prb_frail_people_v310(p_scope text,p_owner_pid bigint,p_community text default null,p_house_id uuid default null) returns table(
  source_pcucode text,source_pid bigint,display_name text,gender text,age integer,house_id uuid,house_no text,moo text,community text,volunteer_pid bigint,
  latitude double precision,longitude double precision,codes text[],asks jsonb)
language sql stable security definer set search_path='' set jit=off as $$
  with day as materialized (select (now() at time zone 'Asia/Bangkok')::date d),
  h as materialized (select x.* from private.prb_houses_v294(p_scope,p_owner_pid) x where not private.house_is_school_only_v2225(x)
    and (p_community is null or private.community_key(x.community)=private.community_key(p_community)) and (p_house_id is null or x.id=p_house_id)),
  p as materialized (select p.source_pcucode,p.source_pid,p.display_name,p.gender,p.adl_assessed_on,coalesce(p.adl_group_code='1B1282' and p.adl_assessed_on>=day.d-365,false) hint,day.d,extract(year from age(day.d,p.birth_date))::int age,
      count(*) over(partition by p.house_pcucode,p.hcode)=1 alone,h.id house_id,h.house_no,h.moo,h.community,h.volunteer_pid,h.latitude::double precision latitude,h.longitude::double precision longitude
    from day cross join h join public.health_persons p on p.house_pcucode=h.source_pcucode and p.hcode=h.hcode and p.active and p.jhcis_typelive in (1,3))
  select p.source_pcucode,p.source_pid,p.display_name,p.gender,p.age,p.house_id,p.house_no,p.moo,p.community,p.volunteer_pid,p.latitude,p.longitude,one.codes,one.asks
  -- Worked out person by person: joining whole lists took seconds for an officer.
  from p cross join lateral (
    select coalesce(array_agg(e.code order by gr.pos) filter(where e.counted),'{}') codes,
      coalesce(jsonb_agg(jsonb_build_object('code',e.code,'says',e.says,'source',e.source,'at',e.at) order by gr.pos) filter(where e.source is not null),'[]') asks
    from (
      select c.code,true counted,null::boolean says,null::text source,null::timestamptz at from (values('child_under5',p.age<5),('elder70',p.age>=70)) c(code,yes) where c.yes
      union all -- alone: the register speaks until somebody asked at the house
      select 'elder60_alone',true,null,case when a.answer is null then 'register' end,a.answered_at
        from (select 1) x left join private.prb_frail_answers_v310 a on a.source_pcucode=p.source_pcucode and a.source_pid=p.source_pid and a.code='elder60_alone'
        where p.age>=60 and coalesce(a.answer,p.alone)
      union all -- from JHCIS, unless an officer said since then that it is not so
      select s.code,true,case when v.open then false end,case when v.open then 'vhv' end,a.answered_at
        from private.prb_frail_source_v310 s left join private.prb_frail_answers_v310 a on a.source_pcucode=s.source_pcucode and a.source_pid=s.source_pid and a.code=s.code
        cross join lateral (select coalesce(a.answer is false and not a.closed and a.answered_at>=s.first_seen,false) open) v
        where s.source_pcucode=p.source_pcucode and s.source_pid=p.source_pid and coalesce(p.d>=s.from_on,true) and coalesce(p.d<=s.to_on,true)
          and not coalesce(a.member=false and a.decided_at>=s.first_seen,false)
      union all -- noted by people: counted when an officer said yes
      select a.code,coalesce(a.member,false),case when v.open then a.answer end,case when v.open then 'vhv' end,case when v.open then a.answered_at end
        from private.prb_frail_answers_v310 a cross join lateral (select coalesce(a.answer is not null and not a.closed
          and (a.answer is distinct from coalesce(a.member,a.code='bedbound' and p.hint) or (a.member is null and a.answer)),false) open) v
        where a.source_pcucode=p.source_pcucode and a.source_pid=p.source_pid and a.code in ('bedbound','dialysis','oxygen') and (a.member or v.open)
      union all -- the last daily-living assessment of the past year says bedridden: a hint for asking, not a member of the group
      select 'bedbound',false,null,'adl',p.adl_assessed_on::timestamptz where p.hint
        and not exists(select 1 from private.prb_frail_answers_v310 a where a.source_pcucode=p.source_pcucode and a.source_pid=p.source_pid and a.code='bedbound' and num_nonnulls(a.answer,a.member)>0)
    ) e join private.prb_frail_groups_v310 gr on gr.code=e.code and gr.enabled) one
  where cardinality(one.codes)>0 or one.asks<>'[]'::jsonb $$;

-- Numbers only, no names. People and houses are counted once however many groups they are in.
create function public.prb_frail_counts_v310(p_scope text default 'self',p_owner_pid bigint default null,p_community text default null) returns jsonb
language sql stable security definer set search_path='' set jit=off as $$
  with c as materialized (select * from private.prb_frail_config_v310), i as materialized (select * from private.prb_frail_people_v310(p_scope,p_owner_pid,p_community)),
  hs as materialized (select i.house_id,min(i.community) community,min(i.volunteer_pid) volunteer_pid,bool_or(cardinality(i.codes)>0) member,bool_or(i.latitude is null) no_pin,
      coalesce(bool_or(s.surveyed_at>=now()-interval '365 days'),false) done from i left join private.prb_frail_surveys_v310 s on s.house_id=i.house_id group by 1)
  select jsonb_build_object('people',(select count(*) from i where cardinality(codes)>0),'houses',(select count(*) from hs where member),'no_pin',(select count(*) from hs where member and no_pin),
    'survey_houses',(select count(*) from hs),'survey_done',(select count(*) from hs where done),
    'waiting',(select count(*) from i where exists(select 1 from jsonb_array_elements(i.asks) a where a->>'source' in ('vhv','adl'))),
    'source_as_of',(select as_of from c),
    'groups',(select jsonb_agg(jsonb_build_object('code',g.code,'label',g.label,'kind',g.kind,
        'people',case when g.kind<>'jhcis' or (select as_of from c) is not null then (select count(*) from i where g.code=any(i.codes)) end,
        'houses',case when g.kind<>'jhcis' or (select as_of from c) is not null then (select count(distinct i.house_id) from i where g.code=any(i.codes)) end,
        'unasked',case when g.kind='alone' then (select count(*) from i where exists(select 1 from jsonb_array_elements(i.asks) a where a->>'code'=g.code and a->>'source'='register')) end) order by g.pos)
      from private.prb_frail_groups_v310 g where g.enabled),
    'owners',(select coalesce(jsonb_agg(x order by x.name nulls last),'[]') from (select hs.volunteer_pid pid,(select v.display_name from public.volunteers v where v.source_pid=hs.volunteer_pid order by v.active desc limit 1) name,hs.community,count(*) houses,count(*) filter(where hs.done) done
        from hs where private.current_role()='staff' or p_community is not null group by 1,2,3) x),
    'communities',(select coalesce(jsonb_agg(x order by x.community),'[]') from (select community,count(*) houses,count(*) filter(where done) done from hs where private.current_role()='admin' group by 1) x)) $$;

-- Names. p_code: a group, 'all', 'waiting' (for the officers), or 'todo' (houses not asked in the past year, one row for each person).
create function public.prb_frail_list_v310(p_scope text,p_owner_pid bigint,p_community text,p_code text,p_limit integer default 30,p_offset integer default 0) returns jsonb
language plpgsql volatile security definer set search_path='' set jit=off as $$
declare v jsonb; v_total integer;
begin
  if p_code is null or not (p_code in ('all','waiting','todo') or exists(select 1 from private.prb_frail_groups_v310 g where g.code=p_code and g.enabled)) then raise exception 'FRAIL_GROUP' using errcode='22023'; end if;
  with i as materialized (select i.*,s.surveyed_at from private.prb_frail_people_v310(p_scope,p_owner_pid,p_community) i left join private.prb_frail_surveys_v310 s on s.house_id=i.house_id
    where case p_code when 'all' then cardinality(i.codes)>0 when 'waiting' then exists(select 1 from jsonb_array_elements(i.asks) a where a->>'source' in ('vhv','adl'))
      when 'todo' then coalesce(s.surveyed_at<now()-interval '365 days',true) else p_code=any(i.codes) end)
  select count(*),coalesce((select jsonb_agg(to_jsonb(r)-'n' order by r.n) from (select i.source_pcucode,i.source_pid,i.display_name,i.gender,i.age,i.house_id,i.house_no,i.moo,i.community,
      i.latitude,i.longitude,i.codes,i.asks,i.surveyed_at,row_number() over(order by i.community,i.moo,nullif(regexp_replace(i.house_no,'\D.*$',''),'')::numeric nulls last,i.house_no,i.house_id,i.age desc,i.source_pid) n from i
      order by n limit least(greatest(coalesce(p_limit,30),1),50) offset greatest(coalesce(p_offset,0),0)) r),'[]') into v_total,v from i;
  if jsonb_array_length(v)>0 then insert into private.prb_frail_log_v310(actor,action,detail) values(auth.uid(),'read_list',jsonb_build_object('code',p_code,'rows',jsonb_array_length(v),'from',coalesce(p_offset,0))); end if;
  return jsonb_build_object('total',v_total,'rows',v);
end $$;

-- Pins: one for each house, with numbers and no names.
create function public.prb_frail_map_v310(p_scope text,p_owner_pid bigint,p_community text default null) returns jsonb
language sql stable security definer set search_path='' set jit=off as $$
  select coalesce(jsonb_agg(x),'[]') from (select i.house_id id,i.house_no,i.moo,i.community,i.latitude,i.longitude,jsonb_agg(to_jsonb(i.codes)) people
    from private.prb_frail_people_v310(p_scope,p_owner_pid,p_community) i where cardinality(i.codes)>0 group by 1,2,3,4,5,6 order by i.community,i.house_no,i.house_id) x $$;

create function private.prb_frail_house_v310(p_house_id uuid) returns public.houses language plpgsql stable security definer set search_path='' as $$
declare h public.houses%rowtype;
begin
  if auth.uid() is null or coalesce(private.current_role(),'') not in ('user','staff','admin') then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  select * into h from public.houses x where x.id=p_house_id;
  if h.id is null or not private.health_can_access_house(h.source_pcucode,h.hcode) or private.house_is_school_only_v2225(h) then raise exception 'HOUSE_OUT_OF_SCOPE' using errcode='42501'; end if;
  return h;
end $$;

-- The survey form of one house: everybody in it, what is known, and which questions need an answer.
create function public.prb_frail_form_v310(p_house_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' set jit=off as $$
declare h public.houses%rowtype:=private.prb_frail_house_v310(p_house_id); v jsonb;
begin
  select jsonb_build_object('house_id',h.id,'house_no',h.house_no,'moo',h.moo,'community',h.community,'source_ready',(select as_of is not null from private.prb_frail_config_v310),
    'surveyed_at',(select s.surveyed_at from private.prb_frail_surveys_v310 s where s.house_id=h.id),
    'groups',(select jsonb_agg(jsonb_build_object('code',g.code,'label',g.label,'kind',g.kind) order by g.pos) from private.prb_frail_groups_v310 g where g.enabled),
    'people',coalesce((select jsonb_agg(jsonb_build_object('source_pcucode',p.source_pcucode,'source_pid',p.source_pid,'display_name',p.display_name,'gender',p.gender,
        'age',extract(year from age((now() at time zone 'Asia/Bangkok')::date,p.birth_date))::int,'codes',coalesce(to_jsonb(i.codes),'[]'),'asks',coalesce(i.asks,'[]'),
        'alone',(select a.answer from private.prb_frail_answers_v310 a where a.source_pcucode=p.source_pcucode and a.source_pid=p.source_pid and a.code='elder60_alone')) order by p.birth_date nulls last,p.source_pid)
      from public.health_persons p left join private.prb_frail_people_v310(case private.current_role() when 'staff' then 'community' else 'self' end,null,null,h.id) i on i.source_pcucode=p.source_pcucode and i.source_pid=p.source_pid
      where p.house_pcucode=h.source_pcucode and p.hcode=h.hcode and p.active and p.jhcis_typelive in (1,3)),'[]')) into v;
  return v;
end $$;

-- One save for the whole house. p_answers: [{pid,pcucode,code,yes}]. Nobody is written down as "no" unless p_all_asked says that everybody was asked.
create function public.prb_frail_save_v310(p_house_id uuid,p_answers jsonb,p_all_asked boolean) returns jsonb
language plpgsql security definer set search_path='' set jit=off as $$
declare h public.houses%rowtype:=private.prb_frail_house_v310(p_house_id); v_admin boolean:=private.current_role()='admin'; x record; v_people integer; v_changed integer:=0; v_wait integer; f record; v_now boolean;
begin
  if p_all_asked is not true then raise exception 'FRAIL_NOT_ASKED' using errcode='22023'; end if;
  if jsonb_typeof(p_answers) is distinct from 'array' or jsonb_array_length(p_answers)>400 then raise exception 'FRAIL_INPUT' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('frail:'||h.id,0));
  select count(*) into v_people from public.health_persons p where p.house_pcucode=h.source_pcucode and p.hcode=h.hcode and p.active and p.jhcis_typelive in (1,3);
  if v_people=0 then raise exception 'FRAIL_EMPTY_HOUSE' using errcode='22023'; end if;
  create temp table if not exists prb_frail_now(pcu text,pid bigint,codes text[],asks jsonb) on commit drop; truncate pg_temp.prb_frail_now;
  insert into pg_temp.prb_frail_now select i.source_pcucode,i.source_pid,i.codes,i.asks from private.prb_frail_people_v310(case when private.current_role()='staff' then 'community' else 'self' end,null,null,h.id) i;
  if exists(select 1 from jsonb_to_recordset(p_answers) a(pcucode text,pid bigint,code text,yes boolean) where a.pcucode is null or a.pid is null or a.yes is null or a.code is null
      or not exists(select 1 from private.prb_frail_groups_v310 g where g.code=a.code and g.enabled and (g.kind in ('alone','staff') or (g.kind='jhcis' and a.yes is false)))
      or not exists(select 1 from public.health_persons p where p.source_pcucode=a.pcucode and p.source_pid=a.pid and p.house_pcucode=h.source_pcucode and p.hcode=h.hcode and p.active and p.jhcis_typelive in (1,3)
        and (a.code<>'elder60_alone' or p.birth_date<=(now() at time zone 'Asia/Bangkok')::date-interval '60 years')))
    or exists(select 1 from jsonb_to_recordset(p_answers) a(pcucode text,pid bigint,code text) group by a.pcucode,a.pid,a.code having count(*)>1) then raise exception 'FRAIL_INPUT' using errcode='22023'; end if;
  -- A question the register raised has to be answered, not passed over.
  if exists(select 1 from pg_temp.prb_frail_now n cross join lateral jsonb_array_elements(n.asks) q where q->>'source' in ('adl','register')
      and not exists(select 1 from jsonb_to_recordset(p_answers) a(pcucode text,pid bigint,code text) where a.pcucode=n.pcu and a.pid=n.pid and a.code=q->>'code')) then raise exception 'FRAIL_UNANSWERED' using errcode='22023'; end if;
  for x in select a.*,g.kind from jsonb_to_recordset(p_answers) a(pcucode text,pid bigint,code text,yes boolean) join private.prb_frail_groups_v310 g on g.code=a.code loop
    select * into f from private.prb_frail_answers_v310 a where a.source_pcucode=x.pcucode and a.source_pid=x.pid and a.code=x.code;
    -- What the page showed: an answer still waiting, else what counts now.
    select coalesce((select (q->>'says')::boolean from jsonb_array_elements(n.asks) q where q->>'code'=x.code and q->>'source'='vhv'),x.code=any(n.codes)) into v_now from pg_temp.prb_frail_now n where n.pcu=x.pcucode and n.pid=x.pid;
    v_now:=coalesce(v_now,false);
    if x.kind='alone' then
      if f.answer is not distinct from x.yes then continue; end if;
    elsif x.yes=v_now and not exists(select 1 from pg_temp.prb_frail_now n cross join lateral jsonb_array_elements(n.asks) q where n.pcu=x.pcucode and n.pid=x.pid and q->>'code'=x.code and (v_admin or q->>'source'='adl')) then continue;
    end if;
    insert into private.prb_frail_answers_v310 as t(source_pcucode,source_pid,code,answer,answered_by,answered_at,member,decided_by,decided_at,closed)
      values(x.pcucode,x.pid,x.code,x.yes,auth.uid(),now(),case when v_admin and x.kind<>'alone' then x.yes end,case when v_admin and x.kind<>'alone' then auth.uid() end,case when v_admin and x.kind<>'alone' then now() end,v_admin or x.kind='alone')
    on conflict(source_pcucode,source_pid,code) do update set answer=excluded.answer,answered_by=excluded.answered_by,answered_at=now(),closed=excluded.closed,
      member=case when v_admin and x.kind<>'alone' then excluded.member else t.member end,decided_by=coalesce(excluded.decided_by,t.decided_by),decided_at=coalesce(excluded.decided_at,t.decided_at);
    insert into private.prb_frail_log_v310(actor,action,house_id,source_pcucode,source_pid,code,detail) values(auth.uid(),'answer',h.id,x.pcucode,x.pid,x.code,jsonb_build_object('yes',x.yes,'before',f.answer,'role',private.current_role()));
    v_changed:=v_changed+1;
  end loop;
  insert into private.prb_frail_surveys_v310 as s values(h.id,now(),auth.uid(),v_people) on conflict(house_id) do update set surveyed_at=now(),surveyed_by=auth.uid(),people=excluded.people;
  insert into private.prb_frail_log_v310(actor,action,house_id,detail) values(auth.uid(),'survey',h.id,jsonb_build_object('people',v_people,'changed',v_changed));
  select count(*) into v_wait from private.prb_frail_people_v310(case when private.current_role()='staff' then 'community' else 'self' end,null,null,h.id) i where exists(select 1 from jsonb_array_elements(i.asks) q where q->>'source'='vhv');
  return jsonb_build_object('saved',true,'changed',v_changed,'waiting',v_wait,'at',now());
end $$;

-- Officers only. "No" for something that comes from JHCIS takes it off the lists here; the register itself is put right in JHCIS.
create function public.prb_frail_decide_v310(p_pcucode text,p_pid bigint,p_code text,p_yes boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_was jsonb;
begin
  if private.current_role() is distinct from 'admin' then raise exception 'FRAIL_NOT_ALLOWED' using errcode='42501'; end if;
  if p_yes is null or not exists(select 1 from private.prb_frail_groups_v310 g where g.code=p_code and g.enabled and g.kind in ('staff','jhcis'))
    or not exists(select 1 from public.health_persons p where p.source_pcucode=p_pcucode and p.source_pid=p_pid and p.active) then raise exception 'FRAIL_INPUT' using errcode='22023'; end if;
  select to_jsonb(a) into v_was from private.prb_frail_answers_v310 a where a.source_pcucode=p_pcucode and a.source_pid=p_pid and a.code=p_code for update;
  insert into private.prb_frail_answers_v310 as t(source_pcucode,source_pid,code,member,decided_by,decided_at,closed) values(p_pcucode,p_pid,p_code,p_yes,auth.uid(),now(),true)
    on conflict(source_pcucode,source_pid,code) do update set member=excluded.member,decided_by=excluded.decided_by,decided_at=now(),closed=true;
  insert into private.prb_frail_log_v310(actor,action,source_pcucode,source_pid,code,detail) values(auth.uid(),'decide',p_pcucode,p_pid,p_code,jsonb_build_object('yes',p_yes,'before',v_was->'member','heard',v_was->'answer'));
  return jsonb_build_object('member',p_yes);
end $$;

-- The main machine sends everybody of the groups it reads: who is missing has left the group. p: {pcucode,as_of,codes:[…],force?,rows:[{pid,code,from?,to?}]}
create function public.prb_frail_sync_v310(p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_pcu text:=p->>'pcucode'; v_as timestamptz:=(p->>'as_of')::timestamptz; v_codes text[]; v_last timestamptz; v_sent integer; v_kept integer; v_old integer; v_gone integer;
begin
  select as_of into v_last from private.prb_frail_config_v310 for update;
  if coalesce(v_pcu,'')='' or v_as is null or v_as>now()+interval '5 minutes' or jsonb_typeof(p->'rows') is distinct from 'array' or jsonb_array_length(p->'rows')>20000 or jsonb_typeof(p->'codes') is distinct from 'array' then raise exception 'FRAIL_INPUT' using errcode='22023'; end if;
  if v_last is not null and v_as<=v_last then raise exception 'FRAIL_OLDER_THAN_LAST' using errcode='22023'; end if;
  select array_agg(c) into v_codes from jsonb_array_elements_text(p->'codes') c;
  -- Every group in use must be in the parcel, or its number would be wrong without anybody noticing.
  if exists(select 1 from private.prb_frail_groups_v310 g where g.kind='jhcis' and g.enabled and not coalesce(g.code=any(v_codes),false)) then raise exception 'FRAIL_GROUP_MISSING' using errcode='22023'; end if;
  create temp table if not exists prb_frail_in(pid bigint,code text,a date,b date) on commit drop; truncate pg_temp.prb_frail_in;
  insert into pg_temp.prb_frail_in select r.pid,r.code,r."from",r."to" from jsonb_to_recordset(p->'rows') r(pid bigint,code text,"from" date,"to" date);
  get diagnostics v_sent=row_count;
  if exists(select 1 from pg_temp.prb_frail_in r where r.pid is null or r.code is null or not r.code=any(v_codes) or (r.code='pregnant_t3') is distinct from (num_nulls(r.a,r.b)=0) or r.b<r.a or r.b>r.a+98
      or not exists(select 1 from private.prb_frail_groups_v310 g where g.code=r.code and g.kind='jhcis')) or exists(select 1 from pg_temp.prb_frail_in r group by r.pid,r.code having count(*)>1) then raise exception 'FRAIL_INPUT' using errcode='22023'; end if;
  delete from pg_temp.prb_frail_in r where not exists(select 1 from public.health_persons q where q.source_pcucode=v_pcu and q.source_pid=r.pid and q.active)
    or not exists(select 1 from private.prb_frail_groups_v310 g where g.code=r.code and g.enabled);
  select count(*) into v_kept from pg_temp.prb_frail_in;
  -- A broken read on the main machine must not wipe a group.
  for v_old,v_gone in select count(*),count(*) filter(where not exists(select 1 from pg_temp.prb_frail_in r where r.pid=s.source_pid and r.code=s.code)) from private.prb_frail_source_v310 s where s.source_pcucode=v_pcu and s.code<>'pregnant_t3' group by s.code loop
    if v_old>=10 and v_gone*2>v_old and coalesce((p->>'force')::boolean,false) is not true then raise exception 'FRAIL_TOO_MANY_GONE % of %',v_gone,v_old using errcode='22023'; end if;
  end loop;
  delete from private.prb_frail_source_v310 s where s.source_pcucode=v_pcu and not exists(select 1 from pg_temp.prb_frail_in r where r.pid=s.source_pid and r.code=s.code);
  get diagnostics v_gone=row_count;
  insert into private.prb_frail_source_v310 as s(source_pcucode,source_pid,code,from_on,to_on) select v_pcu,r.pid,r.code,r.a,r.b from pg_temp.prb_frail_in r
    on conflict(source_pcucode,source_pid,code) do update set from_on=excluded.from_on,to_on=excluded.to_on,
      -- Another pregnancy: an old "no" must not hide it.
      first_seen=case when abs(excluded.from_on-s.from_on)>60 then now() else s.first_seen end;
  update private.prb_frail_config_v310 set as_of=v_as,synced_at=now();
  delete from private.prb_frail_log_v310 l where l.action in ('read_list','sync') and l.at<now()-interval '1 year';
  insert into private.prb_frail_log_v310(action,source_pcucode,detail) values('sync',v_pcu,jsonb_build_object('sent',v_sent,'kept',v_kept,'gone',v_gone));
  return jsonb_build_object('sent',v_sent,'kept',v_kept,'gone',v_gone);
end $$;

revoke all on function private.prb_frail_people_v310(text,bigint,text,uuid),private.prb_frail_house_v310(uuid) from public,anon,authenticated,service_role;
revoke all on function public.prb_frail_counts_v310(text,bigint,text),public.prb_frail_list_v310(text,bigint,text,text,integer,integer),public.prb_frail_map_v310(text,bigint,text),public.prb_frail_form_v310(uuid),
  public.prb_frail_save_v310(uuid,jsonb,boolean),public.prb_frail_decide_v310(text,bigint,text,boolean),public.prb_frail_sync_v310(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.prb_frail_counts_v310(text,bigint,text),public.prb_frail_list_v310(text,bigint,text,text,integer,integer),public.prb_frail_map_v310(text,bigint,text),public.prb_frail_form_v310(uuid),
  public.prb_frail_save_v310(uuid,jsonb,boolean),public.prb_frail_decide_v310(text,bigint,text,boolean) to authenticated;
grant execute on function public.prb_frail_sync_v310(jsonb) to service_role;
