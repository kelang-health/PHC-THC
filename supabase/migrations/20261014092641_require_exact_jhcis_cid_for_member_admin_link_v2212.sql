-- Ensure Admin cannot link a person by matching only name, date of birth or house.
-- The request CID HMAC must exactly match the JHCIS-attested person CID HMAC.
-- Local service-role reconciliation already compares raw CID with JHCIS Main
-- in process memory; it remains the required path until an attested HMAC exists.
CREATE OR REPLACE FUNCTION public.review_household_member_request_v190(
  p_request_id uuid,
  p_decision text,
  p_note text DEFAULT ''::text,
  p_link_pcucode text DEFAULT NULL::text,
  p_link_pid bigint DEFAULT NULL::bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v public.household_member_requests%rowtype;
  h public.houses%rowtype;
  p public.health_persons%rowtype;
  d text := lower(btrim(coalesce(p_decision,'')));
  v_status text;
BEGIN
  IF auth.uid() IS NULL OR private.current_role() IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'ADMIN_REQUIRED';
  END IF;
  IF d NOT IN ('verify','needs_correction','reject') THEN
    RAISE EXCEPTION 'INVALID_DECISION';
  END IF;
  SELECT * INTO v FROM public.household_member_requests
    WHERE id=p_request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'REQUEST_NOT_FOUND'; END IF;
  IF v.status NOT IN ('pending','needs_correction') THEN
    RAISE EXCEPTION 'REQUEST_ALREADY_REVIEWED';
  END IF;
  SELECT * INTO h FROM public.houses WHERE id=v.house_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'HOUSE_NOT_FOUND'; END IF;

  IF d='verify' THEN
    IF p_link_pcucode IS NOT NULL OR p_link_pid IS NOT NULL THEN
      IF p_link_pcucode IS NULL OR p_link_pid IS NULL THEN
        RAISE EXCEPTION 'LINK_PERSON_PAIR_REQUIRED';
      END IF;
      SELECT * INTO p FROM public.health_persons
        WHERE source_pcucode=p_link_pcucode
          AND source_pid=p_link_pid AND active=true;
      IF NOT FOUND THEN RAISE EXCEPTION 'LINK_PERSON_NOT_FOUND'; END IF;
      -- Do not treat same name or same birth alone as identity evidence.
      IF p.citizen_id_hash IS NULL
         OR v.citizen_id_hash IS NULL
         OR p.citizen_id_hash IS DISTINCT FROM v.citizen_id_hash THEN
        RAISE EXCEPTION 'CITIZEN_ID_NOT_VERIFIED_WITH_JHCIS';
      END IF;
      IF coalesce(p.jhcis_typelive,0) NOT IN (1,3)
         OR coalesce(p.service_population_eligible,false)=false THEN
        RAISE EXCEPTION 'PERSON_TYPE_NOT_SERVICE_ELIGIBLE';
      END IF;
      IF p.house_pcucode IS DISTINCT FROM h.source_pcucode
         OR p.hcode IS DISTINCT FROM h.hcode THEN
        RAISE EXCEPTION 'LINK_PERSON_HOUSE_MISMATCH_REQUIRES_JHCIS_SYNC';
      END IF;
      IF p.birth_date IS NULL OR v.birth_date IS NULL
         OR p.birth_date IS DISTINCT FROM v.birth_date THEN
        RAISE EXCEPTION 'PERSON_BIRTH_DATE_MISMATCH';
      END IF;
    END IF;
    v_status := 'verified';
  ELSIF d='needs_correction' THEN
    v_status := 'needs_correction';
  ELSE
    v_status := 'rejected';
  END IF;

  UPDATE public.household_member_requests
     SET status=v_status,
         review_note=left(btrim(coalesce(p_note,'')),500),
         reviewed_by=auth.uid(),
         reviewed_at=now(),
         linked_person_pcucode=CASE WHEN d='verify' THEN p_link_pcucode ELSE NULL END,
         linked_person_id=CASE WHEN d='verify' THEN p_link_pid ELSE NULL END,
         updated_at=now()
   WHERE id=v.id;

  INSERT INTO public.health_audit_log(operator_id,action,entity,entity_id,
     source_pcucode,source_pid,hcode,severity,details)
  VALUES(auth.uid(),'REVIEW','household_member_request',v.id::text,
     h.source_pcucode,p_link_pid,h.hcode,v_status,
     jsonb_build_object('decision',d,'linked',p_link_pid IS NOT NULL));

  RETURN jsonb_build_object('ok',true,'status',v_status,
    'linked',p_link_pid IS NOT NULL,
    'population_effective',d='verify' AND p_link_pid IS NOT NULL,
    'message',CASE WHEN d='verify' AND p_link_pid IS NULL
      THEN 'ตรวจสอบคำขอแล้ว รอเชื่อมบุคคลจาก JHCIS Sync จึงจะนับเป็นสมาชิกจริง'
      ELSE '' END);
END;
$function$;

REVOKE ALL ON FUNCTION public.review_household_member_request_v190(uuid,text,text,text,bigint) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.review_household_member_request_v190(uuid,text,text,text,bigint) TO authenticated,service_role;
