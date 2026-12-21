
-- 1) Cache stable auth/scope lookups once per statement instead of once per row.
ALTER POLICY appointment_responses_select_v190
ON public.appointment_responses
USING (
  app_user_id = (SELECT auth.uid())
  OR (SELECT private."current_role"()) = 'admin'::text
);

ALTER POLICY appointments_select_v190
ON public.appointments
USING (
  app_user_id = (SELECT auth.uid())
  OR (SELECT private."current_role"()) = 'admin'::text
);

ALTER POLICY health_screening_target_groups_select_v2026
ON public.health_screening_target_groups_v2026
USING ((SELECT auth.uid()) IS NOT NULL);

ALTER POLICY houses_select
ON public.houses
USING (
  superseded_by IS NULL
  AND (
    (SELECT private."current_role"()) = 'admin'::text
    OR (
      verification_status = 'verified_jhcis'::text
      AND (
        (
          (SELECT private."current_role"()) = 'staff'::text
          AND COALESCE(btrim((SELECT private.current_moo())), ''::text) <> ''::text
          AND btrim(moo) = btrim((SELECT private.current_moo()))
        )
        OR (
          (SELECT private."current_role"()) = 'user'::text
          AND volunteer_pid = (SELECT private.current_volunteer_pid())
        )
      )
    )
    OR (
      verification_status <> 'verified_jhcis'::text
      AND (SELECT private."current_role"()) = ANY (ARRAY['user'::text,'staff'::text])
      AND (
        created_by_user_id = (SELECT auth.uid())
        OR created_by_volunteer_pid = (SELECT private.current_volunteer_pid())
      )
    )
  )
);

ALTER POLICY notifications_select_v190
ON public.notifications
USING (
  recipient_user_id = (SELECT auth.uid())
  OR (
    admin_only = true
    AND (SELECT private."current_role"()) = 'admin'::text
  )
);

ALTER POLICY notifications_read_v190
ON public.notifications
USING (
  recipient_user_id = (SELECT auth.uid())
  OR (
    admin_only = true
    AND (SELECT private."current_role"()) = 'admin'::text
  )
)
WITH CHECK (
  recipient_user_id = (SELECT auth.uid())
  OR (
    admin_only = true
    AND (SELECT private."current_role"()) = 'admin'::text
  )
);

ALTER POLICY profiles_select
ON public.profiles
USING (
  user_id = (SELECT auth.uid())
  OR (SELECT private."current_role"()) = 'admin'::text
);

-- 2) Cover hot lookups and FK maintenance without broadly indexing cold tables.
CREATE INDEX IF NOT EXISTS report_snapshot_runs_status_started_opt_v2174
ON public.report_snapshot_runs_v2031 (status, started_at DESC)
INCLUDE (finished_at);

CREATE INDEX IF NOT EXISTS household_member_requests_submitted_by_opt_v2174
ON public.household_member_requests (submitted_by)
WHERE submitted_by IS NOT NULL;

CREATE INDEX IF NOT EXISTS household_member_requests_reviewed_by_opt_v2174
ON public.household_member_requests (reviewed_by)
WHERE reviewed_by IS NOT NULL;

CREATE INDEX IF NOT EXISTS household_member_requests_linked_person_opt_v2174
ON public.household_member_requests (linked_person_pcucode, linked_person_id)
WHERE linked_person_pcucode IS NOT NULL AND linked_person_id IS NOT NULL;

-- 3) Snapshot refresh is serialized by advisory lock; give only that function
-- more work memory to reduce temporary-file spill on the Nano instance.
ALTER FUNCTION private.refresh_report_snapshots_v2031(text)
SET work_mem TO '16MB';
