# Task 3 — Remaining ATS connectors and live worker run
Reasoning-Effort: medium

Read AGENTS.md, docs/PLAN.md and EVIDENCE.md first. Follow AGENTS.md exactly.
Stage: Build + Test. One large task; make all changes in this run.

1. Add Workable, SmartRecruiters and Recruitee connectors in
   packages/sources, same SourceConnector contract and error handling as
   Greenhouse/Lever/Ashby. Public board JSON only, no key, no scraping.
2. Add fixture tests for the three new connectors (no network in tests),
   including one error case each.
3. Extend the worker slug sample to cover all six sources with real
   India-relevant company slugs, and make the worker CLI print per-source
   counts plus total fetched / after filter / after dedupe.
4. Run typecheck and the full test suite. Then run the worker live once
   if network allows; record the exact counts. If network is blocked,
   say so plainly in EVIDENCE.md, do not invent numbers.
5. Update EVIDENCE.md Stage 3 and Stage 4 with this task: date, prompt
   summary, model, reasoning level (medium), result, verification with
   exact numbers, what went wrong and the fix.

Rules: free tiers only, no secrets, no portal scraping or passwords,
no silent filtering (counts before/after), do not touch apps/web or
apps/agent. Do not push; the bridge pushes for review.
