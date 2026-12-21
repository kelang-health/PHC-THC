create function public.admin_daily_presence_v246(p_day date,p_key text default null,p_missing boolean default false)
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
    select a.k,a.name,count(m.user_id) accounts,count(m.at_time) visitors,
      count(*) filter(where m.role='user' and m.at_time is null) missing
    from (select * from areas union all select 'unknown','ยังไม่ระบุชุมชน') a
    left join members m using(k) group by a.k,a.name
    having a.k<>'unknown' or count(m.user_id)>0
  )
  select case when p_key is null then
    (select jsonb_agg(to_jsonb(t) order by visitors desc,name) from totals t)
  when p_missing then
    (select jsonb_agg(label order by label,user_id) from members
      where k=p_key and role='user' and at_time is null)
  else
    (select jsonb_agg(jsonb_build_object('name',label,'role',role,'time',to_char(at_time at time zone 'Asia/Bangkok','HH24:MI'))
      order by at_time,label,user_id) from members where k=p_key and at_time is not null)
  end into result;
  return coalesce(result,'[]'::jsonb);
end $$;
revoke all on function public.admin_daily_presence_v246(date,text,boolean) from public,anon,authenticated;
grant execute on function public.admin_daily_presence_v246(date,text,boolean) to authenticated;
