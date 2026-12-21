
CREATE OR REPLACE FUNCTION public.edit_pending_member_request_v2122(
  p_request_id uuid,
  p_expected_updated_at timestamp with time zone,
  p_first_name text,
  p_last_name text,
  p_birth_date date,
  p_new_citizen_id text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
declare
 v_profile public.profiles%rowtype;
 v_old public.household_member_requests%rowtype;
 v_house public.houses%rowtype;
 v_first text:=regexp_replace(btrim(coalesce(p_first_name,'')),'[[:space:]]+',' ','g');
 v_last text:=regexp_replace(btrim(coalesce(p_last_name,'')),'[[:space:]]+',' ','g');
 v_cid text;
 v_hash text;
 v_last4 text;
 v_person_exists boolean;
 v_new public.household_member_requests%rowtype;
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
 select * into v_profile from public.profiles where user_id=auth.uid() and active=true;
 if not found or v_profile.role not in ('admin','staff','user')
 then raise exception 'PROFILE_NOT_ACTIVE'; end if;

 select * into v_old from public.household_member_requests
   where id=p_request_id for update;
 if not found then raise exception 'REQUEST_NOT_FOUND'; end if;

 select * into v_house from public.houses where id=v_old.house_id;
 if not found or v_house.superseded_by is not null
 then raise exception 'HOUSE_NOT_AVAILABLE'; end if;

 if v_old.status not in ('pending','needs_correction')
  or v_old.linked_person_id is not null
  or coalesce(v_old.jhcis_verification_status,'') in
    ('verified_jhcis','linked','rejected','cancelled')
 then raise exception 'REQUEST_ALREADY_IN_REVIEW_OR_VERIFIED'; end if;

 if not (v_profile.role='admin'
  or (v_profile.role='staff' and nullif(btrim(v_profile.community),'') is not null
       and btrim(v_profile.community)=btrim(v_house.community))
  or (v_profile.role='user' and v_old.submitted_by=auth.uid()
       and v_profile.volunteer_pid is not null
       and (v_house.volunteer_pid=v_profile.volunteer_pid
        or (v_house.created_by_user_id=auth.uid()
         and v_house.created_by_volunteer_pid=v_profile.volunteer_pid))))
 then raise exception 'HOUSE_OUT_OF_SCOPE'; end if;

 if p_expected_updated_at is null or
   v_old.updated_at is distinct from p_expected_updated_at
 then raise exception 'REQUEST_CHANGED_RELOAD'; end if;

 if char_length(v_first) not between 1 and 80 or
    char_length(v_last) not between 1 and 100 then raise exception 'INVALID_NAME'; end if;
 if p_birth_date is null or p_birth_date>current_date or
   p_birth_date<current_date-interval '120 years' then raise exception 'INVALID_BIRTH_DATE'; end if;

 v_hash:=v_old.citizen_id_hash;
 v_last4:=v_old.citizen_id_last4;

 if p_new_citizen_id is not null then
   v_cid:=regexp_replace(p_new_citizen_id,'[[:space:]]+','','g');
   if not private.thai_cid_valid_v190(v_cid)
   then raise exception 'INVALID_THAI_CITIZEN_ID'; end if;
   v_hash:=private.cid_hash_v190(v_cid);
   v_last4:=right(v_cid,4);
 end if;

 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('membercid:'||v_hash,0));

 if exists(
   select 1 from public.household_member_requests r
   where r.id<>v_old.id
     and r.citizen_id_hash=v_hash
     and (r.status in ('pending','needs_correction')
          or (r.status='verified' and r.linked_person_id is null))
 ) then
   raise exception 'DUPLICATE_MEMBER_REQUEST';
 end if;

 v_person_exists:=exists(
   select 1 from public.health_persons p
   where p.citizen_id_hash=v_hash and p.active=true
 );

 update public.household_member_requests r set
   full_name=v_first||' '||v_last,
   birth_date=p_birth_date,
   citizen_id_cipher=case when p_new_citizen_id is not null
                       then private.encrypt_text_v190(v_cid) else r.citizen_id_cipher end,
   citizen_id_hash=v_hash,
   citizen_id_last4=v_last4,
   status='pending',
   review_note='',
   reviewed_by=null,
   reviewed_at=null,
   jhcis_verification_status=case when v_person_exists
       then 'pending_jhcis_update' else 'pending_jhcis_create' end,
   jhcis_verification_note='ผู้แจ้งแก้ไขคำขอ รอตรวจ JHCIS ใหม่',
   jhcis_checked_at=null,
   updated_at=clock_timestamp()
 where r.id=v_old.id
 returning * into v_new;

 insert into public.health_audit_log(
   operator_id,action,entity,entity_id,source_pcucode,hcode,severity,details
 )
 values(
   auth.uid(),'UPDATE_PENDING','household_member_request',v_new.id::text,
   v_house.source_pcucode,v_house.hcode,'pending',
   jsonb_build_object(
     'changed_fields',
       jsonb_build_array('name','birth_date',
         case when p_new_citizen_id is null then 'cid_unchanged' else 'cid_replaced' end),
     'old_last4',v_old.citizen_id_last4,
     'new_last4',v_new.citizen_id_last4,
     'recheck_jhcis',true
   )
 );

 return jsonb_build_object(
   'ok',true,
   'id',v_new.id,
   'updated_at',v_new.updated_at,
   'status',v_new.status,
   'jhcis_verification_status',v_new.jhcis_verification_status,
   'masked_citizen_id','•••••••••'||v_new.citizen_id_last4
 );
end
$function$;
