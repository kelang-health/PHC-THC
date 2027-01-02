-- Back to 2.0.311 with the group switched off. Publish the web of 2.0.311 first. Answers stay; those without a due date are then not shown.
begin;
update private.prb_frail_groups_v310 set label='หญิงตั้งครรภ์ไตรมาส 3',enabled=false where code='pregnant_t3';

create or replace function private.prb_frail_people_v310(p_scope text,p_owner_pid bigint,p_community text default null,p_house_id uuid default null) returns table(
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
      coalesce(jsonb_agg(jsonb_build_object('code',e.code,'says',e.says,'source',e.source,'at',e.at,'due',e.due) order by gr.pos) filter(where e.source is not null),'[]') asks
    from (
      select c.code,true counted,null::boolean says,null::text source,null::timestamptz at,null::date due from (values('child_under5',p.age<5),('elder70',p.age>=70)) c(code,yes) where c.yes
      union all -- alone: the register speaks until somebody asked at the house
      select 'elder60_alone',true,null,case when a.answer is null then 'register' end,a.answered_at,null
        from (select 1) x left join private.prb_frail_answers_v310 a on a.source_pcucode=p.source_pcucode and a.source_pid=p.source_pid and a.code='elder60_alone'
        where p.age>=60 and coalesce(a.answer,p.alone)
      union all -- from JHCIS, unless an officer said since then that it is not so
      select s.code,true,case when v.open then false end,case when v.open then 'vhv' end,a.answered_at,null
        from private.prb_frail_source_v310 s left join private.prb_frail_answers_v310 a on a.source_pcucode=s.source_pcucode and a.source_pid=s.source_pid and a.code=s.code
        cross join lateral (select coalesce(a.answer is false and not a.closed and a.answered_at>=s.first_seen,false) open) v
        where s.source_pcucode=p.source_pcucode and s.source_pid=p.source_pid and coalesce(p.d>=s.from_on,true) and coalesce(p.d<=s.to_on,true)
          and not coalesce(a.member=false and a.decided_at>=s.first_seen,false)
      union all -- noted by people: counted when an officer said yes
      select a.code,coalesce(a.member,false),case when v.open then a.answer end,case when v.open then 'vhv' end,case when v.open then a.answered_at end,null
        from private.prb_frail_answers_v310 a cross join lateral (select coalesce(a.answer is not null and not a.closed
          and (a.answer is distinct from coalesce(a.member,a.code='bedbound' and p.hint) or (a.member is null and a.answer)),false) open) v
        where a.source_pcucode=p.source_pcucode and a.source_pid=p.source_pid and a.code in ('bedbound','dialysis','oxygen') and (a.member or v.open)
      union all -- pregnant: the due date heard at the house; counted from week 28 to 42 once an officer confirmed it, and off the list by itself after that
      select a.code,g.counted,case when g.open then g.says end,case when g.open then 'vhv' end,case when g.open then a.answered_at end,case when g.open then g.due end
        from private.prb_frail_answers_v310 a cross join lateral private.prb_frail_preg_v311(a.answer,a.due_on,a.closed,a.member,a.member_due,p.d) g
        where a.source_pcucode=p.source_pcucode and a.source_pid=p.source_pid and a.code='pregnant_t3' and (g.counted or g.open)
      union all -- the last daily-living assessment of the past year says bedridden: a hint for asking, not a member of the group
      select 'bedbound',false,null,'adl',p.adl_assessed_on::timestamptz,null where p.hint
        and not exists(select 1 from private.prb_frail_answers_v310 a where a.source_pcucode=p.source_pcucode and a.source_pid=p.source_pid and a.code='bedbound' and num_nonnulls(a.answer,a.member)>0)
    ) e join private.prb_frail_groups_v310 gr on gr.code=e.code and gr.enabled) one
  where cardinality(one.codes)>0 or one.asks<>'[]'::jsonb $$;

