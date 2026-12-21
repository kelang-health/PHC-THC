create table private.prb_usage_v227(
 observed date primary key,cycle_start date not null,cycle_end date not null,
 egress numeric not null check(egress between 0 and 100000),cached numeric not null check(cached between 0 and 100000),
 db_gb numeric not null check(db_gb between 0 and 10000), recorded_at timestamptz default now(),
 check(observed>=cycle_start and observed<cycle_end and cycle_end-cycle_start between 27 and 32));
revoke all on private.prb_usage_v227 from public, anon, authenticated;
create function public.admin_usage_v227(p_start date default null,p_end date default null,p_egress numeric default null,p_cached numeric default null,p_db numeric default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d date:=(now() at time zone 'Asia/Bangkok')::date; result jsonb;
begin
 if auth.uid() is null or not exists(select from public.profiles where user_id=auth.uid() and active and role='admin') then raise exception 'ADMIN_REQUIRED' using errcode='42501'; end if;
 if p_start is not null then
  insert into private.prb_usage_v227 values(d,p_start,p_end,p_egress,p_cached,p_db,now())
  on conflict(observed) do update set cycle_start=p_start,cycle_end=p_end,egress=p_egress,cached=p_cached,db_gb=p_db,recorded_at=now();
 end if;
 select jsonb_build_object('latest',to_jsonb(x),'previous',(select to_jsonb(y) from private.prb_usage_v227 y where y.observed<x.observed and y.cycle_start=x.cycle_start order by observed desc limit 1),
 'database_bytes',pg_database_size(current_database()),
 'cron_bytes',pg_total_relation_size('cron.job_run_details'::regclass),'audit_bytes',pg_total_relation_size('public.health_audit_log'::regclass))
 into result from private.prb_usage_v227 x order by observed desc limit 1;
 return result;
end; $$;
revoke all on function public.admin_usage_v227(date,date,numeric,numeric,numeric) from public,anon;
grant execute on function public.admin_usage_v227(date,date,numeric,numeric,numeric) to authenticated;
