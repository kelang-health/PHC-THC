-- Admin operations page: what needs attention, security checks, accounts to review, lasting result of the two daily report rounds.
-- Aggregates only, read once with the page. No JHCIS or screening data is written.
-- Rollback: drop trigger report_round_outcome_v238 on public.report_snapshot_runs_v2031; drop function private.record_report_round_v238();
--  drop function public.admin_ops_attention_v238(text), public.admin_ops_review_accounts_v238(text,integer,integer); drop function private.admin_ops_idle_accounts_v238(text); drop table private.report_round_outcomes_v238;

-- Successful runs are pruned to four generations, so the 00:05 and 07:30 results disappeared from the page during the day.
create table private.report_round_outcomes_v238(
  day_bkk date not null, reason text not null, status text not null,
  started_at timestamptz not null, finished_at timestamptz,
  primary key(day_bkk,reason)
);
alter table private.report_round_outcomes_v238 enable row level security;
revoke all on private.report_round_outcomes_v238 from public, anon, authenticated;

create function private.record_report_round_v238() returns trigger
language plpgsql security definer set search_path to ''
as $function$
begin
  begin
    insert into private.report_round_outcomes_v238 as o(day_bkk,reason,status,started_at,finished_at)
    values((new.started_at at time zone 'Asia/Bangkok')::date,new.reason,new.status,new.started_at,new.finished_at)
    on conflict(day_bkk,reason) do update set status=excluded.status,started_at=excluded.started_at,finished_at=excluded.finished_at
      where excluded.started_at>=o.started_at;
    if new.status='success' then
      delete from private.report_round_outcomes_v238 where day_bkk<(now() at time zone 'Asia/Bangkok')::date-90;
    end if;
  exception when others then
    raise warning 'report_round_outcome_v238: %',sqlerrm; -- never stop the report itself
  end;
  return null;
end;
$function$;
revoke all on function private.record_report_round_v238() from public, anon, authenticated;
create trigger report_round_outcome_v238 after insert or update of status on public.report_snapshot_runs_v2031
for each row when (new.reason in ('nightly_00_05_bangkok','daily_07_30_bangkok'))
execute function private.record_report_round_v238();

-- Seed: 00:05 from its own record. 07:30 from the scheduler, where a run of 5 s or more did the work
-- (a "busy" skip returns at once) and failed runs keep their own row.
insert into private.report_round_outcomes_v238
select day_bkk,'nightly_00_05_bangkok',status,started_at,finished_at from private.nightly_snapshot_outcomes_v2077
where status in ('success','failed') and started_at is not null and day_bkk>=(now() at time zone 'Asia/Bangkok')::date-7
on conflict do nothing;
insert into private.report_round_outcomes_v238
select (r.start_time at time zone 'Asia/Bangkok')::date,'daily_07_30_bangkok','success',r.start_time,r.end_time
from cron.job_run_details r join cron.job j using(jobid)
where j.jobname='report-0730-bangkok-v2176' and r.status='succeeded' and r.end_time-r.start_time>=interval '5 seconds'
  and r.start_time>=now()-interval '7 days'
  and not exists(select 1 from public.report_snapshot_runs_v2031 x where x.reason='daily_07_30_bangkok' and x.status='failed'
    and x.started_at between r.start_time-interval '1 minute' and r.end_time)
on conflict do nothing;

-- Active accounts with no sign-in and no session refresh for 30 days, or never used.
create function private.admin_ops_idle_accounts_v238(p_community text)
returns table(user_id uuid,label text,role text,community text,last_seen timestamptz)
language sql stable security definer set search_path to ''
as $function$
  select * from (
    select p.user_id,coalesce(nullif(btrim(p.display_name),''),'ไม่ระบุชื่อ'),p.role::text,p.community,
      greatest(u.last_sign_in_at,(select max(greatest(s.refreshed_at at time zone 'UTC',s.updated_at,s.created_at)) from auth.sessions s where s.user_id=p.user_id)) last_seen
    from public.profiles p left join auth.users u on u.id=p.user_id
    where p.active and (p_community='' or 'c:'||private.community_key(p.community)=p_community)
  ) q where last_seen is null or last_seen<now()-interval '30 days'
