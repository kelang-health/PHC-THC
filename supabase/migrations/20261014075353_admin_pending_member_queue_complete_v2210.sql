-- Restore the complete pending-member queue shown in OSM-PHC Admin Work Center.
-- v2070 intentionally limits its general cancellation list to 100 records.
-- The Admin KPI and verification queue must NOT source from that limited list.
CREATE OR REPLACE FUNCTION public.admin_pending_member_requests_v2109()
RETURNS TABLE(
  id uuid,
  house_no text,
  community text,
  full_name text,
  birth_date date,
  masked_citizen_id text,
  status text,
  created_at timestamp with time zone,
  requester_name text,
  requester_community text,
  requester_user_id uuid,
  requester_line_connected boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF auth.uid() IS NULL OR private.current_role() IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'ADMIN_REQUIRED';
  END IF;

  RETURN QUERY
    SELECT
      r.id, h.house_no, h.community, r.full_name, r.birth_date,
      ('•••••••••' || r.citizen_id_last4)::text,
      r.status, r.created_at,
      COALESCE(NULLIF(BTRIM(p.display_name), ''), 'ไม่ระบุ')::text,
      COALESCE(NULLIF(BTRIM(p.community), ''), 'ไม่ระบุ')::text,
      CASE
        WHEN COALESCE(p.active, false) AND EXISTS (
          SELECT 1 FROM public.user_line_links l
          WHERE l.app_user_id = r.submitted_by AND l.active = true
        )
        THEN r.submitted_by
        ELSE NULL::uuid
      END,
      (
        COALESCE(p.active, false) AND EXISTS (
          SELECT 1 FROM public.user_line_links l
          WHERE l.app_user_id = r.submitted_by AND l.active = true
        )
      )
    FROM public.household_member_requests r
    INNER JOIN public.houses h ON h.id = r.house_id
    LEFT JOIN public.profiles p ON p.user_id = r.submitted_by
    WHERE r.status = 'pending'
      AND r.linked_person_id IS NULL
      AND r.linked_person_pcucode IS NULL
      AND r.jhcis_verification_status <> 'verified_jhcis'
    ORDER BY r.created_at DESC, r.id DESC;
END;
$function$;

-- Keep verification details visible to authenticated administrators only.
REVOKE ALL ON FUNCTION public.admin_pending_member_requests_v2109() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_pending_member_requests_v2109() TO authenticated, service_role;
