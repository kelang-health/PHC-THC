# Depression follow-up closes when the repeat assessment is normal (v307)

`check.sql` uses made-up people only: load `tests/hdc-target-v306/people.sql` into a throwaway copy of the schema, install
`supabase/migrations/20261230042531_close_depression_followup_on_repeat_v307.sql`, then run it. It covers volunteer, staff
and admin, watch and urgent, the history and audit rows, opening again, the other domains and somebody without rights.

Database only; the pages need no change. Follow-ups that are open on the day of installing stay open until somebody
assesses again. Undo: `supabase/proposed/depression-close-v307-rollback.sql`.
