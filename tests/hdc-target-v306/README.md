# Target rule v306: age on 1 January, each disease on its own

Everything here uses made-up people. Never run these files against production.

- `people.sql`, `check.sql`: run on a throwaway copy of the schema. `check.sql` takes the expected targets
  (`-v want=1:dh,3:h -v wait=<jobs hidden until a birthday> -v waitrows=<jobs that show a birthday>`) and compares
  the target table, the work items, the form, the saved report, the lists, the results page and the rights.
  Checked with the server clock at 28 Dec 2026, 15 Mar 2027 and 2 Oct 2027, with and without the two flags from the sync program.
- `screens.e2e.cjs`: the pages on a made-up server.

## Installing (needs the owner's permission)

1. Before: read-only, note the current totals (`count(*) filter(where dm_target)`, `ht_target`, `ncd_target`) of
   `health_screening_target_cache_v2030`, and check that the nightly backup of the project is there.
2. `20261229020924_hdc_target_rule_v306.sql`, then `20261229020953_hdc_target_refresh_v306.sql` (about half a minute).
   The first stops by itself if a view or function is no longer the one it was written for.
3. After: totals again, `private.ncd_integrity_runs_v2176` passes, then release the pages.
4. The sync program may send `dm_before_fy` and `ht_before_fy` only after step 2, the first time for everybody.

No person or result is changed. The target table is worked out again from the people and the results at every refresh.

## Undoing

`supabase/proposed/hdc-target-v306-rollback.sql`, then `select private.refresh_report_snapshots_v2031('rollback_v306')`.
The pages work with either rule. Turn off the two fields in the sync program only if the columns are to be dropped too.