$function$;
revoke all on function private.admin_ops_idle_accounts_v238(text) from public, anon, authenticated;

create function public.admin_ops_attention_v238(p_community text default '')
returns jsonb language plpgsql stable security definer set search_path to ''
as $function$
declare d date:=(now() at time zone 'Asia/Bangkok')::date;
begin
  if auth.uid() is null or private.current_role() is distinct from 'admin' then raise exception 'ADMIN_REQUIRED' using errcode='42501'; end if;
  if p_community is null or length(p_community)>180 then raise exception 'INVALID_FILTER' using errcode='22023'; end if;
  return jsonb_build_object(
    'requests',(select jsonb_build_object('waiting',count(*),'over7',count(*) filter(where r.created_at<now()-interval '7 days'),'oldest',min(r.created_at))
      from public.household_member_requests r join public.houses h on h.id=r.house_id
      where r.status in ('needs_correction','verified') and r.linked_person_id is null and r.linked_person_pcucode is null
        and r.jhcis_verification_status<>'verified_jhcis' and (p_community='' or 'c:'||private.community_key(h.community)=p_community)),
    'pending',(select count(*) from public.household_member_requests r join public.houses h on h.id=r.house_id
      where r.status='pending' and (p_community='' or 'c:'||private.community_key(h.community)=p_community)),
    -- Rules the hourly scan no longer refreshes are left out; the checks cover the whole system.
    'security',(select jsonb_build_object('checked',count(*),'at',max(updated_at),
        'alerts',coalesce(jsonb_agg(jsonb_build_object('rule',rule_key,'severity',severity,'count',current_value) order by rule_key) filter(where status<>'ok'),'[]'::jsonb))
      from public.security_monitor_state_v2066 where updated_at>now()-interval '7 days'),
    'accounts',(select jsonb_build_object('idle',count(*),'never',count(*) filter(where last_seen is null),'privileged',count(*) filter(where role in ('admin','staff')))
      from private.admin_ops_idle_accounts_v238(p_community)),
    'rounds',(select jsonb_agg(jsonb_build_object('label',v.label,'time',v.at_time,'status',coalesce(o.status,'unknown'),'at',coalesce(o.finished_at,o.started_at)) order by v.at_time)
      from (values('nightly_00_05_bangkok','รายงาน 00:05 น.','00:05'),('daily_07_30_bangkok','รายงาน 07:30 น.','07:30')) v(reason,label,at_time)
      left join private.report_round_outcomes_v238 o on o.reason=v.reason and o.day_bkk=d)
  );
end;
$function$;

create function public.admin_ops_review_accounts_v238(p_community text default '',p_offset integer default 0,p_limit integer default 30)
returns jsonb language plpgsql stable security definer set search_path to ''
as $function$
declare result jsonb;
begin
  if auth.uid() is null or private.current_role() is distinct from 'admin' then raise exception 'ADMIN_REQUIRED' using errcode='42501'; end if;
  if p_community is null or length(p_community)>180 or p_offset is null or p_offset not between 0 and 30000 or p_limit is null or p_limit not between 1 and 50 then
    raise exception 'INVALID_FILTER' using errcode='22023'; end if;
  with page as materialized(
    select a.*,row_number() over(order by case role when 'admin' then 0 when 'staff' then 1 else 2 end,last_seen nulls first,user_id) n
    from private.admin_ops_idle_accounts_v238(p_community) a
    order by n limit p_limit+1 offset p_offset
  )
  select jsonb_build_object('hasMore',(select count(*)>p_limit from page),
    'items',coalesce((select jsonb_agg(jsonb_build_object('label',label,'role',role,'community',community,'lastSeen',last_seen) order by n) from page where n<=p_offset+p_limit),'[]'::jsonb)) into result;
  return result;
end;
$function$;
revoke all on function public.admin_ops_attention_v238(text), public.admin_ops_review_accounts_v238(text,integer,integer) from public, anon;
grant execute on function public.admin_ops_attention_v238(text), public.admin_ops_review_accounts_v238(text,integer,integer) to authenticated;
