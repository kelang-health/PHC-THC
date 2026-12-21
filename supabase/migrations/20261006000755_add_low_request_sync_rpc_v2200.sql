
create or replace function public.service_cloud_sync_manifest_v2200()
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select case
    when coalesce(auth.role(),'') <> 'service_role' then
      jsonb_build_object('ok',false,'error','SERVICE_ROLE_REQUIRED')
    else jsonb_build_object(
      'ok',true,
      'houses',jsonb_build_object(
        'count',(select count(*) from public.houses where source_pcucode='06116'),
        'max_updated_at',(select max(updated_at) from public.houses where source_pcucode='06116')
      ),
      'health_persons',jsonb_build_object(
        'count',(select count(*) from public.health_persons where active=true),
        'max_synced_at',(select max(synced_at) from public.health_persons where active=true)
      ),
      'generated_at',now()
    )
  end
$$;

create or replace function public.service_cloud_houses_snapshot_v2200()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED';
  end if;
  return (
    select coalesce(jsonb_agg(to_jsonb(x) order by x.hcode),'[]'::jsonb)
    from (
      select id,source_pcucode,hcode,house_no,moo,community,house_id_11,
             volunteer_pid,verification_status,superseded_by,updated_at
      from public.houses
      where source_pcucode='06116'
    ) x
  );
end
$$;

create or replace function public.service_cloud_health_persons_snapshot_v2200()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED';
  end if;
  return (
    select coalesce(jsonb_agg(to_jsonb(x) order by x.source_pcucode,x.source_pid),'[]'::jsonb)
    from (
      select source_pcucode,source_pid,hcode,active,synced_at
      from public.health_persons
      where active=true
    ) x
  );
end
$$;

revoke all on function public.service_cloud_sync_manifest_v2200() from public,anon,authenticated;
revoke all on function public.service_cloud_houses_snapshot_v2200() from public,anon,authenticated;
revoke all on function public.service_cloud_health_persons_snapshot_v2200() from public,anon,authenticated;
grant execute on function public.service_cloud_sync_manifest_v2200() to service_role;
grant execute on function public.service_cloud_houses_snapshot_v2200() to service_role;
grant execute on function public.service_cloud_health_persons_snapshot_v2200() to service_role;

comment on function public.service_cloud_sync_manifest_v2200() is
'Cheap service-role manifest for Local connector. Compare counts/max timestamps before requesting full snapshots.';
comment on function public.service_cloud_houses_snapshot_v2200() is
'Single-call house snapshot for Local connector to replace 500-row offset paging during explicit/full reconciliation.';
comment on function public.service_cloud_health_persons_snapshot_v2200() is
'Single-call active-person snapshot for Local connector to replace 1000-row offset paging during explicit/full reconciliation.';
