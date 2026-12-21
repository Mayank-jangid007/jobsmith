# Task 5 — Apply agent with pause-on-unknown
Reasoning-Effort: high

Read AGENTS.md, docs/PLAN.md and EVIDENCE.md first. Follow AGENTS.md exactly.
Stage: Build + Test. One large task; make all changes in this run.
The website (Task 4) is reviewed and verified: typecheck pass, 22 tests
pass, production build pass. Do not touch apps/web in this task.

Build the auto-apply engine. It must be safe by design: it never guesses,
never submits a real application in tests, and leaves proof for every run.

1. packages/resume and packages/answers: add package.json + src/index.ts
   with the contracts from docs/PLAN.md.
   - ResumeProvider: given userId + job, returns an uploadable file
     (name, media type, path or bytes) or a blocking error. Basic
     implementation returns the user's uploaded resume reference.
   - AnswerProvider: given profile + saved answers + job + form question
     (with allowed options when present), returns either a supported
     answer with its source, or a request for user input. Unknown means
     request input. Never invent an answer.
2. apps/agent: TypeScript + Playwright engine.
   - One isolated browser context per user run.
   - Opens an official apply URL, reads the form from DOM/page text only
     (no screenshot or vision AI), maps fields to profile/answers,
     fills known fields, uploads the resume from ResumeProvider.
   - Stops and records a pending state, without submitting, when it hits:
     an unknown screening question, CAPTCHA, OTP, or a login wall.
     The pending record names exactly what it needs from the user.
   - Duplicate guard: an application already in submitted/submitting
     state for the same user + job is never filled or submitted again.
   - Proof: every run ends in one recorded state — submitted (only with
     confirmation text from the page), unconfirmed (submit attempted but
     no confirmation seen; block resubmission), paused (needs user), or
     failed (with reason). Never claim submitted without confirmation.
   - PlanGate from packages/core decides whether auto-apply may run at
     all; Free or unknown entitlement must not start the browser.
3. Tests (offline, controlled forms only):
   - Serve local fixture HTML forms in the test (no live boards, no real
     submissions): a standard form that fills and confirms, a form with
     an unknown question that must pause before submit, a form with a
     CAPTCHA/login marker that must pause, and a duplicate-run case.
   - Unit tests for AnswerProvider unknown handling and the duplicate
     guard. Keep total runtime reasonable; note Playwright browser
     install needs in docs/decisions.md if a download is required.
4. Rules:
   - No secrets, no paid services, no portal passwords, no scraping
     Naukri/LinkedIn/Internshala. Official company boards only.
   - Reuse packages/core types and planGate; do not duplicate logic.
   - Add Playwright as a dependency of apps/agent only, and record why
     in docs/decisions.md (heavy dependency rule).
   - Run typecheck and the full test suite; report exact results,
     including anything that could not run in this environment and why.
   - Update EVIDENCE.md Stage 3 (Build) and Stage 4 (Test) with date,
     prompt summary, model, reasoning level (high), result,
     verification, and what went wrong / how it was fixed.
   - Do not push; the bridge pushes for review.
