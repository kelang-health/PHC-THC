# PHC-THC v2.0.230 candidate — งานภาคสนามที่ยังไม่เสร็จ
- Baseline: b1655bbb (Cloud 2.0.229); no Production changes.
- Read-only admin report using the current operational work view. Includes due and partial, not completed work or abnormal-result follow-up.
- Filters: community, task, status, resident name / house number. One row per person within a community; counts people and tasks separately. Display name, house number/mu, community, responsible volunteer and pending tasks; no explicit identifiers, contacts, export or persisted row cache.
- Verified only with synthetic fixtures. Real data reconciliation and runtime timing remain unverified.
- Release: confirm latest migration history and view signatures, review access grants and validate on staging if available. Apply only the new report function before deploying UI. Smoke: logged-out/staff/user cannot use the feature, Admin can filter one community without recording or extracting any real names; check timing and compare pending totals at a common cutoff. Existing dashboard totals are snapshots and may lag this live list.
- Rollback: revert the UI commit and redeploy first; then revoke authenticated execute on the new function if disabling it immediately, or remove it via an approved compensating migration. Never delete existing data or alter prior migration files.
