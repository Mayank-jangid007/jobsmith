# Task 8 — Fix hosted CI, one big change
Reasoning-Effort: high

Read AGENTS.md and EVIDENCE.md first. Follow AGENTS.md exactly.
Stage: Debug + Automate. One large task, all changes together.

Hosted GitHub Actions CI is red: first 3 runs failed in 16-20 seconds
(commits f06edfa, 89b6caf, e2421f1). Local typecheck/tests/build pass,
so the failure is CI-environment specific. Likely suspects to check
first: lockfile missing or out of sync with package.json workspaces,
npm ci vs npm install, Node version, Playwright/Chromium install step,
SQLite test path, workspace script names.

1. Reproduce the CI steps exactly from .github/workflows/ci.yml in a
   clean checkout locally, find the real root cause, fix it.
2. Make CI robust: pinned Node, cache, correct install command,
   Chromium install only if needed, tests that need a browser must
   either run or be clearly skipped with reason — never fake-pass.
3. Update EVIDENCE.md Stage 5/8 with root cause, fix and verification.
   Do not claim hosted CI passes until a green run exists; state that
   the push will trigger the proving run.
4. Run typecheck, full tests and web build locally, exact numbers.
   Do not change app behaviour. Do not push; bridge pushes.
