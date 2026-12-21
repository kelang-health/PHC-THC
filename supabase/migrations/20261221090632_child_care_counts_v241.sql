-- Shared operational worklist source for the two child CARE counters and
-- child details. The official DSPM/HDC and report snapshots are not changed.
create function private.child_field_items_v241(
  p_scope text, p_owner_pid bigint, p_task_type text, p_community text,
  p_limit integer, p_offset integer
) returns table(
  source_pcucode text, source_pid bigint, display_name text, community text,
  house_no text, task_type text, task_label text, status text, growth_source text,
  development_pending boolean, sort_position bigint
)
language plpgsql stable set search_path = '' as $function$
declare
  v_uid uuid := auth.uid(); v_role text; v_community text; v_pid bigint;
  v_owner bigint := p_owner_pid;
  v_scope text := lower(btrim(coalesce(p_scope,'self')));
begin
  -- Identical authorization to the original scoped worklist; never accept the
  -- requested owner/community as an authorization assertion.
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  select p.role,p.community,p.volunteer_pid into v_role,v_community,v_pid
  from public.profiles p where p.user_id=v_uid and p.active=true limit 1;
  if not found then raise exception 'PROFILE_NOT_ACTIVE'; end if;
  if v_role='admin' then v_scope:='all';v_owner:=null;
  elsif v_role='user' then v_scope:='self';v_owner:=v_pid;
  elsif v_role='staff' then
    if v_scope='volunteer' then
      if v_owner is null or not exists(
        select 1 from public.profiles p join public.volunteers v on v.source_pid=p.volunteer_pid and v.active=true
        where p.active=true and p.role='user' and p.volunteer_pid=v_owner
          and private.community_key(p.community)=private.community_key(v_community)
      ) then raise exception 'VOLUNTEER_SCOPE_NOT_ALLOWED'; end if;
    elsif v_scope not in ('self','community') then v_scope:='self';v_owner:=v_pid;
    else v_owner:=case when v_scope='self' then v_pid else null end; end if;
  else raise exception 'ROLE_NOT_ALLOWED'; end if;

  return query
  with clock as materialized (
    select (now() at time zone 'Asia/Bangkok')::date today,
           date_trunc('quarter', now() at time zone 'Asia/Bangkok')::date first_day
  ), allowed as materialized (
    -- Rank and paginate only the list, after household scope and eligibility.
    -- The count path never uses a limited/paged result.
    select w.*, row_number() over (order by
      case when p_limit is not null then case w.priority when 'red' then 0 when 'orange' then 1 when 'yellow' then 2 else 3 end end,
      case when p_limit is not null then case w.status when 'due' then 0 when 'partial' then 1 else 2 end end,
      case when p_limit is not null then w.community end,
      case when p_limit is not null then w.house_no end,
      case when p_limit is not null then w.display_name end,
      case when p_limit is not null then w.source_pcucode end,
      case when p_limit is not null then w.source_pid end
    ) ordinal
    from public.field_work_items_v200 w cross join clock c
    where w.task_type in ('growth','child_development')
      and (p_task_type='' or w.task_type=p_task_type)
      and (v_role='admin' or (v_scope in ('self','volunteer') and v_owner is not null and w.volunteer_pid=v_owner)
        or (v_role='staff' and v_scope='community' and private.community_key(w.community)=private.community_key(v_community)))
      and (coalesce(btrim(p_community),'')='' or private.community_key(w.community)=private.community_key(p_community))
      and (w.task_type='growth' or exists(
        select 1 from unnest(array[9,18,30,42,60]) m(months)
        where (w.birth_date+make_interval(months=>m.months))::date between c.first_day and c.today
      ))
    order by ordinal
    limit p_limit offset greatest(coalesce(p_offset,0),0)
  ), evidence as (
    select w.*, c.today, c.first_day, m.months, (c.first_day + interval '3 months - 1 day')::date last_day, m.due,
      case when w.task_type = 'growth'
        and g.weight_kg between 0.1 and 300 and g.height_cm between 30 and 250 then 'Cloud'
      when w.task_type = 'growth' and g.id is null
        and p.growth_previous_on between c.first_day and c.today
        and p.growth_previous_weight_kg between 0.1 and 300
        and p.growth_previous_height_cm between 30 and 250 then 'JHCIS' end as g_source,
      d.has_timely, d.has_late, d.has_any
    from allowed w cross join clock c
    join public.health_persons p using (source_pcucode, source_pid)
    left join lateral (
      select x.id, x.weight_kg, x.height_cm from public.health_growth_screenings x
      join public.screening_sessions s on s.id = x.session_id
      where x.source_pcucode = w.source_pcucode and x.source_pid = w.source_pid
        and w.task_type = 'growth' and s.route = 'child_0_5'
        and s.screening_date between c.first_day and c.today
      order by s.screening_date desc, x.screened_at desc, x.id desc limit 1
    ) g on true
    left join lateral (
      select a.months, (p.birth_date + make_interval(months => a.months))::date due
      from unnest(array[9,18,30,42,60]) a(months)
      where (p.birth_date + make_interval(months => a.months))::date between c.first_day and c.today
      order by due limit 1
    ) m on true
    left join lateral (
      select (array_agg(f.complete order by f.screened_at desc, f.created_at desc, f.id desc)
               filter (where f.observed_on <= m.due + 30))[1] has_timely,
             (array_agg(f.complete order by f.screened_at desc, f.created_at desc, f.id desc)
               filter (where f.observed_on > m.due + 30))[1] has_late,
             count(*) > 0 has_any
      from (
        select d.id, d.created_at, d.screened_at, (d.screened_at at time zone 'Asia/Bangkok')::date observed_on,
          not exists (
            select 1 from unnest(array['gross_motor','fine_motor_intelligence',
              'receptive_language','expressive_language','personal_social']) k(domain)
            where coalesce(d.domains->>k.domain, '') not in ('normal','observation')
          ) complete
        from public.child_development_screenings d
        where d.source_pcucode = w.source_pcucode and d.source_pid = w.source_pid
          and d.screened_at >= (m.due::timestamp at time zone 'Asia/Bangkok')
          and d.screened_at < ((c.today + 1)::timestamp at time zone 'Asia/Bangkok')
      ) f
    ) d on m.due is not null
    where w.task_type = 'growth' or m.due is not null
  ), classified as (
    select e.*,
      case when e.task_type = 'growth' then case when g_source is null then 'due' else 'complete' end
           when e.status = 'complete' or has_timely then 'complete'
           when has_late then 'complete_late'
           when e.status = 'partial' or has_any then 'partial'
           else 'due' end as display_status
    from evidence e
  )
  select e.source_pcucode, e.source_pid, e.display_name, e.community, e.house_no, e.task_type,
    case when e.task_type='growth' then e.task_label || ' · ไตรมาส ' || to_char(e.first_day,'MM/YYYY')
      when e.task_type='child_development' then
        e.task_label || ' · ' || e.months || ' เดือน · ' || to_char(e.due,'DD/MM') || '–' || to_char(e.due+30,'DD/MM')
        || case when e.display_status in ('complete','complete_late') then ''
          when e.today>e.due+30 then ' · ยังติดตามได้ถึง ' || to_char(e.last_day,'DD/MM')
          else ' · ถึงกำหนด' end
      else e.task_label end,
    e.display_status, e.g_source,
    coalesce(e.task_type = 'growth' and e.due is not null and not (coalesce(e.has_timely,false)
      or coalesce(e.has_late,false)),false), e.ordinal
  from classified e order by e.ordinal;
