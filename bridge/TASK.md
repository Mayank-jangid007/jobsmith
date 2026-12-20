# Task 2 — Worker core: contracts, three ATS connectors, filter, dedupe, tests
Reasoning-Effort: high

Read AGENTS.md, docs/PLAN.md and EVIDENCE.md first. Follow AGENTS.md exactly.
Stage: Build + Test. This is one large task; make all changes in this run.

Build the worker core in TypeScript:

1. packages/core: shared types (Job, CompanySlug, Profile, MatchResult),
   SourceConnector interface, PlanGate, and a match function that returns
   matched skills, missing skills and a score. No silent filtering: filter
   functions return counts before and after.
2. packages/sources: Greenhouse, Lever and Ashby connectors using their
   public board JSON APIs (no key). Each takes a company slug, returns
   normalized Jobs with official apply URLs, and an explicit error on
   failure. No scraping, no portal passwords.
3. apps/worker: a fetch pipeline that runs connectors over a slug list,
   filters India + junior/non-senior developer roles (title and location),
   dedupes by company+title+location, and prints counts at every step:
   fetched, after filter, after dedupe. Include a small built-in slug
   sample so it runs without config.
4. Tests with fixtures (no network in tests): connector normalization for
   each of the three sources, filter counts, dedupe, match reasons.
   Use node:test. Wire root package.json scripts: typecheck and test must
   actually run. Add TypeScript config as needed.
5. Update EVIDENCE.md Stage 3 (Build) and Stage 4 (Test) entries: date,
   prompt summary, model, reasoning level (high), result, verification
   (exact test/typecheck output summary), what went wrong and the fix.

Rules:
- Free tiers only, no new paid service, no secrets in repo.
- Unknown screening answers are out of scope here; do not guess anything.
- Do not touch apps/web or apps/agent beyond their README.
- Run typecheck and tests before finishing; report exact results.
- Do not push; the bridge pushes for review.
