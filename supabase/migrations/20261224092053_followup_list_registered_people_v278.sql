-- The follow-up list and its count keep only people still in the service register, the same
-- people the report summary counts. Rows of people who left stay stored. Same function otherwise.
create or replace function private.screening_followup_scope_v2195(
  p_scope text default 'self',
  p_owner_pid bigint default null
)
returns table(
  id uuid,
  source_pcucode text,
  source_pid bigint,
  display_name text,
  house_no text,
  community text,
  volunteer_pid bigint,
  followup_type text,
  domain_code text,
  priority text,
  status text,
  summary text,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_community text;
  v_pid bigint;
  v_scope text := lower(btrim(coalesce(p_scope,'self')));
  v_owner bigint := p_owner_pid;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  select p.role,p.community,p.volunteer_pid
    into v_role,v_community,v_pid
  from public.profiles p
  where p.user_id=v_uid and p.active=true
  limit 1;

  if not found then
    raise exception 'PROFILE_NOT_ACTIVE';
  end if;

  if v_role='admin' then
    v_scope:='all';
    v_owner:=null;
  elsif v_role='user' then
    v_scope:='self';
    v_owner:=v_pid;
  elsif v_role='staff' then
    if v_scope='community' then
      v_owner:=null;
    elsif v_scope='volunteer' then
      if v_owner is null or not exists(
        select 1
        from public.profiles p
        join public.volunteers v
          on v.source_pid=p.volunteer_pid and v.active=true
        where p.active=true
          and p.role='user'
          and p.volunteer_pid=v_owner
          and private.community_key(p.community)=private.community_key(v_community)
      ) then
        raise exception 'VOLUNTEER_SCOPE_NOT_ALLOWED';
      end if;
    else
      v_scope:='self';
      v_owner:=v_pid;
    end if;
  else
    raise exception 'ROLE_NOT_ALLOWED';
  end if;

  return query
  select
    f.id,
    f.source_pcucode,
    f.source_pid,
    p.display_name,
    h.house_no,
    h.community,
    h.volunteer_pid,
    f.followup_type,
    f.domain_code,
    f.priority,
    f.status,
    f.summary,
    f.created_at,
    f.updated_at
  from public.screening_followups f
  join public.health_persons p
    on p.source_pcucode=f.source_pcucode
   and p.source_pid=f.source_pid
  join public.houses h
    on h.source_pcucode=p.house_pcucode
   and h.hcode=p.hcode
  where h.superseded_by is null
    and p.active
    and p.service_population_eligible
    and f.status in ('open','in_progress')
    and (
      v_role='admin'
      or (v_scope in ('self','volunteer') and v_owner is not null and h.volunteer_pid=v_owner)
      or (v_role='staff' and v_scope='community'
          and private.community_key(h.community)=private.community_key(v_community))
    )
  order by
    case f.priority when 'red' then 0 when 'orange' then 1 else 2 end,
    f.created_at,
    f.id;
end;
$$;
