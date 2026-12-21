-- PRB-PHC M01/M02 evidence pilot v2222. Append-only, no mutation to houses/JHCIS.
-- Separate from coordinate_status. Never backfill from GPS history or assigned owner.
create table if not exists public.house_field_evidence_v2222 (
 id bigint generated always as identity primary key,
 house_id uuid not null references public.houses(id) on delete restrict,
 outcome text not null check(outcome in ('seen','inaccessible','needs_review')),
 owner_ack boolean not null default false,
 actor_user_id uuid not null,
 actor_role text not null check(actor_role in ('user','staff','admin')),
 actor_volunteer_pid bigint,
 house_hcode_at_event text not null,
 house_community_at_event text not null,
 house_owner_pid_at_event bigint,
 recorded_at timestamptz not null default now(),
 constraint hfe_owner_requires_seen check(not owner_ack or outcome='seen')
);
create index if not exists hfe_v2222_latest_idx on public.house_field_evidence_v2222(house_id,recorded_at desc,id desc);
create index if not exists hfe_v2222_date_idx on public.house_field_evidence_v2222(recorded_at desc);
alter table public.house_field_evidence_v2222 enable row level security;
revoke all on public.house_field_evidence_v2222 from public, anon, authenticated;
revoke all on sequence public.house_field_evidence_v2222_id_seq from public, anon, authenticated;
grant select on public.house_field_evidence_v2222 to service_role;
grant usage,select on sequence public.house_field_evidence_v2222_id_seq to service_role;

-- Login-scoped writer: no public table INSERT grant; server determines actor and snapshots.
create or replace function public.record_house_field_evidence_v2222(
 p_house_id uuid, p_outcome text, p_owner_ack boolean default false
) returns jsonb
language plpgsql security definer
set search_path = pg_catalog,public,auth
as $$
declare
 v_uid uuid := auth.uid();
 v_profile public.profiles%rowtype;
 v_h public.houses%rowtype;
 v_valid_owner boolean;
 v_id bigint;
 v_when timestamptz;
begin
 if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
 select * into v_profile from public.profiles where user_id=v_uid and active is true;
 if not found or v_profile.role not in ('user','staff','admin') then raise exception 'PROFILE_NOT_ACTIVE'; end if;
 if p_outcome not in ('seen','inaccessible','needs_review') or p_outcome is null then raise exception 'INVALID_FIELD_OUTCOME'; end if;
 if coalesce(p_owner_ack,false) and p_outcome <> 'seen' then raise exception 'OWNER_ACK_NEEDS_SEEN'; end if;
 select * into v_h from public.houses where id=p_house_id and superseded_by is null and superseded_at is null and verification_status='verified_jhcis' for share;
 if not found then raise exception 'HOUSE_NOT_CANONICAL_VERIFIED'; end if;
 if v_h.hcode='2360' and v_h.house_no='84' and v_h.community='ชุมชนจิตต์อารีย์'
 then raise exception 'SCHOOL_HOUSE_NOT_TARGET'; end if;
 select exists(select 1 from public.volunteers v where v.source_pcucode=v_h.source_pcucode and v.source_pid=v_h.volunteer_pid and v.active is true) into v_valid_owner;
 if v_profile.role='user' then
   if v_profile.volunteer_pid is distinct from v_h.volunteer_pid or not v_valid_owner
   then raise exception 'HOUSE_OUT_OF_SCOPE'; end if;
 elsif v_profile.role='staff' then
   if btrim(coalesce(v_profile.community,''))<>btrim(coalesce(v_h.community,''))
   then raise exception 'HOUSE_OUT_OF_SCOPE'; end if;
 end if;
 if coalesce(p_owner_ack,false) and not (v_profile.role='user' and v_valid_owner and v_profile.volunteer_pid=v_h.volunteer_pid)
 then raise exception 'OWNER_ACK_ONLY_ASSIGNED_USER'; end if;
 -- Double-click guard; append new event after 45 seconds or after a changed outcome.
 select e.id,e.recorded_at into v_id,v_when
 from public.house_field_evidence_v2222 e
 where e.house_id=p_house_id and e.actor_user_id=v_uid
   and e.outcome=p_outcome and e.owner_ack=coalesce(p_owner_ack,false)
   and e.recorded_at > now()-interval '45 seconds'
 order by e.id desc limit 1;
 if v_id is null then
   insert into public.house_field_evidence_v2222 (
      house_id,outcome,owner_ack,actor_user_id,actor_role,actor_volunteer_pid,
      house_hcode_at_event,house_community_at_event,house_owner_pid_at_event
   ) values (
      v_h.id,p_outcome,coalesce(p_owner_ack,false),v_uid,v_profile.role,v_profile.volunteer_pid,
      v_h.hcode,v_h.community,v_h.volunteer_pid
   ) returning id,recorded_at into v_id,v_when;
 end if;
 return jsonb_build_object('evidence_id',v_id,'outcome',p_outcome,'owner_ack',coalesce(p_owner_ack,false),'recorded_at',v_when);
