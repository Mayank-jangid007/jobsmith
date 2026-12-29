# Task 15 — Fix OAuthAccountNotLinked login bug
Reasoning-Effort: high

Read AGENTS.md, EVIDENCE.md first. Stage: Debug/Test.
Bug: Google and GitHub login both fail with OAuthAccountNotLinked when
same email already exists via another provider.
Fix: allow account linking for verified-email providers
(allowDangerousEmailAccountLinking or proper adapter linking), test
Google+GitHub+email same-email login paths, no security hole for
unverified emails. Typecheck, tests, build, exact numbers.
Update EVIDENCE.md debug stage truthfully.
