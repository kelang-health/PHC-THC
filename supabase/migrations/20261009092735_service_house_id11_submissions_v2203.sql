create or replace function public.service_house_id11_submissions_v2203()
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_REQUIRED'; end if;
 return coalesce((select jsonb_agg(to_jsonb(x)) from (
 select h.id,h.source_pcucode,h.hcode,h.house_no,h.moo,h.house_id_11,h.verification_status,h.superseded_at,
 r.corrected_id11,r.corrected_at,r.original_id11,r.reopened_at
 from private.house_id11_review_v2202 r join public.houses h on h.id=r.house_id
 where r.corrected_at is not null order by r.corrected_at desc
 )x),'[]'::jsonb);
end $$;
revoke all on function public.service_house_id11_submissions_v2203() from public,anon,authenticated;
grant execute on function public.service_house_id11_submissions_v2203() to service_role;
