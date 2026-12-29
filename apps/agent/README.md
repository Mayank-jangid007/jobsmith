# Jobsmith apply agent

The TypeScript Playwright engine applies on authorized official forms in
one isolated browser context per user. Use the resume and answer providers.
Pause for unknown questions, CAPTCHA, OTP or login, and record the tracker
entry and confirmation state for each application.

Call `apply` from trusted server code with the authorized profile, saved
answers, approved job and canonical job ID. Supply a server entitlement
lookup, providers and an `ApplicationTracker` backed by a shared private
`node:sqlite` database. Use `tracker.history({ userId, jobId })` for proof.
Resolve pending input on the user's side and run again with fresh data.
Review submitting or unconfirmed entries manually. A retry cannot clear them.

Supported boards: Lever, Greenhouse, Ashby, Workable, SmartRecruiters and
Recruitee official forms, including SPA forms without a `<form>` element,
combobox dropdowns, radio/checkbox question groups and resume upload.
Writes stay inside the same board family; redirects outside it are
blocked. The full operating rules — pause conditions, answer matching,
Gemini fallback limits, submit/proof and tracker behaviour — are in
[RULES.md](RULES.md). Code and RULES.md change together.
Each context closes after the run, so login sessions do not persist.
For the offline browser tests, install Chromium as described in
`docs/decisions.md`. The test transport serves local HTML and disables
network access in the browser context.

## Railway worker

The queue worker runs on Railway, where `systemd-run` is not available.
It detects that and spawns each apply run directly instead, so a missing
systemd binary never interrupts a queued application. Railway deploys
the worker from the `main` branch of this repository; after granting the
Railway GitHub app access to this repo, a push to `main` redeploys it.
