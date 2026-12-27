# Database part of v294

Installed on 27 Dec 2026 with the owner's permission, as three additive migrations in `supabase/migrations/`:
`20261227074419_prb_tasks_v294.sql`, `20261227074634_prb_reviews_v294.sql`, `20261227074751_prb_results_v294.sql`.
They add private tables, functions and one trigger. No existing table, function, right or row was changed.

To go back: set `serverReady:false` in `prb-flags-v294.mjs`. Only if the objects must go too: export the `private.prb_*` tables that hold history,
then run `prb-v294-rollback.sql`, which removes exactly those objects.

Still only proposed, NOT deployed: `daily-admin-summary.ts` (the changed copy; the file in `supabase/functions` is the one in use). It adds the totals of
`prb_admin_digest_v294()` (service role only, no names) to the officers' Telegram summary. Compare it with the live one first, then use `dry_run`.
There is no automatic LINE sending (owner's decision, message quota).

Tests with made-up rows: `tests/prb-v294/sql.test.mjs` (PGlite).
