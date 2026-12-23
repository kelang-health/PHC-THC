-- Daily work totals for every community, copied from the finished field report, so the admin page can show each community's trend.
-- About 68 small rows a day, kept 400 days. Totals only, no person data.
-- Rollback: select cron.unschedule('field-progress-0745-bangkok-v240'); restore admin_ops_extra_v239 from 20261223115744;
--  drop function private.capture_field_progress_v240(); drop table private.field_progress_daily_v240;
create table private.field_progress_daily_v240(
  day_bkk date not null, scope_id text not null, task_type text not null,
  target integer not null, complete integer not null, partial integer not null,
  report_at timestamptz not null,
  primary key(day_bkk,scope_id,task_type)
);
alter table private.field_progress_daily_v240 enable row level security;
revoke all on private.field_progress_daily_v240 from public, anon, authenticated;

-- One record a day: the first capture stays, a later call adds nothing. A report from an earlier day is never stored as today's.
create function private.capture_field_progress_v240() returns integer
language plpgsql security definer set search_path to ''
as $function$
declare d date:=(now() at time zone 'Asia/Bangkok')::date; n integer;
begin
  insert into private.field_progress_daily_v240(day_bkk,scope_id,task_type,target,complete,partial,report_at)
  select d,case when c.scope_type='all' then '' else 'c:'||c.scope_key end,t->>'task_type',
    (t->>'target')::int,(t->>'complete')::int,coalesce((t->>'partial')::int,0),s.generated_at
  from public.report_snapshot_state_v2031 s
  join public.report_snapshot_cache_v2031 c on c.generation=s.current_generation
  cross join lateral jsonb_array_elements(c.payload->'tasks') t
  where s.singleton and c.report_key='field' and c.scope_type in ('all','community')
    and (s.generated_at at time zone 'Asia/Bangkok')::date=d
  on conflict do nothing;
  get diagnostics n=row_count;
  delete from private.field_progress_daily_v240 where day_bkk<d-400;
  return n;
end;
$function$;
revoke all on function private.capture_field_progress_v240() from public, anon, authenticated;
select cron.schedule('field-progress-0745-bangkok-v240','45 0 * * *','select private.capture_field_progress_v240();');
select private.capture_field_progress_v240();

create or replace function public.admin_ops_extra_v239(p_community text default '')
returns jsonb language plpgsql stable security definer set search_path to ''
as $function$
declare latest date; field_day date;
begin
  if auth.uid() is null or private.current_role() is distinct from 'admin' then raise exception 'ADMIN_REQUIRED' using errcode='42501'; end if;
  if p_community is null or length(p_community)>180 then raise exception 'INVALID_FILTER' using errcode='22023'; end if;
  select max(snapshot_date) into latest from public.daily_screening_kpi_snapshots_v1;
  select max(day_bkk) into field_day from private.field_progress_daily_v240;
  return jsonb_build_object(
    -- Latest day, the day before and seven days before. For the whole system NCD and elderly use the older series, which has a longer history.
    'trend',(select coalesce(jsonb_agg(jsonb_build_object('metric',metric,'back',back,'day',day,'target',target,'complete',complete) order by metric,back),'[]'::jsonb) from (
      select metric,latest-snapshot_date back,snapshot_date as day,target_count target,completed_count complete
      from public.daily_screening_kpi_snapshots_v1 where p_community='' and snapshot_date in (latest,latest-1,latest-7)
      union all
      select task_type,field_day-day_bkk,day_bkk,target,complete from private.field_progress_daily_v240
      where scope_id=p_community and day_bkk in (field_day,field_day-1,field_day-7) and (p_community<>'' or task_type not in ('ncd','elderly9'))) q),
    -- Change in completed work of all types over seven days, by community.
    'progress',(select jsonb_build_object('since',(select min(day_bkk) from private.field_progress_daily_v240),'day',field_day,'rows',coalesce(jsonb_object_agg(id,gain),'{}'::jsonb)) from (
      select a.scope_id id,sum(a.complete)-sum(b.complete) gain
      from private.field_progress_daily_v240 a join private.field_progress_daily_v240 b on b.scope_id=a.scope_id and b.task_type=a.task_type and b.day_bkk=field_day-7
      where a.day_bkk=field_day and a.scope_id<>'' and (p_community='' or a.scope_id=p_community) group by 1) g),
    -- Same houses as the page's house totals.
    'gps',(select jsonb_build_object('total',coalesce(sum(n),0),'missing',coalesce(sum(missing),0),'rows',coalesce(jsonb_object_agg(id,missing),'{}'::jsonb)) from (
      select 'c:'||private.community_key(community) id,count(*) n,count(*) filter(where latitude is null or longitude is null) missing
      from public.houses where superseded_by is null and verification_status='verified_jhcis' group by 1) g where p_community='' or id=p_community),
    'system',jsonb_build_object(
      'database',(select jsonb_build_object('bytes',database_bytes,'at',checked_at) from private.cloud_storage_daily_v2076 order by day_bkk desc limit 1),
      'notices',(select jsonb_build_object('sent',count(*) filter(where status='sent'),'failed',count(*) filter(where status='failed'),
        'stuck',count(*) filter(where status not in ('sent','failed','cancelled') and created_at<now()-interval '2 hours'))
        from private.notification_outbox_v190 where created_at>=now()-interval '7 days'))
  );
end;
$function$;
