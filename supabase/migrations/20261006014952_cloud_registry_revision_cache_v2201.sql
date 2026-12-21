
create table if not exists private.cloud_registry_revision_v2201 (
 key text primary key, revision bigint not null default 0, updated_at timestamptz not null default now()
);
alter table private.cloud_registry_revision_v2201 enable row level security;
revoke all on private.cloud_registry_revision_v2201 from public, anon, authenticated, service_role;
insert into private.cloud_registry_revision_v2201(key) values ('houses'),('health_persons'),('reconcile_queue') on conflict do nothing;
create or replace function private.bump_cloud_registry_revision_v2201()
returns trigger language plpgsql security definer set search_path='' as $$
declare k text;
begin
 foreach k in array TG_ARGV loop
  update private.cloud_registry_revision_v2201 set revision=revision+1,updated_at=clock_timestamp() where key=k;
 end loop;
 return null;
end $$;
revoke all on function private.bump_cloud_registry_revision_v2201() from public,anon,authenticated,service_role;

create trigger house_registry_revision_v2201 after insert or delete or update on public.houses
 for each statement execute function private.bump_cloud_registry_revision_v2201('houses');
create trigger person_registry_revision_v2201 after insert or delete or update of
 source_pcucode,source_pid,house_pcucode,hcode,jhcis_typelive,active,service_population_eligible,ncd_base_eligible,display_name,gender,birth_date,synced_at on public.health_persons
 for each statement execute function private.bump_cloud_registry_revision_v2201('health_persons');
create trigger queue_member_revision_v2201 after insert or delete or update on public.household_member_requests
 for each statement execute function private.bump_cloud_registry_revision_v2201('reconcile_queue');
create trigger queue_house_revision_v2201 after insert or delete or update of
 id,source_pcucode,hcode,house_no,moo,community,house_id_11,entry_source,record_status,field_created_at on public.houses
 for each statement execute function private.bump_cloud_registry_revision_v2201('reconcile_queue');

create or replace function public.service_cloud_sync_manifest_v2200()
returns jsonb language sql stable security definer set search_path='' as $$
select case when coalesce(auth.role(),'')<>'service_role' then jsonb_build_object('ok',false,'error','SERVICE_ROLE_REQUIRED')
else jsonb_build_object('ok',true,'contract_version','2.2.1',
 'houses',jsonb_build_object(
  'count',(select count(*) from public.houses where source_pcucode='06116'),
  'max_updated_at',(select max(updated_at) from public.houses where source_pcucode='06116'),
  'revision',(select revision from private.cloud_registry_revision_v2201 where key='houses')),
 'health_persons',jsonb_build_object(
  'scope','all_registry','count',(select count(*) from public.health_persons where source_pcucode='06116'),
  'active_count',(select count(*) from public.health_persons where source_pcucode='06116' and active=true),
  'max_synced_at',(select max(synced_at) from public.health_persons where source_pcucode='06116'),
  'revision',(select revision from private.cloud_registry_revision_v2201 where key='health_persons')),
 'generated_at',now()) end
$$;

create or replace function public.service_cloud_health_persons_snapshot_v2200()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
 return (select coalesce(jsonb_agg(to_jsonb(x) order by x.source_pid),'[]'::jsonb) from (
  select source_pcucode,source_pid,house_pcucode,hcode,jhcis_typelive,active,
    service_population_eligible,ncd_base_eligible,display_name,gender,birth_date,synced_at
  from public.health_persons where source_pcucode='06116'
 ) x);
