# Proposed database part of v294 — NOT INSTALLED

`prb-v294.sql` only adds new objects (private tables, functions, one trigger). It changes no existing table, function, right or row.
`prb-v294-rollback.sql` removes exactly those objects. Export the `private.prb_*` tables first if they hold history to keep.

Order when the owner approves: backup → run in a separate test project → `prb-v294.sql` as a new migration → check with one account of each role →
set `serverReady:true` in `prb-flags-v294.mjs`. To go back: set it to `false` first, then (only if needed) run the rollback.

`prb_admin_digest_v294()` returns totals only, for the service role only. `supabase/proposed/daily-admin-summary.ts` (the changed copy; the file in `supabase/functions` is still the earlier one) adds them to the officers' Telegram
summary; without this SQL the message stays as it is today. The changed function is NOT deployed. Compare it with the live one first, then use `dry_run`.
There is no automatic LINE sending (owner's decision, message quota).

Tested only in PGlite with made-up rows: `tests/prb-v294/sql.test.mjs`.
