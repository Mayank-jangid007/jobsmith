# Task 4 — Website basic UI with demo mode
Reasoning-Effort: medium

Read AGENTS.md, docs/PLAN.md and EVIDENCE.md first. Follow AGENTS.md exactly.
Stage: Build. One large task; make all changes in this run.

Build apps/web as a Next.js + TypeScript + Tailwind app, Vercel-style
minimalist dark theme (black background, white text, subtle borders,
clean typography, no gradients, no emojis as icons).

Pages:
1. Landing: what Jobsmith does, Free vs Basic vs Advance (Coming Soon),
   real numbers from research (646 boards checked, 437 India non-senior
   developer jobs found), official boards only, no portal passwords,
   agent stops and asks on unknown questions.
2. Demo dashboard (no login needed, one click from landing): a sample
   fresher profile (React, Node, TypeScript) and matched jobs list using
   seeded demo data shaped exactly like packages/core Job/MatchResult.
   Each job card: company, title, location, match %, matched skills,
   missing skills, official apply link, Save/Skip/Applied buttons that
   update local state and a tracker count.
3. Tracker section on the dashboard: applied/saved/skipped counts and
   list, updating from the buttons.

Rules:
- Demo data must be clearly labelled demo; do not invent live claims.
- Reuse packages/core types and match function; do not duplicate logic.
- No secrets, no paid services, no screenshot/vision AI.
- Build must pass: run typecheck, tests and the web build; report exact
  results. Update EVIDENCE.md Stage 3 with date, prompt summary, model,
  reasoning level (medium), result, verification, what went wrong/fix.
- Do not push; the bridge pushes for review.