create or replace function public.prb_frail_form_v310(p_house_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' set jit=off as $$
declare h public.houses%rowtype:=private.prb_frail_house_v310(p_house_id); v jsonb;
begin
  select jsonb_build_object('house_id',h.id,'house_no',h.house_no,'moo',h.moo,'community',h.community,'source_ready',(select as_of is not null from private.prb_frail_config_v310),
    'surveyed_at',(select s.surveyed_at from private.prb_frail_surveys_v310 s where s.house_id=h.id),
    'groups',(select jsonb_agg(jsonb_build_object('code',g.code,'label',g.label,'kind',g.kind) order by g.pos) from private.prb_frail_groups_v310 g where g.enabled),
    'people',coalesce((select jsonb_agg(jsonb_build_object('source_pcucode',p.source_pcucode,'source_pid',p.source_pid,'display_name',p.display_name,'gender',p.gender,
        'age',extract(year from age((now() at time zone 'Asia/Bangkok')::date,p.birth_date))::int,'codes',coalesce(to_jsonb(i.codes),'[]'),'asks',coalesce(i.asks,'[]'),
        'preg',(select jsonb_build_object('says',g.says,'due',g.due,'waiting',g.open) from private.prb_frail_answers_v310 a cross join lateral private.prb_frail_preg_v311(a.answer,a.due_on,a.closed,a.member,a.member_due,(now() at time zone 'Asia/Bangkok')::date) g
          where a.source_pcucode=p.source_pcucode and a.source_pid=p.source_pid and a.code='pregnant_t3' and (g.says or g.open)),
        'alone',(select a.answer from private.prb_frail_answers_v310 a where a.source_pcucode=p.source_pcucode and a.source_pid=p.source_pid and a.code='elder60_alone')) order by p.birth_date nulls last,p.source_pid)
      from public.health_persons p left join private.prb_frail_people_v310(case private.current_role() when 'staff' then 'community' else 'self' end,null,null,h.id) i on i.source_pcucode=p.source_pcucode and i.source_pid=p.source_pid
      where p.house_pcucode=h.source_pcucode and p.hcode=h.hcode and p.active and p.jhcis_typelive in (1,3)),'[]')) into v;
  return v;
end $$;

create or replace function private.prb_frail_store_v311(p_house_id uuid,p_answers jsonb,p_all_asked boolean,p_preg boolean) returns jsonb
language plpgsql security definer set search_path='' set jit=off as $$
declare h public.houses%rowtype:=private.prb_frail_house_v310(p_house_id); v_admin boolean:=private.current_role()='admin'; x record; v_people integer; v_changed integer:=0; v_wait integer; f record; v_now boolean; pr record; v_day date:=(now() at time zone 'Asia/Bangkok')::date;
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
    -- A due date belongs to every "pregnant", and it lies between two weeks ago and a whole pregnancy ahead.
    or exists(select 1 from jsonb_to_recordset(p_answers) a(pcucode text,pid bigint,code text,yes boolean,due date) where a.code='pregnant_t3' and a.yes and (not p_preg or a.due is null or a.due not between v_day-14 and v_day+280
      or not exists(select 1 from public.health_persons p where p.source_pcucode=a.pcucode and p.source_pid=a.pid and p.gender='หญิง')))
    or exists(select 1 from jsonb_to_recordset(p_answers) a(pcucode text,pid bigint,code text) group by a.pcucode,a.pid,a.code having count(*)>1) then raise exception 'FRAIL_INPUT' using errcode='22023'; end if;
  -- A question the register raised has to be answered, not passed over.
  if exists(select 1 from pg_temp.prb_frail_now n cross join lateral jsonb_array_elements(n.asks) q where q->>'source' in ('adl','register')
      and not exists(select 1 from jsonb_to_recordset(p_answers) a(pcucode text,pid bigint,code text) where a.pcucode=n.pcu and a.pid=n.pid and a.code=q->>'code')) then raise exception 'FRAIL_UNANSWERED' using errcode='22023'; end if;
  for x in select a.*,gr.kind from jsonb_to_recordset(p_answers) a(pcucode text,pid bigint,code text,yes boolean,due date) join private.prb_frail_groups_v310 gr on gr.code=a.code loop
    select * into f from private.prb_frail_answers_v310 a where a.source_pcucode=x.pcucode and a.source_pid=x.pid and a.code=x.code;
    -- What the page showed: an answer still waiting, else what counts now.
    select coalesce((select (q->>'says')::boolean from jsonb_array_elements(n.asks) q where q->>'code'=x.code and q->>'source'='vhv'),x.code=any(n.codes)) into v_now from pg_temp.prb_frail_now n where n.pcu=x.pcucode and n.pid=x.pid;
    v_now:=coalesce(v_now,false);
    if x.code='pregnant_t3' then
      select * into pr from private.prb_frail_preg_v311(f.answer,f.due_on,f.closed,f.member,f.member_due,v_day);
      if x.yes=pr.says and (not x.yes or x.due=pr.due) and not (v_admin and pr.open) then continue; end if;
    elsif x.kind='alone' then
      if f.answer is not distinct from x.yes then continue; end if;
    elsif x.yes=v_now and not exists(select 1 from pg_temp.prb_frail_now n cross join lateral jsonb_array_elements(n.asks) q where n.pcu=x.pcucode and n.pid=x.pid and q->>'code'=x.code and (v_admin or q->>'source'='adl')) then continue;
    end if;
    insert into private.prb_frail_answers_v310 as t(source_pcucode,source_pid,code,answer,answered_by,answered_at,member,decided_by,decided_at,closed,due_on,member_due)
      values(x.pcucode,x.pid,x.code,x.yes,auth.uid(),now(),case when v_admin and x.kind<>'alone' then x.yes end,case when v_admin and x.kind<>'alone' then auth.uid() end,case when v_admin and x.kind<>'alone' then now() end,v_admin or x.kind='alone',
        case when x.code='pregnant_t3' and x.yes then x.due end,case when x.code='pregnant_t3' and x.yes and v_admin then x.due end)
    on conflict(source_pcucode,source_pid,code) do update set answer=excluded.answer,answered_by=excluded.answered_by,answered_at=now(),closed=excluded.closed,due_on=excluded.due_on,member_due=case when v_admin then excluded.member_due else t.member_due end,
      member=case when v_admin and x.kind<>'alone' then excluded.member else t.member end,decided_by=coalesce(excluded.decided_by,t.decided_by),decided_at=coalesce(excluded.decided_at,t.decided_at);
    insert into private.prb_frail_log_v310(actor,action,house_id,source_pcucode,source_pid,code,detail) values(auth.uid(),'answer',h.id,x.pcucode,x.pid,x.code,jsonb_build_object('yes',x.yes,'before',f.answer,'role',private.current_role()));
    v_changed:=v_changed+1;
  end loop;
  insert into private.prb_frail_surveys_v310 as s(house_id,surveyed_at,surveyed_by,people,preg_asked) values(h.id,now(),auth.uid(),v_people,p_preg) on conflict(house_id) do update set surveyed_at=now(),preg_asked=excluded.preg_asked,surveyed_by=auth.uid(),people=excluded.people;
  insert into private.prb_frail_log_v310(actor,action,house_id,detail) values(auth.uid(),'survey',h.id,jsonb_build_object('people',v_people,'changed',v_changed));
  select count(*) into v_wait from private.prb_frail_people_v310(case when private.current_role()='staff' then 'community' else 'self' end,null,null,h.id) i where exists(select 1 from jsonb_array_elements(i.asks) q where q->>'source'='vhv');
  return jsonb_build_object('saved',true,'changed',v_changed,'waiting',v_wait,'at',now());
end $$;

create or replace function public.prb_frail_decide_v310(p_pcucode text,p_pid bigint,p_code text,p_yes boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_was jsonb; v_due date;
begin
  if private.current_role() is distinct from 'admin' then raise exception 'FRAIL_NOT_ALLOWED' using errcode='42501'; end if;
  if p_yes is null or not exists(select 1 from private.prb_frail_groups_v310 g where g.code=p_code and g.enabled and g.kind in ('staff','jhcis'))
    or not exists(select 1 from public.health_persons p where p.source_pcucode=p_pcucode and p.source_pid=p_pid and p.active) then raise exception 'FRAIL_INPUT' using errcode='22023'; end if;
  select to_jsonb(a) into v_was from private.prb_frail_answers_v310 a where a.source_pcucode=p_pcucode and a.source_pid=p_pid and a.code=p_code for update;
  if p_code='pregnant_t3' and p_yes then -- the date that was heard; if the house said "no longer" and the officer knows better, the date stays
    v_due:=(case when (v_was->>'answer')::boolean then v_was->>'due_on' else v_was->>'member_due' end)::date;
    if v_due is null then raise exception 'FRAIL_INPUT' using errcode='22023'; end if;
  end if;
  insert into private.prb_frail_answers_v310 as t(source_pcucode,source_pid,code,member,decided_by,decided_at,closed,member_due) values(p_pcucode,p_pid,p_code,p_yes,auth.uid(),now(),true,v_due)
    on conflict(source_pcucode,source_pid,code) do update set member=excluded.member,decided_by=excluded.decided_by,decided_at=now(),closed=true,member_due=excluded.member_due;
  insert into private.prb_frail_log_v310(actor,action,source_pcucode,source_pid,code,detail) values(auth.uid(),'decide',p_pcucode,p_pid,p_code,jsonb_build_object('yes',p_yes,'before',v_was->'member','heard',v_was->'answer'));
  return jsonb_build_object('member',p_yes);
end $$;
commit;
