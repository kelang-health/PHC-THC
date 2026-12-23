-- Read only. Member requests an admin has handled that are not finished, with the last JHCIS check result.
-- Same rows as admin_cancellable_member_requests_v2070 without the pending ones. No birth date or ID digits.
-- Rollback: drop function if exists public.admin_waiting_member_requests_v2262();
create function public.admin_waiting_member_requests_v2262()
returns table(house_no text, moo text, community text, full_name text, status text,
  jhcis_verification_status text, reason text, checked_at timestamptz, created_at timestamptz, requester_name text)
language plpgsql stable security definer set search_path to ''
as $function$
begin
  if auth.uid() is null or private.current_role() is distinct from 'admin' then
    raise exception 'ADMIN_REQUIRED' using errcode='42501';
  end if;
  return query
  select h.house_no, h.moo, h.community, r.full_name, r.status,
    r.jhcis_verification_status, left(btrim(r.jhcis_verification_note),160), r.jhcis_checked_at, r.created_at,
    coalesce(nullif(btrim(p.display_name),''),'ไม่ระบุ')::text
  from public.household_member_requests r
  join public.houses h on h.id=r.house_id
  left join public.profiles p on p.user_id=r.submitted_by
  where r.status in ('needs_correction','verified')
    and r.linked_person_id is null and r.linked_person_pcucode is null
    and r.jhcis_verification_status<>'verified_jhcis'
  order by r.created_at, r.id
  limit 500;
end;
$function$;
revoke all on function public.admin_waiting_member_requests_v2262() from public, anon;
grant execute on function public.admin_waiting_member_requests_v2262() to authenticated;
