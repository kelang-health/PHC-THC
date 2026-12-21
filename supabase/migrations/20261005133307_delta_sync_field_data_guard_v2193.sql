
begin;

create or replace function public.service_reconcile_jhcis_houses_v2045(p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public','private','extensions'
as $function$
declare
  v_item jsonb;
  v_house public.houses%rowtype;
  v_id11 text;
  v_pcucode text;
  v_hcode text;
  v_exact_id uuid;
  v_id11_id uuid;
  v_preserve_owner boolean;
  v_protect_coordinate boolean;
  v_created integer := 0;
  v_updated integer := 0;
  v_unchanged integer := 0;
  v_linked integer := 0;
  v_conflict integer := 0;
  v_coordinate_protected integer := 0;
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'ROWS_ARRAY_REQUIRED';
  end if;

  for v_item in select value from jsonb_array_elements(p_rows)
  loop
    v_pcucode := btrim(coalesce(v_item->>'source_pcucode',''));
    v_hcode := btrim(coalesce(v_item->>'hcode',''));
    v_id11 := nullif(btrim(coalesce(v_item->>'house_id_11','')),'');
    if v_pcucode='' or v_hcode='' then
      v_conflict := v_conflict + 1;
      continue;
    end if;
    if v_id11 is not null and v_id11 !~ '^[0-9]{11}$' then
      v_id11 := null;
    end if;

    select id into v_exact_id
    from public.houses
    where source_pcucode=v_pcucode and hcode=v_hcode
    limit 1;

    v_id11_id := null;
    if v_id11 is not null then
      select id into v_id11_id
      from public.houses
      where house_id_11=v_id11
      limit 1;
    end if;

    if v_exact_id is not null and v_id11_id is not null and v_exact_id <> v_id11_id then
      update public.houses
         set review_required=true,
             review_reason=trim(both '; ' from coalesce(review_reason,'') || '; JHCIS reconciliation key conflict')
       where id=v_exact_id
         and (
           review_required is distinct from true
           or review_reason is distinct from trim(both '; ' from coalesce(review_reason,'') || '; JHCIS reconciliation key conflict')
         );
      v_conflict := v_conflict + 1;
      continue;
    end if;

    if v_exact_id is not null then
      select * into v_house from public.houses where id=v_exact_id for update;
    elsif v_id11_id is not null then
      select * into v_house from public.houses where id=v_id11_id for update;
      v_linked := v_linked + 1;
    else
      v_house.id := null;
    end if;

    if v_house.id is null then
      -- Registry sync may create the house identity, but Cloud GPS is authoritative.
      -- Never seed field coordinates from Local/JHCIS.
      insert into public.houses(
        source_pcucode,hcode,house_id_11,house_no,moo,community,
        latitude,longitude,coordinate_source,coordinate_status,coordinate_distance_m,
        inside_tambon,inside_community,volunteer_pid,record_status,
        review_required,review_reason,entry_source
      ) values (
        v_pcucode,v_hcode,v_id11,
        coalesce(v_item->>'house_no',''),coalesce(v_item->>'moo',''),coalesce(v_item->>'community',''),
        null,null,'none','missing',null,
        null,null,
        nullif(v_item->>'volunteer_pid','')::bigint,
        coalesce(v_item->>'record_status',''),
        coalesce((v_item->>'review_required')::boolean,false),
        coalesce(v_item->>'review_reason',''),
        'import'
      );
      v_created := v_created + 1;
    else
      v_preserve_owner := v_house.entry_source='field' and v_house.volunteer_pid is not null;
      v_protect_coordinate := v_house.latitude is not null and v_house.longitude is not null;

      update public.houses
      set source_pcucode=v_pcucode,
          hcode=v_hcode,
          house_id_11=coalesce(v_id11,house_id_11),
          house_no=coalesce(nullif(v_item->>'house_no',''),house_no),
          moo=coalesce(nullif(v_item->>'moo',''),moo),
          community=coalesce(nullif(v_item->>'community',''),community),
          -- Coordinates intentionally omitted from registry mutation.
          volunteer_pid=case
            when v_preserve_owner then volunteer_pid
            else nullif(v_item->>'volunteer_pid','')::bigint end,
          record_status=coalesce(nullif(v_item->>'record_status',''),record_status),
          review_required=case
            when v_protect_coordinate then review_required
            else coalesce((v_item->>'review_required')::boolean,review_required) end,
          review_reason=case
            when v_protect_coordinate then review_reason
            else coalesce(v_item->>'review_reason',review_reason) end,
          updated_at=now()
      where id=v_house.id
        and (
          source_pcucode is distinct from v_pcucode
          or hcode is distinct from v_hcode
          or house_id_11 is distinct from coalesce(v_id11,house_id_11)
          or house_no is distinct from coalesce(nullif(v_item->>'house_no',''),house_no)
          or moo is distinct from coalesce(nullif(v_item->>'moo',''),moo)
          or community is distinct from coalesce(nullif(v_item->>'community',''),community)
          or volunteer_pid is distinct from case
               when v_preserve_owner then volunteer_pid
               else nullif(v_item->>'volunteer_pid','')::bigint end
          or record_status is distinct from coalesce(nullif(v_item->>'record_status',''),record_status)
          or (
            not v_protect_coordinate
            and (
              review_required is distinct from coalesce((v_item->>'review_required')::boolean,review_required)
              or review_reason is distinct from coalesce(v_item->>'review_reason',review_reason)
            )
          )
        );

      if found then
        v_updated := v_updated + 1;
        if v_protect_coordinate then
          v_coordinate_protected := v_coordinate_protected + 1;
        end if;
      else
        v_unchanged := v_unchanged + 1;
      end if;
    end if;
  end loop;

  return jsonb_build_object(
    'created',v_created,
    'updated',v_updated,
    'unchanged',v_unchanged,
    'linked_by_house_id_11',v_linked,
    'conflicts',v_conflict,
    'coordinate_protected',v_coordinate_protected,
    'mutation_policy','delta_only_changed_registry_fields',
    'ownership_policy','preserve_field_volunteer_pid',
    'coordinate_policy','cloud_only; local_jhcis_coordinate_columns_ignored'
  );
end;
$function$;

revoke execute on function public.service_reconcile_jhcis_houses_v2045(jsonb) from public,anon,authenticated;
grant execute on function public.service_reconcile_jhcis_houses_v2045(jsonb) to service_role;

create or replace function public.service_reconcile_jhcis_houses_v2050(p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public','private','extensions'
as $function$
declare
  v_base jsonb;
  v_item jsonb;
  v_pcucode text;
  v_hcode text;
  v_pid bigint;
  v_id uuid;
  v_verified integer:=0;
  v_unchanged integer:=0;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_rows is null or jsonb_typeof(p_rows)<>'array' then raise exception 'ROWS_ARRAY_REQUIRED'; end if;

  v_base:=public.service_reconcile_jhcis_houses_v2048(p_rows);

  for v_item in select value from jsonb_array_elements(p_rows)
  loop
    v_pcucode:=btrim(coalesce(v_item->>'source_pcucode',''));
    v_hcode:=btrim(coalesce(v_item->>'hcode',''));
    if v_pcucode='' or v_hcode='' then continue; end if;

    v_pid:=nullif(v_item->>'volunteer_pid','')::bigint;

    select h.id into v_id
    from public.houses h
    where h.source_pcucode=v_pcucode
      and h.hcode=v_hcode
      and h.superseded_by is null
    order by h.updated_at desc
    limit 1;

    if v_id is null then continue; end if;

    update public.houses
    set volunteer_pid=v_pid,
        verification_status='verified_jhcis',
        jhcis_verified_at=now(),
        jhcis_verified_hcode=v_hcode,
        verification_note='ยืนยันจาก jhcisdb.house; ผู้รับผิดชอบจาก house.pidvola',
        updated_at=now()
    where id=v_id
      and (
        volunteer_pid is distinct from v_pid
        or verification_status is distinct from 'verified_jhcis'
        or jhcis_verified_hcode is distinct from v_hcode
        or verification_note is distinct from 'ยืนยันจาก jhcisdb.house; ผู้รับผิดชอบจาก house.pidvola'
      );

    if found then
      v_verified:=v_verified+1;
    else
      v_unchanged:=v_unchanged+1;
    end if;
  end loop;

  update public.houses
  set verification_status='superseded',
      verification_note='แทนที่ด้วย JHCIS canonical'
  where superseded_by is not null
    and verification_status<>'superseded';

  return coalesce(v_base,'{}'::jsonb)||jsonb_build_object(
    'verified_jhcis_changed',v_verified,
    'verification_unchanged',v_unchanged,
    'assignment_source','jhcisdb.house.pidvola',
    'verification_policy','JHCIS authoritative registry delta only',
    'coordinate_policy','Cloud authoritative; Local/JHCIS never writes coordinates',
    'jhcis_write_back',false
  );
end;
$function$;

revoke execute on function public.service_reconcile_jhcis_houses_v2050(jsonb) from public,anon,authenticated;
grant execute on function public.service_reconcile_jhcis_houses_v2050(jsonb) to service_role;

create or replace function private.protect_cloud_screenings_from_service_sync_v2193()
returns trigger
language plpgsql
set search_path=''
as $function$
declare
  v_request_role text:=coalesce(
    nullif(current_setting('request.jwt.claim.role',true),''),
    coalesce(auth.jwt()->>'role',''),
    coalesce(auth.role(),'')
  );
begin
  if current_user='service_role' or v_request_role='service_role' then
    raise exception 'CLOUD_FIELD_SCREENING_PROTECTED_FROM_LOCAL_SYNC'
      using errcode='42501';
  end if;
  if tg_op='DELETE' then return old; end if;
  if tg_op='UPDATE' then return new; end if;
  return null;
end;
$function$;

revoke all on function private.protect_cloud_screenings_from_service_sync_v2193() from public,anon,authenticated;

drop trigger if exists trg_protect_cloud_screening_service_update_delete_v2193 on public.health_ncd_screenings;
create trigger trg_protect_cloud_screening_service_update_delete_v2193
before update or delete on public.health_ncd_screenings
for each row execute function private.protect_cloud_screenings_from_service_sync_v2193();

drop trigger if exists trg_protect_cloud_screening_service_truncate_v2193 on public.health_ncd_screenings;
create trigger trg_protect_cloud_screening_service_truncate_v2193
before truncate on public.health_ncd_screenings
for each statement execute function private.protect_cloud_screenings_from_service_sync_v2193();

create or replace function public.sync_integrity_snapshot_v2193()
returns jsonb
language plpgsql
stable
security definer
set search_path=''
as $function$
declare
  v_role text:=coalesce(auth.role(),'');
  v_screen_count bigint;
  v_screen_hash text;
  v_coord_count bigint;
  v_coord_hash text;
  v_people bigint;
  v_houses bigint;
begin
  if v_role<>'service_role' and (auth.uid() is null or private.current_role()<>'admin') then
    raise exception 'ADMIN_OR_SERVICE_REQUIRED';
  end if;

  select
    count(*) filter(where coalesce(s.record_mode,'production')='production'),
    md5(coalesce(string_agg(
      concat_ws('|',s.id::text,s.source_pcucode,s.source_pid::text,s.screened_on::text,s.recorded_at::text,coalesce(s.record_mode,'production')),
      E'\n' order by s.id
    ) filter(where coalesce(s.record_mode,'production')='production'),''))
  into v_screen_count,v_screen_hash
  from public.health_ncd_screenings s;

  select
    count(*) filter(where h.superseded_by is null and h.latitude is not null and h.longitude is not null),
    md5(coalesce(string_agg(
      concat_ws('|',h.id::text,h.latitude::text,h.longitude::text,coalesce(h.coordinate_source,''),coalesce(h.coordinate_status,'')),
      E'\n' order by h.id
    ) filter(where h.superseded_by is null and h.latitude is not null and h.longitude is not null),''))
  into v_coord_count,v_coord_hash
  from public.houses h;

  select count(*) into v_people
  from public.health_persons p
  where p.active=true and p.service_population_eligible=true;

  select count(*) into v_houses
  from public.houses h
  where h.superseded_by is null;

  return jsonb_build_object(
    'version','2.1.93',
    'as_of',clock_timestamp(),
    'production_screenings',v_screen_count,
    'production_screenings_hash',v_screen_hash,
    'active_geocoded_houses',v_coord_count,
    'active_coordinate_hash',v_coord_hash,
    'active_service_people',v_people,
    'active_houses',v_houses,
    'screening_policy','cloud_field_transaction_protected_from_service_sync',
    'coordinate_policy','cloud_coordinates_authoritative',
    'mutation_policy','delta_only'
  );
end;
$function$;

revoke all on function public.sync_integrity_snapshot_v2193() from public,anon;
grant execute on function public.sync_integrity_snapshot_v2193() to authenticated,service_role;

insert into public.app_settings(key,value)
values(
  'delta_sync_field_data_guard_v2193',
  jsonb_build_object(
    'version','2.1.93',
    'enabled',true,
    'effective_from','2026-10-01',
    'source_of_truth','JHCIS/local main for registry fields only',
    'inspection_mode','full scan allowed for comparison only',
    'mutation_mode','changed rows only',
    'full_replace_allowed',false,
    'people_policy','row-signature delta; mutate only changed PID',
    'house_policy','canonical reconcile; mutate only changed registry fields',
    'new_house_coordinate_policy','do not import Local/JHCIS coordinates',
    'house_deletion_policy','soft supersede/inactivate; no routine physical replace',
    'protected_cloud_fields',jsonb_build_array(
      'health_ncd_screenings production records',
      'houses.latitude','houses.longitude','houses.geom',
      'houses.coordinate_source','houses.coordinate_status',
      'houses.coordinate_distance_m','houses.inside_tambon','houses.inside_community'
    ),
    'pre_post_guard',jsonb_build_array(
      'production screening count/hash must remain unchanged during registry sync',
      'existing Cloud coordinate count/hash must remain unchanged during Local/JHCIS registry sync'
    ),
    'block_on_unexpected_field_mutation',true,
    'note','Field screening and Cloud GPS data accumulated from go-live 2026-10-01 are Cloud-owned operational data and must not be replaced by registry sync'
  )
)
on conflict(key) do update
set value=excluded.value,updated_at=now();

notify pgrst,'reload schema';

commit;
