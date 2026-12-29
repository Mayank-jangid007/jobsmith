# Task 14 — Paid agent testable end to end, demo payment only
Reasoning-Effort: high

Read AGENTS.md, docs/PLAN.md, EVIDENCE.md first. Follow AGENTS.md.
Stage: Build/Test/Debug. One large task, one big change. Bridge pushes.
Rubric: lifecycle depth 30, Codex capability 25, reasoning discipline 20,
working result 15, originality 10. Write EVIDENCE for this stage.

Context: Agent worker now runs on Railway and polls the queue (verified
29 Dec 2026, heartbeat, no 401). Paid queueing is blocked only because
Razorpay KYC is pending. Owner decision: make every step work now so we
and judges can test apply end to end; ONLY the payment step is demo.

1. Demo payment clearly labelled: a "Demo payment (test mode)" checkout
   that activates Paid entitlement without real money, labelled demo/test
   everywhere it appears (pricing, checkout, dashboard, FAQ, README,
   EVIDENCE). Never claim real payment. Keep Razorpay code intact for
   KYC switch-over; demo path removable by env flag.
2. Full flow testable: login, resume upload/save, matched jobs, select
   jobs, approve, queue, agent claims, applies on official form, pauses
   on unknown question, answer requeues, proof in tracker. Fix any broken
   step. 10/day cap and duplicate protection stay.
3. No real application submission in automated tests; controlled local
   form test must pass with real Playwright engine.
4. Typecheck, full tests, web build with exact numbers in RESULT.md.
   Update EVIDENCE.md truthfully.
