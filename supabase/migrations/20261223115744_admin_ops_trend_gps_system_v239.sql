-- Admin operations page: work trend, houses without coordinates and system health. Read only.
-- Rollback: drop function public.admin_ops_houses_no_gps_v239(text,integer,integer), public.admin_ops_extra_v239(text);
create function public.admin_ops_extra_v239(p_community text default '')
returns jsonb language plpgsql stable security definer set search_path to ''
as $function$
declare latest date;
begin
  if auth.uid() is null or private.current_role() is distinct from 'admin' then raise exception 'ADMIN_REQUIRED' using errcode='42501'; end if;
  if p_community is null or length(p_community)>180 then raise exception 'INVALID_FILTER' using errcode='22023'; end if;
  select max(snapshot_date) into latest from public.daily_screening_kpi_snapshots_v1;
  return jsonb_build_object(
    -- Daily totals exist for the whole system only: latest day, the day before and seven days before.
    'trend',case when p_community='' then (select coalesce(jsonb_agg(jsonb_build_object('metric',metric,'back',latest-snapshot_date,'day',snapshot_date,'target',target_count,'complete',completed_count) order by metric,snapshot_date desc),'[]'::jsonb)
      from public.daily_screening_kpi_snapshots_v1 where snapshot_date in (latest,latest-1,latest-7)) end,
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

create function public.admin_ops_houses_no_gps_v239(p_community text default '',p_offset integer default 0,p_limit integer default 30)
returns jsonb language plpgsql stable security definer set search_path to ''
as $function$
declare result jsonb;
begin
  if auth.uid() is null or private.current_role() is distinct from 'admin' then raise exception 'ADMIN_REQUIRED' using errcode='42501'; end if;
  if p_community is null or length(p_community)>180 or p_offset is null or p_offset not between 0 and 30000 or p_limit is null or p_limit not between 1 and 50 then
    raise exception 'INVALID_FILTER' using errcode='22023'; end if;
  with page as materialized(
    select b.*,row_number() over(order by b.community_id,b.label,b.hid) n
    from private.admin_ops_houses_base_v234() b join public.houses h on h.id::text=b.hid
    where (h.latitude is null or h.longitude is null) and (p_community='' or b.community_id=p_community)
    order by n limit p_limit+1 offset p_offset
  )
  select jsonb_build_object('hasMore',(select count(*)>p_limit from page),
    'items',coalesce((select jsonb_agg(jsonb_build_object('label',label,'community',community,'owner',owner,'status',status) order by n) from page where n<=p_offset+p_limit),'[]'::jsonb)) into result;
  return result;
end;
$function$;
revoke all on function public.admin_ops_extra_v239(text), public.admin_ops_houses_no_gps_v239(text,integer,integer) from public, anon;
grant execute on function public.admin_ops_extra_v239(text), public.admin_ops_houses_no_gps_v239(text,integer,integer) to authenticated;
