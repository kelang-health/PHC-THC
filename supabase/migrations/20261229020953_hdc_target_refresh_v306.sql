-- After 20261229020924: count the targets and the saved reports once by the new rule, so no page shows a mix.
-- Kept apart from the change itself because it takes about half a minute. Nothing here changes a person or a result.
do $$
declare v jsonb; v_claims text:=current_setting('request.jwt.claims',true); v_role text:=current_setting('request.jwt.claim.role',true);
begin
  set local lock_timeout='15s';
  set local statement_timeout='300s';
  perform set_config('request.jwt.claims','{"role":"service_role"}',true),set_config('request.jwt.claim.role','service_role',true);
  v:=public.refresh_health_screening_plan_v2023(greatest(current_date,date '2026-10-01'));
  if v->>'ok' is distinct from 'true' then raise exception 'PLAN_NOT_REFRESHED %',v; end if;
  v:=private.refresh_report_snapshots_v2031('hdc_target_v306');
  if v->>'ok' is distinct from 'true' then raise exception 'REPORTS_NOT_REFRESHED %',v; end if;
  perform set_config('request.jwt.claims',coalesce(v_claims,''),true),set_config('request.jwt.claim.role',coalesce(v_role,''),true);
end $$;
