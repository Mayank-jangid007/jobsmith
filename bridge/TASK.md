# Task 11 — Agent worker deployment readiness
Reasoning-Effort: medium

Read AGENTS.md, docs/PLAN.md and EVIDENCE.md first. Follow AGENTS.md.
Stage: Build/Test/Debug. One large task, one big change. Do not push; bridge pushes.

Context: Free and Basic code are live. Oracle Always Free account setup is
pending the user's card verification, and Razorpay payment is pending KYC.
Build everything needed so the agent worker can be installed on the Oracle
Ubuntu ARM server the moment it exists. No demo behaviour, no fake apply,
no real application submission in tests.

1. Deployment assets for apps/agent queue worker: an install script for
   Ubuntu ARM (Node, Chromium/Playwright dependencies, clone/update repo,
   environment file template with names only), a systemd service unit with
   restart policy and resource limits, and a README section with exact
   install, start, stop, logs and update commands.
2. Health check: worker heartbeat/status output that proves it is polling
   the queue, last claim time and last outcome, without exposing secrets
   or user data. Fail loudly when AGENT_WORKER_SECRET or the queue URL is
   missing.
3. Six-user concurrency guardrails: at most 6 user browser contexts at
   once, per-user tab limit, queue fairness so one user cannot starve
   others, memory/timeout limits per run, and clean shutdown that releases
   claims. Prove limits with tests using fake jobs, not real sites.
4. Controlled-form real test harness: a local test form page (name, email,
   phone, resume upload, one unknown question, confirmation page) and an
   end-to-end test that runs the real Playwright engine against it,
   pauses on the unknown question, resumes after an answer, submits only
   to the local form and records proof. Skip cleanly only when Chromium
   is genuinely unavailable, with the reason printed.
5. Update EVIDENCE.md truthfully: what was built, exact test counts,
   what still needs Oracle (host) and Razorpay KYC (payment). Never claim
   the agent is running in production or that a real application was sent.
6. Typecheck, full tests and web build with exact numbers in RESULT.md.
