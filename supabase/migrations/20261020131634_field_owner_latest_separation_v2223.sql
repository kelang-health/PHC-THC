-- v2223: M01 uses latest house report; M02 uses current owner's latest report.
-- A later STAFF report of 'seen' does not erase a valid owner acknowledgment.
create or replace function public.house_field_kpi_snapshot_v2222()
returns jsonb language sql security invoker
set search_path = pg_catalog,public as $$
with target as (
 select h.id,h.hcode,h.community,h.volunteer_pid,h.source_pcucode
 from public.houses h where h.superseded_by is null and h.superseded_at is null
 and h.verification_status='verified_jhcis'
 and not (h.hcode='2360' and h.house_no='84' and h.community='ชุมชนจิตต์อารีย์')
), latest_house as (
 select distinct on (e.house_id) e.* from public.house_field_evidence_v2222 e
 order by e.house_id,e.recorded_at desc,e.id desc
), latest_user as (
 select distinct on (e.house_id) e.* from public.house_field_evidence_v2222 e
 where e.actor_role='user'
 order by e.house_id,e.recorded_at desc,e.id desc
)
select jsonb_build_object(
 'denominator',count(t.id),
 'house_confirmed',count(t.id) filter(where l.outcome='seen'
   and l.house_hcode_at_event=t.hcode and l.house_community_at_event=t.community),
 'owner_confirmed',count(t.id) filter(where l.outcome='seen'
   and l.house_hcode_at_event=t.hcode and l.house_community_at_event=t.community
   and u.outcome='seen' and u.owner_ack
   and u.actor_volunteer_pid=t.volunteer_pid and u.house_owner_pid_at_event=t.volunteer_pid
   and u.house_hcode_at_event=t.hcode and u.house_community_at_event=t.community
   and exists(select 1 from public.volunteers v where v.active
     and v.source_pcucode=t.source_pcucode and v.source_pid=t.volunteer_pid)),
 'evidence_events',(select count(*) from public.house_field_evidence_v2222)
) from target t
left join latest_house l on l.house_id=t.id
left join latest_user u on u.house_id=t.id
$$;
revoke all on function public.house_field_kpi_snapshot_v2222() from public,anon,authenticated;
grant execute on function public.house_field_kpi_snapshot_v2222() to service_role;

create or replace function public.house_field_evidence_state_v2222(p_house_id uuid)
returns jsonb language plpgsql security definer
set search_path = pg_catalog,public,auth
as $$
declare
 v_uid uuid := auth.uid();
 v_profile public.profiles%rowtype;
 v_h public.houses%rowtype;
 v_e public.house_field_evidence_v2222%rowtype;
 v_u public.house_field_evidence_v2222%rowtype;
 v_allowed boolean := false;
 v_seen boolean := false;
 v_owner boolean := false;
begin
 if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
 select * into v_profile from public.profiles where user_id=v_uid and active is true;
 if not found then raise exception 'PROFILE_NOT_ACTIVE'; end if;
 select * into v_h from public.houses where id=p_house_id
   and superseded_at is null and superseded_by is null and verification_status='verified_jhcis';
 if not found then raise exception 'HOUSE_NOT_CANONICAL_VERIFIED'; end if;
 if v_h.hcode='2360' and v_h.house_no='84' and v_h.community='ชุมชนจิตต์อารีย์'
   then raise exception 'SCHOOL_HOUSE_NOT_TARGET'; end if;
 v_allowed := (v_profile.role='admin')
   or (v_profile.role='staff' and btrim(coalesce(v_profile.community,''))=btrim(coalesce(v_h.community,'')))
   or (v_profile.role='user' and v_profile.volunteer_pid=v_h.volunteer_pid
       and exists(select 1 from public.volunteers v where v.active and v.source_pcucode=v_h.source_pcucode and v.source_pid=v_h.volunteer_pid));
 if not v_allowed then raise exception 'HOUSE_OUT_OF_SCOPE'; end if;
 select * into v_e from public.house_field_evidence_v2222
 where house_id=p_house_id order by recorded_at desc,id desc limit 1;
 if not found then return jsonb_build_object('has_evidence',false,'house_id',p_house_id); end if;
 select * into v_u from public.house_field_evidence_v2222
 where house_id=p_house_id and actor_role='user' order by recorded_at desc,id desc limit 1;
 v_seen := v_e.outcome='seen' and v_e.house_hcode_at_event=v_h.hcode and v_e.house_community_at_event=v_h.community;
 v_owner := v_seen and v_u.outcome='seen' and v_u.owner_ack and v_u.actor_volunteer_pid=v_h.volunteer_pid
  and v_u.house_owner_pid_at_event=v_h.volunteer_pid and v_u.house_hcode_at_event=v_h.hcode
  and v_u.house_community_at_event=v_h.community
  and exists(select 1 from public.volunteers v where v.active and v.source_pcucode=v_h.source_pcucode and v.source_pid=v_h.volunteer_pid);
 return jsonb_build_object(
 'has_evidence',true,'house_id',p_house_id,
 'outcome',v_e.outcome,'recorded_at',v_e.recorded_at,
 'house_confirmed',coalesce(v_seen,false),'owner_confirmed',coalesce(v_owner,false));
end;
$$;
revoke all on function public.house_field_evidence_state_v2222(uuid) from public,anon;
grant execute on function public.house_field_evidence_state_v2222(uuid) to authenticated;
