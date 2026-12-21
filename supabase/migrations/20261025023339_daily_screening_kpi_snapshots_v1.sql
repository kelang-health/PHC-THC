create table if not exists public.daily_screening_kpi_snapshots_v1 (
 snapshot_date date not null,
 metric text not null check(metric in ('ncd35','elderly9')),
 captured_at timestamptz not null default now(),
 target_count integer,
 completed_count integer not null,
 in_progress_count integer,
 cache_count integer,
 source_name text not null,
 primary key(snapshot_date,metric)
);
alter table public.daily_screening_kpi_snapshots_v1 enable row level security;
revoke all on public.daily_screening_kpi_snapshots_v1 from anon,authenticated;
create or replace function private.capture_daily_screening_kpis_v1()
returns void language plpgsql security invoker set search_path=public,pg_temp as $$
declare d date := (now() at time zone 'Asia/Bangkok')::date;
begin
 insert into public.daily_screening_kpi_snapshots_v1(snapshot_date,metric,target_count,completed_count,in_progress_count,cache_count,source_name)
 select d,'ncd35',count(*) filter(where ncd_target is true)::int,
 count(*) filter(where ncd_target is true and screened_current_fy is true)::int,
 null,count(*)::int,'health_screening_target_cache_v2030'
 from public.health_screening_target_cache_v2030
 on conflict(snapshot_date,metric) do nothing;
 insert into public.daily_screening_kpi_snapshots_v1(snapshot_date,metric,target_count,completed_count,in_progress_count,cache_count,source_name)
 select d,'elderly9',
 count(*) filter(where age_years>=60)::int,
 count(*) filter(where elderly9_completed_current_fy is true)::int,
 count(*) filter(where elderly9_status_current_fy='in_progress')::int,
 count(*)::int,'health_screening_target_cache_v2030'
 from public.health_screening_target_cache_v2030
 on conflict(snapshot_date,metric) do nothing;
end $$;
select cron.schedule('daily-screening-kpis-0731-bangkok-v1','31 0 * * *','select private.capture_daily_screening_kpis_v1();');
