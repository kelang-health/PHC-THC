-- Fall-risk re-assessment for elderly follow-ups (pilot: one community).
-- The first screening result is never overwritten and the follow-up stays open until staff confirm.
create table private.followup_reassess_pilot_v285(
  community text not null,
  domain_code text not null check (domain_code='mobility'),
  min_days integer not null default 1 check (min_days between 0 and 365),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key(community,domain_code)
);
create table private.followup_reassessments_v285(
  id uuid primary key default gen_random_uuid(),
  followup_id uuid not null references public.screening_followups(id) on delete cascade,
  status text not null check (status in ('normal','observation')),
  checklist jsonb not null,
  baseline jsonb,
  note text not null default '',
  assessed_by uuid not null references auth.users(id),
  assessed_at timestamptz not null default now()
);
create index followup_reassessments_v285_followup_idx on private.followup_reassessments_v285(followup_id,assessed_at desc);
create index followup_reassessments_v285_by_idx on private.followup_reassessments_v285(assessed_by);
alter table private.followup_reassess_pilot_v285 enable row level security;
alter table private.followup_reassessments_v285 enable row level security;
revoke all on private.followup_reassess_pilot_v285,private.followup_reassessments_v285 from public,anon,authenticated;
insert into private.followup_reassess_pilot_v285(community,domain_code) values('ชุมชนโทกหัวช้าง','mobility');

-- One row per open fall follow-up of a pilot community that the caller may already see.
create function private.followup_reassess_scope_v285(p_scope text,p_owner_pid bigint)
returns table(id uuid,display_name text,house_no text,community text,first_result jsonb,first_at timestamptz,
  times integer,last_status text,last_result jsonb,last_note text,last_at timestamptz,last_by uuid,ready_on date)
language sql stable security definer set search_path to '' as $function$
  select s.id,s.display_name,s.house_no,s.community,
    jsonb_build_object('unable',d.checklist->'unable','tug_seconds',d.checklist->'tug_seconds','fall_6m',d.checklist->'fall_6m'),
    coalesce(d.assessed_at,s.created_at),
    coalesce(r.times,0)::integer,r.status,r.checklist,r.note,r.assessed_at,r.assessed_by,
    (coalesce(r.assessed_at,d.assessed_at,s.created_at) at time zone 'Asia/Bangkok')::date+c.min_days
  from private.screening_followup_scope_v2195(p_scope,p_owner_pid) s
  join private.followup_reassess_pilot_v285 c
    on c.active and c.domain_code=s.domain_code and private.community_key(c.community)=private.community_key(s.community)
  join public.screening_followups f on f.id=s.id and f.followup_type='elderly9'
  left join public.elderly9_domain_results d on d.session_id=f.session_id and d.domain_code=f.domain_code
  left join lateral (
    -- A re-assessment older than the screening answer it was meant to check no longer counts.
    select x.status,x.checklist,x.note,x.assessed_at,x.assessed_by,count(*) over() as times
    from private.followup_reassessments_v285 x
    where x.followup_id=f.id and x.assessed_at>=coalesce(d.assessed_at,f.created_at)
    order by x.assessed_at desc,x.id desc limit 1
  ) r on true
$function$;
revoke all on function private.followup_reassess_scope_v285(text,bigint) from public,anon,authenticated;

create function public.followup_reassess_list_v285(p_scope text default 'self',p_owner_pid bigint default null)
returns jsonb language plpgsql stable security definer set search_path to '' as $function$
begin
  if auth.uid() is null or coalesce(private.current_role(),'') not in ('user','staff','admin') then raise exception 'AUTH_REQUIRED'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'id',s.id,'name',s.display_name,'house',s.house_no,'community',s.community,
      'first',s.first_result,'first_at',s.first_at,'times',s.times,'last_status',s.last_status,
      'last',s.last_result,'last_note',s.last_note,'last_at',s.last_at,'last_mine',coalesce(s.last_by=auth.uid(),false),
      'ready',s.ready_on<=(now() at time zone 'Asia/Bangkok')::date,'ready_on',s.ready_on
    ) order by s.first_at,s.id),'[]'::jsonb)
    from private.followup_reassess_scope_v285(p_scope,p_owner_pid) s);
end;
$function$;

create function public.save_followup_reassess_v285(p_followup_id uuid,p_answers jsonb,p_note text default '')
returns jsonb language plpgsql security definer set search_path to '' as $function$
declare
  f public.screening_followups%rowtype;
  s record;
  a jsonb:=coalesce(p_answers,'{}'::jsonb);
  v_role text:=coalesce(private.current_role(),'');
  v_seconds numeric;
  v_status text;
  v_details jsonb;
  v_baseline jsonb;