end;
$$;
revoke all on function public.record_house_field_evidence_v2222(uuid,text,boolean) from public,anon;
grant execute on function public.record_house_field_evidence_v2222(uuid,text,boolean) to authenticated;

-- Read only one's allowed house; returns the latest attestation, never private actor identity.
create or replace function public.house_field_evidence_state_v2222(p_house_id uuid)
returns jsonb language plpgsql security definer
set search_path = pg_catalog,public,auth
as $$
declare
 v_uid uuid := auth.uid();
 v_profile public.profiles%rowtype;
 v_h public.houses%rowtype;
 v_e public.house_field_evidence_v2222%rowtype;
 v_allowed boolean := false;
begin
 if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
 select * into v_profile from public.profiles where user_id=v_uid and active is true;
 if not found then raise exception 'PROFILE_NOT_ACTIVE'; end if;
 select * into v_h from public.houses where id=p_house_id and superseded_at is null and superseded_by is null and verification_status='verified_jhcis';
 if not found then raise exception 'HOUSE_NOT_CANONICAL_VERIFIED'; end if;
 if v_h.hcode='2360' and v_h.house_no='84' and v_h.community='ชุมชนจิตต์อารีย์' then raise exception 'SCHOOL_HOUSE_NOT_TARGET'; end if;
 v_allowed := (v_profile.role='admin')
   or (v_profile.role='staff' and btrim(coalesce(v_profile.community,''))=btrim(coalesce(v_h.community,'')))
   or (v_profile.role='user' and v_profile.volunteer_pid=v_h.volunteer_pid
       and exists(select 1 from public.volunteers v where v.active and v.source_pcucode=v_h.source_pcucode and v.source_pid=v_h.volunteer_pid));
 if not v_allowed then raise exception 'HOUSE_OUT_OF_SCOPE'; end if;
 select * into v_e from public.house_field_evidence_v2222 where house_id=p_house_id order by recorded_at desc,id desc limit 1;
 if not found then return jsonb_build_object('has_evidence',false,'house_id',p_house_id); end if;
 return jsonb_build_object(
   'has_evidence',true,'house_id',p_house_id,'outcome',v_e.outcome,
   'recorded_at',v_e.recorded_at,
   'house_confirmed',v_e.outcome='seen' and v_e.house_hcode_at_event=v_h.hcode and v_e.house_community_at_event=v_h.community,
   'owner_confirmed',v_e.outcome='seen' and v_e.owner_ack and v_e.actor_role='user'
      and v_e.actor_volunteer_pid=v_h.volunteer_pid and v_e.house_owner_pid_at_event=v_h.volunteer_pid
      and v_e.house_hcode_at_event=v_h.hcode and v_e.house_community_at_event=v_h.community
 );
end;
$$;
revoke all on function public.house_field_evidence_state_v2222(uuid) from public,anon;
grant execute on function public.house_field_evidence_state_v2222(uuid) to authenticated;

-- Aggregate only. Must be service-role, with NO access for anon/authenticated.
create or replace function public.house_field_kpi_snapshot_v2222()
returns jsonb language sql security invoker
set search_path = pg_catalog,public
as $$
with target as (
 select h.id,h.hcode,h.community,h.volunteer_pid,h.source_pcucode
 from public.houses h where h.superseded_by is null and h.superseded_at is null
 and h.verification_status='verified_jhcis'
 and not (h.hcode='2360' and h.house_no='84' and h.community='ชุมชนจิตต์อารีย์')
), latest as (
 select distinct on (e.house_id) e.*
 from public.house_field_evidence_v2222 e order by e.house_id,e.recorded_at desc,e.id desc
)
select jsonb_build_object(
 'denominator',count(t.id),
 'house_confirmed',count(t.id) filter(where l.outcome='seen'
   and l.house_hcode_at_event=t.hcode and l.house_community_at_event=t.community),
 'owner_confirmed',count(t.id) filter(where l.outcome='seen' and l.owner_ack
   and l.actor_role='user' and l.actor_volunteer_pid=t.volunteer_pid
   and l.house_owner_pid_at_event=t.volunteer_pid
   and l.house_hcode_at_event=t.hcode and l.house_community_at_event=t.community
   and exists(select 1 from public.volunteers v where v.active
     and v.source_pcucode=t.source_pcucode and v.source_pid=t.volunteer_pid)),
 'evidence_events',(select count(*) from public.house_field_evidence_v2222)
) from target t left join latest l on l.house_id=t.id
$$;
revoke all on function public.house_field_kpi_snapshot_v2222() from public,anon,authenticated;
grant execute on function public.house_field_kpi_snapshot_v2222() to service_role;
