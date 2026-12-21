-- Operational child tracking only. The original worklist view, snapshots and
-- official in-window reporting are unchanged. Scope/pagination is inherited
-- from the current worklist RPC before looking up any measurement data.
create function public.child_field_work_list_v240(
  p_scope text default 'self', p_owner_pid bigint default null,
  p_task_type text default 'growth', p_community text default '',
  p_limit integer default 50, p_offset integer default 0
) returns table(
  source_pcucode text, source_pid bigint, display_name text, community text,
  house_no text, task_type text, task_label text, status text, growth_source text,
  development_pending boolean
)
language sql stable security definer set search_path = '' as $function$
  with clock as materialized (
    select (now() at time zone 'Asia/Bangkok')::date today,
           date_trunc('quarter', now() at time zone 'Asia/Bangkok')::date first_day
  ), allowed as materialized (
    select w.*
    from public.field_work_list_v2033(p_scope => p_scope,
        p_owner_pid => p_owner_pid, p_task_type => p_task_type,
        p_community => p_community, p_limit => p_limit, p_offset => p_offset)
         with ordinality w
    where auth.uid() is not null
      and p_task_type in ('growth', 'child_development')
      and w.task_type = p_task_type
  ), evidence as (
    select w.*, c.today, (c.first_day + interval '3 months - 1 day')::date last_day, m.due,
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
    case when e.task_type = 'child_development' and e.today > e.due + 30
         and e.display_status in ('due','partial')
      then replace(e.task_label,' · พ้นช่วง','') || ' · ยังติดตามได้ถึง ' || to_char(e.last_day,'DD/MM')
      else e.task_label end,
    e.display_status, e.g_source,
    coalesce(e.task_type = 'growth' and e.due is not null and not (coalesce(e.has_timely,false)
      or coalesce(e.has_late,false)),false)
  from classified e order by e.ordinality;
$function$;

revoke all on function public.child_field_work_list_v240(text,bigint,text,text,integer,integer) from public,anon;
grant execute on function public.child_field_work_list_v240(text,bigint,text,text,integer,integer) to authenticated;