end $$;
CREATE OR REPLACE FUNCTION public.service_cloud_jhcis_reconcile_queue_v2201(p_force boolean DEFAULT false, p_known_revision bigint DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_requests jsonb := '[]'::jsonb;
  v_houses jsonb := '[]'::jsonb;
  v_pending_count integer:=0;
  v_field_count integer:=0;
  v_last_full timestamptz;
  v_last_pending integer;
  v_last_field integer;
  v_now timestamptz:=clock_timestamp();
  v_retry integer:=300;
  v_revision bigint;
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED';
  end if;

  select revision into v_revision from private.cloud_registry_revision_v2201 where key='reconcile_queue';
  if not p_force and p_known_revision is not null and p_known_revision=v_revision then
    return jsonb_build_object('not_modified',true,'revision',v_revision,
      'policy',jsonb_build_object('throttled',false,'recommended_poll_seconds',300,'complete_snapshot',false));
  end if;

  select count(*)::int into v_pending_count
  from public.household_member_requests r
  where r.status in ('pending','needs_correction','verified')
    and r.linked_person_id is null;

  select count(*)::int into v_field_count
  from public.houses h
  where h.entry_source='field';

  select coalesce(jsonb_agg(jsonb_build_object(
    'request_id',r.id,
    'house_id',r.house_id,
    'citizen_id',private.decrypt_text_v190(r.citizen_id_cipher),
    'cid_last4',r.citizen_id_last4,
    'full_name',r.full_name,
    'birth_date',r.birth_date,
    'request_status',r.status,
    'linked_person_pcucode',r.linked_person_pcucode,
    'linked_person_id',r.linked_person_id,
    'created_at',r.created_at,
    'house',jsonb_build_object(
      'source_pcucode',h.source_pcucode,
      'hcode',h.hcode,
      'house_id_11',h.house_id_11,
      'house_no',h.house_no,
      'moo',h.moo,
      'community',h.community,
      'entry_source',h.entry_source
    )
  ) order by r.created_at), '[]'::jsonb)
  into v_requests
  from public.household_member_requests r
  join public.houses h on h.id=r.house_id
  where r.status in ('pending','needs_correction','verified')
    and r.linked_person_id is null;

  select coalesce(jsonb_agg(jsonb_build_object(
    'house_id',h.id,
    'source_pcucode',h.source_pcucode,
    'hcode',h.hcode,
    'house_id_11',h.house_id_11,
    'house_no',h.house_no,
    'moo',h.moo,
    'community',h.community,
    'entry_source',h.entry_source,
    'record_status',h.record_status,
    'field_created_at',h.field_created_at
  ) order by h.field_created_at nulls last,h.house_no), '[]'::jsonb)
  into v_houses
  from public.houses h
  where h.entry_source='field';

  return jsonb_build_object(
    'not_modified',false,
    'revision',v_revision,
    'requests',v_requests,
    'field_houses',v_houses,
    'policy',jsonb_build_object(
      'person_match','exact Thai CID 13 digits in Local process memory',
      'house_match','unique house_id_11 then verify house_no + moo + community',
      'jhcis_write_back',false,
      'raw_cid_browser_exposed',false,
      'throttled',false,
      'recommended_poll_seconds',300
    )
  );
end;
$function$
;

create or replace function public.service_cloud_jhcis_reconcile_queue_v2045()
returns jsonb language sql security definer set search_path='' as $$
 select public.service_cloud_jhcis_reconcile_queue_v2201(true,null)
$$;
revoke all on function public.service_cloud_jhcis_reconcile_queue_v2201(boolean,bigint) from public,anon,authenticated;
grant execute on function public.service_cloud_jhcis_reconcile_queue_v2201(boolean,bigint) to service_role;
revoke all on function public.service_cloud_jhcis_reconcile_queue_v2045() from public,anon,authenticated;
grant execute on function public.service_cloud_jhcis_reconcile_queue_v2045() to service_role;
revoke all on function public.service_cloud_sync_manifest_v2200() from public,anon,authenticated;
grant execute on function public.service_cloud_sync_manifest_v2200() to service_role;
revoke all on function public.service_cloud_health_persons_snapshot_v2200() from public,anon,authenticated;
grant execute on function public.service_cloud_health_persons_snapshot_v2200() to service_role;
notify pgrst,'reload schema';
