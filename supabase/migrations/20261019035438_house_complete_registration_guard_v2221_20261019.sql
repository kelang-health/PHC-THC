-- HOUSE-REG-001 (2026-10-19): only promote newly registered houses when
-- community is recognized and an active VHV is assigned.
-- Existing verified houses with historical gaps are not rewritten retroactively.
-- Field submissions stay as pending requests until review.
create or replace function private.house_registration_error_v2221(
  p_pcucode text,p_moo text,p_community text,p_volunteer_pid bigint
) returns text
language plpgsql stable security definer set search_path='' as $$
begin
  if nullif(btrim(coalesce(p_community,'')),'') is null then
    return 'HOUSE_COMMUNITY_REQUIRED';
  end if;
  if not exists (
    select 1 from public.communities c
    where c.active=true
      and btrim(c.name)=btrim(p_community)
      and btrim(c.moo)=btrim(coalesce(p_moo,''))
  ) then
    return 'HOUSE_COMMUNITY_NOT_REGISTERED_FOR_MOO';
  end if;
  if p_volunteer_pid is null then
    return 'HOUSE_VOLUNTEER_REQUIRED';
  end if;
  if not exists (
    select 1 from public.volunteers v
    where v.source_pcucode=p_pcucode
      and v.source_pid=p_volunteer_pid
      and v.active=true
  ) then
    return 'HOUSE_VOLUNTEER_NOT_ACTIVE';
  end if;
  return null;
end; $$;

revoke all on function private.house_registration_error_v2221(text,text,text,bigint) from public,anon,authenticated;

create or replace function private.guard_new_verified_house_v2221()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_error text; v_check boolean:=false;
begin
  -- Only new/promoted canonical houses. Historical verified rows remain readable/editable.
  if new.source_pcucode <> '06116' or new.superseded_by is not null
    or new.verification_status <> 'verified_jhcis' then
    return new;
  end if;
  if tg_op='INSERT' then
    v_check:=true;
  elsif old.verification_status is distinct from 'verified_jhcis'
    or old.hcode is distinct from new.hcode then
    v_check:=true;
  end if;
  if v_check then
    v_error:=private.house_registration_error_v2221(
       new.source_pcucode,new.moo,new.community,new.volunteer_pid);
    if v_error is not null then
      raise exception '%',v_error using errcode='23514',
        detail='HOUSE-REG-001: community and active volunteer are required before verifying a new house';
    end if;
  end if;
  return new;
end; $$;

revoke all on function private.guard_new_verified_house_v2221() from public,anon,authenticated;
drop trigger if exists trg_guard_new_verified_house_v2221 on public.houses;
create trigger trg_guard_new_verified_house_v2221
before insert or update of hcode,verification_status,community,volunteer_pid
on public.houses for each row
execute function private.guard_new_verified_house_v2221();
