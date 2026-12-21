-- Keep completed/verified field-created homes out of the Admin cancellation and pending queue.
CREATE OR REPLACE FUNCTION public.admin_cancellable_field_houses_v2163()
RETURNS TABLE(
 id uuid,house_no text,house_id_11 text,moo text,community text,
 verification_status text,created_at timestamptz,open_member_requests bigint,
 requester_name text,requester_community text,requester_role text,requester_volunteer_pid bigint
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
BEGIN
 IF auth.uid() IS NULL OR private.current_role() IS DISTINCT FROM 'admin' THEN
   RAISE EXCEPTION 'ADMIN_REQUIRED';
 END IF;
 RETURN QUERY
 SELECT h.id,h.house_no,h.house_id_11,h.moo,h.community,h.verification_status,
   COALESCE(h.field_created_at,h.updated_at),
   (SELECT count(*) FROM public.household_member_requests r
    WHERE r.house_id=h.id AND (r.status<>'rejected' OR r.linked_person_id IS NOT NULL)),
   COALESCE(NULLIF(BTRIM(p.display_name),''),'ไม่ระบุ')::text,
   COALESCE(NULLIF(BTRIM(p.community),''),NULLIF(BTRIM(h.community),''),'ไม่ระบุ')::text,
   COALESCE(NULLIF(BTRIM(p.role),''),'ไม่ระบุ')::text,
   COALESCE(p.volunteer_pid,h.created_by_volunteer_pid)
 FROM public.houses h
 LEFT JOIN public.profiles p ON p.user_id=h.created_by_user_id
 WHERE h.entry_source='field' AND h.superseded_by IS NULL
   AND h.verification_status IN ('pending_jhcis_create','pending_jhcis_update','review_required')
 ORDER BY COALESCE(h.field_created_at,h.updated_at) DESC
 LIMIT 100;
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_cancellable_field_houses_v2163() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_cancellable_field_houses_v2163() TO authenticated,service_role;
