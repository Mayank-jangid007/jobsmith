# Task 6 — Debug, refactor, CI and evidence completion
Reasoning-Effort: high

Read AGENTS.md, docs/PLAN.md and EVIDENCE.md first. Follow AGENTS.md exactly.
Stages: Debug + Refactor + Automate. One large task, all changes in this run.

1. Debug: fix the Workable connector redirect failure seen in the live run
   (workable/fioneer: fetch failed, unexpected redirect). Add a regression
   test with a fixture. Report root cause in EVIDENCE.md Stage 5.
2. Refactor: remove duplicated connector error handling into one shared
   helper in packages/sources, keep behaviour identical, tests must pass
   unchanged in count or grow. Record in EVIDENCE.md Stage 6.
3. Automate: add GitHub Actions CI (.github/workflows/ci.yml) running
   install, typecheck, test and web build on push. Add a worker refresh
   script entry (npm run worker) documented in README. Record Stage 8.
4. Evidence: complete EVIDENCE.md entries for Stages 5, 6 and 8 with date,
   prompt summary, model, reasoning level (high), result, verification
   with exact numbers, what went wrong and the fix. Leave Stage 7
   (Deploy) for the live URL entry.
5. Run typecheck, full tests and web build. Report exact results.
   Browser tests that cannot run must be named, not hidden.

Rules: free tiers only, no secrets, no portal scraping/passwords, no
silent filtering, demo data stays labelled. Do not push; bridge pushes.
