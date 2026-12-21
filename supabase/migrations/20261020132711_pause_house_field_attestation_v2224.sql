-- Temporarily pause only the new M01/M02 mobile house-field attestation writer.
-- Keep all existing evidence, house data, coordinate editing, and unrelated workflows unchanged.
-- Re-enable only upon an explicit instruction from the system owner.
revoke execute on function public.record_house_field_evidence_v2222(uuid,text,boolean) from authenticated;
