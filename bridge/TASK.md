# Task 10 — Headcount source and database-ready worker
Reasoning-Effort: high

Read AGENTS.md, docs/PLAN.md and EVIDENCE.md first. Follow AGENTS.md.
Stage: Build. One large task, one big change.

Context: Headcount Labs free account is ready (100,000 records/month,
no card, paid usage OFF). The API key exists but is NOT in the repo
and must never be committed. Neon Postgres signup is pending the
user's password, so build the interface now, wire the real connection
later.

1. Headcount connector in packages/sources: reads HEADCOUNT_API_KEY
   from environment only. Fetches India junior/fresher developer jobs,
   new-only where the API allows, counts records used, hard-stops
   before exceeding a configurable monthly cap (default well under
   100,000), never enables paid usage. Apply links classified:
   direct ATS vs company site vs login wall. Extract ATS slugs from
   apply links to grow the board list. Fixture tests; live test only
   if the key is present in env, otherwise state that plainly.
2. Worker merge: ATS snapshot + Headcount jobs merged, deduped by
   company+title+city, every step counted, snapshot JSON written for
   the web app as before.
3. Database-ready layer: packages/core storage interface with an
   in-memory/file implementation now and a Neon/Postgres
   implementation behind DATABASE_URL env (no connection string in
   repo). Tables: jobs, users, profiles, applications, tracker.
   Migration SQL file included, not run against any real database.
4. Tests for connector parsing, cap stop, dedupe merge and storage
   interface. Typecheck, full tests, web build, exact numbers.
   Update EVIDENCE.md. Do not push; bridge pushes.