begin
  if auth.uid() is null or v_role not in ('user','staff') then raise exception 'AUTH_REQUIRED'; end if;
  select * into f from public.screening_followups where id=p_followup_id for update;
  if not found or f.status not in ('open','in_progress') then raise exception 'FOLLOWUP_NOT_OPEN'; end if;
  select * into s from private.followup_reassess_scope_v285(case when v_role='staff' then 'community' else 'self' end,null) x where x.id=f.id;
  if not found then raise exception 'FOLLOWUP_OUT_OF_SCOPE'; end if;
  if s.ready_on>(now() at time zone 'Asia/Bangkok')::date then raise exception 'REASSESS_TOO_SOON'; end if;
  if jsonb_typeof(a->'unable') is distinct from 'boolean' or jsonb_typeof(a->'fall_6m') is distinct from 'boolean' then raise exception 'REASSESS_ANSWER_REQUIRED'; end if;
  if not (a->>'unable')::boolean then
    if jsonb_typeof(a->'tug_seconds') is distinct from 'number' then raise exception 'TUG_SECONDS_REQUIRED'; end if;
    v_seconds:=(a->>'tug_seconds')::numeric;
    if v_seconds<=0 or v_seconds>300 then raise exception 'INVALID_TUG_SECONDS'; end if;
  end if;
  -- Same rule as save_elderly9_community_v207.
  v_status:=case when (a->>'unable')::boolean or v_seconds>=12 or (a->>'fall_6m')::boolean then 'observation' else 'normal' end;
  v_details:=jsonb_build_object('unable',a->'unable','fall_6m',a->'fall_6m','tug_seconds',v_seconds,'threshold_seconds',12);
  select jsonb_build_object('status',d.status,'checklist',d.checklist,'assessed_at',d.assessed_at,'assessed_by',d.assessed_by)
    into v_baseline from public.elderly9_domain_results d where d.session_id=f.session_id and d.domain_code=f.domain_code;
  insert into private.followup_reassessments_v285(followup_id,status,checklist,baseline,note,assessed_by)
  values(f.id,v_status,v_details,v_baseline,left(btrim(coalesce(p_note,'')),500),auth.uid());
  insert into public.health_audit_log(operator_id,action,entity,entity_id,source_pcucode,source_pid,severity,details)
  values(auth.uid(),'INSERT','followup_reassess',f.id::text,f.source_pcucode,f.source_pid,
    case when v_status='observation' then 'orange' else 'normal' end,jsonb_build_object('domain_code',f.domain_code,'status',v_status));
  return jsonb_build_object('ok',true,'status',v_status);
end;
$function$;

-- Staff close follow-ups whose latest re-assessment is normal. Nobody confirms their own re-assessment.
create function public.confirm_followup_reassess_v285(p_ids uuid[])
returns jsonb language plpgsql security definer set search_path to '' as $function$
declare v_role text:=coalesce(private.current_role(),''); v_closed uuid[];
begin
  if auth.uid() is null or v_role not in ('staff','admin') then raise exception 'STAFF_OR_ADMIN_REQUIRED'; end if;
  if coalesce(cardinality(p_ids),0) not between 1 and 50 then raise exception 'INVALID_SELECTION'; end if;
  perform 1 from public.screening_followups where id=any(p_ids) order by id for update;
  with ok as (
    select s.id from private.followup_reassess_scope_v285('community',null) s
    where s.id=any(p_ids) and s.last_status='normal' and s.last_by is distinct from auth.uid()
  ), done as (
    update public.screening_followups f set status='done',completed_at=now(),updated_at=now(),updated_by=auth.uid(),
      resolution_note='ประเมินซ้ำแล้วปกติ เจ้าหน้าที่ยืนยันปิดงาน'
    from ok where f.id=ok.id and f.status in ('open','in_progress')
    returning f.id,f.source_pcucode,f.source_pid,f.priority
  ), log as (
    insert into public.health_audit_log(operator_id,action,entity,entity_id,source_pcucode,source_pid,severity,details)
    select auth.uid(),'UPDATE','screening_followup',d.id::text,d.source_pcucode,d.source_pid,d.priority,
      jsonb_build_object('status','done','by','reassess_confirm') from done d
  )
  select coalesce(array_agg(id),'{}') into v_closed from done;
  return jsonb_build_object('ok',true,'closed',to_jsonb(v_closed));
end;
$function$;

revoke all on function public.followup_reassess_list_v285(text,bigint),public.save_followup_reassess_v285(uuid,jsonb,text),public.confirm_followup_reassess_v285(uuid[]) from public,anon;
grant execute on function public.followup_reassess_list_v285(text,bigint),public.save_followup_reassess_v285(uuid,jsonb,text),public.confirm_followup_reassess_v285(uuid[]) to authenticated,service_role;
