INSERT INTO public.app_settings(key,value)
VALUES ('noncanonical_house_hcodes_20261014',
  jsonb_build_object(
    'source_pcucode','06116',
    'excluded_hcodes',jsonb_build_array('241226650','2390'),
    'reason','User confirmed houses removed from Main; exclude from current verified house counts on Cloud',
    'person_policy','preserve_persons_and_screenings_pending_main_house_relocation',
    'confirmed_date','2026-10-14'
  )
)
ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value, updated_at=now();

CREATE OR REPLACE FUNCTION private.guard_noncanonical_houses_v2215()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE excluded boolean;
BEGIN
 SELECT EXISTS (
   SELECT 1 FROM public.app_settings a
   WHERE a.key='noncanonical_house_hcodes_20261014'
     AND a.value->>'source_pcucode'=NEW.source_pcucode
     AND a.value->'excluded_hcodes' ? NEW.hcode
 ) INTO excluded;
 IF excluded THEN
   NEW.verification_status := 'removed_from_jhcis';
   NEW.jhcis_verified_at := NULL;
   NEW.jhcis_verified_hcode := NULL;
   NEW.record_status := 'ไม่ใช่ทะเบียนบ้านปัจจุบัน (ผู้ดูแลยืนยัน 14 ต.ค. 2569)';
   NEW.verification_note := 'ยกเว้นจากการนับทะเบียนบ้านปัจจุบันตามคำยืนยันของผู้ดูแล; เก็บประวัติและประชากรเพื่อทบทวนแยก';
 END IF;
 RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS zz_guard_noncanonical_houses_v2215 ON public.houses;
CREATE TRIGGER zz_guard_noncanonical_houses_v2215
BEFORE INSERT OR UPDATE ON public.houses
FOR EACH ROW EXECUTE FUNCTION private.guard_noncanonical_houses_v2215();

REVOKE ALL ON FUNCTION private.guard_noncanonical_houses_v2215() FROM PUBLIC, anon, authenticated;
