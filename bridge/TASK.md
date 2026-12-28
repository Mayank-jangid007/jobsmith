# Task 13 — New job badge (do after Task 12, separate commit)
Reasoning-Effort: medium

Owner request 25 Dec 2026: users must see which jobs arrived today.
Do this after Task 12 above, as its own separate large product-named
commit.

1. A job first seen today (Asia/Kolkata calendar date) shows a clear
   "New" tag on the jobs page list, the matched-for-you list and the
   job detail view. The tag removes itself automatically once the job
   is more than 1 day old — computed from dates at render time, no
   manual cleanup, no cron needed for the tag.
2. Jobs page header shows how many jobs are new today, e.g.
   "12 new today", computed from the same first-seen dates and
   matching the tags actually shown (respecting the active
   India/Remote/Foreign filter if counts are shown per filter).
3. Use the stored first-seen/created date already in the database
   (job table created/first-seen column). If no such column exists,
   add it with a migration: existing rows keep their real stored
   date or a clearly documented backfill, refresh upserts must never
   overwrite first-seen on re-fetch, and only genuinely new rows get
   today's date. Snapshot fallback data must not fake "New" tags.
4. Timezone correctness: "today" means Asia/Kolkata date, not UTC
   or server date. Cover the boundary with tests (job seen 23:59 IST
   yesterday is not new; job seen 00:01 IST today is new; tag gone
   after 1 day).
5. Update EVIDENCE.md truthfully with exact test counts. Typecheck,
   full tests and web build; exact numbers in RESULT.md. One big
   product-named commit for this task.