end;
$function$;

revoke all on function private.child_field_items_v241(text,bigint,text,text,integer,integer) from public,anon,authenticated;

-- Keep the details API/ACL compatible with v2.0.240 during the rollout.
create or replace function public.child_field_work_list_v240(
  p_scope text default 'self', p_owner_pid bigint default null,
  p_task_type text default 'growth', p_community text default '',
  p_limit integer default 50, p_offset integer default 0
) returns table(
  source_pcucode text, source_pid bigint, display_name text, community text,
  house_no text, task_type text, task_label text, status text, growth_source text,
  development_pending boolean
)
language sql stable security definer set search_path = '' as $function$
  select w.source_pcucode,w.source_pid,w.display_name,w.community,w.house_no,
    w.task_type,w.task_label,w.status,w.growth_source,w.development_pending
  from private.child_field_items_v241(p_scope,p_owner_pid,
    case when p_task_type in ('growth','child_development') then p_task_type else '__invalid__' end,
    p_community,least(greatest(coalesce(p_limit,50),1),100),p_offset) w
  order by w.sort_position;
$function$;

-- One response, no names or identifiers; due includes truly outstanding partial work.
create function public.child_field_counts_v241(
  p_scope text default 'self', p_owner_pid bigint default null
) returns jsonb
language sql stable security definer set search_path = '' as $function$
  select jsonb_build_object(
    'growth_due',count(*) filter(where w.task_type='growth' and w.status in ('due','partial')),
    'development_due',count(*) filter(where w.task_type='child_development' and w.status in ('due','partial'))
  )
  from private.child_field_items_v241(p_scope,p_owner_pid,'','',null,0) w;
$function$;

revoke all on function public.child_field_counts_v241(text,bigint) from public,anon;
grant execute on function public.child_field_counts_v241(text,bigint) to authenticated;
