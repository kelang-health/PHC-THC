-- One server-dated record per account/day. No client-supplied identity or date.
create table private.daily_presence_v245 (
  day date not null,
  account uuid not null references auth.users(id) on delete cascade,
  first_seen timestamptz not null default now(),
  primary key(day,account)
);
alter table private.daily_presence_v245 enable row level security;
revoke all on private.daily_presence_v245 from public,anon,authenticated;

create function public.mark_presence_v245() returns void
language plpgsql security definer set search_path='' as $$
declare d date:=(now() at time zone 'Asia/Bangkok')::date;
begin
  if auth.uid() is null or coalesce(private.current_role(),'') not in ('user','staff') then
    raise exception 'MEMBER_REQUIRED' using errcode='42501';
  end if;
  insert into private.daily_presence_v245(day,account) values(d,auth.uid()) on conflict do nothing;
  delete from private.daily_presence_v245 where day<d-92;
end $$;

create function public.admin_daily_presence_v245(p_day date,p_key text default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare d date:=(now() at time zone 'Asia/Bangkok')::date; result jsonb;
begin
  if auth.uid() is null or private.current_role() is distinct from 'admin' then
    raise exception 'ADMIN_REQUIRED' using errcode='42501';
  end if;
  if p_day is null or p_day not between d-92 and d then raise exception 'INVALID_DAY'; end if;
  with areas as materialized (
    select 'c:'||private.community_key(name) k,name from public.communities where active
  ), evidence as (
    select account,first_seen from private.daily_presence_v245 where day=p_day
    union all
    select user_id,created_at from auth.sessions
    where created_at>=p_day::timestamp at time zone 'Asia/Bangkok'
      and created_at<(p_day+1)::timestamp at time zone 'Asia/Bangkok'
  ), seen as (
    select account,min(first_seen) at_time from evidence group by account
  ), members as materialized (
    select coalesce(a.k,'unknown') k,p.user_id,coalesce(nullif(btrim(p.display_name),''),'ไม่ระบุชื่อ') label,p.role,s.at_time
    from public.profiles p left join areas a on a.k='c:'||private.community_key(p.community)
    left join seen s on s.account=p.user_id
    where p.active and p.role in ('user','staff')
  ), totals as (
    select a.k,a.name,count(m.user_id) accounts,count(m.at_time) visitors
    from (select * from areas union all select 'unknown','ยังไม่ระบุชุมชน') a
    left join members m using(k) group by a.k,a.name
    having a.k<>'unknown' or count(m.user_id)>0
  )
  select case when p_key is null then
    (select jsonb_agg(to_jsonb(t) order by visitors desc,name) from totals t)
  else
    (select jsonb_agg(jsonb_build_object('name',label,'role',role,'time',to_char(at_time at time zone 'Asia/Bangkok','HH24:MI'))
      order by at_time,label,user_id) from members where k=p_key and at_time is not null)
  end into result;
  return coalesce(result,'[]'::jsonb);
end $$;
revoke all on function public.mark_presence_v245(),public.admin_daily_presence_v245(date,text) from public,anon,authenticated;
grant execute on function public.mark_presence_v245(),public.admin_daily_presence_v245(date,text) to authenticated;
