# Task 9 — Real jobs on the website, no demo data
Reasoning-Effort: high

Read AGENTS.md, docs/PLAN.md and EVIDENCE.md first. Follow AGENTS.md.
Stage: Build. One large task, one big change. The user rejected the
demo/template feel: the website must show REAL jobs.

1. Worker output as data: extend the worker so a refresh run writes a
   jobs snapshot JSON (company, title, location, remote, source,
   official apply URL, skills extracted, posted date if available)
   that the web app reads. Include the 646-board slug sample approach:
   use a curated slug list file in the repo (start with verified
   India-relevant boards from research, at least the six sources),
   fetch, filter India + junior/non-senior developer, dedupe, count
   every step. No silent filtering.
2. Website real listings: replace demo dashboard data with the real
   snapshot. Job list with company, role, location, source, skills,
   official apply link. Search by text, filter by role type, city
   and remote. Sort newest first. Empty state honest.
3. Skill match, real: user picks/types skills on the page (no login
   yet), match % computed from job skills vs user skills with matched
   and missing lists, using packages/core match logic. Save/Skip/
   Applied tracker stays, stored in browser.
4. Landing page: show real counts from the snapshot (jobs listed,
   boards, sources) instead of only research numbers. Remove or
   clearly retire demo labelling where data is now real; never label
   real data as demo and never label sample data as real.
5. Tests for snapshot shape, filtering, search and match. Typecheck,
   full tests, web build, exact numbers. Update EVIDENCE.md Stage 3
   with what changed and verification. If live fetching is blocked in
   your sandbox, generate the snapshot from fixtures ONLY as a
   fallback and state that plainly in RESULT and EVIDENCE, with the
   exact command that produces the real snapshot.
6. Do not change agent behaviour. Do not push; bridge pushes.
