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

---

# Task 12 — One Free plan, one Paid plan (do after Task 11, separate commit)
Reasoning-Effort: medium

Owner decision 25 Dec 2026: Jobsmith has exactly TWO plans now — Free and
Paid. There is no Basic tier and no Advance tier anywhere. Do this after
Task 11 above, as its own separate large product-named commit.

1. Paid plan is ₹299/month and includes everything paid: matched jobs,
   agent auto-apply with the user's own uploaded resume on official
   company forms after user approval, 10 applies/day cap, pause-and-ask
   on unknown question/CAPTCHA/OTP/login, proof and tracker. Free stays
   ₹0 with matched jobs, tracker and daily digest.
2. Change every surface: landing pricing cards and FAQ, dashboard plan
   panel, jobs page labels ("Select for Basic agent" becomes Paid-agent
   wording), profile/jobs sticky bar, README.md, EVIDENCE.md,
   docs/PLAN.md, docs/decisions.md, privacy and terms pages, and any
   code identifiers/comments/user-facing strings that say Basic or
   Advance. Rename internal plan identifiers to free/paid where safe;
   keep DB compatibility (existing entitlement rows) — migrate or map
   old values, never break stored data.
3. No ₹699 and no Advance tier/price anywhere in the repo (grep to
   prove zero hits outside bridge/RESULT history). Advance features —
   per-JD tailored resume, LinkedIn browser extension, priority apply —
   are NOT built: mention them only as "coming later inside the same
   Paid plan", never as live, never as a separate plan.
4. Keep the honest label: payment activation pending Razorpay KYC,
   agent queueing not live until the Oracle host runs. No fake buy
   button, no fake entitlement.
5. Update EVIDENCE.md truthfully with this decision and exact test
   counts. Typecheck, full tests and web build; exact numbers in
   RESULT.md. One big product-named commit for this task.
