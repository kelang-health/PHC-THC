
create table if not exists private.service_poll_gate_v2200 (
  key text primary key,
  last_full_at timestamptz not null default 'epoch'::timestamptz,
  last_pending_count integer not null default -1,
  last_field_count integer not null default -1
);
revoke all on private.service_poll_gate_v2200 from public,anon,authenticated;

create or replace function public.service_cloud_jhcis_reconcile_queue_v2045()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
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
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED';
  end if;

  select count(*)::int into v_pending_count
  from public.household_member_requests r
  where r.status in ('pending','needs_correction','verified')
    and r.linked_person_id is null;

  select count(*)::int into v_field_count
  from public.houses h
  where h.entry_source='field';

  insert into private.service_poll_gate_v2200(key,last_full_at,last_pending_count,last_field_count)
  values('jhcis_reconcile','epoch'::timestamptz,-1,-1)
  on conflict(key) do nothing;

  select last_full_at,last_pending_count,last_field_count
    into v_last_full,v_last_pending,v_last_field
  from private.service_poll_gate_v2200
  where key='jhcis_reconcile'
  for update;

  if v_last_full > v_now-interval '5 minutes'
     and v_pending_count=v_last_pending
     and v_field_count=v_last_field then
    return jsonb_build_object(
      'requests','[]'::jsonb,
      'field_houses','[]'::jsonb,
      'policy',jsonb_build_object(
        'person_match','exact Thai CID 13 digits in Local process memory',
        'house_match','unique house_id_11 then verify house_no + moo + community',
        'jhcis_write_back',false,
        'raw_cid_browser_exposed',false,
        'throttled',true,
        'retry_after_seconds',greatest(1,ceil(extract(epoch from ((v_last_full+interval '5 minutes')-v_now)))::int)
      )
    );
  end if;

  update private.service_poll_gate_v2200
     set last_full_at=v_now,
         last_pending_count=v_pending_count,
         last_field_count=v_field_count
   where key='jhcis_reconcile';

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
$function$;

revoke all on function public.service_cloud_jhcis_reconcile_queue_v2045() from public,anon,authenticated;
grant execute on function public.service_cloud_jhcis_reconcile_queue_v2045() to service_role;

comment on function public.service_cloud_jhcis_reconcile_queue_v2045() is
'JHCIS reconcile queue with 5-minute server-side gate when counts are unchanged; new request/field-house counts bypass the gate immediately.';
