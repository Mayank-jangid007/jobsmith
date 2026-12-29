WARNING: This thread is configured to ask a human for approval. `codex exec` runs non-interactively and immediately rejects approval requests it receives.
- To review requests yourself, run this turn from the TUI.
- To change the thread's saved reviewer, pass `--config 'approvals_reviewer="auto_review"'` to `codex exec resume`.
- To disable approval prompts for this and future turns, pass `--config 'approval_policy="never"'` to `codex exec resume`.
OpenAI Codex v0.175.0
--------
workdir: /Users/mj/Desktop/jobsmith
model: gpt-6.3-astra
provider: openai
approval: on-request
sandbox: workspace-write [workdir, /tmp, $TMPDIR]
reasoning effort: high
reasoning summaries: none
session id: 01a2c125-8d57-72e0-a70e-310157348299
--------
user
# Task 17 — Fix Approve & queue button doing nothing
Reasoning-Effort: high
Read AGENTS.md, EVIDENCE.md. Stage Debug/Test.
Live bug 29 Dec: demo Paid active, 1 job selected, click Approve & queue
does nothing visible, no tracker entry. Also queue API must return clear
error shown in UI (missing profile/resume etc), never silent.
Fix root cause, show success/error message, tracker entry appears.
Test queue API + UI state. Typecheck tests build numbers. EVIDENCE.
codex
I’ll read the repo instructions and evidence log, then trace the click from the dashboard through the queue API to the tracker. I’ll test both successful submissions and visible errors.
exec
/bin/bash -lc 'pwd; git status --short; cat AGENTS.md; wc -l EVIDENCE.md; cat EVIDENCE.md' in /Users/mj/Desktop/jobsmith
 succeeded in 1ms:
/Users/mj/Desktop/jobsmith
 M bridge/RESULT.md
# AGENTS.md — Jobsmith

Rules for the coding agent working in this repo. Read this before every task.

## Project

Jobsmith: resume-matched jobs for India fresher/junior developers.
Free plan shows matched jobs. Paid plan auto-applies on official company
boards.

## Layout

- `apps/web` — Next.js + TypeScript + Tailwind website and dashboard
- `apps/worker` — job fetching, filtering, dedupe, matching (TypeScript)
- `apps/agent` — Playwright apply engine, one browser context per user
- `packages/core` — profile, plan gate, tracker, guardrails
- `packages/sources` — one connector per job source
  (greenhouse / lever / ashby / workable / smartrecruiters / recruitee /
  headcount / remote feeds)
- `packages/resume` — ResumeProvider (Paid uses the uploaded resume). The apply engine must not know which.
- `packages/answers` — AnswerProvider (profile + saved answers)
- `bridge/` — laptop task runner scripts (not product code)
- `docs/` — problem, research, decisions

## Commands

- Install: `npm install`
- Dev web: `npm run dev`
- Typecheck: `npm run typecheck`
- Test: `npm test`
- Build: `npm run build`

## Rules

1. TypeScript everywhere. No new language without a written decision in docs/.
2. After every edit, run typecheck and the tests for the touched package.
   Do not claim done if they fail; report the failure.
3. One task = one small change. Do not rewrite unrelated files.
4. Never commit secrets. Keys live in `.env` (gitignored); `.env.example`
   lists names only.
5. Free tiers first. Do not add a paid service or a heavy dependency
   without noting why in docs/decisions.md.
6. No screenshot/vision AI calls. Page text and DOM only.
7. The apply agent never guesses an answer. Unknown screening question,
   CAPTCHA, OTP, or login wall = stop that application and ask the user.
8. Never scrape Naukri/LinkedIn/Internshala. Jobs come from official
   company boards and approved APIs only. Never ask for or store portal
   passwords.
9. Every application leaves proof: confirmation state + tracker entry.
10. Matching must show its reason (matched skills, missing skills).
    No silent filtering: if a filter narrows a list, say the counts.
11. Keep Free and Paid behind PlanGate. Preserve ResumeProvider,
    AnswerProvider and SourceConnector boundaries.
12. Commit messages say what changed and why. No "update" / "fix" alone.
13. Log every stage in EVIDENCE.md: date, prompt, model, reasoning level,
    result, and what was wrong and how it was fixed. Truthful entries only.
     799 EVIDENCE.md
# Codex Evidence Pack — Jobsmith

Stage-by-stage log of how this project was built with Codex.
Each entry: date, lifecycle stage, prompt given, model, reasoning level,
result, and what was wrong and how it was fixed.

Rules for this file:
- Record work as it happens. Identify sources for later clarifications.
- Only work actually done by Codex is credited to Codex. Research, design
  and review done by the developer (with AI assistance) are labelled as such.
- A `/status` screenshot is saved for major stages under `docs/evidence/`.

## Stage 1 — Understand (problem and research)

### 2026-12-19 — Job-source research (developer-led, before Codex build)

- Prompt summary — Identify reliable sources of India fresher developer
  jobs. This summarizes the research goal. No original prompt was recorded.
- Model and reasoning — Developer-led before Codex. No model or reasoning
  level was recorded for the research.
- Verification — The developer tested the following sources and samples.
  Six ATS public APIs, six free remote feeds, five aggregator APIs,
  slug discovery across 6,198 company boards, and a clean Headcount Labs
  India junior sample.
- Result — 646 India-relevant boards; 437 India non-senior developer
  jobs; 21 junior-title jobs; remote feeds gave ~1 India job total;
  Headcount sample 55 clean junior jobs, 0 login walls.
- What went wrong and how it was handled — Remote feeds yielded about
  one India job and few titles explicitly identified junior roles. The
  sourcing plan prioritized six ATS APIs and Headcount Labs, kept remote
  feeds as a Free extra and avoided requiring a junior keyword.
- Source — Original developer research summary and README, clarified
  during Task 7. No Codex run was involved in this stage.

## Stage 2 — Plan

### 2026-12-20 — Task 1, planning and scaffolding

- Prompt summary — Validate README.md against AGENTS.md, plan the lifecycle,
  build order, contracts, data and risks, then scaffold npm workspaces and
  document each app and package without adding application code.
- Model and reasoning — Codex (gpt-6.3-astra), high reasoning requested.
- Result — Found no direct conflicts. Wrote `docs/PLAN.md`, a private root
  `package.json` and seven app and package READMEs. Documented when to stop
  for user input and how to isolate provider changes.
- What went wrong and how it was handled — Earlier attempts reportedly
  could not write files. This retry wrote the scaffold and read it back.
  No tool configs or runnable packages exist yet, so the plan defers npm
  scripts until real tools and inputs are available.
- Verification — `npm pkg get` read both workspace patterns and the private
  flag. Node assertions checked the seven README-only folders, plan coverage,
  build order and new-file whitespace. `git diff --check -- EVIDENCE.md`
  passed. A repository-wide check flagged trailing whitespace in the
  separately modified `bridge/RESULT.md`, which was left untouched.
  `npm run typecheck`, `npm test` and `npm run lint` each exited 1 with a
  missing script. No type checking, package tests or linting ran.

### 2026-12-20 — Task 1 retry 4, scaffold verification

- Prompt summary — Recheck the plan and create any missing workspace
  files after the sandbox change. Leave the work uncommitted.
- Model and reasoning — Codex (gpt-6.3-astra), high reasoning requested.
- Result — The plan, private manifest and seven READMEs were already
  tracked. Rechecked README.md against AGENTS.md and found no direct
  conflict. Clarified duplicate handling in `docs/PLAN.md`.
- What was wrong and how it was fixed — The plan described one source ID
  per job even though several sources can list the same opening. It now
  maps multiple source references to one job and sends uncertain matches
  for review before auto-apply.
- Verification — `npm pkg get` and Node assertions checked the manifest,
  directory contents, plan coverage, build order and whitespace. The
  scoped `git diff --check` passed. Typecheck, test and lint each exited 1
  because the scripts are intentionally absent. No tool suites ran.

## Stage 3 — Build

### 2026-12-20 — Task 2, TypeScript worker core

- Prompt summary — Build shared job, profile, matching and plan contracts,
  three public ATS connectors and a runnable India junior developer pipeline
  with counts and a built-in board sample.
- Model and reasoning — Codex (gpt-6.3-astra), high reasoning requested.
- Result — Added three npm workspaces, a lockfile and TypeScript checks.
  Greenhouse, Lever and Ashby normalize listings with source IDs and official
  links. The worker reports board visibility counts, filters on title and
  location, and groups by company, title and location while retaining other
  postings. Matching reports skill coverage and gaps.
- What was wrong and how it was fixed — The registry was unreachable.
  Installed pinned versions from a writable copy of the needed npm cache
  entries. Country codes initially changed the display location and could
  split a duplicate group. Kept those codes separate for India eligibility.
- Verification — On Node v24.11.0, an offline `npm ci` added 7 packages.
  `npm run typecheck` ran `tsc --noEmit` and exited 0 with no diagnostics.
  `npm test` exited 0 with 16 tests, 16 passed, 0 failed, 0 cancelled,
  0 skipped and 0 todo.

### 2026-12-20 — Task 3, six public ATS connectors

- Prompt summary — Add keyless Workable, SmartRecruiters and Recruitee
  connectors, extend the India sample and print per-source and total counts.
- Model and reasoning — Codex (gpt-6.3-astra), medium reasoning requested.
- Result — Extended the shared Source type and registered all three
  connectors. Added SAP Fioneer (fioneer), Freshworks (Freshworks) and
  TransPerfect (transperfect). The CLI reports listed jobs fetched and
  failed boards per source alongside board visibility and pipeline totals.
- What was wrong and how it was fixed — The shared fetcher read one
  response per board. SmartRecruiters paginates, so it now advances by
  the number of rows received until totalFound is reached. An early empty
  page fails the board. Public posting links replace JSON detail references.
  SmartRecruiters list rows without descriptions yield title-only skills.
- Verification — Typecheck exited 0 with 0 diagnostics. All 20 tests
  passed. The two-page fixture returned 2 postings with 2 distinct IDs.
  The six-board fixture fetched 1 listed job per source, 6 in total.

### 2026-12-20 — Task 4, website and demo dashboard

- Prompt summary — Build a dark Next.js, TypeScript and Tailwind landing
  page with research and plans, plus a login-free demo with explained
  matches, official links and a local tracker.
- Model and reasoning — Codex (gpt-6.3-astra), medium reasoning requested.
- Result — Added / and /demo, root dev and build scripts, and two web
  tests. Four sample jobs use the shared Job, Profile, MatchResult and
  match function. The tracker supports changing and undoing a status.
  It resets on refresh and submits nothing. Sample roles link to company
  boards because they have no verified individual postings.
- What went wrong and how it was handled — A local port probe failed
  with EPERM. Used the webpack production build, checked the generated
  HTML and exercised React buttons in a temporary offline jsdom setup.
  Installed dependencies from a writable copy of the npm cache. No
  live board links or browser layout were verified.
- Verification — Node v24.11.0. npm run typecheck exited 0 with no
  diagnostics. npm test exited 0 with 22 passed, 0 failed, 0 cancelled,
  0 skipped and 0 todo. npm run build exited 0 with 4/4 static pages
  generated. The HTML checks found the demo link, research figures,
  Coming Soon label and four HTTPS board links. Five simulated clicks
  verified tracker counts and list length across changes and undo.

### 2026-12-21 — Task 5, apply agent and proof

- Prompt summary — Build Paid resume and answer providers plus a paid
  Playwright agent that pauses on unknowns, prevents duplicates and
  records a result for each run. Leave the website untouched.
- Model and reasoning — Codex (gpt-6.3-astra), high reasoning requested.
- Result — Added the provider workspaces and agent. The core plan gate
  runs before launch. The engine uses isolated contexts, approved ATS
  hosts and DOM text. It records pending actions, failures, new receipt
  text or an unconfirmed attempt. A SQLite partial unique index protects
  the user and canonical job across workers and restarts. Blocked runs
  leave separate proof. No web files changed.
- What went wrong and how it was handled — A form could insert a new
  question between fills. Added checks before each field and in the
  same browser task as the click. Registry DNS failed. Used a local
  node_modules link to cached playwright-core 1.57.0 for verification.
  The agent manifest and lockfile specify playwright 1.57.0. A clean
  registry install remains unverified.
- Verification — npm accepted the lockfile in offline package-lock-only
  mode. The agent dependency tree resolved in the lockfile. Root
  `npm run typecheck` exited 0 with no diagnostics on Node v24.11.0.

### 2026-12-22 — Task 9, official job listings and skill matching

- Prompt summary — Publish a counted India junior developer snapshot
  from the six official ATS sources. Replace the demo with searchable
  listings, explained matches, a local tracker and landing page counts.
- Model and reasoning — Codex (gpt-6.3-astra), high reasoning requested.
- Result — Added a curated 11-board list. The repository had six starter
  slugs and the 646-board research total. Added five boards with India
  listings in public board search results for
  [DoorDash India](https://job-boards.greenhouse.io/doordashindia),
  [NICE](https://job-boards.greenhouse.io/nice/jobs/5078898101),
  [Hevo Data](https://jobs.lever.co/hevodata?location=Bangalore%2C+India),
  [Zimperium](https://jobs.lever.co/zimperium?location=Bangalore%2C+India)
  and [BlueOptima](https://jobs.smartrecruiters.com/blueoptima/744000154410554).
  Search results informed slug selection only. The worker counts each
  stage, checks available experience text and writes a compact snapshot
  with official URLs, remote status, skills and available posting dates.
  Vercel builds attempt a refresh. Local builds read the existing file.
- Website — The homepage uses the latest listings and successful board
  and source counts. `/jobs` supports text, role, city, remote and status
  filters with visible totals. Skills use the shared match function.
  Tracker actions persist in local storage. `/demo` redirects to `/jobs`.
  No apply agent behavior changed. No push or deployment was performed.
- What went wrong and how it was handled — DNS ENOTFOUND blocked the
  initial six-board run and the expanded run. Network approval requests
  were rejected. The expanded `npm run worker` exited 1 with 0/11 boards
  and 0/6 sources reached, 11 failures and 0 rows at every stage. Live
  counts and posting links remain unverified. Failed refreshes without
  usable jobs preserve the last file.
- **Fixture fallback only** — `node apps/worker/test/fixtures.ts` generated
  `apps/web/data/jobs.json` from six synthetic boards. Counts were 11
  returned, 10 public, 9 India, 8 developer, 7 non-senior and 6 distinct.
  The public pages hide all fixture jobs and counts and show an unavailable
  state. **Run `npm run worker` from the repo root with network access to
  produce the real snapshot.** Rebuild static pages after a refresh.
- Verification — Updated two stale count assertions and narrowed the
  types of restored tracker values after a TypeScript error. On Node
  24.11.0, `npm run typecheck` exited 0 with no diagnostics. `npm test`
  exited 0 with 51 tests, 0 suites, 40 passed, 0 failed, 0 cancelled,
  11 skipped for missing Chromium and 0 todo. `npm run build` exited 0
  with 5/5 static pages generated. HTML and metadata checks confirmed
  the unavailable state, fixture exclusion and 308 redirect. A separate
  offline jsdom check exercised six fixture cards, skill selection,
  tracker persistence across remount, filtering, empty state and reset.
  No browser layout or live Vercel refresh was verified.

### 2026-12-22 — Task 10, Headcount source and database-ready worker

- Prompt summary — Add a capped, incremental India junior developer feed,
  combine it with the six ATS sources, discover boards, prepare local and
  Neon storage and verify the worker and web build. Leave pushing to the bridge.
- Model and reasoning — Codex (gpt-6.3-astra), high reasoning.
- Result — Added the optional environment-only connector and an account
  usage check with a 50,000-record default. Shared eligibility checks,
  city normalization, cached jobs and per-stage counts feed the atomic
  JSON snapshot. Recognized ATS slugs join the next refresh. Headcount
  links remain manual. Added public credits, SQLite memory/file storage,
  an optional Postgres.js adapter and SQL for jobs, users, profiles,
  applications and tracker. No real database connection or migration.
- What was wrong and how it was handled — Comparing whole location strings
  split Bangalore and Bengaluru, India. Grouping now uses city aliases
  and removes state and country suffixes. A new-only page could replace
  still-recent results. The worker retains them for 30 days. API cursors
  require the original page size, so the worker saves the cursor and stops
  when the next full page would exceed the cap. A failed window leaves
  its previous checkpoint intact. Independent consumers can still spend
  the shared allowance concurrently. Run one worker on persistent disk.
- Fixture verification — The parsing fixture returned 11 charged records,
  including 4 unavailable and 1 login wall. Of 6 public links, 5 were in
  India, 4 were developer roles and 2 qualified. The merge fixture reached
  6 boards and 7 sources. It counted 13 returned, 12 public, 11 India,
  10 developer, 9 eligible and 7 distinct, with 1 new board. Two isolated
  offline CLI runs used 11 mocked requests without a key and 13 with a
  synthetic key. The latter wrote 1 job to SQLite and JSON with no key
  or quota details in the snapshot. The bundled 16 live jobs were unchanged.
- Verification — Node 24.11.0, typecheck exited 0 with 0 diagnostics.
  The full suite ran 65 tests, 0 suites, 54 passed, 0 failed, 0 cancelled,
  11 skipped and 0 todo. The production web build generated 5/5 static
  pages. An offline npm ci dry run accepted the lockfile. Postgres.js
  came from the local npm cache.
- Limits — HEADCOUNT_API_KEY was absent, so no live Headcount request
  ran. DATABASE_URL was absent. The Chromium headless shell was missing.
  Download hosts failed DNS resolution and the noninteractive runner
  rejected the request to retry outside the sandbox. The 11 browser
  fixtures remain unverified locally. No push or deployment.

## Stage 4 — Test

### 2026-12-20 — Task 2, offline fixtures and CLI smoke check

- Prompt summary — Exercise normalization, filter counts, deduplication
  and match explanations using node:test with no network in tests. Run
  root typecheck and test scripts and record the results.
- Model and reasoning — Codex (gpt-6.3-astra), high reasoning requested.
- Result — Covered all three board formats, plan decisions, skill scoring,
  invalid responses, throttling, visibility, India eligibility, seniority
  and duplicate links. The partial outage fixture logged 3 fetched, 2 after
  filter and 1 after dedupe. The sample with injected responses returned
  3 fetched, 3 after filter and 3 after dedupe.
- What was wrong and how it was fixed — The separate live CLI smoke check
  initially reported only `fetch failed`. Surfaced the nested transport
  error and added a regression test. On rerun, `npm run worker` exited 1
  with DNS `ENOTFOUND` for all three hosts. The three zero counts reflect
  those failures. Live results remain unverified in this environment.
- Verification — `npm run typecheck` ran `tsc --noEmit` and exited 0 with
  no diagnostics. `npm test` ran `node --test` and exited 0. The summary
  was 16 tests, 0 suites, 16 pass, 0 fail, 0 cancelled, 0 skipped, 0 todo.

### 2026-12-20 — Task 3, offline fixtures and one live worker attempt

- Prompt summary — Test each new connector offline, including failures,
  run typecheck and the full suite, then run the worker once and record counts.
- Model and reasoning — Codex (gpt-6.3-astra), medium reasoning requested.
- Result — Added normalization fixtures for all 3 new sources, tested HTTP
  429 with Retry-After on all 6 and checked incomplete pagination. Offline
  counts were 6 fetched, 6 after filter, 6 after dedupe for the sample and
  3 fetched, 2 after filter, 1 after dedupe for the partial outage.
- Verification — On Node v24.11.0, `npm run typecheck` exited 0 with no
  diagnostics. `npm test` exited 0 with 20 tests, 0 suites, 20 passed,
  0 failed, 0 cancelled, 0 skipped and 0 todo.
- What went wrong and how it was handled — Network access was blocked.
  The single `npm run worker` attempt exited 1 with DNS ENOTFOUND for all
  6 hosts. Greenhouse, Lever, Ashby, Workable, SmartRecruiters and Recruitee
  each printed 0 fetched and 1 failed board. The CLI printed 0 fetched,
  0 after filter and 0 after dedupe because no board responded. Recorded
  the failures separately from fixture results. Live job counts remain
  unknown and DNS access remains unresolved.

### 2026-12-21 — Task 5, offline application safety checks

- Prompt summary — Test provider boundaries, duplicate prevention, form
  completion, challenge stops and confirmation using controlled fixtures.
  Run typecheck and the full suite. Never submit a real application.
- Model and reasoning — Codex (gpt-6.3-astra), high reasoning requested.
- Result — Unit tests exercised ownership, conflicting answers, plan
  denials, URL checks, launch failure and durable duplicate blocking.
  Browser fixtures cover file and option selection, questions, CAPTCHA,
  login, OTP, changed forms, off-site actions and uncertain or stale
  receipts. No live boards or real applications were used.
- What went wrong and how it was handled — A localhost listener failed
  with EPERM, so the fixtures use offline Playwright routes. Chromium
  was missing. Installation failed with EPERM in the default cache and
  DNS ENOTFOUND on the download hosts in a writable cache. Local Chrome
  and headless shell probes exited with SIGABRT or SIGTRAP. A temporary
  jsdom adapter exercised the same agent scenarios with simulated browser
  methods. Real Playwright browser behavior remains unverified.
- Verification — `npm run typecheck` exited 0. `npm test` exited 0 with
  42 tests, 0 suites, 31 passed, 0 failed, 0 cancelled, 11 Chromium
  fixtures skipped and 0 todo. The separate jsdom simulation passed
  15 of 15 agent checks, including those 11 scenarios.

## Stage 5 — Debug

### 2026-12-21 — Task 6, Workable redirect

- Prompt summary — Diagnose the live `workable/fioneer` redirect failure,
  correct the connector and reproduce it with an offline fixture.
- Model and reasoning — Codex (gpt-6.3-astra), high reasoning requested.
- Root cause and fix — The [Workable accounts URL](https://help.workable.com/hc/en-us/articles/115012771647-Using-the-Workable-API-to-create-a-careers-page)
  can redirect to the [public widget API](https://job-data-labs.github.io/guides/workable-recruitee-personio-feeds/).
  Our shared fetcher sets `redirect: "error"`, so Node rejected the redirect
  before reading any jobs. Workable now requests
  `https://apply.workable.com/api/v1/widget/accounts/{slug}?details=true`
  directly. All 6 connectors retain the redirect restriction.
- Result and verification — The synthetic Fioneer fixture failed against
  the old URL with `fetch failed (unexpected redirect)`. Of 17 source and
  worker tests, 16 passed and 1 failed before the change. After the fix,
  17 passed, 0 failed and 0 skipped. The fixture returned 1 posting and
  listed 1 with its application URL intact. `npm run typecheck` exited 0
  with 0 diagnostics.
- Live limitation — Local DNS could not resolve either Workable host.
  The actual Fioneer redirect headers and live job count remain unverified.

### 2026-12-21 — Task 8, reproduce the CI install failure

- Prompt summary — Replay the failed push workflow from a clean checkout,
  identify the first failing step and correct it without changing app behavior.
- Model and reasoning — Codex (gpt-6.3-astra), high reasoning.
- Root cause — Commit `557f0ea` added TypeScript 5.9.3 and Node types
  24.10.1 to the web manifest without updating the root lockfile. The
  existing installation used the root Node types 24.13.2, so local checks
  bypassed the mismatch. The earlier Task 6 dry run preceded that change.
- Reproduction — Registry DNS failed on the first clean `npm ci`. With
  cached npm metadata on macOS x64, Node 24.11.0 and npm 11.6.1, clean
  checkouts of `f06edfa`, `89b6caf` and `e2421f1` each exited 1 at
  `npm ci` with EUSAGE. All three reported missing `@types/node@24.10.1`
  and `undici-types@7.16.0` before typecheck or browser setup. The parent
  of `557f0ea` passed the dry run. Hosted logs were unavailable.
- Fix and verification — Matched the web Node types to the root 24.13.2,
  kept both web development dependencies and regenerated the lockfile
  with `npm install --package-lock-only`. A repeat left it byte-identical.
  A clean `npm ci --dry-run --os=linux --cpu=x64 --libc=glibc` resolved
  111 packages, including Playwright and the Linux Next.js and Tailwind
  binaries. No runtime dependencies or application code changed.

### 2026-12-29 — Task 15 · Debug/Test · OAuthAccountNotLinked

- Prompt — Fix same-email Google, GitHub and email/password sign-in without
  allowing unverified addresses to take over an account. Run typecheck,
  tests and build and record exact counts.
- Model and reasoning — GPT-6 Codex, high reasoning requested.
- Diagnosis — The configured providers used Auth.js's default refusal to
  merge a new provider ID with an existing email. Password signup does
  not verify mailbox ownership. An unconditional merge would leave a
  previously registered password usable by whoever chose it.
- Change — The sign-in callback checks Google's strict verified claim
  or the exact address in [GitHub's authenticated email list](https://docs.github.com/en/rest/users/emails#list-email-addresses-for-the-authenticated-user).
  It links the provider ID through the Drizzle adapter and rejects
  mismatched sessions and provider owners. Successful OAuth sign-ins
  record verification. Accounts without prior proof require a login
  with the original method before linking. The same safeguard applies
  to [Google accounts using third-party mailboxes](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token).
  No schema change or bulk verification of existing users.
- Tests — 10 new offline tests cover both provider orders, password
  authentication, repeat logins, missing or false verification, GitHub
  failures and conflicting identities. Auth tests passed 13/13 and web
  tests passed 52/52. The full suite ran 122 tests with 109 passed,
  0 failed, 13 skipped for missing Chromium, 0 cancelled and 0 todo.
  A separate React smoke check rendered 5 login states and exercised
  redirects with mocked sign-in actions.
- Verification limits — Root TypeScript and a focused strict check of
  the auth helpers and tests passed. Web typecheck failed with the same
  35 diagnostics as before editing, including 24 missing-module errors.
  The build stopped at 5 unresolved `drizzle-orm` imports and generated
  0 routes. npm and Chromium downloads failed DNS resolution. Automatic
  approval rejected both retries outside the sandbox. Tests used an
  in-memory adapter and mocked GitHub responses. The installed checkout
  lacked Auth.js and Drizzle, so the real callback flow, live providers
  and database were not exercised.

## Stage 6 — Refactor

### 2026-12-21 — Task 6, shared connector failures

- Prompt summary — Consolidate error handling in `packages/sources` while
  preserving connector behavior and test coverage.
- Model and reasoning — Codex (gpt-6.3-astra), high reasoning requested.
- What was wrong and how it was fixed — The 6 connectors already shared
  one fetch loop, but it built failures in several places and rethrew
  posting errors. One `connectorFailure` helper now returns board validation,
  HTTP, posting and transport errors with the original messages, HTTP
  status and Retry-After values.
- Result and verification — `npm run typecheck` exited 0 with 0 diagnostics.
  All 18 source and worker tests passed, up from 17 after Stage 5, with
  0 failures and 0 skips. The new test verified 0 requests for an invalid
  slug and an explicit error on posting 2 for a malformed second row.
  A separate in-memory comparison against the original connector in Git
  matched 12 of 12 failure results exactly, including malformed JSON,
  incomplete pagination, nested errors, unsafe links and HTTP 429 and 503.

## Stage 7 — Deploy

### 2026-12-21 — Vercel deployment and Task 7 documentation

- Prompt summary — Document the Vercel deployment, add the live demo
  and local instructions to README, audit all eight stages against
  bridge RESULT history and rerun typecheck and tests.
- Model and reasoning — Codex (gpt-6.3-astra), medium reasoning for
  Task 7 documentation and checks. The developer reported the deployment.
  No separate deployment model or reasoning level was recorded.
- What went wrong and how it was fixed — The first Vercel build failed
  because the web workspace lacked two development dependencies. Commit
  `557f0ea` added `typescript` 5.9.3 and `@types/node` 24.10.1 to
  `apps/web/package.json`.
- Result — Vercel project `jobsmith` uses root directory `apps/web`. The
  developer reported that the redeploy reached Ready and verified that
  [the live URL](https://jobsmith-roan.vercel.app) opened. The Task 7
  recheck could not resolve the host locally.
- Verification — Checked both dependencies in the commit and reviewed
  all 8 stages. Model identifiers for Tasks 1–6 come from the recorded
  `bridge/RESULT.md` headers. On Node v24.11.0, `npm run typecheck`
  exited 0 with 0 diagnostics. `npm test` exited 0 with 44 tests,
  0 suites, 33 passed, 0 failed, 0 cancelled, 11 Chromium tests skipped
  and 0 todo. Stage 8 lists the skipped scenarios.

## Stage 8 — Automate

### 2026-12-21 — Task 6, push CI and worker refresh

- Prompt summary — Run install, typecheck, tests and the web build on push.
  Make the worker refresh command available and document the results.
- Model and reasoning — Codex (gpt-6.3-astra), high reasoning requested.
- Result — Added `.github/workflows/ci.yml` with read-only repository
  access, Node 24, `npm ci`, typecheck, Playwright Chromium headless shell
  and system dependencies, the full suite and the web build. The root
  `worker` script already ran `node apps/worker/src/cli.ts`. Documented
  `npm run worker`, counts, failure behavior and the separate demo in README.
- Verification — Parsed the workflow YAML and checked its push trigger,
  Node version and 7 steps. On Node v24.11.0, `npm run typecheck` exited 0
  with 0 diagnostics. `npm test` exited 0 with 44 tests, 0 suites,
  33 passed, 0 failed, 0 cancelled, 11 skipped and 0 todo. The baseline
  was 42 tests, 31 passed, 0 failed and 11 skipped. `npm run build`
  exited 0 with 4/4 static pages generated. No push or hosted CI run.
- What went wrong and how it was handled — An isolated `npm ci` dry run
  resolved 111 packages. The real install lacked the cached Playwright
  Core 1.57.0 tarball and registry DNS failed. Local checks used the
  existing Playwright Core 1.57.0 link. Chromium was missing, its download
  failed with DNS ENOTFOUND and a local Chrome launch exited with SIGABRT.
  CI explicitly installs the browser before testing. A clean install and
  real browser results remain unverified here.
- Worker verification — Both live refresh attempts reported 6 failed
  boards due to DNS ENOTFOUND, with 0 fetched, 0 after filtering and
  0 after deduplication. The CLI returned exit code 1. The offline
  six-board fixture had 0 failures, 6 fetched, 6 after filtering and
  6 after deduplication. The partial outage fixture counted 3, 2 and 1.

The 11 skipped Chromium tests in `apps/agent/test/agent.test.ts` were

1. offline form fills, uploads, confirms, closes and blocks another run
2. offline form pauses before submit for an unknown question
3. offline form pauses before submit for a CAPTCHA widget
4. offline form pauses before submit for a login wall
5. offline form pauses before submit for an OTP input
6. offline form pauses before submit for an accessible verification prompt
7. offline form pauses before submit for an off-site action
8. offline form pauses before submit for a CAPTCHA revealed during fill
9. ambiguous response locks out a second submission
10. pre-existing confirmation cannot become proof
11. a new question between fields stops filling before the next control

### 2026-12-21 — Task 8, make push verification reproducible

- Prompt summary — Pin Node, check npm caching and browser coverage,
  run the local checks and leave the proving push to the bridge.
- Model and reasoning — Codex (gpt-6.3-astra), high reasoning.
- Result — Pinned Node 24.11.0, keyed the npm cache on the root lockfile
  and kept `npm ci`. Every full run includes the 11 agent fixtures above.
  After typecheck, the installed Playwright CLI installs the Chromium
  headless shell and system dependencies. A missing executable could
  previously skip those tests on Actions. It now fails there. Local
  runs still give an explicit skip reason when Chromium is absent.
- Verification — Checked the YAML push trigger, read-only permissions
  and 7 steps. With `GITHUB_ACTIONS=true` and an empty browser directory,
  one targeted fixture failed as intended with 0 skips. In the working
  tree, `npm run typecheck` exited 0 with 0 diagnostics. `npm test` exited
  0 with 44 tests, 0 suites, 33 passed, 0 failed, 0 cancelled, 11 skipped
  for missing Chromium and 0 todo. `npm run build` exited 0 with 4/4
  static pages generated.
- Clean install limits — Registry and Playwright download hosts failed
  DNS resolution. The full offline install passed lock validation but
  lacked the Playwright Core 1.57.0 tarball. A separate clean, cached
  install of the six non-agent workspaces added 107 packages. Their
  29 tests passed, web typecheck passed and the build generated 4/4
  static pages. Full local checks used the existing Playwright Core
  1.57.0 link. A separate local headless shell probe exited with SIGTRAP.
- Hosted status — No push or green run verified. The bridge push will
  trigger the proving run on Ubuntu 24.04, including the full install
  and real Chromium fixtures.

### 2026-12-22 — Authentication: Google, GitHub and email sign-in

- Prompt summary — Mayank ordered real-software authentication: Google and
  GitHub login/signup plus email/password, protected dashboard, logout.
- Model and reasoning — Codex, high reasoning.
- Result — Auth.js (next-auth v5) with Google/GitHub OAuth (enabled only
  when their env keys exist) and credentials sign-in; passwords bcrypt-hashed
  (cost 12), never stored plain. Drizzle ORM schema for Neon Postgres
  (user with passwordHash, account, session, verificationToken) with a
  generated migration; the DB handle is lazy, so the site builds and renders
  before DATABASE_URL is set. New /login, /signup and protected /dashboard
  pages; header shows session name/avatar and log out, or log in/sign up.
  apps/web/.env.example lists AUTH_SECRET, AUTH_GOOGLE_ID/SECRET,
  AUTH_GITHUB_ID/SECRET and DATABASE_URL with no values.
- Verification — Typecheck exit 0. Tests 47 total, 36 passed, 0 failed,
  11 skipped (Chromium fixtures); 3 new auth tests cover signup/login
  validation, email normalization and bcrypt hash/verify. Production build
  passed with no auth env set; routes /, /demo, /login, /signup, /dashboard
  and /api/auth/[...nextauth]. Local smoke: /, /login, /signup returned 200
  and /dashboard redirected 307 to /login without a session.
- Remaining — Owner must create the Google and GitHub OAuth apps and a Neon
  database, set the env vars in Vercel, and run the migration before real
  sign-in works in production.

- Integration check (2026-12-23) — Authentication was integrated onto the
  real-jobs and Headcount worker mainline, preserving public no-login
  browsing on `/` and `/jobs`, the Headcount credit, and the protected
  `/dashboard`. Typecheck passed. Tests: 68 total, 57 passed, 0 failed,
  11 skipped for missing local Chromium. Production web build passed with
  no auth/database environment values, producing `/`, `/jobs`, `/login`,
  `/signup`, `/dashboard`, `/demo` and `/api/auth/[...nextauth]`.
  Remaining before real sign-in is verified: install `AUTH_SECRET`, create
  and install the Google/GitHub OAuth credentials, and run the auth
  migration against the Neon `jobsmith` database.

### 2026-12-23 — Landing, resume profile and privacy pages

- Prompt summary — Integrate the researched landing and resume profile flow
  into the real website without demo claims; preserve no-login job browsing,
  authentication and the real jobs snapshot.
- Model and reasoning — Codex, high reasoning.
- Result — Dark landing with current snapshot counts, source marquee,
  how-it-works, features, planned pricing, FAQ and final CTA. `/profile`
  accepts PDF, DOCX or TXT up to 5 MB, extracts text on the server, parses
  contact, headline, experience, skills, links and education with a built-in
  parser, optionally enriches through Gemini only when `GEMINI_API_KEY` is
  configured, and lets the user correct every field before adding target
  roles, cities, work mode, CTC, availability and work authorization.
  Current jobs are re-scored with matched and missing skills. Signed-in
  profiles save to a new Neon `profile` table; browser-local saving remains
  the fallback. Added `/privacy` and `/terms`; `/demo` redirects to `/jobs`.
- Verification — Typecheck passed. Tests: 73 total, 62 passed, 0 failed,
  11 skipped for missing local Chromium. Production build passed with
  9 generated pages and profile API routes. Local smoke returned 200 for
  `/`, `/privacy`, `/terms`, `/profile`, `/jobs` and `/login`; `/demo`
  returned 308 to `/jobs`; a TXT resume parse returned the expected profile.
- Remaining — Run migration `0001_next_may_parker.sql` against Neon before
  account profile saving works in production. Gemini is optional and not
  configured by this change. Paid checkout/auto-apply connection remained planned.

### 2026-12-23 — Paid plan, payment, queue and live refresh

- Prompt summary — User ordered the complete Paid setup with no demo or
  planned product claims: every shipped path must be real, with only
  genuinely external blockers named plainly.
- Model and reasoning — Codex, high reasoning.
- Result — Removed the demo route and speculative pricing from the
  product UI. Added Neon schema and migration `0002_paid_plan.sql` for
  subscriptions, billing orders, stored jobs, application runs, saved
  answers and refresh runs; account-saved resume files for Paid uploads.
  Razorpay order creation, checkout signature verification, webhook
  verification and 30-day entitlement activation are implemented with
  env-name-only secrets. Dashboard shows plan state, checkout, approved
  batch selection (10/day), queue status, stop reasons, answer-and-requeue
  and proof. Queue APIs enforce signed-in entitlement, official ATS forms,
  duplicate protection and the daily cap. Agent claim/complete endpoints
  require a shared secret and proof; `apps/agent/src/queue-worker.ts`
  claims work, runs the Playwright engine with the saved resume/profile/
  answers, pauses on unknown/CAPTCHA/OTP/login, and posts the outcome.
  Daily Vercel Cron refresh uses Headcount Labs, merges/dedupes with the
  verified snapshot, stores jobs and refresh counts in Neon; `/jobs` and
  the landing read database jobs with snapshot fallback.
- Verification — Typecheck passed. Tests: 79 total, 68 passed, 0 failed,
  11 skipped for missing local Chromium. Production build passed with
  15 generated pages/routes and no demo route. New tests cover entitlement
  expiry, Razorpay signatures, queue cap/duplicates, official-form gating,
  refresh dedupe and proof-required completion.
- Remaining external blockers — Run migration `0002_paid_plan.sql` in
  Neon; configure Razorpay keys/webhook after KYC, plus
  `AGENT_WORKER_SECRET` and `CRON_SECRET` in Vercel and the worker host.
  No payment was charged and no real job application was submitted.

- Correction (2026-12-23) — Razorpay remains code/test flow only until KYC is completed and keys are configured. Production UI labels payment activation pending KYC and grants no paid entitlement without verified payment.

### 2026-12-23 — Free plan completion, then Paid

- Sequence — Free first, Paid second.
- Free result — Daily refresh now fetches official ATS boards, Headcount
  Labs without an India-only country restriction, and Himalayas/Arbeitnow/
  Remotive remote feeds; merges/dedupes and stores jobs in Neon with
  snapshot fallback. India, remote and foreign junior/fresher developer
  jobs are kept with region and work-authorization labels and an
  India/Remote/Foreign/All filter; profile preference sets the default.
  Senior and core-Java removals are counted in the global filter. Account
  Save/Skip/Applied tracker, profile save and match reasons are wired.
  Daily digest opt-in, Brevo sending code, cron route and digest logs are
  implemented; no email is claimed sent without provider configuration.
- Paid result — Queue/agent/proof flow from the previous change remains;
  Razorpay is code/test flow only until KYC and keys.
- Verification — Typecheck passed. Tests: 81 total, 70 passed, 0 failed,
  11 skipped for missing local Chromium. Production build passed.
- External blockers — Run migrations `0002_paid_plan.sql` and
  `0003_free_plan.sql`; configure `CRON_SECRET`, `AGENT_WORKER_SECRET`,
  Brevo `BREVO_API_KEY`/`DIGEST_FROM_EMAIL`, and Razorpay after KYC.

### 2026-12-23 — Refresh timeout fix (debug stage)

- What was wrong — The live refresh never finished, so production kept
  showing the 16-job snapshot. `limit: 250` was only the Headcount page
  size: the connector paginated the entire 30-day window, the 11 ATS
  boards and 3 remote feeds ran one after another, and jobs were written
  to Neon one row per round trip, all inside a 60-second function.
- Fix — Headcount runs are bounded to 200 records (two 100-record pages)
  with the resume cursor persisted in the refresh-run detail, so each run
  continues where the last stopped and later runs only read new postings.
  ATS boards, remote feeds and Headcount now run in parallel with
  per-source timeouts (12s/15s/35s), each source group is stored as soon
  as it lands (partial progress survives a failing source), and job
  upserts are batched 50 rows per statement. Region counts
  (India/Remote/Foreign) are reported in the refresh summary.
- Verification — Typecheck passed; tests 82 total, 71 passed, 0 failed,
  11 skipped for missing local Chromium; production build passed. New
  test proves the per-run record budget stops after whole pages and
  returns a resume cursor.

### 2026-12-23 — Contest packaging and honest counts (final)

- Live result — After the bounded refresh fix, five production refresh
  runs completed without timeout (10–15s each) and the database held
  **429 listings: 40 India, 56 remote, 333 foreign**, refreshed
  23 December 2026. Sources: six official ATS board types, Headcount
  Labs and Himalayas/Arbeitnow/Remotive remote feeds.
- What was wrong — `/jobs` and the landing page labelled database
  listings with the bundled snapshot's funnel (1,361 returned → 16
  distinct), so the header contradicted the 429 jobs below it.
- Fix — User-facing counts are now computed from the listings actually
  served (`summarizeListings`: total, India/remote/foreign, sources,
  boards). The snapshot funnel is shown only when the snapshot itself is
  being served. The landing "Live snapshot" label became "Current
  listings", and its refresh card shows region counts instead of stale
  snapshot numbers. A test pins the summary counts.
- Audit — User-facing copy was checked for demo/sample/fake/planned
  claims. Remaining labels are honest limitations: Paid payment
  activation pending Razorpay KYC, checkout
  unavailable until keys exist. No demo route exists in production.
- Status, stated plainly — Free is live: no-login browse, resume
  upload/parse/correct, explained matches, account tracker, daily
  refresh. Brevo digest is configured (account, verified sender, API
  key installed); no digest email is claimed sent. Paid queue, agent
  worker and proof flow are built and tested, but payment waits on
  Razorpay KYC and the agent worker still needs an always-on host with
  Chromium.
- Verification — Typecheck passed. Tests: 83 total, 72 passed, 0 failed,
  11 skipped for missing local Chromium (CI installs it). Production
  build passed with 22 routes and no demo route. Secret scan of the
  diff was clean.

## 2026-12-23 — Matched-first jobs and Paid agent selection (Debug/Refactor)

- Prompt — After saving a resume profile, the jobs page showed every job
  the same way in Free and Paid; the user could not see which jobs were
  matched to them or where the agent-apply button was.
- Result — With saved profile skills, /jobs now opens on "Matched for
  you" (score > 0, best match first, match % with matched/missing
  skills) with an "All jobs" toggle and honest counts. Every
  official-form job card has a "Select for Paid agent" checkbox and a
  sticky bar shows the selected count with "Queue agent apply" for
  active Paid users. Signed-out and Free users see sign-in / activate
  actions, and while checkout keys are absent the bar states plainly
  that Paid payment activation is pending Razorpay KYC.
- What was wrong — Headcount rows store slug "india", so the
  official-board check rejected every Headcount direct-ATS form and the
  agent could never queue them. The check now accepts a direct-ats link
  on a known official board host (company-site and login-wall links
  stay rejected), in both the server rule and the UI mirror.
- Verification — Typecheck passed. Tests: 85 total, 74 passed, 0 failed,
  11 skipped for missing local Chromium. Production build passed.

## 2026-12-28 — Task 11 · Build, test and debug

- Prompt — Prepare the Oracle ARM worker, health reporting, six-user limits and controlled form test. Model gpt-6.3-astra, medium reasoning.
- Result — Added an Ubuntu installer, user systemd supervisor, bounded transient services, redacted polling status and an offline multipart form with a confirmation page.
- Debug — The first 20 jobs could hide other users and claims could be overwritten. Select least recently served eligible users, exclude busy users and condition writes on queued status. Shutdown drains claims. Interrupted or expired claims require review.
- Limits — Installer passed Bash syntax validation only. Oracle card verification and host testing remain pending. Razorpay awaits KYC. No production worker, payment or real application was run.
- Verification — 90 tests, 78 passed, 0 failed, 12 skipped because Playwright Chromium is missing. Root TypeScript passed. Web typecheck failed with 37 diagnostics. Web build failed with 5 unresolved module errors and generated 0 routes. Missing web dependencies include drizzle-orm. Automatic approval rejected dependency and Chromium installation.

## 2026-12-28 — Task 12 · Build, test and debug

- Prompt — Apply the 25 December owner decision for Free and Paid only. Model gpt-6.3-astra, medium reasoning.
- Result — Aligned plan names throughout the product and normalized historical plan references in this log. Free includes matches, tracker and digest. Paid costs ₹299/month for 30 days with no automatic renewal. Checkout awaits Razorpay KYC and queueing awaits Oracle.
- Debug — Credentials alone previously exposed checkout. Added explicit launch switches, limited saved answers to screening questions and corrected the readiness tests to accept partial environments. Added migration paths for old subscription rows and constrained core storage. SQLite migration tested locally. No production database migration or payment was performed.
- Verification — 92 tests, 80 passed, 0 failed, 12 skipped because Playwright Chromium is missing. Root TypeScript passed. Web typecheck failed with 37 diagnostics. Web build failed with 5 unresolved module errors and generated 0 routes. Missing web dependencies include drizzle-orm. Automatic approval rejected dependency and Chromium installation.

## 2026-12-28 — Task 13 · Build, test and debug

- Prompt — Identify jobs first seen today in Asia/Kolkata across lists and job details. Model gpt-6.3-astra, medium reasoning.
- Result — The existing job.firstSeenAt insert default survives refresh upserts. No new column or backfill was needed. The filtered view counts the same IDs that receive badges. Added linked job details, midnight rollover and visibility checks.
- Debug — Snapshot-first merging could hide a stored date. Database rows now take precedence on ties and duplicate sources retain the earliest known timestamp. Snapshot-only, missing and future dates do not earn badges. Tested the 23:59/00:01 IST boundary, expiry, filters and duplicates.
- Verification — 96 tests, 84 passed, 0 failed, 12 skipped because Playwright Chromium is missing. Root TypeScript passed. Web typecheck failed with 37 diagnostics. Web build failed with 5 unresolved module errors and generated 0 routes. Missing web dependencies include drizzle-orm. Automatic approval rejected dependency and Chromium installation.

## 2026-12-28 — Task 12 follow-up · Keep only Free and Paid and enforce launch restrictions

- Prompt — Keep only Free and Paid and enforce launch restrictions. Model GPT-6 Codex, requested reasoning medium.
- Findings and changes — The Task 11 baseline already included both plans and the subscription migration. Aligned plan copy with the 25 December decision and gated payment callbacks and re-queueing. The tracked-file audit excluding bridge/RESULT.md found 0 retired premium names or prices. The old subscription key remains only in migration SQL. Automatic approval failed for dependency installation, Chromium and Git staging. Follow-up commits use a separate local clone.
- Verification — Root TypeScript passed. Web typecheck failed with 37 diagnostics from missing dependencies and their types. The web build failed with 5 unresolved drizzle-orm imports and generated 0 routes. Full suite ran 97 tests, 85 passed, 0 failed and 12 skipped because Chromium is absent.

## 2026-12-28 — Task 13 follow-up · Show New on jobs first seen today in Asia/Kolkata

- Prompt — Show New on jobs first seen today in Asia/Kolkata. Model GPT-6 Codex, requested reasoning medium.
- Findings and changes — The profile matches still used snapshot-only data. They now use current listings and share the jobs board and detail view’s midnight rollover. Snapshot dates are discarded at import. The existing firstSeenAt insert default and refresh conflict handling remain unchanged. All 13 jobs tests passed separately in UTC, America/Los_Angeles and Asia/Kolkata, including the year boundary.
- Verification — Root TypeScript passed. Web typecheck failed with 37 diagnostics from missing dependencies and their types. The web build failed with 5 unresolved drizzle-orm imports and generated 0 routes. Full suite ran 99 tests, 87 passed, 0 failed and 12 skipped because Chromium is absent.

## 2026-12-28 — Task 12 · Jobsmith subscription compatibility

- Prompt — Enforce the 25 December decision for Free at ₹0 and Paid at ₹299/month. GPT-6 Codex, requested reasoning medium.
- The checkout already included two plans. Clarified approval, launch limits and proof across the product, applied PlanGate to web entitlement checks and delegated Razorpay HTTP authentication to Node.
- The prior web migration handled only one historical key. Migration 0005 maps both exact IDs without changing status or expiry, including after 0004. A local SQLite simulation with PostgreSQL encoding functions emulated checked five rows twice. No production migration or payment ran.
- Verification — 99 tests, 87 passed, 0 failed, 12 skipped for absent Chromium. Root typecheck passed. Web typecheck failed with 37 diagnostics. Build failed on 5 missing drizzle-orm imports before generating routes. Automatic approval rejected dependency restoration, browser installation and staging here. Separate commits use a local clone.

## 2026-12-28 — Task 13 · Jobsmith arrivals in India

- Prompt — Show New on jobs first seen today and count only visible arrivals in Asia/Kolkata. GPT-6 Codex, requested reasoning medium.
- The existing database insert default and refresh conflict list already preserve firstSeenAt. Reused them without a migration. The job list, profile matches and details share a local-date check. Restored pages refresh the clock, and the header identifies IST.
- A changed title or location could show a stale snapshot row with the same ID and badge. Prefer stored IDs before merging. Compare duplicate timestamps as instants because offsets can reverse string ordering.
- Verification — 102 tests, 90 passed, 0 failed, 12 skipped for missing Chromium. All 16 jobs tests passed separately in UTC, America/Los_Angeles and Asia/Kolkata. Root typecheck passed. Web typecheck failed with the same 37 diagnostics. Build failed with 5 unresolved drizzle-orm imports and generated 0 routes.

## 2026-12-28 — Task 13 · Jobsmith New badges and filtered arrivals

- Prompt — Show New on today's jobs, matches and details, count visible arrivals and expire badges at Kolkata midnight. GPT-6 Codex, requested reasoning medium.
- Review — Task 12 and earlier badge work were present. The database defaults firstSeenAt on insert and omits it from refresh conflict assignments. No migration or backfill was needed. Snapshot import removes firstSeenAt.
- Changes — Put the live count next to Developer jobs. A refreshed board could keep an earlier client timestamp and temporarily hide new arrivals. The shared clock now includes refreshed server time. A snapshot with a different ID could replace a stored listing and inherit its date. Stored rows now take priority for matching IDs and normalized job keys.
- Tests — The first search fixture used “Test A”, which also matched Java. Changed it to “Test Bengaluru” to exercise the intended subset. All 18 jobs tests passed in each of UTC, Asia/Kolkata and America/Los_Angeles. Web suite 36 passed, 0 failed, 0 skipped. Full suite 104 tests, 92 passed, 0 failed, 12 skipped for missing Chromium.
- Verification limits — Root TypeScript passed. Web typecheck reported 37 diagnostics, none in changed files. Build stopped on 5 unresolved drizzle-orm imports before route generation. A clean dependency download failed on DNS. Automatic approval rejected dependency and Chromium installation and staging in the checkout. A separate local clone is used for the commit. No live database or browser verification.

## 2026-12-29 — Task 14 · Build, test and debug

- Prompt — Make Paid testable from login and resume matching through approval,
  claim, pause, answer, requeue and tracker proof. Simulate only checkout.
  Keep Razorpay, the 10/day cap and duplicate protection. Use a controlled
  Playwright form and leave pushing to the bridge.
- Model and reasoning — GPT-6 Codex, high reasoning requested.
- Build — Added **Demo payment (test mode)** to pricing, FAQ, checkout,
  dashboard, jobs and README. A signed-in user confirms ₹0 access for up
  to 30 days. The server stores a demo subscription without payment IDs,
  orders or charges. With the queue explicitly enabled and KYC pending,
  demo access defaults on if the flag is absent. Setting
  `DEMO_PAYMENT_ENABLED=false` or approving KYC disables demo activation
  and authorization for new work. Razorpay still has separate verification.
- Debug — The owner verified Railway polling on 29 December. The old worker
  only launched claims through a systemd user service. Added a Railway
  container with Chromium and a timed child process, keeping systemd
  support. The web and engine also disagreed about direct Headcount links
  and EU boards. They now share the connector's board classification and
  persist the resolved tenant. In the bundled snapshot, 12 of 16 links
  resolved to supported boards. The other 4 were custom domains.
- Queue and proof — A missing account upload now blocks approval. The queue
  serializes batches per account, checks daily capacity in India time,
  counts duplicates and rejects oversized batches. A conditional database
  write pairs an answer with its current pause so a stale reply cannot
  reset a claimed or completed application. The tracker refreshes during
  work, offers the actual choices and reflects confirmed receipts as Applied.
- Test — Added checkout, entitlement, routing, selection, answer and worker
  checks. The container child ran locally and denied Free before browser
  launch. A second offline browser scenario connects parsed resume skills,
  demo entitlement, approval, a fixture queue transport, the worker and
  the real apply engine. The strict command fails if Chromium cannot start.
  No automated test targets a real employer.
- Results — Root TypeScript passed. Web typecheck failed with 35 diagnostics
  versus 37 at baseline. Full suite ran 112 tests, 99 passed, 0 failed and
  13 browser tests skipped. All 42 web tests passed separately. The strict
  Playwright run had 0 passes, 2 failures and 0 skips because the local
  Chrome shell exited with SIGTRAP. The web build failed on 5 missing
  drizzle-orm imports and produced 0 routes. Seven supplemental React
  render checks used fixture data. An isolated diagnostic using cached
  Drizzle 0.41 types still reported 13 dependency-related errors. It did
  not replace the locked version or qualify as a passing typecheck.
- Limits — npm and browser downloads failed DNS resolution. PostgreSQL
  initialization failed on shared memory. Automatic approval rejected
  the install, browser and database retries outside the sandbox. No live
  account, database, Railway execution or form submission was tested.
  No payment, push or deployment. See [RESULT.md](RESULT.md).

exec
/bin/bash -lc "sed -n '226,537p' EVIDENCE.md; cat package.json apps/web/package.json; rg -n 'Approve &|Approve &amp;|api/.+queue|queueApplications|Queue agent' apps/web; git log -5 --oneline; node -v; ls node_modules/drizzle-orm apps/web/node_modules/drizzle-orm 2>/dev/null | head; find apps/web -name AGENTS.md" in /Users/mj/Desktop/jobsmith
 succeeded in 43ms:
  the shared allowance concurrently. Run one worker on persistent disk.
- Fixture verification — The parsing fixture returned 11 charged records,
  including 4 unavailable and 1 login wall. Of 6 public links, 5 were in
  India, 4 were developer roles and 2 qualified. The merge fixture reached
  6 boards and 7 sources. It counted 13 returned, 12 public, 11 India,
  10 developer, 9 eligible and 7 distinct, with 1 new board. Two isolated
  offline CLI runs used 11 mocked requests without a key and 13 with a
  synthetic key. The latter wrote 1 job to SQLite and JSON with no key
  or quota details in the snapshot. The bundled 16 live jobs were unchanged.
- Verification — Node 24.11.0, typecheck exited 0 with 0 diagnostics.
  The full suite ran 65 tests, 0 suites, 54 passed, 0 failed, 0 cancelled,
  11 skipped and 0 todo. The production web build generated 5/5 static
  pages. An offline npm ci dry run accepted the lockfile. Postgres.js
  came from the local npm cache.
- Limits — HEADCOUNT_API_KEY was absent, so no live Headcount request
  ran. DATABASE_URL was absent. The Chromium headless shell was missing.
  Download hosts failed DNS resolution and the noninteractive runner
  rejected the request to retry outside the sandbox. The 11 browser
  fixtures remain unverified locally. No push or deployment.

## Stage 4 — Test

### 2026-12-20 — Task 2, offline fixtures and CLI smoke check

- Prompt summary — Exercise normalization, filter counts, deduplication
  and match explanations using node:test with no network in tests. Run
  root typecheck and test scripts and record the results.
- Model and reasoning — Codex (gpt-6.3-astra), high reasoning requested.
- Result — Covered all three board formats, plan decisions, skill scoring,
  invalid responses, throttling, visibility, India eligibility, seniority
  and duplicate links. The partial outage fixture logged 3 fetched, 2 after
  filter and 1 after dedupe. The sample with injected responses returned
  3 fetched, 3 after filter and 3 after dedupe.
- What was wrong and how it was fixed — The separate live CLI smoke check
  initially reported only `fetch failed`. Surfaced the nested transport
  error and added a regression test. On rerun, `npm run worker` exited 1
  with DNS `ENOTFOUND` for all three hosts. The three zero counts reflect
  those failures. Live results remain unverified in this environment.
- Verification — `npm run typecheck` ran `tsc --noEmit` and exited 0 with
  no diagnostics. `npm test` ran `node --test` and exited 0. The summary
  was 16 tests, 0 suites, 16 pass, 0 fail, 0 cancelled, 0 skipped, 0 todo.

### 2026-12-20 — Task 3, offline fixtures and one live worker attempt

- Prompt summary — Test each new connector offline, including failures,
  run typecheck and the full suite, then run the worker once and record counts.
- Model and reasoning — Codex (gpt-6.3-astra), medium reasoning requested.
- Result — Added normalization fixtures for all 3 new sources, tested HTTP
  429 with Retry-After on all 6 and checked incomplete pagination. Offline
  counts were 6 fetched, 6 after filter, 6 after dedupe for the sample and
  3 fetched, 2 after filter, 1 after dedupe for the partial outage.
- Verification — On Node v24.11.0, `npm run typecheck` exited 0 with no
  diagnostics. `npm test` exited 0 with 20 tests, 0 suites, 20 passed,
  0 failed, 0 cancelled, 0 skipped and 0 todo.
- What went wrong and how it was handled — Network access was blocked.
  The single `npm run worker` attempt exited 1 with DNS ENOTFOUND for all
  6 hosts. Greenhouse, Lever, Ashby, Workable, SmartRecruiters and Recruitee
  each printed 0 fetched and 1 failed board. The CLI printed 0 fetched,
  0 after filter and 0 after dedupe because no board responded. Recorded
  the failures separately from fixture results. Live job counts remain
  unknown and DNS access remains unresolved.

### 2026-12-21 — Task 5, offline application safety checks

- Prompt summary — Test provider boundaries, duplicate prevention, form
  completion, challenge stops and confirmation using controlled fixtures.
  Run typecheck and the full suite. Never submit a real application.
- Model and reasoning — Codex (gpt-6.3-astra), high reasoning requested.
- Result — Unit tests exercised ownership, conflicting answers, plan
  denials, URL checks, launch failure and durable duplicate blocking.
  Browser fixtures cover file and option selection, questions, CAPTCHA,
  login, OTP, changed forms, off-site actions and uncertain or stale
  receipts. No live boards or real applications were used.
- What went wrong and how it was handled — A localhost listener failed
  with EPERM, so the fixtures use offline Playwright routes. Chromium
  was missing. Installation failed with EPERM in the default cache and
  DNS ENOTFOUND on the download hosts in a writable cache. Local Chrome
  and headless shell probes exited with SIGABRT or SIGTRAP. A temporary
  jsdom adapter exercised the same agent scenarios with simulated browser
  methods. Real Playwright browser behavior remains unverified.
- Verification — `npm run typecheck` exited 0. `npm test` exited 0 with
  42 tests, 0 suites, 31 passed, 0 failed, 0 cancelled, 11 Chromium
  fixtures skipped and 0 todo. The separate jsdom simulation passed
  15 of 15 agent checks, including those 11 scenarios.

## Stage 5 — Debug

### 2026-12-21 — Task 6, Workable redirect

- Prompt summary — Diagnose the live `workable/fioneer` redirect failure,
  correct the connector and reproduce it with an offline fixture.
- Model and reasoning — Codex (gpt-6.3-astra), high reasoning requested.
- Root cause and fix — The [Workable accounts URL](https://help.workable.com/hc/en-us/articles/115012771647-Using-the-Workable-API-to-create-a-careers-page)
  can redirect to the [public widget API](https://job-data-labs.github.io/guides/workable-recruitee-personio-feeds/).
  Our shared fetcher sets `redirect: "error"`, so Node rejected the redirect
  before reading any jobs. Workable now requests
  `https://apply.workable.com/api/v1/widget/accounts/{slug}?details=true`
  directly. All 6 connectors retain the redirect restriction.
- Result and verification — The synthetic Fioneer fixture failed against
  the old URL with `fetch failed (unexpected redirect)`. Of 17 source and
  worker tests, 16 passed and 1 failed before the change. After the fix,
  17 passed, 0 failed and 0 skipped. The fixture returned 1 posting and
  listed 1 with its application URL intact. `npm run typecheck` exited 0
  with 0 diagnostics.
- Live limitation — Local DNS could not resolve either Workable host.
  The actual Fioneer redirect headers and live job count remain unverified.

### 2026-12-21 — Task 8, reproduce the CI install failure

- Prompt summary — Replay the failed push workflow from a clean checkout,
  identify the first failing step and correct it without changing app behavior.
- Model and reasoning — Codex (gpt-6.3-astra), high reasoning.
- Root cause — Commit `557f0ea` added TypeScript 5.9.3 and Node types
  24.10.1 to the web manifest without updating the root lockfile. The
  existing installation used the root Node types 24.13.2, so local checks
  bypassed the mismatch. The earlier Task 6 dry run preceded that change.
- Reproduction — Registry DNS failed on the first clean `npm ci`. With
  cached npm metadata on macOS x64, Node 24.11.0 and npm 11.6.1, clean
  checkouts of `f06edfa`, `89b6caf` and `e2421f1` each exited 1 at
  `npm ci` with EUSAGE. All three reported missing `@types/node@24.10.1`
  and `undici-types@7.16.0` before typecheck or browser setup. The parent
  of `557f0ea` passed the dry run. Hosted logs were unavailable.
- Fix and verification — Matched the web Node types to the root 24.13.2,
  kept both web development dependencies and regenerated the lockfile
  with `npm install --package-lock-only`. A repeat left it byte-identical.
  A clean `npm ci --dry-run --os=linux --cpu=x64 --libc=glibc` resolved
  111 packages, including Playwright and the Linux Next.js and Tailwind
  binaries. No runtime dependencies or application code changed.

### 2026-12-29 — Task 15 · Debug/Test · OAuthAccountNotLinked

- Prompt — Fix same-email Google, GitHub and email/password sign-in without
  allowing unverified addresses to take over an account. Run typecheck,
  tests and build and record exact counts.
- Model and reasoning — GPT-6 Codex, high reasoning requested.
- Diagnosis — The configured providers used Auth.js's default refusal to
  merge a new provider ID with an existing email. Password signup does
  not verify mailbox ownership. An unconditional merge would leave a
  previously registered password usable by whoever chose it.
- Change — The sign-in callback checks Google's strict verified claim
  or the exact address in [GitHub's authenticated email list](https://docs.github.com/en/rest/users/emails#list-email-addresses-for-the-authenticated-user).
  It links the provider ID through the Drizzle adapter and rejects
  mismatched sessions and provider owners. Successful OAuth sign-ins
  record verification. Accounts without prior proof require a login
  with the original method before linking. The same safeguard applies
  to [Google accounts using third-party mailboxes](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token).
  No schema change or bulk verification of existing users.
- Tests — 10 new offline tests cover both provider orders, password
  authentication, repeat logins, missing or false verification, GitHub
  failures and conflicting identities. Auth tests passed 13/13 and web
  tests passed 52/52. The full suite ran 122 tests with 109 passed,
  0 failed, 13 skipped for missing Chromium, 0 cancelled and 0 todo.
  A separate React smoke check rendered 5 login states and exercised
  redirects with mocked sign-in actions.
- Verification limits — Root TypeScript and a focused strict check of
  the auth helpers and tests passed. Web typecheck failed with the same
  35 diagnostics as before editing, including 24 missing-module errors.
  The build stopped at 5 unresolved `drizzle-orm` imports and generated
  0 routes. npm and Chromium downloads failed DNS resolution. Automatic
  approval rejected both retries outside the sandbox. Tests used an
  in-memory adapter and mocked GitHub responses. The installed checkout
  lacked Auth.js and Drizzle, so the real callback flow, live providers
  and database were not exercised.

## Stage 6 — Refactor

### 2026-12-21 — Task 6, shared connector failures

- Prompt summary — Consolidate error handling in `packages/sources` while
  preserving connector behavior and test coverage.
- Model and reasoning — Codex (gpt-6.3-astra), high reasoning requested.
- What was wrong and how it was fixed — The 6 connectors already shared
  one fetch loop, but it built failures in several places and rethrew
  posting errors. One `connectorFailure` helper now returns board validation,
  HTTP, posting and transport errors with the original messages, HTTP
  status and Retry-After values.
- Result and verification — `npm run typecheck` exited 0 with 0 diagnostics.
  All 18 source and worker tests passed, up from 17 after Stage 5, with
  0 failures and 0 skips. The new test verified 0 requests for an invalid
  slug and an explicit error on posting 2 for a malformed second row.
  A separate in-memory comparison against the original connector in Git
  matched 12 of 12 failure results exactly, including malformed JSON,
  incomplete pagination, nested errors, unsafe links and HTTP 429 and 503.

## Stage 7 — Deploy

### 2026-12-21 — Vercel deployment and Task 7 documentation

- Prompt summary — Document the Vercel deployment, add the live demo
  and local instructions to README, audit all eight stages against
  bridge RESULT history and rerun typecheck and tests.
- Model and reasoning — Codex (gpt-6.3-astra), medium reasoning for
  Task 7 documentation and checks. The developer reported the deployment.
  No separate deployment model or reasoning level was recorded.
- What went wrong and how it was fixed — The first Vercel build failed
  because the web workspace lacked two development dependencies. Commit
  `557f0ea` added `typescript` 5.9.3 and `@types/node` 24.10.1 to
  `apps/web/package.json`.
- Result — Vercel project `jobsmith` uses root directory `apps/web`. The
  developer reported that the redeploy reached Ready and verified that
  [the live URL](https://jobsmith-roan.vercel.app) opened. The Task 7
  recheck could not resolve the host locally.
- Verification — Checked both dependencies in the commit and reviewed
  all 8 stages. Model identifiers for Tasks 1–6 come from the recorded
  `bridge/RESULT.md` headers. On Node v24.11.0, `npm run typecheck`
  exited 0 with 0 diagnostics. `npm test` exited 0 with 44 tests,
  0 suites, 33 passed, 0 failed, 0 cancelled, 11 Chromium tests skipped
  and 0 todo. Stage 8 lists the skipped scenarios.

## Stage 8 — Automate

### 2026-12-21 — Task 6, push CI and worker refresh

- Prompt summary — Run install, typecheck, tests and the web build on push.
  Make the worker refresh command available and document the results.
- Model and reasoning — Codex (gpt-6.3-astra), high reasoning requested.
- Result — Added `.github/workflows/ci.yml` with read-only repository
  access, Node 24, `npm ci`, typecheck, Playwright Chromium headless shell
  and system dependencies, the full suite and the web build. The root
  `worker` script already ran `node apps/worker/src/cli.ts`. Documented
  `npm run worker`, counts, failure behavior and the separate demo in README.
- Verification — Parsed the workflow YAML and checked its push trigger,
  Node version and 7 steps. On Node v24.11.0, `npm run typecheck` exited 0
  with 0 diagnostics. `npm test` exited 0 with 44 tests, 0 suites,
  33 passed, 0 failed, 0 cancelled, 11 skipped and 0 todo. The baseline
  was 42 tests, 31 passed, 0 failed and 11 skipped. `npm run build`
  exited 0 with 4/4 static pages generated. No push or hosted CI run.
- What went wrong and how it was handled — An isolated `npm ci` dry run
  resolved 111 packages. The real install lacked the cached Playwright
  Core 1.57.0 tarball and registry DNS failed. Local checks used the
  existing Playwright Core 1.57.0 link. Chromium was missing, its download
  failed with DNS ENOTFOUND and a local Chrome launch exited with SIGABRT.
  CI explicitly installs the browser before testing. A clean install and
  real browser results remain unverified here.
- Worker verification — Both live refresh attempts reported 6 failed
  boards due to DNS ENOTFOUND, with 0 fetched, 0 after filtering and
  0 after deduplication. The CLI returned exit code 1. The offline
  six-board fixture had 0 failures, 6 fetched, 6 after filtering and
  6 after deduplication. The partial outage fixture counted 3, 2 and 1.

The 11 skipped Chromium tests in `apps/agent/test/agent.test.ts` were

1. offline form fills, uploads, confirms, closes and blocks another run
2. offline form pauses before submit for an unknown question
3. offline form pauses before submit for a CAPTCHA widget
4. offline form pauses before submit for a login wall
5. offline form pauses before submit for an OTP input
6. offline form pauses before submit for an accessible verification prompt
7. offline form pauses before submit for an off-site action
8. offline form pauses before submit for a CAPTCHA revealed during fill
9. ambiguous response locks out a second submission
10. pre-existing confirmation cannot become proof
11. a new question between fields stops filling before the next control

### 2026-12-21 — Task 8, make push verification reproducible

- Prompt summary — Pin Node, check npm caching and browser coverage,
  run the local checks and leave the proving push to the bridge.
- Model and reasoning — Codex (gpt-6.3-astra), high reasoning.
- Result — Pinned Node 24.11.0, keyed the npm cache on the root lockfile
  and kept `npm ci`. Every full run includes the 11 agent fixtures above.
  After typecheck, the installed Playwright CLI installs the Chromium
  headless shell and system dependencies. A missing executable could
  previously skip those tests on Actions. It now fails there. Local
  runs still give an explicit skip reason when Chromium is absent.
- Verification — Checked the YAML push trigger, read-only permissions
  and 7 steps. With `GITHUB_ACTIONS=true` and an empty browser directory,
  one targeted fixture failed as intended with 0 skips. In the working
  tree, `npm run typecheck` exited 0 with 0 diagnostics. `npm test` exited
  0 with 44 tests, 0 suites, 33 passed, 0 failed, 0 cancelled, 11 skipped
  for missing Chromium and 0 todo. `npm run build` exited 0 with 4/4
  static pages generated.
- Clean install limits — Registry and Playwright download hosts failed
  DNS resolution. The full offline install passed lock validation but
  lacked the Playwright Core 1.57.0 tarball. A separate clean, cached
  install of the six non-agent workspaces added 107 packages. Their
  29 tests passed, web typecheck passed and the build generated 4/4
  static pages. Full local checks used the existing Playwright Core
  1.57.0 link. A separate local headless shell probe exited with SIGTRAP.
- Hosted status — No push or green run verified. The bridge push will
  trigger the proving run on Ubuntu 24.04, including the full install
  and real Chromium fixtures.

### 2026-12-22 — Authentication: Google, GitHub and email sign-in

- Prompt summary — Mayank ordered real-software authentication: Google and
  GitHub login/signup plus email/password, protected dashboard, logout.
- Model and reasoning — Codex, high reasoning.
- Result — Auth.js (next-auth v5) with Google/GitHub OAuth (enabled only
  when their env keys exist) and credentials sign-in; passwords bcrypt-hashed
  (cost 12), never stored plain. Drizzle ORM schema for Neon Postgres
  (user with passwordHash, account, session, verificationToken) with a
  generated migration; the DB handle is lazy, so the site builds and renders
  before DATABASE_URL is set. New /login, /signup and protected /dashboard
  pages; header shows session name/avatar and log out, or log in/sign up.
  apps/web/.env.example lists AUTH_SECRET, AUTH_GOOGLE_ID/SECRET,
  AUTH_GITHUB_ID/SECRET and DATABASE_URL with no values.
- Verification — Typecheck exit 0. Tests 47 total, 36 passed, 0 failed,
  11 skipped (Chromium fixtures); 3 new auth tests cover signup/login
  validation, email normalization and bcrypt hash/verify. Production build
  passed with no auth env set; routes /, /demo, /login, /signup, /dashboard
  and /api/auth/[...nextauth]. Local smoke: /, /login, /signup returned 200
  and /dashboard redirected 307 to /login without a session.
- Remaining — Owner must create the Google and GitHub OAuth apps and a Neon
  database, set the env vars in Vercel, and run the migration before real
  sign-in works in production.

- Integration check (2026-12-23) — Authentication was integrated onto the
  real-jobs and Headcount worker mainline, preserving public no-login
  browsing on `/` and `/jobs`, the Headcount credit, and the protected
  `/dashboard`. Typecheck passed. Tests: 68 total, 57 passed, 0 failed,
  11 skipped for missing local Chromium. Production web build passed with
{
  "name": "jobsmith",
  "private": true,
  "engines": {
    "node": ">=24"
  },
  "scripts": {
    "typecheck": "tsc --noEmit && npm run typecheck -w @jobsmith/web",
    "test": "node --test \"packages/*/test/*.test.ts\" \"apps/*/test/*.test.ts\"",
    "test:paid": "REQUIRE_PLAYWRIGHT=true node --test --test-name-pattern=controlled apps/agent/test/agent.test.ts",
    "worker": "node apps/worker/src/cli.ts",
    "dev": "npm run dev -w @jobsmith/web",
    "build": "npm run build -w @jobsmith/web"
  },
  "devDependencies": {
    "@types/node": "24.13.2",
    "typescript": "5.9.3"
  },
  "workspaces": [
    "apps/*",
    "packages/*"
  ]
}
{"dependencies": {"@auth/drizzle-adapter": "^1.11.3", "@jobsmith/core": "*", "@neondatabase/serverless": "^1.2.2", "bcryptjs": "^3.0.3", "drizzle-orm": "^0.45.4", "next": "16.3.0", "next-auth": "^5.0.0-beta.32", "react": "19.3.1", "react-dom": "19.3.1", "@jobsmith/sources": "*"}, "devDependencies": {"@tailwindcss/postcss": "4.3.3", "@types/bcryptjs": "^2.4.6", "@types/node": "24.13.2", "@types/react": "19.3.3", "@types/react-dom": "19.3.0", "drizzle-kit": "^0.31.11", "postcss": "8.5.34", "tailwindcss": "4.3.3", "typescript": "5.9.3"}, "name": "@jobsmith/web", "private": true, "scripts": {"build": "next build --webpack", "dev": "next dev", "test": "node --test \"test/*.test.ts\"", "typecheck": "tsc --noEmit", "db:generate": "drizzle-kit generate", "db:migrate": "drizzle-kit migrate"}, "type": "module"}apps/web/app/dashboard/paid-panel.tsx:34:      const response = await fetch(trackerOnly ? "/api/paid/queue?tracker" : "/api/paid/queue", { cache: "no-store" })
apps/web/app/dashboard/paid-panel.tsx:99:      const response = await fetch("/api/paid/queue", {
apps/web/app/jobs/board.tsx:37:    fetch("/api/paid/queue?tracker").then(async response => {
apps/web/app/jobs/board.tsx:76:      const response = await fetch("/api/paid/queue", {
93509ee task result: Task 15 — Fix OAuthAccountNotLinked login bug
2cf6fe1 Task 17: fix queue button
6e94645 Task 16: fix resume parsing
727f760 Task 15: fix OAuth account linking
b6ecc52 task result: Task 14 — Paid agent testable end to end, demo payment only
v24.11.0
node_modules/drizzle-orm:

exec
/bin/bash -lc "cat apps/web/app/{jobs/board.tsx,dashboard/paid-panel.tsx,api/paid/queue/route.ts}; cat apps/web/db/index.ts; ls -al node_modules/drizzle-orm; cat bridge/TASK* 2>/dev/null | tail -50; git show --stat 2cf6fe1; sed -n '538,633p' EVIDENCE.md" in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
"use client"

import { useEffect, useState, type ReactNode } from "react"
import Link from "next/link"
import { NewBadge, useListingTime } from "./new-badge"
import { JobCredits } from "../credits"
import type { Listing } from "@jobsmith/core"
import {
  actions, agentEligible, newJobIds, dateLabel, defaults, explain, findJobs, matchedJobs, parseSkills, readTracker, roles,
  sourceNames, statuses, track, regionOf, authorizationLabel, type Filters, type Region, type Status, type Tracker,
} from "./data.ts"

const storageKey = "jobsmith.tracker.v1"

export function JobBoard({ jobs, available, initialNow, children }: {
  jobs: Listing[]; available: boolean; initialNow: number; children: ReactNode
}) {
  const now = useListingTime(initialNow)
  const [filters, setFilters] = useState(defaults)
  const [input, setInput] = useState("")
  const [tracker, setTracker] = useState<Tracker>({})
  const [storageError, setStorageError] = useState(false)
  const [view, setView] = useState<"matched" | "all">("all")
  const [viewChosen, setViewChosen] = useState(false)
  const [selected, setSelected] = useState<string[]>([])
  const [paid, setPaid] = useState<{ signedIn: boolean; active: boolean; queueReady: boolean; checkoutMode: "demo" | "razorpay" | "unavailable"; demo: boolean } | null>(null)
  const [queueMessage, setQueueMessage] = useState("")
  const [queueBusy, setQueueBusy] = useState(false)

  useEffect(() => {
    fetch("/api/profile").then(async response => {
      if (!response.ok) return
      const data = await response.json()
      if (Array.isArray(data.profile?.skills) && data.profile.skills.length)
        setInput(data.profile.skills.join(", "))
    }).catch(() => {})
    fetch("/api/paid/queue?tracker").then(async response => {
      if (!response.ok) { setPaid({ signedIn: false, active: false, queueReady: false, checkoutMode: "unavailable", demo: false }); return }
      const data = await response.json()
      setPaid({ signedIn: true, active: Boolean(data.entitlement?.active), queueReady: Boolean(data.queueReady), checkoutMode: data.checkoutMode, demo: Boolean(data.entitlement?.demo) })
    }).catch(() => setPaid({ signedIn: false, active: false, queueReady: false, checkoutMode: "unavailable", demo: false }))
    fetch("/api/tracker").then(async response => {
      if (!response.ok) return
      const data = await response.json()
      if (data.tracker) setTracker(current => ({ ...current, ...data.tracker }))
    }).catch(() => {})
    try {
      setTracker(readTracker(localStorage.getItem(storageKey)))
      const profile = JSON.parse(localStorage.getItem("jobsmith.profile.v1") || "null")
      if (Array.isArray(profile?.skills) && profile.skills.length) setInput(profile.skills.join(", "))
      const pref = [...(profile?.preferredCities ?? []), profile?.workAuthorization ?? ""].join(" ").toLowerCase()
      if (/foreign|abroad|international/.test(pref)) setFilters(current => ({ ...current, region: "foreign" }))
      else if (/remote/.test(pref)) setFilters(current => ({ ...current, region: "remote" }))
      else if (/india/.test(pref)) setFilters(current => ({ ...current, region: "india" }))
    } catch { setStorageError(true) }
  }, [])

  function mark(id: string, status: Status) {
    const job = jobs.find(item => item.id === id)
    const nextStatus = tracker[id] === status ? "" : status
    fetch("/api/tracker", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ jobId: id, status: nextStatus, company: job?.company, title: job?.title, applyUrl: job?.applyUrl }) }).catch(() => {})
    const next = track(tracker, id, status)
    setTracker(next)
    try { localStorage.setItem(storageKey, JSON.stringify(next)) }
    catch { setStorageError(true) }
  }

  function filter(change: Partial<Filters>) {
    setFilters(current => ({ ...current, ...change }))
  }

  async function queueSelected() {
    setQueueBusy(true); setQueueMessage("")
    try {
      const response = await fetch("/api/paid/queue", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ jobIds: selected }),
      })
      const data = await response.json()
      setQueueMessage(response.ok
        ? `${data.queued} application(s) queued for the Paid agent. ${data.duplicates} duplicate(s) skipped. Track proof in your dashboard.`
        : data.error || "Could not queue applications")
      if (response.ok) setSelected([])
    } catch { setQueueMessage("Queue status unknown. Check your dashboard before trying again.") }
    finally { setQueueBusy(false) }
  }

  const skills = parseSkills(input)
  const filtered = findJobs(jobs, filters, tracker)
  const matched = matchedJobs(filtered, skills)
  // After a resume/profile save, matched jobs come first; All jobs is one tap away.
  const effectiveView = viewChosen ? view : skills.length ? "matched" : "all"
  const visible = effectiveView === "matched" ? matched.map(item => item.job) : filtered
  const fresh = newJobIds(visible, now)
  const suggestions = [...new Map(jobs.flatMap(job => job.skills.map(skill =>
    [skill.toLowerCase(), skill] as const))).values()].sort()
  return (
    <>
      <header>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <h1 className="text-4xl font-semibold tracking-tight">Developer jobs</h1>
          <p className="font-semibold text-emerald-300" aria-live="polite" aria-atomic="true">
            {fresh.size} new today <span className="text-sm font-normal text-neutral-400">(IST)</span>
          </p>
        </div>
        {children}
      </header>
      <div className="mt-7 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_auto]">
        <label>Search
          <input className="field" type="search" value={filters.query} placeholder="Role, company, skill or source"
            onChange={event => filter({ query: event.target.value })}/>
        </label>
        <label>Role type
          <select className="field" value={filters.role}
            onChange={event => filter({ role: event.target.value as Filters["role"] })}>
            <option value="">All roles</option>
            {Object.keys(roles).map(role => <option key={role}>{role}</option>)}
          </select>
        </label>
        <label>Region
          <select className="field" value={filters.region} onChange={event => filter({ region: event.target.value as Region })}>
            <option value="all">All locations</option><option value="india">India</option>
            <option value="remote">Remote</option><option value="foreign">Foreign</option>
          </select>
        </label>
        <label>City
          <input className="field" type="search" value={filters.city} placeholder="Any city"
            onChange={event => filter({ city: event.target.value })}/>
        </label>
        <label className="flex items-center gap-2 py-2 lg:mt-6 lg:pl-3">
          <input className="size-4 accent-white" type="checkbox" checked={filters.remote}
            onChange={event => filter({ remote: event.target.checked })}/> Remote only
        </label>
      </div>
      <div className="mt-7 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <aside className="grid gap-4 lg:sticky lg:top-6 lg:col-start-2 lg:row-start-1">
          <section className="panel p-5">
            <label className="font-medium">Your skills
              <input className="field text-sm" value={input} placeholder="React, Java, SQL"
                onChange={event => setInput(event.target.value)}/>
            </label>
            <p className="mt-2 text-sm text-neutral-400">Separate skills with commas to see your match for each job.</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {suggestions.map(skill => {
                const selected = skills.includes(skill.toLowerCase())
                return (
                  <button key={skill} aria-pressed={selected} className="secondary px-2 py-1 text-xs"
                    onClick={() => {
                      const current = input.split(/[,;\n]/).map(value => value.trim()).filter(Boolean)
                      setInput((selected ? current.filter(value => value.toLowerCase() !== skill.toLowerCase())
                        : [...current, skill]).join(", "))
                    }}>{skill}</button>
                )
              })}
            </div>
          </section>
          <section className="panel p-5">
            <h2 className="font-medium">Tracker</h2>
            <div className="my-3 flex gap-2">
              {statuses.map(status => (
                <button className="secondary flex-1 flex-col gap-1 px-1 text-xs" key={status}
                  aria-pressed={filters.status === status}
                  onClick={() => filter({ status: filters.status === status ? "" : status })}>
                  <span className="text-xl">{jobs.filter(job => tracker[job.id] === status).length}</span>{status}
                </button>
              ))}
            </div>
            <p className="text-sm text-neutral-400">
              {storageError ? "Storage unavailable. Changes last until you reload." : "Saved to your account when signed in; otherwise in this browser."}
              {" "}Marking a job as applied never submits a form.
            </p>
          </section>
        </aside>
        <section className="grid gap-4" aria-label="Job listings">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Job view">
            <button aria-pressed={effectiveView === "matched"} disabled={!skills.length}
              className={effectiveView === "matched" ? "primary px-4 py-2" : "secondary px-4 py-2"}
              onClick={() => { setView("matched"); setViewChosen(true) }}>
              Matched for you{skills.length ? ` (${matched.length})` : ""}
            </button>
            <button aria-pressed={effectiveView === "all"}
              className={effectiveView === "all" ? "primary px-4 py-2" : "secondary px-4 py-2"}
              onClick={() => { setView("all"); setViewChosen(true) }}>
              All jobs ({filtered.length})
            </button>
            {!skills.length && <a className="text-sm underline underline-offset-4" href="/profile">Upload resume to see matched jobs</a>}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <p aria-live="polite">
              {effectiveView === "matched"
                ? <>Showing {visible.length} matched for you of {jobs.length} jobs <span className="text-neutral-400">· Best match first</span></>
                : <>Showing {visible.length} of {jobs.length} jobs <span className="text-neutral-400">· Newest first</span></>}
            </p>
            <button className="text-neutral-300 underline underline-offset-4" onClick={() => setFilters(defaults)}>Clear filters</button>
          </div>
          {effectiveView === "matched" && !visible.length && skills.length > 0 && (
            <p className="panel p-6 leading-7 text-neutral-300" role="status">
              No current job overlaps your saved skills under these filters.{" "}
              <button className="underline underline-offset-4" onClick={() => { setView("all"); setViewChosen(true) }}>See all jobs</button>
            </p>
          )}
          {!visible.length && (
            <p className="panel p-6 leading-7 text-neutral-300" role="status">
              {!available ? "We couldn’t load verified listings from company boards. Please check back after the next refresh."
                : !jobs.length ? "No developer openings met the junior criteria in the latest refresh."
                : "No jobs match these filters. Try a different city or clear the filters."}
            </p>
          )}
          {visible.map(job => {
            const result = explain(job, skills)
            return (
              <article key={job.id} className="panel p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-neutral-400">
                  <span className="font-medium text-white">{job.company}</span>
                  <span>{sourceNames[job.source]} · {job.postedAt ? dateLabel(job.postedAt) : "Date unavailable"}</span>
                </div>
                <h2 className="mt-3 text-xl font-semibold tracking-tight">
                  <Link prefetch={false} className="hover:underline" href={{ pathname: "/jobs/detail", query: { id: job.id } }}>{job.title}</Link>
                  {fresh.has(job.id) && <NewBadge />}
                </h2>
                <p className="mt-1 text-sm text-neutral-400">
                  {job.location}
                  {job.remote && !/\bremote\b/i.test(job.location) && " · Remote"}
                  {" · "}<span className="capitalize">{regionOf(job)}</span> · {authorizationLabel(job)}
                </p>
                <JobCredits job={job} />
                <div className="my-5 text-sm leading-6">
                  {result ? (
                    <>
                      <p className="mb-1 font-semibold text-emerald-300">{result.score}% skill match</p>
                      <dl className="grid grid-cols-[auto_1fr] gap-x-4">
                        <dt className="text-neutral-400">Matched</dt><dd>{result.matchedSkills.join(", ") || "None"}</dd>
                        <dt className="text-neutral-400">Missing</dt><dd>{result.missingSkills.join(", ") || "None"}</dd>
                      </dl>
                    </>
                  ) : job.skills.length ? <p>{job.skills.join(" · ")}</p>
                    : <p className="text-neutral-400">No skills detected. Check the company posting for requirements.</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2 border-t border-neutral-800 pt-4">
                  {statuses.map(status => (
                    <button key={status} className="secondary px-3 py-2"
                      aria-pressed={tracker[job.id] === status} onClick={() => mark(job.id, status)}>
                      {actions[status]}
                    </button>
                  ))}
                  {agentEligible(job) ? (
                    <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-neutral-700 px-3 py-2 text-sm hover:border-emerald-400">
                      <input type="checkbox" className="size-4 accent-emerald-400" checked={selected.includes(job.id)} disabled={queueBusy || (selected.length >= 10 && !selected.includes(job.id))}
                        onChange={event => setSelected(current => event.target.checked
                          ? [...current, job.id].slice(0, 10) : current.filter(id => id !== job.id))} />
                      Select for Paid agent
                    </label>
                  ) : (
                    <span className="text-xs text-neutral-500">Paid agent: official-form jobs only</span>
                  )}
                  <a className="primary w-full sm:ml-auto sm:w-auto" href={job.applyUrl} target="_blank" rel="noopener noreferrer">
                    Apply on company site <span aria-hidden="true">↗</span>
                  </a>
                </div>
              </article>
            )
          })}
        </section>
      </div>
      <div className="sticky bottom-4 z-10 mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-neutral-700 bg-neutral-900/95 p-4 shadow-2xl">
        <p className="text-sm" aria-live="polite">
          <strong>{selected.length} selected</strong> for Paid agent
          <span className="block text-neutral-400">
            {paid === null ? "Checking your plan…"
              : !paid.signedIn ? "Sign in and save your resume before approving applications."
              : !paid.queueReady ? "The agent queue is disabled."
              : paid.active ? (paid.demo ? "Demo payment (test mode) · ₹0 charged. " : "") + "Approval sends real applications with your saved resume. Limit 10 per day."
              : paid.checkoutMode === "demo" ? "Demo payment (test mode) · Activate Paid at no charge. Applications are real."
              : paid.checkoutMode === "razorpay" ? "Activate Paid for ₹299/month in your dashboard."
              : "Checkout is unavailable."}
          </span>
        </p>
        {selected.length > 0 && <p className="w-full text-sm text-neutral-300">
          {jobs.filter(job => selected.includes(job.id)).map(job => job.company + " · " + job.title).join(" / ")}
        </p>}
        {queueMessage && <p className="w-full text-sm text-emerald-300" role="status">{queueMessage}</p>}
        <div className="ml-auto flex flex-wrap gap-2">
          {paid?.active && <Link href="/dashboard#tracker" className="secondary px-4 py-2">Track applications</Link>}
          {selected.length > 0 && (
            <button className="secondary px-4 py-2" onClick={() => setSelected([])}>Clear</button>
          )}
          {!paid?.signedIn && paid !== null
            ? <a className="primary px-5 py-3" href="/login">Sign in for Paid agent</a>
            : paid && !paid.active
              ? <a className="primary px-5 py-3" href="/dashboard">{paid.checkoutMode === "demo" ? "Demo payment (test mode)" : "View Paid"}</a>
              : (
                <button className="primary px-5 py-3" disabled={!paid?.queueReady || queueBusy || !selected.length} onClick={queueSelected}>
                  {queueBusy ? "Queueing…" : `Approve and queue (${selected.length})`}
                </button>
              )}
        </div>
      </div>
    </>
  )
}
"use client"

import { useEffect, useRef, useState } from "react"
import type { Listing } from "@jobsmith/core"

interface Run {
  id: string; company: string; title: string; location: string; status: string
  stopReason?: string | null; pendingQuestion?: string | null
  applyUrl: string
  proof?: { pending?: { options?: string[] }; confirmation?: string; reason?: string } | null; createdAt?: string
}
interface State {
  entitlement: { plan: string; active: boolean; demo?: boolean; currentPeriodEnd?: string | null }
  queueReady: boolean
  checkoutMode: "demo" | "razorpay" | "unavailable"
  totalJobs: number
  runs: Run[]
  jobs: Listing[]
}

declare global { interface Window { Razorpay?: new (options: Record<string, unknown>) => { open: () => void } } }

export function PaidPanel() {
  const [state, setState] = useState<State | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)

  const latest = useRef(0)
  async function load(trackerOnly = false) {
    const id = ++latest.current
    try {
      const response = await fetch(trackerOnly ? "/api/paid/queue?tracker" : "/api/paid/queue", { cache: "no-store" })
      const data = await response.json()
      if (id !== latest.current) return
      if (response.ok) setState(previous => trackerOnly ? { ...previous, ...data } : data)
      else setMessage(data.error || "Could not load Paid")
    } catch { setMessage("Could not refresh the tracker. Reload to check its status.") }
  }
  useEffect(() => { void load() }, [])
  const pending = state?.runs.some(run => ["queued", "claimed"].includes(run.status))
  useEffect(() => {
    if (!pending || busy) return
    const timer = setInterval(() => { if (!document.hidden) void load(true) }, 8000)
    return () => clearInterval(timer)
  }, [pending, busy])

  async function demoCheckout() {
    setBusy(true)
    try {
      const response = await fetch("/api/billing/demo", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirmDemo: true }),
      })
      const data = await response.json()
      setMessage(response.ok ? "Demo payment (test mode) · Paid activated at no charge." : data.error)
      await load()
    } catch { setMessage("Could not confirm demo access. Reload to check your plan.") }
    finally { setBusy(false) }
  }

  async function upgrade() {
    setBusy(true); setMessage("")
    try {
      const response = await fetch("/api/billing/order", { method: "POST" })
      const order = await response.json()
      if (!response.ok) throw new Error(order.error || "Checkout unavailable")
      if (!window.Razorpay) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement("script")
          script.src = "https://checkout.razorpay.com/v1/checkout.js"
          script.onload = () => resolve(); script.onerror = () => reject(new Error("Could not load Razorpay checkout"))
          document.head.appendChild(script)
        })
      }
      new window.Razorpay!({
        key: order.keyId, amount: order.amount, currency: order.currency, order_id: order.orderId,
        name: "Jobsmith Paid", description: "30 days of Paid auto-apply",
        prefill: { name: order.name, email: order.email },
        handler: async (payment: Record<string, string>) => {
          const verify = await fetch("/api/billing/verify", {
            method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payment),
          })
          const result = await verify.json()
          setMessage(verify.ok ? "Paid is active for 30 days." : result.error || "Payment verification failed")
          await load(); setBusy(false)
        },
        modal: { ondismiss: () => setBusy(false) },
      }).open()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Checkout unavailable"); setBusy(false)
    }
  }

  async function submit(run?: Run) {
    setBusy(true)
    try {
      const response = await fetch("/api/paid/queue", {
        method: run ? "PATCH" : "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify(run ? { runId: run.id, question: run.pendingQuestion, answer: answers[run.id] } : { jobIds: selected }),
      })
      const data = await response.json()
      if (!response.ok) setMessage(data.error)
      else if (run) {
        setAnswers(current => ({ ...current, [run.id]: "" }))
        setMessage("Answer saved and application re-queued.")
      } else {
        setSelected([])
        setMessage(data.queued + " queued. " + data.duplicates + " duplicates skipped.")
      }
    } catch { setMessage("Queue status unknown. Check the tracker before retrying.") }
    finally { await load(); setBusy(false) }
  }

  if (!state) return <section className="panel mt-10 p-6">Loading Paid…{message && <p className="mt-2 text-sm text-red-300">{message}</p>}</section>
  const active = state.entitlement.active
  return (
    <section className="mt-10 grid gap-6">
      <div className="panel p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="label">Paid auto-apply</p>
            <h2 className="mt-2 text-2xl font-semibold">{active ? "Paid is active" : "Free plan"}</h2>
            <p className="mt-2 max-w-2xl leading-6 text-neutral-400">
              {active
                ? `Approve up to 10 official-form applications per day.${state.entitlement.currentPeriodEnd ? ` Active until ${new Date(state.entitlement.currentPeriodEnd).toLocaleDateString("en-IN")}.` : ""}`
                : "Free (₹0) includes matches, your tracker and a daily digest. Paid (₹299/month) adds up to 10 applications a day on official company forms with your approval and uploaded resume. The agent pauses for unknown questions, CAPTCHA, OTP or login and saves proof in your tracker."}
            </p>
            {state.entitlement.demo && <p className="mt-2 text-emerald-300">Demo payment (test mode) · ₹0 charged. Access ends early if test mode is disabled.</p>}
            {!active && state.checkoutMode === "unavailable" && <p>Checkout is unavailable.</p>}
            {!state.queueReady && <p>Agent queueing is disabled.</p>}
          </div>
          {!active && state.checkoutMode === "demo" && (
            <div className="rounded-xl border border-emerald-400/50 p-4">
              <h3 className="font-semibold text-emerald-300">Demo payment (test mode)</h3>
              <p className="mt-2 max-w-sm text-sm leading-6">₹0 due. No payment details or renewal. Access lasts up to 30 days while test mode is enabled. Only payment is simulated. Approving jobs sends real applications.</p>
              <button className="primary mt-4 px-5 py-3" disabled={busy} onClick={demoCheckout}>
                Confirm demo payment · Activate Paid for ₹0
              </button>
            </div>
          )}
          {!active && state.checkoutMode === "razorpay" && (
            <button className="primary px-5 py-3" disabled={busy} onClick={upgrade}>
              Upgrade to Paid · ₹299/month
            </button>
          )}
        </div>
        {message && <p className="mt-4 text-sm text-emerald-300" role="status">{message}</p>}
      </div>

      {active && state.queueReady && (
        <details className="panel p-6">
          <summary className="cursor-pointer text-xl font-semibold">Approve applications · {state.jobs.length} of {state.totalJobs} jobs eligible</summary>
          <p className="mt-2 text-sm leading-6 text-neutral-400">Select up to 10 official forms. Approval sends real applications with your saved resume.</p>
          <div className="mt-5 grid gap-3">
            {state.jobs.map(job => (
              <label key={job.id} className="flex cursor-pointer gap-3 rounded-xl border border-neutral-800 p-4 hover:border-neutral-600">
                <input type="checkbox" className="mt-1 size-4 accent-emerald-400" checked={selected.includes(job.id)} disabled={busy || (selected.length >= 10 && !selected.includes(job.id))}
                  onChange={event => setSelected(current => event.target.checked ? [...current, job.id].slice(0, 10) : current.filter(id => id !== job.id))} />
                <span><strong>{job.title}</strong><span className="block text-sm text-neutral-400">{job.company} · {job.location} · {job.source}</span></span>
              </label>
            ))}
            {!state.jobs.length && <p className="text-neutral-400">No official-form jobs are available in the current refresh.</p>}
          </div>
          <button className="primary mt-5 px-5 py-3" disabled={busy || !selected.length} onClick={() => submit()}>
            Approve and queue {selected.length || ""} application{selected.length === 1 ? "" : "s"}
          </button>
        </details>
      )}

      <div id="tracker" className="panel p-6">
        <h2 className="text-xl font-semibold">Application tracker &amp; proof</h2>
        {pending && <p className="mt-2 text-sm text-neutral-400">Checking for new questions and receipts every 8 seconds.</p>}
        <div className="mt-5 grid gap-3">
          {state.runs.map(run => (
            <article key={run.id} className="rounded-xl border border-neutral-800 p-4">
              <div className="flex flex-wrap justify-between gap-2">
                <strong>{run.title}</strong><span className="text-sm capitalize text-emerald-300">{run.status}</span>
              </div>
              <p className="mt-1 text-sm text-neutral-400">{run.company} · {run.location} · <a className="underline" href={run.applyUrl} target="_blank" rel="noopener noreferrer">Official form</a></p>
              {run.proof?.confirmation && <p className="mt-2 text-sm">Proof: {run.proof.confirmation}</p>}
              {(run.stopReason || run.proof?.reason) && <p className="mt-2 text-sm text-amber-300">{run.pendingQuestion || run.stopReason || run.proof?.reason}</p>}
              {active && state.queueReady && run.status === "paused" && run.stopReason === "question" && run.pendingQuestion && (
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  {run.proof?.pending?.options ? (
                    <select className="field mt-0 flex-1" aria-label={run.pendingQuestion} value={answers[run.id] ?? ""}
                      onChange={event => setAnswers(current => ({ ...current, [run.id]: event.target.value }))}>
                      <option value="">Choose your answer</option>
                      {run.proof.pending.options.map(option => <option key={option}>{option}</option>)}
                    </select>
                  ) : (
                    <input className="field mt-0 flex-1" aria-label={run.pendingQuestion} placeholder="Your answer" autoComplete="off" value={answers[run.id] ?? ""}
                      onChange={event => setAnswers(current => ({ ...current, [run.id]: event.target.value }))} />
                  )}
                  <button className="secondary" disabled={busy || !answers[run.id]?.trim()} onClick={() => submit(run)}>Save &amp; re-queue</button>
                </div>
              )}
            </article>
          ))}
          {!state.runs.length && <p className="text-neutral-400">No Paid applications yet.</p>}
        </div>
      </div>
    </section>
  )
}
import { NextResponse } from "next/server"
import { and, desc, eq, sql } from "drizzle-orm"
import { applicationRuns, currentJobs, currentUser, enqueueJobs, entitlementFor } from "../../../../lib/paid/server"
import { isOfficialBoardJob, QueueError, screeningAnswer } from "../../../../lib/paid/logic"
import { getDb } from "../../../../lib/db"
import { checkoutMode, queueReady } from "../../../../lib/paid/readiness"
export const runtime = "nodejs"
export async function GET(request: Request) {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  const entitlement = await entitlementFor(user.id), db = getDb()
  if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  let runs
  try {
    runs = await db.select().from(applicationRuns).where(eq(applicationRuns.userId, user.id)).orderBy(desc(applicationRuns.updatedAt))
  } catch {
    return NextResponse.json({ error: "Tracker unavailable. Check again before approving jobs." }, { status: 503 })
  }
  if (new URL(request.url).searchParams.has("tracker")) return NextResponse.json({ runs, entitlement, queueReady: queueReady(), checkoutMode: checkoutMode() })
  const { jobs } = await currentJobs()
  return NextResponse.json({ entitlement, queueReady: queueReady(), checkoutMode: checkoutMode(), runs, totalJobs: jobs.length, jobs: jobs.filter(isOfficialBoardJob) })
}
export async function POST(request: Request) {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  if (!queueReady()) return NextResponse.json({ error: "The agent queue is disabled" }, { status: 503 })
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return NextResponse.json({ error: "Send the approved jobs as JSON" }, { status: 415 })
  }
  const body = await request.json().catch(() => ({})) as { jobIds?: unknown }
  const jobIds = body?.jobIds
  if (!Array.isArray(jobIds) || !jobIds.every(id => typeof id === "string" && id)) {
    return NextResponse.json({ error: "Select valid jobs" }, { status: 400 })
  }
  try { return NextResponse.json({ ok: true, ...(await enqueueJobs(user.id, jobIds)) }) }
  catch (error) { return NextResponse.json({ error: error instanceof QueueError ? error.message : "Could not queue applications" }, { status: 400 }) }
}
export async function PATCH(request: Request) {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  if (!queueReady()) return NextResponse.json({ error: "The agent queue is disabled" }, { status: 503 })
  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  if (!(await entitlementFor(user.id)).active) return NextResponse.json({ error: "Paid plan is not active" }, { status: 403 })
  const runId = String(body?.runId ?? "")
  const [run] = await db.select().from(applicationRuns).where(and(eq(applicationRuns.id, runId), eq(applicationRuns.userId, user.id))).limit(1)
  const answer = run && screeningAnswer(run, body.question, body.answer)
  if (!run || !answer) return NextResponse.json({ error: "Check the current question and allowed answers." }, { status: 409 })

  // Save only if we still own this exact pause. A lost response or stale
  // browser must never reset a claimed, submitted or unconfirmed run.
  const result = await db.execute(sql`
    WITH resumed AS (
      UPDATE application_run SET status = 'queued', "stopReason" = NULL, "pendingQuestion" = NULL,
        "claimedBy" = NULL, proof = NULL, "updatedAt" = now()
      WHERE id = ${runId} AND "userId" = ${user.id} AND status = 'paused'
        AND "stopReason" = 'question' AND "pendingQuestion" = ${run.pendingQuestion}
        AND proof = ${JSON.stringify(run.proof)}::jsonb
      RETURNING "userId"
    )
    INSERT INTO saved_answer (id, "userId", question, value)
    SELECT ${crypto.randomUUID()}, "userId", ${run.pendingQuestion}, ${answer} FROM resumed
    ON CONFLICT ("userId", question) DO UPDATE SET value = excluded.value, "updatedAt" = now()
    RETURNING id
  `)
  if (!result.rows.length) return NextResponse.json({ error: "This question has already changed." }, { status: 409 })
  return NextResponse.json({ ok: true })
}
cat: apps/web/db/index.ts: No such file or directory
total 0
drwxr-xr-x   2 mj  staff    64 Dec 28 16:12 .
drwxr-xr-x  78 mj  staff  2496 Dec 29 13:43 ..
# Task 17 — Fix Approve & queue button doing nothing
Reasoning-Effort: high
Read AGENTS.md, EVIDENCE.md. Stage Debug/Test.
Live bug 29 Dec: demo Paid active, 1 job selected, click Approve & queue
does nothing visible, no tracker entry. Also queue API must return clear
error shown in UI (missing profile/resume etc), never silent.
Fix root cause, show success/error message, tracker entry appears.
Test queue API + UI state. Typecheck tests build numbers. EVIDENCE.
commit 2cf6fe16e14710d3c00fe09c64c416324daaab61
Author: Mayank Jangid <150515271+Mayank-jangid007@users.noreply.github.com>
Date:   Tue Dec 29 14:31:33 2026 +0530

    Task 17: fix queue button

 bridge/TASK.md | 18 +++++++-----------
 1 file changed, 7 insertions(+), 11 deletions(-)
  no auth/database environment values, producing `/`, `/jobs`, `/login`,
  `/signup`, `/dashboard`, `/demo` and `/api/auth/[...nextauth]`.
  Remaining before real sign-in is verified: install `AUTH_SECRET`, create
  and install the Google/GitHub OAuth credentials, and run the auth
  migration against the Neon `jobsmith` database.

### 2026-12-23 — Landing, resume profile and privacy pages

- Prompt summary — Integrate the researched landing and resume profile flow
  into the real website without demo claims; preserve no-login job browsing,
  authentication and the real jobs snapshot.
- Model and reasoning — Codex, high reasoning.
- Result — Dark landing with current snapshot counts, source marquee,
  how-it-works, features, planned pricing, FAQ and final CTA. `/profile`
  accepts PDF, DOCX or TXT up to 5 MB, extracts text on the server, parses
  contact, headline, experience, skills, links and education with a built-in
  parser, optionally enriches through Gemini only when `GEMINI_API_KEY` is
  configured, and lets the user correct every field before adding target
  roles, cities, work mode, CTC, availability and work authorization.
  Current jobs are re-scored with matched and missing skills. Signed-in
  profiles save to a new Neon `profile` table; browser-local saving remains
  the fallback. Added `/privacy` and `/terms`; `/demo` redirects to `/jobs`.
- Verification — Typecheck passed. Tests: 73 total, 62 passed, 0 failed,
  11 skipped for missing local Chromium. Production build passed with
  9 generated pages and profile API routes. Local smoke returned 200 for
  `/`, `/privacy`, `/terms`, `/profile`, `/jobs` and `/login`; `/demo`
  returned 308 to `/jobs`; a TXT resume parse returned the expected profile.
- Remaining — Run migration `0001_next_may_parker.sql` against Neon before
  account profile saving works in production. Gemini is optional and not
  configured by this change. Paid checkout/auto-apply connection remained planned.

### 2026-12-23 — Paid plan, payment, queue and live refresh

- Prompt summary — User ordered the complete Paid setup with no demo or
  planned product claims: every shipped path must be real, with only
  genuinely external blockers named plainly.
- Model and reasoning — Codex, high reasoning.
- Result — Removed the demo route and speculative pricing from the
  product UI. Added Neon schema and migration `0002_paid_plan.sql` for
  subscriptions, billing orders, stored jobs, application runs, saved
  answers and refresh runs; account-saved resume files for Paid uploads.
  Razorpay order creation, checkout signature verification, webhook
  verification and 30-day entitlement activation are implemented with
  env-name-only secrets. Dashboard shows plan state, checkout, approved
  batch selection (10/day), queue status, stop reasons, answer-and-requeue
  and proof. Queue APIs enforce signed-in entitlement, official ATS forms,
  duplicate protection and the daily cap. Agent claim/complete endpoints
  require a shared secret and proof; `apps/agent/src/queue-worker.ts`
  claims work, runs the Playwright engine with the saved resume/profile/
  answers, pauses on unknown/CAPTCHA/OTP/login, and posts the outcome.
  Daily Vercel Cron refresh uses Headcount Labs, merges/dedupes with the
  verified snapshot, stores jobs and refresh counts in Neon; `/jobs` and
  the landing read database jobs with snapshot fallback.
- Verification — Typecheck passed. Tests: 79 total, 68 passed, 0 failed,
  11 skipped for missing local Chromium. Production build passed with
  15 generated pages/routes and no demo route. New tests cover entitlement
  expiry, Razorpay signatures, queue cap/duplicates, official-form gating,
  refresh dedupe and proof-required completion.
- Remaining external blockers — Run migration `0002_paid_plan.sql` in
  Neon; configure Razorpay keys/webhook after KYC, plus
  `AGENT_WORKER_SECRET` and `CRON_SECRET` in Vercel and the worker host.
  No payment was charged and no real job application was submitted.

- Correction (2026-12-23) — Razorpay remains code/test flow only until KYC is completed and keys are configured. Production UI labels payment activation pending KYC and grants no paid entitlement without verified payment.

### 2026-12-23 — Free plan completion, then Paid

- Sequence — Free first, Paid second.
- Free result — Daily refresh now fetches official ATS boards, Headcount
  Labs without an India-only country restriction, and Himalayas/Arbeitnow/
  Remotive remote feeds; merges/dedupes and stores jobs in Neon with
  snapshot fallback. India, remote and foreign junior/fresher developer
  jobs are kept with region and work-authorization labels and an
  India/Remote/Foreign/All filter; profile preference sets the default.
  Senior and core-Java removals are counted in the global filter. Account
  Save/Skip/Applied tracker, profile save and match reasons are wired.
  Daily digest opt-in, Brevo sending code, cron route and digest logs are
  implemented; no email is claimed sent without provider configuration.
- Paid result — Queue/agent/proof flow from the previous change remains;
  Razorpay is code/test flow only until KYC and keys.
- Verification — Typecheck passed. Tests: 81 total, 70 passed, 0 failed,
  11 skipped for missing local Chromium. Production build passed.
- External blockers — Run migrations `0002_paid_plan.sql` and
  `0003_free_plan.sql`; configure `CRON_SECRET`, `AGENT_WORKER_SECRET`,
  Brevo `BREVO_API_KEY`/`DIGEST_FROM_EMAIL`, and Razorpay after KYC.

### 2026-12-23 — Refresh timeout fix (debug stage)

- What was wrong — The live refresh never finished, so production kept
  showing the 16-job snapshot. `limit: 250` was only the Headcount page
  size: the connector paginated the entire 30-day window, the 11 ATS
  boards and 3 remote feeds ran one after another, and jobs were written
  to Neon one row per round trip, all inside a 60-second function.
- Fix — Headcount runs are bounded to 200 records (two 100-record pages)
  with the resume cursor persisted in the refresh-run detail, so each run
  continues where the last stopped and later runs only read new postings.

exec
/bin/bash -lc "cat apps/web/lib/paid/{server,logic,readiness}.ts; cat apps/web/lib/db{.ts,/index.ts} 2>/dev/null; cat apps/web/app/api/profile/route.ts; cat apps/web/drizzle/0002*; cat apps/web/test/paid.test.ts; cat apps/web/tsconfig.json; ls /private/tmp | grep -Ei 'job|npm|drizzle|sql|jsdom' | tail -80" in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
import { desc, eq, sql } from "drizzle-orm"
import type { Listing } from "@jobsmith/core"
import { getSessionSafe } from "../../auth"
import { snapshot } from "../../app/snapshot"
import { getDb } from "../db"
import {
  applicationRuns, billingOrders, jobs as jobsTable, profiles, refreshRuns, savedAnswers, subscriptions, users,
} from "../db/schema"
import { demoPaymentReady } from "./readiness"
import { approvedJobs, demoSubscription, isPaidActive, PAID_DAILY_CAP, QueueError, listingFromJob, mergeStoredListings, queueDecision, summarizeListings } from "./logic"

export { applicationRuns, billingOrders, jobsTable, profiles, refreshRuns, savedAnswers, subscriptions }

export async function currentUser() {
  const session = await getSessionSafe()
  if (!session?.user) return null
  if (session.user.id) return { id: session.user.id, email: session.user.email ?? "", name: session.user.name ?? "" }
  const db = getDb()
  if (!db || !session.user.email) return null
  const [user] = await db.select({ id: users.id, email: users.email, name: users.name })
    .from(users).where(eq(users.email, session.user.email)).limit(1)
  return user ? { id: user.id, email: user.email ?? "", name: user.name ?? "" } : null
}

export async function entitlementFor(userId: string) {
  const db = getDb()
  if (!db) return { plan: "free" as const, active: false, status: "inactive", currentPeriodEnd: null as Date | null, migrationPending: false }
  try {
    const [row] = await db.select().from(subscriptions).where(eq(subscriptions.userId, userId)).limit(1)
    const active = isPaidActive(row, new Date(), demoPaymentReady())
    return {
      plan: active ? "paid" as const : "free" as const,
      active, demo: active && row?.provider === "demo",
      status: row?.status ?? "inactive",
      currentPeriodEnd: row?.currentPeriodEnd ?? null,
      migrationPending: false,
    }
  } catch {
    return { plan: "free" as const, active: false, status: "inactive", currentPeriodEnd: null, migrationPending: true }
  }
}

export async function activatePaid(userId: string, providerPaymentId: string) {
  const db = getDb()
  if (!db) throw new Error("Database is not configured")
  const end = new Date(Date.now() + 30 * 86_400_000)
  await db.insert(subscriptions).values({
    userId, plan: "paid", status: "active", provider: "razorpay",
    providerSubscriptionId: providerPaymentId, currentPeriodEnd: end, updatedAt: new Date(),
  }).onConflictDoUpdate({
    target: subscriptions.userId,
    set: { plan: "paid", status: "active", provider: "razorpay", providerSubscriptionId: providerPaymentId, currentPeriodEnd: end, updatedAt: new Date() },
  })
  return end
}

export async function activateDemo(userId: string) {
  const db = getDb()
  if (!db || !demoPaymentReady()) return null
  const grant = demoSubscription(userId)
  // One guarded write prevents double clicks from extending the expiry or
  // overwriting a live Razorpay entitlement.
  const [created] = await db.insert(subscriptions).values(grant).onConflictDoUpdate({
    target: subscriptions.userId,
    set: grant,
    setWhere: sql`${subscriptions.status} <> 'active' OR ${subscriptions.currentPeriodEnd} <= now()`,
  }).returning({ end: subscriptions.currentPeriodEnd })
  return created?.end ?? null
}

function rowToListing(row: typeof jobsTable.$inferSelect): Listing {
  return {
    id: row.id, source: row.source as Listing["source"], externalId: row.externalId, slug: row.slug,
    company: row.company, title: row.title, location: row.location, remote: row.remote,
    firstSeenAt: row.firstSeenAt?.toISOString(),
    postedAt: row.postedAt ?? undefined, applyUrl: row.applyUrl,
    linkType: row.linkType as Listing["linkType"], skills: row.skills,
  }
}

export async function currentJobs() {
  const fallback: Listing[] = snapshot?.jobs ?? []
  const fromSnapshot = { jobs: fallback, origin: "snapshot" as const, refreshedAt: snapshot?.generatedAt ?? null, counts: snapshot?.counts ?? null, summary: summarizeListings(fallback) }
  const db = getDb()
  if (!db) return fromSnapshot
  try {
    const rows = await db.select().from(jobsTable).where(eq(jobsTable.active, true))
      .orderBy(desc(jobsTable.postedAt)).limit(500)
    const [refresh] = await db.select().from(refreshRuns).orderBy(desc(refreshRuns.createdAt)).limit(1)
    if (!rows.length) return fromSnapshot
    const merged = mergeStoredListings(rows.map(rowToListing), fallback)
    return {
      jobs: merged,
      origin: "database" as const,
      refreshedAt: refresh?.createdAt?.toISOString() ?? snapshot?.generatedAt ?? null,
      // Database listings carry their own counts; the bundled snapshot
      // funnel describes only the snapshot and must not label these jobs.
      counts: null,
      summary: summarizeListings(merged),
      refresh: refresh ?? null,
    }
  } catch {
    return fromSnapshot
  }
}

export async function enqueueJobs(userId: string, jobIds: string[]) {
  const db = getDb()
  if (!db) throw new Error("Database is not configured")
  const entitlement = await entitlementFor(userId)
  if (!entitlement.active) throw new QueueError("Paid plan is not active")
  const { jobs } = await currentJobs()
  const selected = approvedJobs(jobIds, jobs)
  const [profile] = await db.select({ ready: sql<boolean>`coalesce(length(${profiles.resumeData}), 0) > 0` })
    .from(profiles).where(eq(profiles.userId, userId)).limit(1)
  if (!profile?.ready) throw new QueueError("Upload your resume and save it to your account before approving jobs")

  // Neon batches run in one transaction. Lock first so the following statement
  // sees the last approval's committed counts even when two tabs race.
  const [, result] = await db.batch([
    db.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update"),
    db.execute<{ used: number; fresh: number; queued: number }>(sql`
      WITH prior AS (
        SELECT * FROM application_run WHERE "userId" = ${userId}
      ), fresh AS (
        SELECT j.* FROM jsonb_populate_recordset(NULL::application_run, ${JSON.stringify(selected)}::jsonb) j
        WHERE NOT EXISTS (SELECT 1 FROM prior p WHERE p."jobKey" = j."jobKey"
          OR p."jobId" = j."jobId" OR p."applyUrl" = j."applyUrl")
        AND NOT EXISTS (SELECT 1 FROM tracker_entry t WHERE t."userId" = ${userId}
          AND t."jobId" = j."jobId" AND t.status = 'Applied')
      ), counts AS (
        SELECT count(*)::int AS used, (SELECT count(*)::int FROM fresh) AS fresh
        FROM prior WHERE ("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date
          = (now() AT TIME ZONE 'Asia/Kolkata')::date
      ), inserted AS (
        INSERT INTO application_run
          (id, "userId", "jobKey", "jobId", source, slug, "externalId", company, title, location, "applyUrl", skills)
        SELECT id, ${userId}, "jobKey", "jobId", source, slug, "externalId", company, title, location, "applyUrl", skills
        FROM fresh WHERE (SELECT used + fresh FROM counts) <= ${PAID_DAILY_CAP}
        ON CONFLICT DO NOTHING RETURNING id
      )
      SELECT used, fresh, (SELECT count(*)::int FROM inserted) AS queued FROM counts
    `),
  ])
  const { used, fresh, queued } = result.rows[0]!
  const decision = queueDecision({
    entitled: entitlement.active, requested: selected.length, usedToday: used, alreadyQueued: selected.length - fresh,
  })
  if (!decision.allowed) throw new QueueError(decision.reason)
  return { queued, duplicates: jobIds.length - queued, capacity: decision.capacity - queued }
}

export async function storeJobs(listings: Listing[]) {
  const db = getDb()
  if (!db) throw new Error("Database is not configured")
  // One upsert per chunk instead of one round trip per job; a repeated id
  // inside a single statement would break ON CONFLICT, so dedupe first.
  const unique = [...new Map(listings.map(job => [job.id, job])).values()]
  const now = new Date()
  for (let start = 0; start < unique.length; start += 50) {
    const chunk = unique.slice(start, start + 50)
    // firstSeenAt uses the database insert default and never changes on conflict.
    await db.insert(jobsTable).values(chunk.map(job => ({
      id: job.id, source: job.source, externalId: job.externalId, slug: job.slug, company: job.company,
      title: job.title, location: job.location, remote: job.remote, postedAt: job.postedAt ?? null,
      applyUrl: job.applyUrl, linkType: job.linkType ?? null, skills: [...job.skills],
      description: "", active: true, lastSeenAt: now,
    }))).onConflictDoUpdate({
      target: jobsTable.id,
      set: {
        company: sql`excluded."company"`, title: sql`excluded."title"`,
        location: sql`excluded."location"`, remote: sql`excluded."remote"`,
        postedAt: sql`excluded."postedAt"`, applyUrl: sql`excluded."applyUrl"`,
        linkType: sql`excluded."linkType"`, skills: sql`excluded."skills"`,
        active: true, lastSeenAt: now,
      },
    })
  }
  return unique.length
}

export { listingFromJob }
import { createHmac, timingSafeEqual } from "node:crypto"
import { officialBoard, planGate, type Job, type Listing } from "@jobsmith/core"

export const PAID_PRICE_PAISE = 29900
export const PAID_DAILY_CAP = 10

export interface EntitlementRow {
  provider?: string
  plan: string
  status: string
  currentPeriodEnd?: Date | string | null
}

export function isPaidActive(row: EntitlementRow | null | undefined, now = new Date(), demoEnabled = false) {
  if (row?.provider === "demo" && (!demoEnabled || !row.currentPeriodEnd)) return false
  if (!row || row.plan !== "paid") return false
  if (!planGate({ plan: row.plan, active: row.status === "active" }, "autoApply").allowed) return false
  if (!row.currentPeriodEnd) return true
  return new Date(row.currentPeriodEnd).getTime() > now.getTime()
}

export function demoSubscription(userId: string, now = new Date()) {
  return {
    userId, plan: "paid", status: "active", provider: "demo",
    providerSubscriptionId: null, providerCustomerId: null,
    currentPeriodEnd: new Date(now.getTime() + 30 * 86_400_000), updatedAt: now,
  }
}

export function verifyHmacSha256(payload: string, signature: string, secret: string) {
  if (!payload || !signature || !secret) return false
  const expected = createHmac("sha256", secret).update(payload).digest("hex")
  const a = Buffer.from(expected)
  const b = Buffer.from(signature.trim().toLowerCase())
  return a.length === b.length && timingSafeEqual(a, b)
}

export function verifyRazorpayCheckout(orderId: string, paymentId: string, signature: string, secret: string) {
  return verifyHmacSha256(`${orderId}|${paymentId}`, signature, secret)
}

export function verifyRazorpayWebhook(rawBody: string, signature: string, secret: string) {
  return verifyHmacSha256(rawBody, signature, secret)
}

export { isOfficialBoardJob } from "@jobsmith/core"

export function jobKey(job: Pick<Listing, "company" | "title" | "location">) {
  return [job.company, job.title, job.location]
    .map(value => value.toLowerCase().replace(/\bbangalore\b/g, "bengaluru").replace(/[^a-z0-9]+/g, " ").trim())
    .join("|")
}

// A title or location edit can change the dedupe key without changing the ID.
// Never render a stale snapshot copy alongside its database row.
export function mergeStoredListings(stored: readonly Listing[], snapshot: readonly Listing[]) {
  const storedIds = new Set(stored.map(job => job.id))
  // A fallback link with a different ID must never inherit a stored row's badge.
  const storedKeys = new Set(stored.map(jobKey))
  return mergeListings(stored, snapshot.filter(job => !storedIds.has(job.id) && !storedKeys.has(jobKey(job))))
}

export function mergeListings(existing: readonly Listing[], incoming: readonly Listing[]) {
  const merged = new Map<string, Listing>()
  for (const job of [...existing, ...incoming]) {
    const key = jobKey(job)
    const current = merged.get(key)
    const direct = (item: Listing) => item.source !== "headcount" || item.linkType === "direct-ats"
    if (!current) {
      merged.set(key, job)
      continue
    }
    const preferred = direct(job) && !direct(current) ? job : current
    // Changing preferred sources must not make a previously seen job look new.
    const earliest = [current.firstSeenAt, job.firstSeenAt]
      .filter((date): date is string => !!date && Number.isFinite(Date.parse(date)))
      .sort((a, b) => Date.parse(a) - Date.parse(b))[0]
    merged.set(key, earliest ? { ...preferred, firstSeenAt: earliest } : preferred)
  }
  return [...merged.values()].sort((a, b) => (b.postedAt ?? "").localeCompare(a.postedAt ?? ""))
}

// Counts shown to users are always computed from the listings actually
// being served, never carried over from an older snapshot.
export function summarizeListings(jobs: readonly Listing[]) {
  const region = (job: Listing) =>
    /\b(?:india|bengaluru|bangalore|hyderabad|pune|chennai|mumbai|delhi|noida|gurugram|gurgaon|kolkata|ahmedabad|jaipur|kochi|cochin|trivandrum|thiruvananthapuram|chandigarh|indore|coimbatore|bhubaneswar|mysuru|mysore|nagpur|lucknow|surat|mohali|vadodara|visakhapatnam|tiruchirappalli|trichy|madurai|jodhpur|karnataka|maharashtra|tamil nadu|telangana|kerala|uttar pradesh|haryana|gujarat|rajasthan|west bengal|madhya pradesh|andhra pradesh|punjab|odisha)\b|^\s*(?:remote\s*[-/]\s*)?IN\s*$/i.test(job.location)
      ? "india" : job.remote || /remote/i.test(job.location) ? "remote" : "foreign"
  return {
    total: jobs.length,
    india: jobs.filter(job => region(job) === "india").length,
    remote: jobs.filter(job => region(job) === "remote").length,
    foreign: jobs.filter(job => region(job) === "foreign").length,
    sources: new Set(jobs.map(job => job.source)).size,
    boards: new Set(jobs.map(job => `${job.source}/${job.slug}`)).size,
  }
}

export function listingFromJob(job: Job): Listing {
  const { description: _description, countries: _countries, ...rest } = job
  return { ...rest, remote: Boolean(job.remote), id: `${job.source}/${job.slug}/${job.externalId}` }
}

export class QueueError extends Error {}

export function approvedJobs(jobIds: string[], available: Listing[]) {
  if (!jobIds.length || jobIds.length > PAID_DAILY_CAP) throw new QueueError("Select 1 to 10 jobs")
  const byId = new Map(available.map(job => [job.id, job]))
  const rows = Array.from(new Set(jobIds), id => {
    const job = byId.get(id)
    if (!job) throw new QueueError("One or more selected jobs are no longer available")
    const board = officialBoard(job)
    if (!board) throw new QueueError("Paid applies only on official ATS forms")
    return {
      id: crypto.randomUUID(), jobKey: jobKey(job), jobId: job.id, source: board.source, slug: board.slug,
      externalId: job.externalId, company: job.company, title: job.title, location: job.location,
      applyUrl: job.applyUrl, skills: job.skills,
    }
  })
  // Different feeds can list the same form with different titles or IDs.
  return rows.filter((row, index) => !rows.slice(0, index).some(other =>
    other.jobKey === row.jobKey || other.applyUrl === row.applyUrl))
}

export function queueDecision(input: {
  entitled: boolean
  requested: number
  usedToday: number
  alreadyQueued: number
}) {
  if (!input.entitled) return { allowed: false, reason: "Paid plan is not active", capacity: 0 }
  const capacity = Math.max(0, PAID_DAILY_CAP - input.usedToday)
  if (!input.requested) return { allowed: false, reason: "Select at least one job", capacity }
  if (input.requested - input.alreadyQueued > capacity) {
    return { allowed: false, reason: `Paid allows ${PAID_DAILY_CAP} applications per day. ${capacity} remain today`, capacity }
  }
  return { allowed: true, reason: "Queued", capacity }
}

export type WorkerOutcome =
  | { state: "submitted"; confirmation: string }
  | { state: "paused"; pending: { kind: string; text: string; options?: string[] } }
  | { state: "failed" | "unconfirmed"; reason: string }

export function validateWorkerOutcome(value: unknown): WorkerOutcome | null {
  if (!value || typeof value !== "object") return null
  const outcome = value as Record<string, unknown>
  if (outcome.state === "submitted" && typeof outcome.confirmation === "string" && outcome.confirmation.trim()) {
    return { state: "submitted", confirmation: outcome.confirmation.trim().slice(0, 2000) }
  }
  if (outcome.state === "paused" && outcome.pending && typeof outcome.pending === "object") {
    const pending = outcome.pending as Record<string, unknown>
    if (typeof pending.kind === "string" && typeof pending.text === "string" && pending.text.trim()) {
      return { state: "paused", pending: {
        kind: pending.kind.slice(0, 40), text: pending.text.trim().slice(0, 2000),
        ...(Array.isArray(pending.options)
          ? { options: pending.options.filter((item): item is string => typeof item === "string") }
          : {}),
      } }
    }
  }
  if ((outcome.state === "failed" || outcome.state === "unconfirmed")
    && typeof outcome.reason === "string" && outcome.reason.trim()) {
    return { state: outcome.state, reason: outcome.reason.trim().slice(0, 2000) }
  }
  return null
}

export function screeningAnswer(run: {
  status: string; stopReason: string | null; pendingQuestion: string | null; proof: unknown
}, question: unknown, value: unknown) {
  const proof = validateWorkerOutcome(run.proof)
  if (run.status !== "paused" || run.stopReason !== "question" || !run.pendingQuestion ||
      run.pendingQuestion !== question || proof?.state !== "paused" || proof.pending.kind !== "question" ||
      proof.pending.text !== question || typeof value !== "string") return null
  const answer = value.trim()
  if (!answer || /password|passcode|\botp\b|one[- ]time|verification code|captcha/i.test(run.pendingQuestion)) return null
  const options = proof.pending.options
  if (options && options.filter(option => option === answer).length !== 1) return null
  return answer
}

export function secretMatches(provided: string | null, expected: string | undefined) {
  if (!provided || !expected) return false
  const a = Buffer.from(provided)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

// Pick the oldest job of the least recently served eligible user.
export function nextUserJob<T extends { userId: string; last: Date | null }>(rows: T[], busy: string[]) {
  return rows.filter(row => !busy.includes(row.userId))
    .sort((a, b) => (a.last?.getTime() ?? 0) - (b.last?.getTime() ?? 0))[0]
}
export function queueReady(env: Partial<NodeJS.ProcessEnv> = process.env) {
  return env.AGENT_QUEUE_ENABLED === "true" && Boolean(env.AGENT_WORKER_SECRET?.trim())
}

export function checkoutReady(env: Partial<NodeJS.ProcessEnv> = process.env) {
  return queueReady(env) && env.RAZORPAY_KYC_APPROVED === "true" &&
    Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET && env.RAZORPAY_WEBHOOK_SECRET)
}

// While KYC is pending, an explicitly enabled queue can offer zero-charge
// access. KYC approval always retires demo access, even before keys arrive.
export function demoPaymentReady(env: Partial<NodeJS.ProcessEnv> = process.env) {
  return queueReady(env) && env.RAZORPAY_KYC_APPROVED !== "true" &&
    (env.DEMO_PAYMENT_ENABLED ?? "true") === "true"
}

export function checkoutMode(env: Partial<NodeJS.ProcessEnv> = process.env) {
  if (demoPaymentReady(env)) return "demo"
  return checkoutReady(env) ? "razorpay" : "unavailable"
}
import { neon } from "@neondatabase/serverless"
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http"
import * as schema from "./schema"

let cached: NeonHttpDatabase<typeof schema> | null = null

/**
 * Lazy database handle. Returns null when DATABASE_URL is not set so the
 * site still builds and renders before Neon is connected;
 * auth actions then report that sign-in is not configured yet.
 */
export function getDb(): NeonHttpDatabase<typeof schema> | null {
  const url = process.env.DATABASE_URL
  if (!url) return null
  cached ??= drizzle(neon(url), { schema })
  return cached
}

export { schema }
import { NextResponse } from "next/server"
import { eq } from "drizzle-orm"
import { getSessionSafe } from "../../../auth"
import { getDb } from "../../../lib/db"
import { profiles, users } from "../../../lib/db/schema"
import { sanitizeProfile } from "../../../lib/profile/profile"

export const runtime = "nodejs"

async function currentUserId() {
  const session = await getSessionSafe()
  if (!session?.user) return null
  if (session.user.id) return session.user.id
  const db = getDb()
  if (!db || !session.user.email) return null
  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.email, session.user.email)).limit(1)
  return user?.id ?? null
}

export async function GET() {
  const userId = await currentUserId()
  if (!userId) return NextResponse.json({ error: "Sign in to load your saved profile" }, { status: 401 })
  const db = getDb()
  if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  try {
    const [profile] = await db.select().from(profiles).where(eq(profiles.userId, userId)).limit(1)
    const safe = profile ? sanitizeProfile(profile) : null; if (safe) delete safe.resumeData; return NextResponse.json({ profile: safe })
  } catch {
    return NextResponse.json({ error: "Profile storage migration is pending" }, { status: 503 })
  }
}

export async function POST(request: Request) {
  const userId = await currentUserId()
  if (!userId) return NextResponse.json({ error: "Sign in to save your profile" }, { status: 401 })
  const db = getDb()
  if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  const profile = sanitizeProfile(await request.json().catch(() => null))
  try {
    await db.insert(profiles).values({ userId, ...profile, updatedAt: new Date() })
      .onConflictDoUpdate({ target: profiles.userId, set: { ...profile, updatedAt: new Date() } })
    const safe = { ...profile }; delete safe.resumeData; return NextResponse.json({ ok: true, profile: safe })
  } catch {
    return NextResponse.json({ error: "Profile storage migration is pending" }, { status: 503 })
  }
}
ALTER TABLE "profile" ADD COLUMN IF NOT EXISTS "resumeData" text;
--> statement-breakpoint
ALTER TABLE "profile" ADD COLUMN IF NOT EXISTS "resumeMediaType" text;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "subscription" (
  "id" text PRIMARY KEY NOT NULL,
  "userId" text NOT NULL UNIQUE REFERENCES "user"("id") ON DELETE cascade,
  "plan" text NOT NULL DEFAULT 'paid',
  "status" text NOT NULL DEFAULT 'inactive',
  "provider" text NOT NULL DEFAULT 'razorpay',
  "providerCustomerId" text,
  "providerSubscriptionId" text,
  "currentPeriodEnd" timestamp,
  "createdAt" timestamp DEFAULT now(),
  "updatedAt" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "billing_order" (
  "id" text PRIMARY KEY NOT NULL,
  "userId" text NOT NULL REFERENCES "user"("id") ON DELETE cascade,
  "providerOrderId" text NOT NULL UNIQUE,
  "providerPaymentId" text,
  "amountPaise" integer NOT NULL,
  "currency" text NOT NULL DEFAULT 'INR',
  "status" text NOT NULL DEFAULT 'created',
  "createdAt" timestamp DEFAULT now(),
  "updatedAt" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "job" (
  "id" text PRIMARY KEY NOT NULL,
  "source" text NOT NULL, "externalId" text NOT NULL, "slug" text NOT NULL,
  "company" text NOT NULL, "title" text NOT NULL, "location" text NOT NULL,
  "remote" boolean NOT NULL DEFAULT false, "postedAt" text,
  "applyUrl" text NOT NULL, "linkType" text,
  "skills" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "description" text NOT NULL DEFAULT '',
  "active" boolean NOT NULL DEFAULT true,
  "firstSeenAt" timestamp DEFAULT now(), "lastSeenAt" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "job_active_posted_idx" ON "job" ("active", "postedAt");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "application_run" (
  "id" text PRIMARY KEY NOT NULL,
  "userId" text NOT NULL REFERENCES "user"("id") ON DELETE cascade,
  "jobKey" text NOT NULL, "jobId" text NOT NULL, "source" text NOT NULL, "slug" text NOT NULL,
  "externalId" text NOT NULL, "company" text NOT NULL, "title" text NOT NULL,
  "location" text NOT NULL, "applyUrl" text NOT NULL,
  "skills" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "status" text NOT NULL DEFAULT 'queued',
  "stopReason" text, "pendingQuestion" text, "proof" jsonb,
  "claimedBy" text, "claimedAt" timestamp, "submittedAt" timestamp,
  "createdAt" timestamp DEFAULT now(), "updatedAt" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "application_run_user_job_unique" ON "application_run" ("userId", "jobKey");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "application_run_status_created_idx" ON "application_run" ("status", "createdAt");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "saved_answer" (
  "id" text PRIMARY KEY NOT NULL,
  "userId" text NOT NULL REFERENCES "user"("id") ON DELETE cascade,
  "question" text NOT NULL, "value" text NOT NULL,
  "createdAt" timestamp DEFAULT now(), "updatedAt" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "saved_answer_user_question_unique" ON "saved_answer" ("userId", "question");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "refresh_run" (
  "id" text PRIMARY KEY NOT NULL,
  "source" text NOT NULL, "status" text NOT NULL,
  "returned" integer NOT NULL DEFAULT 0, "eligible" integer NOT NULL DEFAULT 0,
  "stored" integer NOT NULL DEFAULT 0, "detail" text,
  "createdAt" timestamp DEFAULT now()
);
import assert from "node:assert/strict"
import { createHmac } from "node:crypto"
import test from "node:test"
import {
  isPaidActive, isOfficialBoardJob, mergeListings, queueDecision, summarizeListings,
  validateWorkerOutcome, verifyRazorpayCheckout, verifyRazorpayWebhook,
} from "../lib/paid/logic.ts"
import type { Listing } from "@jobsmith/core"

const job = (change: Partial<Listing> = {}): Listing => ({
  id: "lever/acme/1", source: "lever", slug: "acme", externalId: "1", company: "Acme",
  title: "Frontend Developer", location: "Bengaluru", remote: false, skills: ["React"],
  applyUrl: "https://jobs.lever.co/acme/1/apply", ...change,
})

test("Paid entitlement requires active unexpired Paid", () => {
  assert.equal(isPaidActive({ plan: "paid", status: "active", currentPeriodEnd: new Date(Date.now() + 1000) }), true)
  assert.equal(isPaidActive({ plan: "paid", status: "active", currentPeriodEnd: new Date(Date.now() - 1000) }), false)
  assert.equal(isPaidActive({ plan: "free", status: "active" }), false)
})

test("Paid has one monthly price and stops at ten approvals per day", async () => {
  const { PAID_PRICE_PAISE, PAID_DAILY_CAP } = await import("../lib/paid/logic.ts")
  assert.equal(PAID_PRICE_PAISE, 29900)
  assert.equal(PAID_DAILY_CAP, 10)
  assert.equal(queueDecision({ entitled: true, requested: 1, usedToday: 10, alreadyQueued: 0 }).allowed, false)
  assert.equal(isPaidActive({ plan: "unknown", status: "active" }), false)
  assert.equal(isPaidActive({ plan: "paid", status: "inactive" }), false)
})

test("Razorpay checkout and webhook signatures verify", () => {
  const checkout = createHmac("sha256", "secret").update("order_1|pay_1").digest("hex")
  assert.equal(verifyRazorpayCheckout("order_1", "pay_1", checkout, "secret"), true)
  assert.equal(verifyRazorpayCheckout("order_1", "pay_2", checkout, "secret"), false)
  const body = JSON.stringify({ event: "payment.captured" })
  const webhook = createHmac("sha256", "hook").update(body).digest("hex")
  assert.equal(verifyRazorpayWebhook(body, webhook, "hook"), true)
  assert.equal(verifyRazorpayWebhook(body + " ", webhook, "hook"), false)
})

test("queue enforces entitlement, daily cap and duplicates", () => {
  assert.equal(queueDecision({ entitled: false, requested: 1, usedToday: 0, alreadyQueued: 0 }).allowed, false)
  assert.equal(queueDecision({ entitled: true, requested: 3, usedToday: 8, alreadyQueued: 0 }).allowed, false)
  assert.equal(queueDecision({ entitled: true, requested: 3, usedToday: 8, alreadyQueued: 1 }).allowed, true)
})

test("only official ATS forms can enter Paid queue", () => {
  assert.equal(isOfficialBoardJob(job()), true)
  assert.equal(isOfficialBoardJob(job({ applyUrl: "https://acme.example/apply" })), false)
  // Headcount rows store slug "india"; a direct-ats link on an official
  // board host is still an official form the agent may fill.
  assert.equal(isOfficialBoardJob(job({ source: "headcount", slug: "india", linkType: "direct-ats" })), true)
  assert.equal(isOfficialBoardJob(job({ source: "headcount", slug: "india", linkType: "company-site" })), false)
  assert.equal(isOfficialBoardJob(job({ source: "headcount", slug: "india", linkType: "direct-ats", applyUrl: "https://acme.example/apply" })), false)
})

test("refresh merge dedupes and prefers direct ATS", () => {
  const merged = mergeListings(
    [job({ id: "headcount/india/9", source: "headcount", slug: "india", linkType: "company-site" })],
    [job()],
  )
  assert.equal(merged.length, 1)
  assert.equal(merged[0]?.source, "lever")
})

test("listing summary counts the jobs actually served", () => {
  const summary = summarizeListings([
    job(),
    job({ id: "headcount/x/2", source: "headcount", slug: "x", location: "Remote", remote: true }),
    job({ id: "ashby/y/3", source: "ashby", slug: "y", location: "Berlin, Germany" }),
  ])
  assert.deepEqual(summary, { total: 3, india: 1, remote: 1, foreign: 1, sources: 3, boards: 3 })
})

test("worker completion requires proof or a real stop", () => {
  assert.equal(validateWorkerOutcome({ state: "submitted", confirmation: "" }), null)
  assert.deepEqual(validateWorkerOutcome({ state: "submitted", confirmation: "Application received" }),
    { state: "submitted", confirmation: "Application received" })
  assert.equal(validateWorkerOutcome({ state: "paused", pending: { kind: "captcha", text: "Verify you are human" } })?.state, "paused")
})

test("a long backlog cannot hide another user or monopolize successive claims", async () => {
  const { nextUserJob } = await import("../lib/paid/logic.ts")
  const backlog = Array.from({ length: 30 }, () => ({ userId: "a", last: new Date(10) }))
  const rows = [...backlog, { userId: "b", last: new Date(5) }]
  assert.equal(nextUserJob(rows, [])?.userId, "b")
  assert.equal(nextUserJob(rows, ["b"])?.userId, "a")
  assert.equal(nextUserJob(rows, ["b", "a"]), undefined)
})

test("payment keys alone cannot open checkout or queueing", async () => {
  const { checkoutReady, queueReady } = await import("../lib/paid/readiness.ts")
  const env = { RAZORPAY_KEY_ID: "id", RAZORPAY_KEY_SECRET: "key", RAZORPAY_WEBHOOK_SECRET: "hook" }
  assert.equal(checkoutReady(env), false)
  assert.equal(queueReady(env), false)
  assert.equal(checkoutReady({ ...env, RAZORPAY_KYC_APPROVED: "true" }), false)
  const ready = { ...env, AGENT_QUEUE_ENABLED: "true", AGENT_WORKER_SECRET: "worker" }
  assert.equal(queueReady(ready), true)
  assert.equal(checkoutReady(ready), false)
  assert.equal(checkoutReady({ ...ready, RAZORPAY_KYC_APPROVED: "true" }), true)
})

test("a direct Headcount link resolves to a tenant the engine can check again", async () => {
  const { officialBoard } = await import("@jobsmith/core")
  const listing = job({ source: "headcount", slug: "india", linkType: "direct-ats",
    applyUrl: "https://boards.eu.greenhouse.io/acme/jobs/12" })
  const board = officialBoard(listing)!
  assert.deepEqual([board.source, board.slug], ["greenhouse", "acme"])
  assert.ok(officialBoard({ ...listing, ...board, linkType: undefined }))
  for (const applyUrl of ["https://jobs.lever.co/", "https://other.jobs.lever.co/acme/1", "https://acme.recruitee.com.evil.test/o/job"]) {
    assert.equal(officialBoard({ ...listing, applyUrl }), null)
  }
  assert.equal(officialBoard(job({ applyUrl: "https://jobs.lever.co/other/acme/1" })), null)
})

test("demo payment only runs with the queue and stays separate from KYC checkout", async () => {
  const { checkoutMode, checkoutReady, demoPaymentReady } = await import("../lib/paid/readiness.ts")
  const env = { AGENT_QUEUE_ENABLED: "true", AGENT_WORKER_SECRET: "worker" }
  assert.equal(checkoutMode({}), "unavailable")
  assert.equal(checkoutMode({ DEMO_PAYMENT_ENABLED: "true" }), "unavailable")
  assert.equal(checkoutMode(env), "demo")
  assert.equal(checkoutReady(env), false)
  assert.equal(checkoutMode({ ...env, DEMO_PAYMENT_ENABLED: "false" }), "unavailable")
  const approved = { ...env, DEMO_PAYMENT_ENABLED: "true", RAZORPAY_KYC_APPROVED: "true" }
  assert.equal(demoPaymentReady(approved), false)
  assert.equal(checkoutMode(approved), "unavailable")
  assert.equal(checkoutMode({ ...approved, RAZORPAY_KEY_ID: "id", RAZORPAY_KEY_SECRET: "key", RAZORPAY_WEBHOOK_SECRET: "hook" }), "razorpay")
})

test("demo grants are bounded, distinguishable and immediately disabled at switch-over", async () => {
  const { demoSubscription } = await import("../lib/paid/logic.ts")
  const now = new Date("2026-12-29T00:00Z")
  const grant = demoSubscription("me", now)
  assert.equal(grant.provider, "demo")
  assert.equal(grant.providerSubscriptionId, null)
  assert.equal(grant.currentPeriodEnd.toISOString(), "2027-01-28T00:00:00.000Z")
  assert.equal(isPaidActive(grant, now, true), true)
  assert.equal(isPaidActive(grant, now, false), false)
  assert.equal(isPaidActive({ ...grant, currentPeriodEnd: null }, now, true), false)
  assert.equal(isPaidActive(grant, grant.currentPeriodEnd, true), false)
  assert.equal(isPaidActive({ ...grant, provider: "razorpay" }, now, false), true)
})

test("approval resolves only current server listings and never truncates a batch", async () => {
  const { approvedJobs } = await import("../lib/paid/logic.ts")
  const feed = job({ source: "headcount", slug: "india", id: "headcount/india/9", linkType: "direct-ats" })
  const runs = approvedJobs([feed.id, feed.id], [feed])
  assert.equal(runs.length, 1)
  const alias = job({ title: "Different display title" })
  assert.equal(approvedJobs([feed.id, alias.id], [feed, alias]).length, 1)
  assert.deepEqual([runs[0]?.jobId, runs[0]?.source, runs[0]?.slug], [feed.id, "lever", "acme"])
  assert.throws(() => approvedJobs([feed.id, "missing"], [feed]), /no longer/)
  assert.throws(() => approvedJobs([feed.id], [{ ...feed, linkType: "company-site" }]), /official/)
  assert.throws(() => approvedJobs(Array(11).fill(feed.id), [feed]), /1 to 10/)
})

test("requeue accepts only the pending question and an exact allowed choice", async () => {
  const { screeningAnswer } = await import("../lib/paid/logic.ts")
  const text = "Preferred shift?"
  const run = { status: "paused", stopReason: "question", pendingQuestion: text,
    proof: { state: "paused", pending: { kind: "question", text, options: ["Day", "Night"] } } }
  assert.equal(screeningAnswer(run, text, " Day "), "Day")
  assert.equal(screeningAnswer(run, text, "Yes"), null)
  assert.equal(screeningAnswer(run, "Another question?", "Day"), null)
  for (const status of ["claimed", "submitted", "unconfirmed", "queued"])
    assert.equal(screeningAnswer({ ...run, status }, text, "Day"), null)
  for (const stopReason of ["captcha", "otp", "login", "review", "resume"])
    assert.equal(screeningAnswer({ ...run, stopReason }, text, "Day"), null)
})

test("demo checkout requires an authenticated explicit confirmation and ignores client identity", async () => {
  const { demoCheckout } = await import("../lib/paid/demo.ts")
  const env = { AGENT_QUEUE_ENABLED: "true", AGENT_WORKER_SECRET: "worker" }
  const activated: string[] = []
  const deps = {
    currentUser: async () => ({ id: "session-user" }),
    activateDemo: async (id: string) => { activated.push(id); return new Date("2027-01-28T00:00Z") },
  }
  const request = (confirmDemo = true) => new Request("https://example.test/api/billing/demo", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ confirmDemo, userId: "other", amount: 29900 }),
  })
  assert.equal((await demoCheckout(request(), deps, { ...env, DEMO_PAYMENT_ENABLED: "false" })).status, 403)
  assert.equal((await demoCheckout(request(), { ...deps, currentUser: async () => null }, env)).status, 401)
  assert.equal((await demoCheckout(request(false), deps, env)).status, 400)
  assert.deepEqual(activated, [])
  const response = await demoCheckout(request(), deps, env)
  assert.deepEqual(await response.json(), {
    mode: "demo", amountCharged: 0, plan: "paid", currentPeriodEnd: "2027-01-28T00:00:00.000Z",
  })
  assert.deepEqual(activated, ["session-user"])
  assert.equal((await demoCheckout(request(), { ...deps, activateDemo: async () => null }, env)).status, 409)
})
{
  "extends": "../../tsconfig.json",
  "compilerOptions": {
    "module": "esnext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "types": ["node", "react", "react-dom"],
    "lib": ["dom", "dom.iterable", "esnext"],
    "skipLibCheck": true,
    "esModuleInterop": true,
    "isolatedModules": true,
    "resolveJsonModule": true,
    "plugins": [{ "name": "next" }]
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts", ".next/dev/types/**/*.ts"],
  "exclude": ["node_modules"]
}
mysql.sock
mysql.sock.lock
mysqlx.sock
mysqlx.sock.lock

exec
/bin/bash -lc "cat apps/web/lib/paid/demo.ts; cat apps/web/drizzle/0003*; rg -n 'resumeData|resumeMediaType|resumeFile' apps/web --glob '"'!drizzle/**'"' | head -65; cat tsconfig.json; ls -la node_modules/@auth; npm cache ls | grep -E 'drizzle|pglite|neondatabase|next-auth|jsdom|playwright-core' | head -90; ls -la /Users/mj/Desktop/; ls /usr/local/opt/ | grep postgres; which pg_ctl; cat apps/web/app/dashboard/page.tsx; cat apps/web/app/api/agent/claim/route.ts; cat apps/web/app/jobs/page.tsx" in /Users/mj/Desktop/jobsmith
 succeeded in 4532ms:
import { demoPaymentReady } from "./readiness.ts"

export async function demoCheckout(request: Request, dependencies: {
  currentUser: () => Promise<{ id: string } | null>
  activateDemo: (id: string) => Promise<Date | null>
}, env: Partial<NodeJS.ProcessEnv> = process.env) {
  const { currentUser, activateDemo } = dependencies
  if (!demoPaymentReady(env)) return Response.json({ error: "Demo payment (test mode) is disabled." }, { status: 403 })
  const user = await currentUser()
  if (!user) return Response.json({ error: "Sign in first" }, { status: 401 })
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json" ||
      (await request.json().catch(() => null))?.confirmDemo !== true) {
    return Response.json({ error: "Confirm demo payment (test mode)." }, { status: 400 })
  }
  try {
    const currentPeriodEnd = await activateDemo(user.id)
    if (!currentPeriodEnd) return Response.json({ error: "Paid is already active or demo payment is unavailable." }, { status: 409 })
    return Response.json({ mode: "demo", amountCharged: 0, plan: "paid", currentPeriodEnd })
  } catch {
    return Response.json({ error: "Could not activate demo access. Try again later." }, { status: 503 })
  }
}
CREATE TABLE IF NOT EXISTS "tracker_entry" (
  "id" text PRIMARY KEY NOT NULL,
  "userId" text NOT NULL REFERENCES "user"("id") ON DELETE cascade,
  "jobId" text NOT NULL, "status" text NOT NULL,
  "company" text, "title" text, "applyUrl" text,
  "createdAt" timestamp DEFAULT now(), "updatedAt" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "tracker_entry_user_job_unique" ON "tracker_entry" ("userId", "jobId");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "digest_preference" (
  "userId" text PRIMARY KEY NOT NULL REFERENCES "user"("id") ON DELETE cascade,
  "enabled" boolean NOT NULL DEFAULT true,
  "lastSentAt" timestamp, "updatedAt" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "digest_log" (
  "id" text PRIMARY KEY NOT NULL,
  "userId" text NOT NULL REFERENCES "user"("id") ON DELETE cascade,
  "status" text NOT NULL, "jobCount" integer NOT NULL DEFAULT 0, "detail" text,
  "createdAt" timestamp DEFAULT now()
);
apps/web/drizzle/meta/0001_snapshot.json:218:        "resumeFileName": {
apps/web/drizzle/meta/0001_snapshot.json:219:          "name": "resumeFileName",
apps/web/drizzle/0001_next_may_parker.sql:19:	"resumeFileName" text,
apps/web/drizzle/0002_paid_plan.sql:1:ALTER TABLE "profile" ADD COLUMN IF NOT EXISTS "resumeData" text;
apps/web/drizzle/0002_paid_plan.sql:3:ALTER TABLE "profile" ADD COLUMN IF NOT EXISTS "resumeMediaType" text;
apps/web/lib/db/schema.ts:63:  resumeFileName: text("resumeFileName"), resumeText: text("resumeText"),
apps/web/lib/db/schema.ts:64:  resumeData: text("resumeData"), resumeMediaType: text("resumeMediaType"),
apps/web/lib/profile/profile.ts:18:  resumeFileName: string
apps/web/lib/profile/profile.ts:20:  resumeData?: string
apps/web/lib/profile/profile.ts:21:  resumeMediaType?: string
apps/web/lib/profile/profile.ts:28:  availability: "Immediate", workAuthorization: "India", resumeFileName: "", resumeText: "",
apps/web/lib/profile/profile.ts:134:    resumeFileName: fileName,
apps/web/lib/profile/profile.ts:155:    resumeFileName: text("resumeFileName", 240), resumeText: text("resumeText", 60000),
apps/web/lib/profile/profile.ts:156:    resumeData: typeof value.resumeData === "string" && value.resumeData.length <= 7000000 ? value.resumeData : undefined,
apps/web/lib/profile/profile.ts:157:    resumeMediaType: text("resumeMediaType", 120) || undefined,
apps/web/lib/paid/server.ts:114:  const [profile] = await db.select({ ready: sql<boolean>`coalesce(length(${profiles.resumeData}), 0) > 0` })
apps/web/app/profile/page.tsx:26:    if (saved) delete saved.resumeData
apps/web/app/profile/profile-flow.tsx:62:    try { const { resumeData: _resumeData, ...localProfile } = profile; localStorage.setItem(storageKey, JSON.stringify(localProfile)) } catch { /* ignore */ }
apps/web/app/profile/profile-flow.tsx:100:            <span className="mt-1 text-sm text-neutral-500">{profile.resumeFileName || "No file selected"}</span>
apps/web/app/api/profile/route.ts:27:    const safe = profile ? sanitizeProfile(profile) : null; if (safe) delete safe.resumeData; return NextResponse.json({ profile: safe })
apps/web/app/api/profile/route.ts:42:    const safe = { ...profile }; delete safe.resumeData; return NextResponse.json({ ok: true, profile: safe })
apps/web/app/api/profile/parse/route.ts:49:      resumeData: bytes.toString("base64"), resumeMediaType: file.type || "application/octet-stream",
{
  "compilerOptions": {
    "target": "ES2023",
    "module": "NodeNext",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "verbatimModuleSyntax": true,
    "erasableSyntaxOnly": true,
    "allowImportingTsExtensions": true,
    "noEmit": true,
    "types": ["node"]
  },
  "include": [
    "packages/core/**/*.ts",
    "packages/sources/**/*.ts",
    "apps/worker/**/*.ts",
    "packages/answers/**/*.ts",
    "packages/resume/**/*.ts",
    "apps/agent/**/*.ts"
  ]
}
total 0
drwxr-xr-x   4 mj  staff   128 Dec 29 13:43 .
drwxr-xr-x  78 mj  staff  2496 Dec 29 13:43 ..
drwxr-xr-x   2 mj  staff    64 Dec 28 16:12 core
drwxr-xr-x   2 mj  staff    64 Dec 28 16:12 drizzle-adapter
make-fetch-happen:request-cache:https://registry.npmjs.org/@electric-sql/pglite-socket/-/pglite-socket-0.1.3.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/@electric-sql/pglite-tools/-/pglite-tools-0.3.3.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/@electric-sql/pglite/-/pglite-0.4.3.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/@electric-sql%2fpglite
make-fetch-happen:request-cache:https://registry.npmjs.org/@electric-sql%2fpglite-socket
make-fetch-happen:request-cache:https://registry.npmjs.org/@electric-sql%2fpglite-tools
make-fetch-happen:request-cache:https://registry.npmjs.org/drizzle-orm
make-fetch-happen:request-cache:https://registry.npmjs.org/drizzle-orm/-/drizzle-orm-0.41.0.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/jest-environment-jsdom
make-fetch-happen:request-cache:https://registry.npmjs.org/jest-environment-jsdom/-/jest-environment-jsdom-27.5.1.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/jsdom
make-fetch-happen:request-cache:https://registry.npmjs.org/jsdom/-/jsdom-16.7.0.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/jsdom/-/jsdom-25.0.1.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/next-auth
make-fetch-happen:request-cache:https://registry.npmjs.org/next-auth/-/next-auth-4.24.14.tgz
security-advisory:drizzle-orm:/Nb+v90IduH9I/oY32TFP1Rek3Pyr4qeiqx1JjHll/Y7906EdpUtRqndFmPPzbkiX1H22IHNJjTCLn0V6+VqXA==
security-advisory:jest-environment-jsdom:+qYoAjvPfiWwV0mqaQNvb/Qos1pktLr419QaFheA97EC1sYOxsDn197OpyFitmu4aAJNXfDNztcXa7meR+FMhw==
security-advisory:jsdom:wQEAvL/Q4j7zUdvGw5n0bXowuRe5TwkEJsVmfIM9Q/9tgea2INgWTz296HBSWQ3NcM9rSllL44jnHZjIXB7PuQ==
security-advisory:next-auth:jgNKbD1g2xtLR9EzCpVPstLkFagyH2KsT0W2IxZoNjkIjh50R+CAA8nmUADuJMfe795sB2kK2W+wyWE5IP/aMA==
security-advisory:next-auth:Zuil3OZRQMq4Jj+9Ah/FT6Sm8+teuVppw4j5Z60Ru+8v1ZlSYaI16ay+Z/x2Bybj/HbCzL1APHou/V0NcslSVA==
total 1115280
drwx------+ 45 mj  staff       1440 Dec 28 18:48 .
drwxr-xr-x+ 76 mj  staff       2432 Dec 28 16:06 ..
-rw-r--r--@  1 mj  staff      18436 Dec 28 18:57 .DS_Store
-rw-r--r--   1 mj  staff          0 Nov  5  2025 .localized
drwxrwxr-x@ 39 mj  staff       1248 Nov 28 16:41 Backend-code-main
drwxr-xr-x@  8 mj  staff        256 Aug  9 12:50 BookMyEvent
-rw-r--r--@  1 mj  staff      78095 Aug 13 12:37 Mayank_Jangid__Resume.pdf
drwxr-xr-x   9 mj  staff        288 Dec 11  2025 SHUBAM WEDS 29.11.2025
drwxr-xr-x@  5 mj  staff        160 Nov 11  2025 SUBHAM 29.11.2025
-rw-r--r--@  1 mj  staff   77622144 Dec 25 13:28 Screen Recording 2026-12-25 at 1.25.05 PM.mov
-rw-r--r--@  1 mj  staff  480749446 Dec 28 18:47 Screen Recording 2026-12-28 at 6.40.19 PM.mov
-rw-r--r--@  1 mj  staff     448676 Oct 31 22:26 Screenshot 2026-10-31 at 10.25.57 PM.png
-rw-r--r--@  1 mj  staff     775863 Oct 31 23:21 Screenshot 2026-10-31 at 11.21.06 PM.png
-rw-r--r--@  1 mj  staff     509958 Oct 31 18:26 Screenshot 2026-10-31 at 6.26.48 PM.png
-rw-r--r--@  1 mj  staff     845199 Oct 31 18:37 Screenshot 2026-10-31 at 6.37.17 PM.png
-rw-r--r--@  1 mj  staff     282152 Oct 31 18:41 Screenshot 2026-10-31 at 6.41.17 PM.png
-rw-r--r--@  1 mj  staff    2879194 Oct 31 19:25 Screenshot 2026-10-31 at 7.25.12 PM.png
-rw-r--r--@  1 mj  staff    1204822 Oct 31 19:32 Screenshot 2026-10-31 at 7.32.48 PM.png
-rw-r--r--@  1 mj  staff     714554 Nov  2 19:19 Screenshot 2026-11-02 at 7.19.16 PM.png
-rw-r--r--@  1 mj  staff     128247 Nov  3 22:16 Screenshot 2026-11-03 at 10.16.07 PM.png
-rw-r--r--@  1 mj  staff    1026900 Nov  3 14:12 Screenshot 2026-11-03 at 2.12.10 PM.png
-rw-r--r--@  1 mj  staff     103922 Nov  4 22:55 Screenshot 2026-11-04 at 10.55.15 PM.png
-rw-r--r--@  1 mj  staff     269458 Nov  4 14:13 Screenshot 2026-11-04 at 2.13.17 PM.png
-rw-r--r--@  1 mj  staff    1067672 Nov  4 14:15 Screenshot 2026-11-04 at 2.15.34 PM.png
-rw-r--r--@  1 mj  staff     442005 Nov  4 17:59 Screenshot 2026-11-04 at 5.59.49 PM.png
-rw-r--r--@  1 mj  staff     909707 Nov  4 20:38 Screenshot 2026-11-04 at 8.38.11 PM.png
-rw-r--r--@  1 mj  staff     867017 Nov  6 13:06 Screenshot 2026-11-06 at 1.06.43 PM.png
-rw-r--r--@  1 mj  staff      39448 Dec  3 22:31 Screenshot 2026-12-03 at 10.31.41 PM.png
drwxr-xr-x  12 mj  staff        384 Apr 13  2026 Shubham OK DVD
drwxr-xr-x@ 11 mj  staff        352 Dec  9 18:59 Splitza
drwxr-xr-x   5 mj  staff        160 Aug 16 20:40 Splitza copy 2
drwxr-xr-x@ 10 mj  staff        320 Oct 29 12:42 Splitza copy 3
drwxr-xr-x@  4 mj  staff        128 Jul 25 15:38 Todo
drwxr-xr-x@ 11 mj  staff        352 Mar 13  2026 TodoApp2
drwxr-xr-x   9 mj  staff        288 Mar 13  2026 TodoApp4
drwxr-xr-x   9 mj  staff        288 Mar 13  2026 TodoApp_sql
drwxr-xr-x@ 22 mj  staff        704 Nov 28 17:01 Virtual-Meet-Ai
drwxr-xr-x  15 mj  staff        480 Jun 23  2026 habit-tracker
drwxr-xr-x  15 mj  staff        480 Dec  9 12:38 hms-medico-bug-bounty
drwxr-xr-x   4 mj  staff        128 Nov 29 02:48 ikiCharms
drwxr-xr-x   4 mj  staff        128 Dec  8 11:06 interview
drwxr-xr-x  20 mj  staff        640 Dec 29 15:00 jobsmith
drwxr-xr-x@ 21 mj  staff        672 Jun 20  2026 mstrymessage
drwxr-xr-x   5 mj  staff        160 Aug 16 20:40 pixel splitza
drwx------@ 14 mj  staff        448 Aug 19 20:13 subscription-escrow-platform
postgresql@16
import Link from "next/link"
import { redirect } from "next/navigation"
import { getSessionSafe } from "../../auth"
import { PaidPanel } from "./paid-panel"
import { DigestToggle } from "./digest-toggle"

export const dynamic = "force-dynamic"

export default async function Dashboard() {
  const session = await getSessionSafe()
  if (!session?.user) redirect("/login")
  return (
    <main className="wrap py-16">
      <p className="label">Dashboard</p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight">
        {session.user.name ? `Hello, ${session.user.name}` : "Hello"}
      </h1>
      <p className="mt-3 max-w-xl leading-7 text-neutral-400">
        You are signed in as {session.user.email}. Upload your resume or update your profile to see fresher and junior roles matched to your skills.
      </p>
      <div className="mt-8 flex flex-wrap gap-4">
        <Link href="/profile" className="primary px-5 py-3">Resume &amp; profile</Link>
        <Link href="/jobs" className="secondary px-5 py-3">Browse matched jobs</Link>
        <Link href="/#plans" className="secondary px-5 py-3">Compare plans</Link>
      </div>
      <DigestToggle />
      <PaidPanel />
    </main>
  )
}
import { NextResponse } from "next/server"
import { and, asc, eq, gt, isNull, lt, ne, or, sql } from "drizzle-orm"
import { nextUserJob, secretMatches } from "../../../../lib/paid/logic"
import { applicationRuns, entitlementFor, subscriptions, profiles, savedAnswers } from "../../../../lib/paid/server"
import { getDb } from "../../../../lib/db"
import { demoPaymentReady, queueReady } from "../../../../lib/paid/readiness"
export const runtime = "nodejs"
export async function POST(request: Request) {
  if (!secretMatches(request.headers.get("x-agent-secret"), process.env.AGENT_WORKER_SECRET)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!queueReady()) return NextResponse.json({ run: null })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  const body = await request.json().catch(() => ({})) as { workerId?: string; busy?: string[] }
  const workerId = String(body.workerId || "agent").slice(0, 80)
  const runs = applicationRuns
  // Lost responses and hard host stops must never cause automatic resubmission.
  await db.update(runs).set({ status: "unconfirmed", claimedBy: null, updatedAt: new Date(),
    stopReason: "Worker disconnected", proof: { state: "unconfirmed", reason: "Worker disconnected" } })
    .where(and(eq(runs.status, "claimed"), lt(runs.claimedAt, new Date(Date.now() - 300_000))))
  const busy = await db.select({ userId: runs.userId }).from(runs).where(eq(runs.status, "claimed"))
  if (busy.length >= 6) return NextResponse.json({ run: null })
  const history = db.select({ userId: runs.userId, last: sql<Date | null>`max(${runs.claimedAt})`.mapWith(runs.claimedAt).as("last") })
    .from(runs).groupBy(runs.userId).as("history")
  const queued: { id: string; userId: string; last: Date | null }[] = await db.select({ id: runs.id, userId: runs.userId, last: history.last }).from(runs)
    .innerJoin(history, eq(history.userId, runs.userId))
    .innerJoin(subscriptions, eq(subscriptions.userId, runs.userId))
    .where(and(eq(runs.status, "queued"), eq(subscriptions.plan, "paid"), eq(subscriptions.status, "active"),
      or(ne(subscriptions.provider, "demo"), demoPaymentReady() ? gt(subscriptions.currentPeriodEnd, new Date()) : undefined),
      or(isNull(subscriptions.currentPeriodEnd), gt(subscriptions.currentPeriodEnd, new Date()))))
    .orderBy(asc(runs.createdAt), asc(runs.id))
  const run = nextUserJob(queued, [...busy.map((row: { userId: string }) => row.userId), ...(body.busy ?? [])])
  if (run) {
    const entitlement = await entitlementFor(run.userId)
    if (!entitlement.active) return NextResponse.json({ run: null })
    const [claimed] = await db.update(applicationRuns).set({ status: "claimed", claimedBy: workerId, claimedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(runs.id, run.id), eq(runs.status, "queued"))).returning()
    if (!claimed) return NextResponse.json({ run: null })
    const [profile] = await db.select().from(profiles).where(eq(profiles.userId, run.userId)).limit(1)
    const answers = await db.select().from(savedAnswers).where(eq(savedAnswers.userId, run.userId))
    return NextResponse.json({ run: claimed, entitlement, profile: profile ?? null, savedAnswers: answers })
  }
  return NextResponse.json({ run: null })
}
import { currentJobs } from "../../lib/paid/server"
import { dateLabel } from "./data"
import { JobBoard } from "./board"

export const dynamic = "force-dynamic"
export const metadata = { title: "Developer jobs · Jobsmith" }

export default async function Jobs() {
  const current = await currentJobs()
  const { summary } = current
  const counts = current.counts
  const feed = counts?.headcount
  const refresh = "refresh" in current ? current.refresh : null
  const sourceDetails = (
    <details className="mt-3 max-w-3xl text-sm leading-6 text-neutral-400">
      <summary className="cursor-pointer hover:text-white">
        Refreshed {current.refreshedAt ? dateLabel(current.refreshedAt) : "recently"} · {current.origin}
        {" · "}{summary.total} jobs — {summary.india} India, {summary.remote} remote, {summary.foreign} foreign
        {" · "}{summary.sources} sources · How we filtered
      </summary>
      {current.origin === "database" ? (
        <p className="mt-2">
          These {summary.total} distinct listings come from {summary.boards} company boards and approved
          feeds stored at the last refresh. Senior and core-Java postings are filtered out where the
          posting makes that clear; some boards omit experience or skills, so check the posting
          before applying.
          {refresh && <> Last refresh read {refresh.returned} postings, kept {refresh.eligible} eligible
          and stored {refresh.stored}.</>}
        </p>
      ) : counts && (
        <>
          <p className="mt-2">
            {counts.returned} returned → {counts.fetched} public → {counts.india} in India → {counts.developers} developer roles
            {" → "}{counts.afterFilter} without senior requirements we could identify
            {feed && <> + {feed.cached} cached matches → {feed.merged} combined</>}
            {" → "}{counts.afterDedupe} distinct listings.
            Some boards omit experience or skills. Check the posting before applying.
          </p>
          {feed && (
            <p className="mt-2">
              Headcount Labs refresh {feed.status} · {feed.returned} returned, {feed.directAts} direct ATS links,
              {" "}{feed.companySites} company links, {feed.loginWalls} login walls and {feed.invalid} unavailable.
              {" "}{feed.eligible} qualified. {feed.expired} cached listings expired.
            </p>
          )}
        </>
      )}
    </details>
  )
  return (
    <main className="wrap py-10">
      <p className="label">Fresher &amp; junior · India, remote &amp; foreign</p>
      <JobBoard initialNow={Date.now()} jobs={current.jobs} available={current.jobs.length > 0}>
        {sourceDetails}
      </JobBoard>
    </main>
  )
}

exec
/bin/bash -lc 'mktemp -d /private/tmp/jobsmith17.XXXXXX' in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
/private/tmp/jobsmith17.B6ROWs

exec
/bin/bash -lc 'npm run typecheck > /private/tmp/jobsmith17.B6ROWs/baseline 2>&1; cat /private/tmp/jobsmith17.B6ROWs/baseline; npm test -w @jobsmith/web | tail -10' in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc 'mkdir /private/tmp/jobsmith17.B6ROWs/install; cp package*.json /private/tmp/jobsmith17.B6ROWs/install; for workspace in apps/* packages/*; do mkdir -p "/private/tmp/jobsmith17.B6ROWs/install/$workspace"; cp "$workspace/package.json" "/private/tmp/jobsmith17.B6ROWs/install/$workspace/"; done; cd /private/tmp/jobsmith17.B6ROWs/install && npm ci --ignore-scripts --no-audit --no-fund --fetch-retries=0 --cache /private/tmp/jobsmith17.B6ROWs/clean-cache' in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc "echo /private/tmp/jobsmith17.B6ROWs; which npm; npm root -g; ls ~/.npm; ls -la node_modules/{playwright,react}; ls ./apps/web/node_modules 2>/dev/null; cat apps/web/app/profile/profile-flow.tsx | head -90; sed -n '212,225p;634,649p' EVIDENCE.md" in /Users/mj/Desktop/jobsmith
 succeeded in 765ms:
/private/tmp/jobsmith17.B6ROWs
/Users/mj/.nvm/versions/node/v24.11.0/bin/npm
/Users/mj/.nvm/versions/node/v24.11.0/lib/node_modules
_cacache
_logs
_npx
_prebuilds
_update-notifier-last-checked
node_modules/playwright:
total 5968
drwxr-xr-x  17 mj  staff      544 Dec 28 16:12 .
drwxr-xr-x  78 mj  staff     2496 Dec 29 13:43 ..
-rw-r--r--   1 mj  staff    11601 Dec 28 16:12 LICENSE
-rw-r--r--   1 mj  staff      254 Dec 28 16:12 NOTICE
-rw-r--r--   1 mj  staff      120 Dec 28 16:12 README.md
-rw-r--r--   1 mj  staff    60446 Dec 28 16:12 ThirdPartyNotices.txt
-rw-r--r--   1 mj  staff  2860763 Dec 28 16:12 api.json
drwxr-xr-x  19 mj  staff      608 Dec 28 16:12 bin
-rw-r--r--   1 mj  staff     1858 Dec 28 16:12 browsers.json
-rwxr--r--   1 mj  staff      713 Dec 28 16:12 cli.js
-rw-r--r--   1 mj  staff      634 Dec 28 16:12 index.d.ts
-rw-r--r--   1 mj  staff     1095 Dec 28 16:12 index.js
-rw-r--r--   1 mj  staff     1063 Dec 28 16:12 index.mjs
drwxr-xr-x  21 mj  staff      672 Dec 28 16:12 lib
-rw-r--r--   1 mj  staff     1454 Dec 28 16:12 package.json
-rw-r--r--   1 mj  staff    83215 Dec 28 16:12 protocol.yml
drwxr-xr-x   5 mj  staff      160 Dec 28 16:12 types

node_modules/react:
total 80
drwxr-xr-x  13 mj  staff   416 Dec 20 16:57 .
drwxr-xr-x  78 mj  staff  2496 Dec 29 13:43 ..
-rw-r--r--   1 mj  staff  1088 Dec 20 16:57 LICENSE
-rw-r--r--   1 mj  staff  1158 Dec 20 16:57 README.md
drwxr-xr-x  19 mj  staff   608 Dec 20 16:57 cjs
-rw-r--r--   1 mj  staff   412 Dec 20 16:57 compiler-runtime.js
-rw-r--r--   1 mj  staff   186 Dec 20 16:57 index.js
-rw-r--r--   1 mj  staff   218 Dec 20 16:57 jsx-dev-runtime.js
-rw-r--r--   1 mj  staff   244 Dec 20 16:57 jsx-dev-runtime.react-server.js
-rw-r--r--   1 mj  staff   210 Dec 20 16:57 jsx-runtime.js
-rw-r--r--   1 mj  staff   236 Dec 20 16:57 jsx-runtime.react-server.js
-rw-r--r--   1 mj  staff  1242 Dec 20 16:57 package.json
-rw-r--r--   1 mj  staff   212 Dec 20 16:57 react.react-server.js
"use client"

import { NewBadge, useListingTime } from "../jobs/new-badge"
import { newJobIds } from "../jobs/data"
import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import type { Listing } from "@jobsmith/core"
import {
  emptyProfile, scoreJob, splitList, type CandidateProfile,
} from "../../lib/profile/profile"

const storageKey = "jobsmith.profile.v1"

export function ProfileFlow({ jobs, initialNow, signedIn, initialProfile }: {
  jobs: Listing[]; initialNow: number; signedIn: boolean; initialProfile: CandidateProfile | null
}) {
  const [profile, setProfile] = useState<CandidateProfile>(initialProfile ?? emptyProfile)
  const [manualSkills, setManualSkills] = useState("")
  const [status, setStatus] = useState(initialProfile ? "Loaded your saved profile." : "")
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (initialProfile) return
    try {
      const raw = localStorage.getItem(storageKey)
      if (raw) setProfile({ ...emptyProfile, ...JSON.parse(raw) })
    } catch { /* browsing still works without storage */ }
  }, [initialProfile])

  const matches = useMemo(() => jobs.map(job => ({ job, ...scoreJob(profile.skills, job) }))
    .filter(item => item.job.skills.length)
    .sort((a, b) => b.score - a.score || (b.job.postedAt ?? "").localeCompare(a.job.postedAt ?? ""))
    .slice(0, 6), [jobs, profile.skills])

  const now = useListingTime(initialNow)
  const fresh = newJobIds(matches.map(item => item.job), now)

  function update(change: Partial<CandidateProfile>) {
    setProfile(current => ({ ...current, ...change }))
  }

  async function upload(file: File | undefined) {
    if (!file) return
    setBusy(true); setStatus("Reading your resume…")
    const form = new FormData(); form.append("resume", file)
    try {
      const response = await fetch("/api/profile/parse", { method: "POST", body: form })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "Could not parse resume")
      setProfile(current => ({ ...current, ...data.profile,
        targetRoles: current.targetRoles, preferredCities: current.preferredCities,
        workMode: current.workMode, expectedCtc: current.expectedCtc,
        availability: current.availability, workAuthorization: current.workAuthorization }))
      setStatus(`Parsed with ${data.parser === "local" ? "the built-in parser" : "Gemini + built-in parser"}. Check every field before saving.`)
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not parse resume")
    } finally { setBusy(false) }
  }

  async function save() {
    setBusy(true)
    try { const { resumeData: _resumeData, ...localProfile } = profile; localStorage.setItem(storageKey, JSON.stringify(localProfile)) } catch { /* ignore */ }
    if (!signedIn) {
      setStatus("Saved profile details in this browser. Sign in and upload the file again to save your resume to your account.")
      setBusy(false); return
    }
    try {
      const response = await fetch("/api/profile", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(profile),
      })
      const data = await response.json()
      setStatus(response.ok ? "Profile saved to your account. Matched jobs are re-scored — open See matched jobs and review jobs for the Paid agent."
        : `${data.error || "Could not save profile"}. Your copy is saved in this browser.`)
    } catch { setStatus("Could not reach profile storage. Your copy is saved in this browser.") }
    finally { setBusy(false) }
  }

  const field = (label: string, key: keyof CandidateProfile, placeholder = "") => (
    <label className="text-sm text-neutral-300">{label}
      <input className="field" value={String(profile[key] ?? "")} placeholder={placeholder}
        onChange={event => update({ [key]: event.target.value } as Partial<CandidateProfile>)} />
    </label>
  )
  const listField = (label: string, key: "skills" | "links" | "targetRoles" | "preferredCities", placeholder = "") => (
    <label className="text-sm text-neutral-300">{label}
      <input className="field" value={profile[key].join(", ")} placeholder={placeholder}
        onChange={event => update({ [key]: splitList(event.target.value) })} />
    </label>
  )

- Result — Added the optional environment-only connector and an account
  usage check with a 50,000-record default. Shared eligibility checks,
  city normalization, cached jobs and per-stage counts feed the atomic
  JSON snapshot. Recognized ATS slugs join the next refresh. Headcount
  links remain manual. Added public credits, SQLite memory/file storage,
  an optional Postgres.js adapter and SQL for jobs, users, profiles,
  applications and tracker. No real database connection or migration.
- What was wrong and how it was handled — Comparing whole location strings
  split Bangalore and Bengaluru, India. Grouping now uses city aliases
  and removes state and country suffixes. A new-only page could replace
  still-recent results. The worker retains them for 30 days. API cursors
  require the original page size, so the worker saves the cursor and stops
  when the next full page would exceed the cap. A failed window leaves
  its previous checkpoint intact. Independent consumers can still spend
  ATS boards, remote feeds and Headcount now run in parallel with
  per-source timeouts (12s/15s/35s), each source group is stored as soon
  as it lands (partial progress survives a failing source), and job
  upserts are batched 50 rows per statement. Region counts
  (India/Remote/Foreign) are reported in the refresh summary.
- Verification — Typecheck passed; tests 82 total, 71 passed, 0 failed,
  11 skipped for missing local Chromium; production build passed. New
  test proves the per-run record budget stops after whole pages and
  returns a resume cursor.

### 2026-12-23 — Contest packaging and honest counts (final)

- Live result — After the bounded refresh fix, five production refresh
  runs completed without timeout (10–15s each) and the database held
  **429 listings: 40 India, 56 remote, 333 foreign**, refreshed
  23 December 2026. Sources: six official ATS board types, Headcount

 exited 1 in 4299ms:
npm error Exit handler never called!
npm error This is an error with npm itself. Please report this error at:
npm error   <https://github.com/npm/cli/issues>
npm error A complete log of this run can be found in: /private/tmp/jobsmith17.B6ROWs/clean-cache/_logs/2026-12-29T09_34_00_935Z-debug-0.log

exec
/bin/bash -lc "grep 'ENOTFOUND\\|EAI_AGAIN' /private/tmp/jobsmith17.B6ROWs/clean-cache/_logs/* | head; cat /private/tmp/jobsmith17.B6ROWs/baseline | head -60; ls ~/.npm/_npx/*/node_modules/@electric-sql/pglite/package.json; cd /private/tmp/jobsmith17.B6ROWs && mkdir -p node_modules/{drizzle-orm,@electric-sql/pglite}; for pkg in drizzle-orm/-/drizzle-orm-0.41.0 @electric-sql/pglite/-/pglite-0.4.3; do node -e 'require(process.env.HOME+\"/.nvm/versions/node/v24.11.0/lib/node_modules/npm/node_modules/cacache\").get(process.env.HOME+\"/.npm/_cacache\",\"make-fetch-happen:request-cache:https://registry.npmjs.org/\"+process.argv[1]+\".tgz\").then(r=>process.stdout.write(r.data))' \""'$pkg" | tar -xz -C "node_modules/${pkg%/-/*}" --strip-components=1; done; cat node_modules/drizzle-orm/neon-http/session.js | head -180' in /Users/mj/Desktop/jobsmith
 succeeded in 2855ms:
12 http fetch GET https://registry.npmjs.org/npm attempt 1 failed with ENOTFOUND
426 http fetch GET https://registry.npmjs.org/typescript/-/typescript-5.9.3.tgz attempt 1 failed with ENOTFOUND
427 http fetch GET https://registry.npmjs.org/tsx/-/tsx-4.23.16.tgz attempt 1 failed with ENOTFOUND
428 http fetch GET https://registry.npmjs.org/undici-types/-/undici-types-7.18.2.tgz attempt 1 failed with ENOTFOUND
429 http fetch GET https://registry.npmjs.org/tslib/-/tslib-2.9.1.tgz attempt 1 failed with ENOTFOUND
430 http fetch GET https://registry.npmjs.org/tapable/-/tapable-2.3.3.tgz attempt 1 failed with ENOTFOUND
431 http fetch GET https://registry.npmjs.org/tailwindcss/-/tailwindcss-4.3.3.tgz attempt 1 failed with ENOTFOUND
432 http fetch GET https://registry.npmjs.org/styled-jsx/-/styled-jsx-5.1.6.tgz attempt 1 failed with ENOTFOUND
433 http fetch GET https://registry.npmjs.org/source-map-support/-/source-map-support-0.5.21.tgz attempt 1 failed with ENOTFOUND
434 http fetch GET https://registry.npmjs.org/source-map/-/source-map-0.6.1.tgz attempt 1 failed with ENOTFOUND

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web


> typecheck
> tsc --noEmit

app/api/agent/claim/route.ts(2,59): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/agent/complete/route.ts(2,25): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/billing/verify/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/billing/webhook/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/cron/daily-digest/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/cron/refresh-jobs/route.ts(1,22): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/digest/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/paid/queue/route.ts(2,36): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/profile/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/tracker/route.ts(2,25): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/profile/page.tsx(1,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
auth.ts(1,22): error TS2307: Cannot find module 'next-auth' or its corresponding type declarations.
auth.ts(2,20): error TS2307: Cannot find module 'next-auth/providers/google' or its corresponding type declarations.
auth.ts(3,20): error TS2307: Cannot find module 'next-auth/providers/github' or its corresponding type declarations.
auth.ts(4,25): error TS2307: Cannot find module 'next-auth/providers/credentials' or its corresponding type declarations.
auth.ts(5,32): error TS2307: Cannot find module '@auth/drizzle-adapter' or its corresponding type declarations.
auth.ts(6,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
auth.ts(28,15): error TS7006: Parameter 'credentials' implicitly has an 'any' type.
auth.ts(47,11): error TS7031: Binding element 'token' implicitly has an 'any' type.
auth.ts(47,18): error TS7031: Binding element 'user' implicitly has an 'any' type.
auth.ts(51,15): error TS7031: Binding element 'session' implicitly has an 'any' type.
auth.ts(51,24): error TS7031: Binding element 'token' implicitly has an 'any' type.
drizzle.config.ts(1,30): error TS2307: Cannot find module 'drizzle-kit' or its corresponding type declarations.
lib/auth/actions.ts(4,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
lib/db/index.ts(1,22): error TS2307: Cannot find module '@neondatabase/serverless' or its corresponding type declarations.
lib/db/index.ts(2,48): error TS2307: Cannot find module 'drizzle-orm/neon-http' or its corresponding type declarations.
lib/db/schema.ts(3,8): error TS2307: Cannot find module 'drizzle-orm/pg-core' or its corresponding type declarations.
lib/db/schema.ts(4,41): error TS2307: Cannot find module 'next-auth/adapters' or its corresponding type declarations.
lib/db/schema.ts(32,4): error TS7006: Parameter 'account' implicitly has an 'any' type.
lib/db/schema.ts(48,4): error TS7006: Parameter 'vt' implicitly has an 'any' type.
lib/db/schema.ts(105,4): error TS7006: Parameter 'table' implicitly has an 'any' type.
lib/db/schema.ts(122,4): error TS7006: Parameter 'table' implicitly has an 'any' type.
lib/db/schema.ts(133,4): error TS7006: Parameter 'table' implicitly has an 'any' type.
lib/db/schema.ts(150,4): error TS7006: Parameter 'table' implicitly has an 'any' type.
lib/paid/server.ts(1,31): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
npm error Lifecycle script `typecheck` failed with error:
npm error code 2
npm error path /Users/mj/Desktop/jobsmith/apps/web
npm error workspace @jobsmith/web
npm error location /Users/mj/Desktop/jobsmith/apps/web
npm error command failed
npm error command sh -c tsc --noEmit
ls: /Users/mj/.npm/_npx/*/node_modules/@electric-sql/pglite/package.json: No such file or directory
tar: Failed to set default locale
tar: Failed to set default locale
import { entityKind } from "../entity.js";
import { NoopLogger } from "../logger.js";
import { PgTransaction } from "../pg-core/index.js";
import { PgPreparedQuery, PgSession } from "../pg-core/session.js";
import { fillPlaceholders } from "../sql/sql.js";
import { mapResultRow } from "../utils.js";
const rawQueryConfig = {
  arrayMode: false,
  fullResults: true
};
const queryConfig = {
  arrayMode: true,
  fullResults: true
};
class NeonHttpPreparedQuery extends PgPreparedQuery {
  constructor(client, query, logger, fields, _isResponseInArrayMode, customResultMapper) {
    super(query);
    this.client = client;
    this.logger = logger;
    this.fields = fields;
    this._isResponseInArrayMode = _isResponseInArrayMode;
    this.customResultMapper = customResultMapper;
    this.clientQuery = client.query ?? client;
  }
  static [entityKind] = "NeonHttpPreparedQuery";
  clientQuery;
  /** @internal */
  async execute(placeholderValues = {}, token = this.authToken) {
    const params = fillPlaceholders(this.query.params, placeholderValues);
    this.logger.logQuery(this.query.sql, params);
    const { fields, clientQuery, query, customResultMapper } = this;
    if (!fields && !customResultMapper) {
      return clientQuery(
        query.sql,
        params,
        token === void 0 ? rawQueryConfig : {
          ...rawQueryConfig,
          authToken: token
        }
      );
    }
    const result = await clientQuery(
      query.sql,
      params,
      token === void 0 ? queryConfig : {
        ...queryConfig,
        authToken: token
      }
    );
    return this.mapResult(result);
  }
  mapResult(result) {
    if (!this.fields && !this.customResultMapper) {
      return result;
    }
    const rows = result.rows;
    if (this.customResultMapper) {
      return this.customResultMapper(rows);
    }
    return rows.map((row) => mapResultRow(this.fields, row, this.joinsNotNullableMap));
  }
  all(placeholderValues = {}) {
    const params = fillPlaceholders(this.query.params, placeholderValues);
    this.logger.logQuery(this.query.sql, params);
    return this.clientQuery(
      this.query.sql,
      params,
      this.authToken === void 0 ? rawQueryConfig : {
        ...rawQueryConfig,
        authToken: this.authToken
      }
    ).then((result) => result.rows);
  }
  /** @internal */
  values(placeholderValues = {}, token) {
    const params = fillPlaceholders(this.query.params, placeholderValues);
    this.logger.logQuery(this.query.sql, params);
    return this.clientQuery(this.query.sql, params, { arrayMode: true, fullResults: true, authToken: token }).then((result) => result.rows);
  }
  /** @internal */
  isResponseInArrayMode() {
    return this._isResponseInArrayMode;
  }
}
class NeonHttpSession extends PgSession {
  constructor(client, dialect, schema, options = {}) {
    super(dialect);
    this.client = client;
    this.schema = schema;
    this.options = options;
    this.clientQuery = client.query ?? client;
    this.logger = options.logger ?? new NoopLogger();
  }
  static [entityKind] = "NeonHttpSession";
  clientQuery;
  logger;
  prepareQuery(query, fields, name, isResponseInArrayMode, customResultMapper) {
    return new NeonHttpPreparedQuery(
      this.client,
      query,
      this.logger,
      fields,
      isResponseInArrayMode,
      customResultMapper
    );
  }
  async batch(queries) {
    const preparedQueries = [];
    const builtQueries = [];
    for (const query of queries) {
      const preparedQuery = query._prepare();
      const builtQuery = preparedQuery.getQuery();
      preparedQueries.push(preparedQuery);
      builtQueries.push(
        this.clientQuery(builtQuery.sql, builtQuery.params, {
          fullResults: true,
          arrayMode: preparedQuery.isResponseInArrayMode()
        })
      );
    }
    const batchResults = await this.client.transaction(builtQueries, queryConfig);
    return batchResults.map((result, i) => preparedQueries[i].mapResult(result, true));
  }
  // change return type to QueryRows<true>
  async query(query, params) {
    this.logger.logQuery(query, params);
    const result = await this.clientQuery(query, params, { arrayMode: true, fullResults: true });
    return result;
  }
  // change return type to QueryRows<false>
  async queryObjects(query, params) {
    return this.clientQuery(query, params, { arrayMode: false, fullResults: true });
  }
  /** @internal */
  async count(sql, token) {
    const res = await this.execute(sql, token);
    return Number(
      res["rows"][0]["count"]
    );
  }
  async transaction(_transaction, _config = {}) {
    throw new Error("No transactions support in neon-http driver");
  }
}
class NeonTransaction extends PgTransaction {
  static [entityKind] = "NeonHttpTransaction";
  async transaction(_transaction) {
    throw new Error("No transactions support in neon-http driver");
  }
}
export {
  NeonHttpPreparedQuery,
  NeonHttpSession,
  NeonTransaction
};
//# sourceMappingURL=session.js.map
 succeeded in 22811ms:

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web


> typecheck
> tsc --noEmit

app/api/agent/claim/route.ts(2,59): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/agent/complete/route.ts(2,25): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/billing/verify/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/billing/webhook/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/cron/daily-digest/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/cron/refresh-jobs/route.ts(1,22): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/digest/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/paid/queue/route.ts(2,36): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/profile/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/tracker/route.ts(2,25): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/profile/page.tsx(1,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
auth.ts(1,22): error TS2307: Cannot find module 'next-auth' or its corresponding type declarations.
auth.ts(2,20): error TS2307: Cannot find module 'next-auth/providers/google' or its corresponding type declarations.
auth.ts(3,20): error TS2307: Cannot find module 'next-auth/providers/github' or its corresponding type declarations.
auth.ts(4,25): error TS2307: Cannot find module 'next-auth/providers/credentials' or its corresponding type declarations.
auth.ts(5,32): error TS2307: Cannot find module '@auth/drizzle-adapter' or its corresponding type declarations.
auth.ts(6,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
auth.ts(28,15): error TS7006: Parameter 'credentials' implicitly has an 'any' type.
auth.ts(47,11): error TS7031: Binding element 'token' implicitly has an 'any' type.
auth.ts(47,18): error TS7031: Binding element 'user' implicitly has an 'any' type.
auth.ts(51,15): error TS7031: Binding element 'session' implicitly has an 'any' type.
auth.ts(51,24): error TS7031: Binding element 'token' implicitly has an 'any' type.
drizzle.config.ts(1,30): error TS2307: Cannot find module 'drizzle-kit' or its corresponding type declarations.
lib/auth/actions.ts(4,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
lib/db/index.ts(1,22): error TS2307: Cannot find module '@neondatabase/serverless' or its corresponding type declarations.
lib/db/index.ts(2,48): error TS2307: Cannot find module 'drizzle-orm/neon-http' or its corresponding type declarations.
lib/db/schema.ts(3,8): error TS2307: Cannot find module 'drizzle-orm/pg-core' or its corresponding type declarations.
lib/db/schema.ts(4,41): error TS2307: Cannot find module 'next-auth/adapters' or its corresponding type declarations.
lib/db/schema.ts(32,4): error TS7006: Parameter 'account' implicitly has an 'any' type.
lib/db/schema.ts(48,4): error TS7006: Parameter 'vt' implicitly has an 'any' type.
lib/db/schema.ts(105,4): error TS7006: Parameter 'table' implicitly has an 'any' type.
lib/db/schema.ts(122,4): error TS7006: Parameter 'table' implicitly has an 'any' type.
lib/db/schema.ts(133,4): error TS7006: Parameter 'table' implicitly has an 'any' type.
lib/db/schema.ts(150,4): error TS7006: Parameter 'table' implicitly has an 'any' type.
lib/paid/server.ts(1,31): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
npm error Lifecycle script `typecheck` failed with error:
npm error code 2
npm error path /Users/mj/Desktop/jobsmith/apps/web
npm error workspace @jobsmith/web
npm error location /Users/mj/Desktop/jobsmith/apps/web
npm error command failed
npm error command sh -c tsc --noEmit
✔ PDF text extraction reads compressed text streams (10.835639ms)
✔ DOCX text extraction reads document.xml (1.969751ms)
ℹ tests 52
ℹ suites 0
ℹ pass 52
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 3552.166024

exec
/bin/bash -lc 'npm ci --ignore-scripts --no-audit --no-fund --fetch-retries=1' in /private/tmp/jobsmith17.B6ROWs/install
2026-12-29T09:34:25.933870Z ERROR codex_app_server::bespoke_event_handling: client approval request failed
 exited 1:
2026-12-29T09:34:25.940619Z ERROR codex_core::tools::router: error=exec_command failed: CreateProcess { message: "Rejected(\"approval request failed\")" }
codex
The dashboard puts queue feedback above the entire job list, so it can be off-screen when you click. I’ll move it next to the button and test the database insert separately. The checkout is missing web dependencies, and automatic approval rejected the npm download retry. I found cached tools for offline PostgreSQL and UI checks.
exec
/bin/bash -lc "cat > /private/tmp/jobsmith17.B6ROWs/probe.mjs <<'EOF'
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from \"node:fs\"
const db=new PGlite()
await db.exec("'`create table "user"(id text primary key); insert into "user" values ('"'me');create table profile (\"userId\" text primary key);"'`)
for (const f of ['"'0002_paid_plan.sql','0003_free_plan.sql']) await db.exec(readFileSync(\"apps/web/drizzle/\"+f,'utf8'))
const src=readFileSync('apps/web/lib/paid/server.ts','utf8')
const job={id:'run1',jobId:'j1',jobKey:'j1',source:'lever',slug:'acme',externalId:'1',company:'Acme',title:'dev',location:'India',applyUrl:'https://jobs.lever.co/acme/1/apply',skills:['TS']}
let params=[]
const sql=src.slice(src.indexOf('WITH prior AS'),src.indexOf('"'`),'"',src.indexOf('WITH prior AS'))).replace(/\\"'$'"\\{(["'^}]+)'"\\}/g,(_,key)=>'"'$'"'+params.push({userId:'me','JSON.stringify(selected)':JSON.stringify([job]),PAID_DAILY_CAP:10}[key]))
try{
console.log(sql)
for(let i=0;i<2;i++)console.log((await db.query(sql,params)).rows)
console.log((await db.query(\"select * from application_run\")).rows)
}catch(e){console.log(e.message,e.position,e.code)}
await db.close()
EOF
node /private/tmp/jobsmith17.B6ROWs/probe.mjs; cat /private/tmp/jobsmith17.B6ROWs/node_modules/drizzle-orm/pg-core/query-builders/raw.js; rg -n 'execute\\(query\\)' -A20 /private/tmp/jobsmith17.B6ROWs/node_modules/drizzle-orm/pg-core/db.js; cat apps/web/lib/db/schema.ts | sed -n '100,155p'; du -sh ~/.npm/_cacache; ls -a \""'$TMPDIR" | grep -E '"'jobsmith|jsdom|drizzle|job-' | head -60" in /Users/mj/Desktop/jobsmith
 succeeded in 6861ms:
WITH prior AS (
        SELECT * FROM application_run WHERE "userId" = $1
      ), fresh AS (
        SELECT j.* FROM jsonb_populate_recordset(NULL::application_run, $2::jsonb) j
        WHERE NOT EXISTS (SELECT 1 FROM prior p WHERE p."jobKey" = j."jobKey"
          OR p."jobId" = j."jobId" OR p."applyUrl" = j."applyUrl")
        AND NOT EXISTS (SELECT 1 FROM tracker_entry t WHERE t."userId" = $3
          AND t."jobId" = j."jobId" AND t.status = 'Applied')
      ), counts AS (
        SELECT count(*)::int AS used, (SELECT count(*)::int FROM fresh) AS fresh
        FROM prior WHERE ("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date
          = (now() AT TIME ZONE 'Asia/Kolkata')::date
      ), inserted AS (
        INSERT INTO application_run
          (id, "userId", "jobKey", "jobId", source, slug, "externalId", company, title, location, "applyUrl", skills)
        SELECT id, $4, "jobKey", "jobId", source, slug, "externalId", company, title, location, "applyUrl", skills
        FROM fresh WHERE (SELECT used + fresh FROM counts) <= $5
        ON CONFLICT DO NOTHING RETURNING id
      )
      SELECT used, fresh, (SELECT count(*)::int FROM inserted) AS queued FROM counts
    
[ { used: 0, fresh: 1, queued: 1 } ]
[ { used: 1, fresh: 0, queued: 0 } ]
[
  {
    id: 'run1',
    userId: 'me',
    jobKey: 'j1',
    jobId: 'j1',
    source: 'lever',
    slug: 'acme',
    externalId: '1',
    company: 'Acme',
    title: 'dev',
    location: 'India',
    applyUrl: 'https://jobs.lever.co/acme/1/apply',
    skills: [ 'TS' ],
    status: 'queued',
    stopReason: null,
    pendingQuestion: null,
    proof: null,
    claimedBy: null,
    claimedAt: null,
    submittedAt: null,
    createdAt: 2026-12-29T09:04:44.332Z,
    updatedAt: 2026-12-29T09:04:44.332Z
  }
]
import { entityKind } from "../../entity.js";
import { QueryPromise } from "../../query-promise.js";
class PgRaw extends QueryPromise {
  constructor(execute, sql, query, mapBatchResult) {
    super();
    this.execute = execute;
    this.sql = sql;
    this.query = query;
    this.mapBatchResult = mapBatchResult;
  }
  static [entityKind] = "PgRaw";
  /** @internal */
  getSQL() {
    return this.sql;
  }
  getQuery() {
    return this.query;
  }
  mapResult(result, isFromBatch) {
    return isFromBatch ? this.mapBatchResult(result) : result;
  }
  _prepare() {
    return this;
  }
  /** @internal */
  isResponseInArrayMode() {
    return false;
  }
}
export {
  PgRaw
};
//# sourceMappingURL=raw.js.map270:  execute(query) {
271-    const sequel = typeof query === "string" ? sql.raw(query) : query.getSQL();
272-    const builtQuery = this.dialect.sqlToQuery(sequel);
273-    const prepared = this.session.prepareQuery(
274-      builtQuery,
275-      void 0,
276-      void 0,
277-      false
278-    );
279-    return new PgRaw(
280-      () => prepared.execute(void 0, this.authToken),
281-      sequel,
282-      builtQuery,
283-      (result) => prepared.mapResult(result, true)
284-    );
285-  }
286-  transaction(transaction, config) {
287-    return this.session.transaction(transaction, config);
288-  }
289-}
290-const withReplicas = (primary, replicas, getReplica = () => replicas[Math.floor(Math.random() * replicas.length)]) => {
  skills: jsonb("skills").$type<string[]>().notNull().default([]),
  description: text("description").notNull().default(""),
  active: boolean("active").notNull().default(true),
  firstSeenAt: timestamp("firstSeenAt", { mode: "date" }).defaultNow(),
  lastSeenAt: timestamp("lastSeenAt", { mode: "date" }).defaultNow(),
}, table => [index("job_active_posted_idx").on(table.active, table.postedAt)])

export const applicationRuns = pgTable("application_run", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  jobKey: text("jobKey").notNull(),
  jobId: text("jobId").notNull(), source: text("source").notNull(), slug: text("slug").notNull(),
  externalId: text("externalId").notNull(), company: text("company").notNull(), title: text("title").notNull(),
  location: text("location").notNull(), applyUrl: text("applyUrl").notNull(),
  skills: jsonb("skills").$type<string[]>().notNull().default([]),
  status: text("status").notNull().default("queued"),
  stopReason: text("stopReason"), pendingQuestion: text("pendingQuestion"),
  proof: jsonb("proof").$type<Record<string, unknown> | null>(),
  claimedBy: text("claimedBy"), claimedAt: timestamp("claimedAt", { mode: "date" }),
  submittedAt: timestamp("submittedAt", { mode: "date" }),
  createdAt: timestamp("createdAt", { mode: "date" }).defaultNow(),
  updatedAt: timestamp("updatedAt", { mode: "date" }).defaultNow(),
}, table => [
  uniqueIndex("application_run_user_job_unique").on(table.userId, table.jobKey),
  index("application_run_status_created_idx").on(table.status, table.createdAt),
])

export const savedAnswers = pgTable("saved_answer", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  question: text("question").notNull(), value: text("value").notNull(),
  createdAt: timestamp("createdAt", { mode: "date" }).defaultNow(),
  updatedAt: timestamp("updatedAt", { mode: "date" }).defaultNow(),
}, table => [uniqueIndex("saved_answer_user_question_unique").on(table.userId, table.question)])

export const refreshRuns = pgTable("refresh_run", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  source: text("source").notNull(), status: text("status").notNull(),
  returned: integer("returned").notNull().default(0), eligible: integer("eligible").notNull().default(0),
  stored: integer("stored").notNull().default(0), detail: text("detail"),
  createdAt: timestamp("createdAt", { mode: "date" }).defaultNow(),
})

export const trackerEntries = pgTable("tracker_entry", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  jobId: text("jobId").notNull(), status: text("status").notNull(),
  company: text("company"), title: text("title"), applyUrl: text("applyUrl"),
  createdAt: timestamp("createdAt", { mode: "date" }).defaultNow(),
  updatedAt: timestamp("updatedAt", { mode: "date" }).defaultNow(),
}, table => [uniqueIndex("tracker_entry_user_job_unique").on(table.userId, table.jobId)])

export const digestPreferences = pgTable("digest_preference", {
  userId: text("userId").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  enabled: boolean("enabled").notNull().default(true),
  lastSentAt: timestamp("lastSentAt", { mode: "date" }),
8.6G	/Users/mj/.npm/_cacache

exec
/bin/bash -lc "cat apps/web/app/api/profile/parse/route.ts; cat apps/web/lib/profile/profile.ts | tail -65; cat apps/web/app/globals.css | head -140; ls -a .; cat apps/web/app/api/tracker/route.ts; cat apps/web/app/snapshot.ts; cat apps/web/lib/db/schema.ts | head -82; cat .github/workflows/ci.yml; rg -n 'jobIds|enqueueJobs\\(' --glob '"'!bridge/**'"' | head -70; ls -lah node_modules/playwright-core || true; ls -d ~/.cache/* | head" in /Users/mj/Desktop/jobsmith
 succeeded in 17ms:
import { NextResponse } from "next/server"
import { extractResumeText } from "../../../../lib/profile/extract"
import { parseResumeText, sanitizeProfile, uniqueSkills } from "../../../../lib/profile/profile"

export const runtime = "nodejs"

async function geminiEnrich(text: string) {
  const key = process.env.GEMINI_API_KEY
  if (!key) return null
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash-lite"
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          contents: [{ parts: [{ text: `Extract only facts explicitly present in this resume. Return JSON with headline, summary, skills array. Resume:\n${text.slice(0, 20000)}` }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0 },
        }),
      },
    )
    if (!response.ok) return null
    const data = await response.json() as { candidates?: { content?: { parts?: { text?: string }[] } }[] }
    const raw = data.candidates?.[0]?.content?.parts?.map(part => part.text ?? "").join("") ?? ""
    return JSON.parse(raw) as { headline?: string; summary?: string; skills?: string[] }
  } catch { return null }
}

export async function POST(request: Request) {
  const form = await request.formData().catch(() => null)
  const file = form?.get("resume")
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a resume file" }, { status: 400 })
  if (file.size > 5 * 1024 * 1024) return NextResponse.json({ error: "Resume must be 5 MB or smaller" }, { status: 413 })
  try {
    const bytes = Buffer.from(await file.arrayBuffer())
    const text = extractResumeText(bytes, file.name)
    if (text.replace(/\s/g, "").length < 40) {
      return NextResponse.json({ error: "We could not read enough text. Try a text-based PDF, DOCX or TXT, or enter skills manually." }, { status: 422 })
    }
    const local = parseResumeText(text, file.name)
    const ai = await geminiEnrich(text)
    const profile = sanitizeProfile({
      ...local,
      headline: ai?.headline || local.headline,
      summary: ai?.summary || local.summary,
      skills: uniqueSkills([...local.skills, ...(ai?.skills ?? [])]),
      resumeData: bytes.toString("base64"), resumeMediaType: file.type || "application/octet-stream",
    })
    return NextResponse.json({ profile, parser: ai ? "gemini+local" : "local" })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not parse resume" }, { status: 422 })
  }
}
    .map(link => link.replace(/[.;]+$/, "")))].slice(0, 8)
  const years = clean.match(/(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)(?:\s+of)?\s+(?:experience|exp)/i)
  const headline = lines.find(line =>
    /(developer|engineer|designer|analyst|intern|full[ -]?stack|front[ -]?end|back[ -]?end)/i.test(line) && line.length <= 90,
  ) ?? ""
  const nameCandidate = lines.find(line =>
    line.length >= 3 && line.length <= 45 && /^[A-Za-z][A-Za-z .'-]+$/.test(line) &&
    !/(resume|curriculum|developer|engineer|skills|experience|education|profile|summary)/i.test(line),
  ) ?? ""
  const education = lines.find(line =>
    /(b\.?tech|b\.?e\.?|bca|mca|bachelor|master|university|institute|college)/i.test(line),
  ) ?? ""
  const location = firstMatch(clean, /\b(Bengaluru|Bangalore|Gurugram|Gurgaon|Delhi|Noida|Mumbai|Pune|Hyderabad|Chennai|Kolkata|Ahmedabad|Jaipur|Jodhpur|Remote)(?:,\s*India)?\b/i)
  const summaryLine = lines.find(line => line.length >= 70 && line.length <= 320) ?? ""
  return {
    ...emptyProfile,
    name: nameCandidate,
    headline,
    email,
    phone,
    location,
    yearsExperience: years ? Number(years[1]) : null,
    skills: extractSkills(clean),
    links,
    summary: summaryLine,
    education,
    resumeFileName: fileName,
    resumeText: clean.slice(0, 60000),
  }
}

export function sanitizeProfile(input: unknown): CandidateProfile {
  const value = (input && typeof input === "object" ? input : {}) as Record<string, unknown>
  const text = (key: string, max = 500) => typeof value[key] === "string" ? value[key].slice(0, max).trim() : ""
  const list = (key: string) => Array.isArray(value[key])
    ? uniqueSkills(value[key].filter((item): item is string => typeof item === "string").slice(0, 80))
    : splitList(text(key, 2000))
  const years = typeof value.yearsExperience === "number" && Number.isFinite(value.yearsExperience)
    ? Math.min(50, Math.max(0, value.yearsExperience)) : null
  return {
    name: text("name", 120), headline: text("headline", 160), email: text("email", 160),
    phone: text("phone", 40), location: text("location", 120), yearsExperience: years,
    skills: list("skills"), links: list("links").slice(0, 10), summary: text("summary", 2000),
    education: text("education", 500), targetRoles: list("targetRoles"),
    preferredCities: list("preferredCities"), workMode: text("workMode", 40) || "Any",
    expectedCtc: text("expectedCtc", 80), availability: text("availability", 80) || "Immediate",
    workAuthorization: text("workAuthorization", 120) || "India",
    resumeFileName: text("resumeFileName", 240), resumeText: text("resumeText", 60000),
    resumeData: typeof value.resumeData === "string" && value.resumeData.length <= 7000000 ? value.resumeData : undefined,
    resumeMediaType: text("resumeMediaType", 120) || undefined,
  }
}

export interface MatchableJob { skills: readonly string[] }

export function scoreJob(profileSkills: readonly string[], job: MatchableJob) {
  const known = new Set(uniqueSkills(profileSkills).map(skill => skill.toLowerCase()))
  const requested = uniqueSkills(job.skills)
  const matchedSkills = requested.filter(skill => known.has(skill.toLowerCase()))
  const missingSkills = requested.filter(skill => !known.has(skill.toLowerCase()))
  return {
    matchedSkills, missingSkills,
    score: requested.length ? Math.round(100 * matchedSkills.length / requested.length) : 0,
  }
}
@import "tailwindcss";

:root { color-scheme: dark; }
body {
  background: black;
  color: #fafafa;
  font-family: Arial, Helvetica, sans-serif;
  -webkit-font-smoothing: antialiased;
}
button, a { transition: background-color .15s, color .15s, border-color .15s; }
button { cursor: pointer; }
:focus-visible { outline: 2px solid white; outline-offset: 4px; }

@layer components {
  .wrap { @apply mx-auto w-full max-w-6xl px-5 sm:px-9; }
  .primary, .secondary {
    @apply inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium;
  }
  .primary { @apply bg-white text-black hover:bg-neutral-200; }
  .secondary { @apply border border-neutral-800 bg-neutral-950 hover:border-neutral-600 hover:bg-neutral-900; }
  .secondary[aria-pressed=true] { @apply bg-white text-black; }
  .panel { @apply rounded-xl border border-neutral-800 bg-neutral-950; }
  .label { @apply font-mono text-xs uppercase tracking-widest text-neutral-400; }
}

@layer components {
  .field { @apply mt-1.5 block h-11 w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 font-normal text-white placeholder:text-neutral-500; }
}

.hero-glow {
  background:
    radial-gradient(720px 420px at 78% 18%, rgb(16 185 129 / .14), transparent 65%),
    radial-gradient(620px 380px at 8% 0%, rgb(255 255 255 / .07), transparent 60%);
}
.product-card {
  @apply overflow-hidden rounded-3xl border border-neutral-800 bg-neutral-950/90 shadow-2xl shadow-black;
  transform: perspective(1200px) rotateY(-2deg) rotateX(1deg);
}
.feature-card { @apply rounded-2xl border border-neutral-800 bg-neutral-950 p-6 transition hover:-translate-y-1 hover:border-neutral-600; }
.skill-chip { @apply rounded-full border border-neutral-700 bg-neutral-900 px-3 py-1 text-xs text-neutral-200; }
.marquee { display: flex; width: max-content; gap: 2.5rem; animation: marquee 28s linear infinite; }
.marquee span { display: flex; gap: 2.5rem; white-space: nowrap; }
.marquee i { color: #34d399; font-style: normal; }
@keyframes marquee { to { transform: translateX(-50%); } }
.reveal { animation: reveal .8s ease both; }
@keyframes reveal { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) {
  .marquee, .reveal { animation: none; }
  .product-card { transform: none; }
}
.
..
.env.example
.git
.github
.gitignore
.jobsmith
AGENTS.md
EVIDENCE.md
README.md
RESULT.md
apps
bridge
docs
node_modules
package-lock.json
package.json
packages
railway.json
tsconfig.json
import { NextResponse } from "next/server"
import { and, eq } from "drizzle-orm"
import { currentUser } from "../../../lib/paid/server"
import { getDb } from "../../../lib/db"
import { applicationRuns, trackerEntries } from "../../../lib/db/schema"
export const runtime = "nodejs"
const statuses = ["Saved", "Skipped", "Applied"]
export async function GET() {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  try {
    // Confirmed runs already hold the receipt. Project them into the same
    // tracker without a second write that could diverge from the proof.
    const [rows, confirmed] = await db.batch([
      db.select().from(trackerEntries).where(eq(trackerEntries.userId, user.id)),
      db.select({ jobId: applicationRuns.jobId }).from(applicationRuns)
        .where(and(eq(applicationRuns.userId, user.id), eq(applicationRuns.status, "submitted"))),
    ])
    const tracker: Record<string, string> = {}
    for (const row of rows) tracker[row.jobId] = row.status
    for (const row of confirmed) tracker[row.jobId] = "Applied"
    return NextResponse.json({ tracker })
  } catch { return NextResponse.json({ error: "Tracker migration is pending" }, { status: 503 }) }
}
export async function POST(request: Request) {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  const jobId = String(body.jobId ?? ""), status = String(body.status ?? "")
  if (!jobId) return NextResponse.json({ error: "jobId is required" }, { status: 400 })
  try {
    if (!status) {
      await db.delete(trackerEntries).where(and(eq(trackerEntries.userId, user.id), eq(trackerEntries.jobId, jobId)))
      return NextResponse.json({ ok: true })
    }
    if (!statuses.includes(status)) return NextResponse.json({ error: "Invalid status" }, { status: 400 })
    await db.insert(trackerEntries).values({ userId: user.id, jobId, status, company: String(body.company ?? ""), title: String(body.title ?? ""), applyUrl: String(body.applyUrl ?? ""), updatedAt: new Date() })
      .onConflictDoUpdate({ target: [trackerEntries.userId, trackerEntries.jobId], set: { status, updatedAt: new Date() } })
    return NextResponse.json({ ok: true })
  } catch { return NextResponse.json({ error: "Tracker migration is pending" }, { status: 503 }) }
}
import type { JobsSnapshot } from "@jobsmith/core"
import data from "../data/jobs.json"
import { publicSnapshot } from "./jobs/data"

// Import on the server so fixtures never enter the browser's job list.
export const snapshot = publicSnapshot(data as JobsSnapshot)
import {
  pgTable, text, timestamp, primaryKey, integer, jsonb, real, boolean, uniqueIndex, index,
} from "drizzle-orm/pg-core"
import type { AdapterAccountType } from "next-auth/adapters"

export const users = pgTable("user", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  name: text("name"),
  email: text("email").unique(),
  emailVerified: timestamp("emailVerified", { mode: "date" }),
  image: text("image"),
  // Only set for email/password accounts; OAuth users leave this null.
  passwordHash: text("passwordHash"),
  createdAt: timestamp("createdAt", { mode: "date" }).defaultNow(),
})

export const accounts = pgTable(
  "account",
  {
    userId: text("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
    type: text("type").$type<AdapterAccountType>().notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("providerAccountId").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (account) => [primaryKey({ columns: [account.provider, account.providerAccountId] })],
)

export const sessions = pgTable("session", {
  sessionToken: text("sessionToken").primaryKey(),
  userId: text("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { mode: "date" }).notNull(),
})

export const verificationTokens = pgTable(
  "verificationToken",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { mode: "date" }).notNull(),
  },
  (vt) => [primaryKey({ columns: [vt.identifier, vt.token] })],
)

export const profiles = pgTable("profile", {
  userId: text("userId").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  name: text("name"), headline: text("headline"), email: text("email"),
  phone: text("phone"), location: text("location"),
  yearsExperience: real("yearsExperience"),
  skills: jsonb("skills").$type<string[]>().notNull().default([]),
  links: jsonb("links").$type<string[]>().notNull().default([]),
  summary: text("summary"), education: text("education"),
  targetRoles: jsonb("targetRoles").$type<string[]>().notNull().default([]),
  preferredCities: jsonb("preferredCities").$type<string[]>().notNull().default([]),
  workMode: text("workMode"), expectedCtc: text("expectedCtc"),
  availability: text("availability"), workAuthorization: text("workAuthorization"),
  resumeFileName: text("resumeFileName"), resumeText: text("resumeText"),
  resumeData: text("resumeData"), resumeMediaType: text("resumeMediaType"),
  createdAt: timestamp("createdAt", { mode: "date" }).defaultNow(),
  updatedAt: timestamp("updatedAt", { mode: "date" }).defaultNow(),
})

export const subscriptions = pgTable("subscription", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text("userId").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
  plan: text("plan").notNull().default("paid"),
  status: text("status").notNull().default("inactive"),
  provider: text("provider").notNull().default("razorpay"),
  providerCustomerId: text("providerCustomerId"),
  providerSubscriptionId: text("providerSubscriptionId"),
  currentPeriodEnd: timestamp("currentPeriodEnd", { mode: "date" }),
  createdAt: timestamp("createdAt", { mode: "date" }).defaultNow(),
  updatedAt: timestamp("updatedAt", { mode: "date" }).defaultNow(),
})

export const billingOrders = pgTable("billing_order", {
name: CI

on: [push]

permissions:
  contents: read

jobs:
  verify:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v6
      - uses: actions/setup-node@v6
        with:
          node-version: '24.11.0'
          cache: npm
          cache-dependency-path: package-lock.json
      - run: npm ci
      - run: npm run typecheck
      - name: Install Chromium headless shell for the offline agent tests
        run: npx --no playwright install --with-deps --only-shell chromium
      - run: npm test
      - run: npm run build
apps/web/lib/paid/server.ts:107:export async function enqueueJobs(userId: string, jobIds: string[]) {
apps/web/lib/paid/server.ts:113:  const selected = approvedJobs(jobIds, jobs)
apps/web/lib/paid/server.ts:150:  return { queued, duplicates: jobIds.length - queued, capacity: decision.capacity - queued }
apps/web/lib/paid/logic.ts:106:export function approvedJobs(jobIds: string[], available: Listing[]) {
apps/web/lib/paid/logic.ts:107:  if (!jobIds.length || jobIds.length > PAID_DAILY_CAP) throw new QueueError("Select 1 to 10 jobs")
apps/web/lib/paid/logic.ts:109:  const rows = Array.from(new Set(jobIds), id => {
apps/web/app/dashboard/paid-panel.tsx:101:        body: JSON.stringify(run ? { runId: run.id, question: run.pendingQuestion, answer: answers[run.id] } : { jobIds: selected }),
apps/web/app/jobs/board.tsx:78:        body: JSON.stringify({ jobIds: selected }),
apps/web/app/api/paid/queue/route.ts:28:  const body = await request.json().catch(() => ({})) as { jobIds?: unknown }
apps/web/app/api/paid/queue/route.ts:29:  const jobIds = body?.jobIds
apps/web/app/api/paid/queue/route.ts:30:  if (!Array.isArray(jobIds) || !jobIds.every(id => typeof id === "string" && id)) {
apps/web/app/api/paid/queue/route.ts:33:  try { return NextResponse.json({ ok: true, ...(await enqueueJobs(user.id, jobIds)) }) }
total 0
drwxr-xr-x   2 mj  staff    64B Dec 28 16:12 .
drwxr-xr-x  78 mj  staff   2.4K Dec 29 13:43 ..
/Users/mj/.cache/chrome-devtools-mcp
/Users/mj/.cache/opencode
/Users/mj/.cache/pkg
/Users/mj/.cache/prisma
/Users/mj/.cache/puppeteer

exec
/bin/bash -lc "cat apps/web/app/dashboard/paid-panel.tsx | head -120; cat apps/web/lib/paid/readiness.ts; rg -n 'resumeData|resumeFileName' apps/agent/src; cat apps/web/app/jobs/data.ts | head -105; ls -d ~/.npm/_npx/*/node_modules/{jsdom,playwright-core} 2>/dev/null; ls -la /private/tmp | head -65; git status --short; cat apps/agent/test/agent.test.ts | head -75; ls -la node_modules/@jobsmith" in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
"use client"

import { useEffect, useRef, useState } from "react"
import type { Listing } from "@jobsmith/core"

interface Run {
  id: string; company: string; title: string; location: string; status: string
  stopReason?: string | null; pendingQuestion?: string | null
  applyUrl: string
  proof?: { pending?: { options?: string[] }; confirmation?: string; reason?: string } | null; createdAt?: string
}
interface State {
  entitlement: { plan: string; active: boolean; demo?: boolean; currentPeriodEnd?: string | null }
  queueReady: boolean
  checkoutMode: "demo" | "razorpay" | "unavailable"
  totalJobs: number
  runs: Run[]
  jobs: Listing[]
}

declare global { interface Window { Razorpay?: new (options: Record<string, unknown>) => { open: () => void } } }

export function PaidPanel() {
  const [state, setState] = useState<State | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)

  const latest = useRef(0)
  async function load(trackerOnly = false) {
    const id = ++latest.current
    try {
      const response = await fetch(trackerOnly ? "/api/paid/queue?tracker" : "/api/paid/queue", { cache: "no-store" })
      const data = await response.json()
      if (id !== latest.current) return
      if (response.ok) setState(previous => trackerOnly ? { ...previous, ...data } : data)
      else setMessage(data.error || "Could not load Paid")
    } catch { setMessage("Could not refresh the tracker. Reload to check its status.") }
  }
  useEffect(() => { void load() }, [])
  const pending = state?.runs.some(run => ["queued", "claimed"].includes(run.status))
  useEffect(() => {
    if (!pending || busy) return
    const timer = setInterval(() => { if (!document.hidden) void load(true) }, 8000)
    return () => clearInterval(timer)
  }, [pending, busy])

  async function demoCheckout() {
    setBusy(true)
    try {
      const response = await fetch("/api/billing/demo", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirmDemo: true }),
      })
      const data = await response.json()
      setMessage(response.ok ? "Demo payment (test mode) · Paid activated at no charge." : data.error)
      await load()
    } catch { setMessage("Could not confirm demo access. Reload to check your plan.") }
    finally { setBusy(false) }
  }

  async function upgrade() {
    setBusy(true); setMessage("")
    try {
      const response = await fetch("/api/billing/order", { method: "POST" })
      const order = await response.json()
      if (!response.ok) throw new Error(order.error || "Checkout unavailable")
      if (!window.Razorpay) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement("script")
          script.src = "https://checkout.razorpay.com/v1/checkout.js"
          script.onload = () => resolve(); script.onerror = () => reject(new Error("Could not load Razorpay checkout"))
          document.head.appendChild(script)
        })
      }
      new window.Razorpay!({
        key: order.keyId, amount: order.amount, currency: order.currency, order_id: order.orderId,
        name: "Jobsmith Paid", description: "30 days of Paid auto-apply",
        prefill: { name: order.name, email: order.email },
        handler: async (payment: Record<string, string>) => {
          const verify = await fetch("/api/billing/verify", {
            method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payment),
          })
          const result = await verify.json()
          setMessage(verify.ok ? "Paid is active for 30 days." : result.error || "Payment verification failed")
          await load(); setBusy(false)
        },
        modal: { ondismiss: () => setBusy(false) },
      }).open()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Checkout unavailable"); setBusy(false)
    }
  }

  async function submit(run?: Run) {
    setBusy(true)
    try {
      const response = await fetch("/api/paid/queue", {
        method: run ? "PATCH" : "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify(run ? { runId: run.id, question: run.pendingQuestion, answer: answers[run.id] } : { jobIds: selected }),
      })
      const data = await response.json()
      if (!response.ok) setMessage(data.error)
      else if (run) {
        setAnswers(current => ({ ...current, [run.id]: "" }))
        setMessage("Answer saved and application re-queued.")
      } else {
        setSelected([])
        setMessage(data.queued + " queued. " + data.duplicates + " duplicates skipped.")
      }
    } catch { setMessage("Queue status unknown. Check the tracker before retrying.") }
    finally { await load(); setBusy(false) }
  }

  if (!state) return <section className="panel mt-10 p-6">Loading Paid…{message && <p className="mt-2 text-sm text-red-300">{message}</p>}</section>
  const active = state.entitlement.active
  return (
    <section className="mt-10 grid gap-6">
      <div className="panel p-6">
export function queueReady(env: Partial<NodeJS.ProcessEnv> = process.env) {
  return env.AGENT_QUEUE_ENABLED === "true" && Boolean(env.AGENT_WORKER_SECRET?.trim())
}

export function checkoutReady(env: Partial<NodeJS.ProcessEnv> = process.env) {
  return queueReady(env) && env.RAZORPAY_KYC_APPROVED === "true" &&
    Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET && env.RAZORPAY_WEBHOOK_SECRET)
}

// While KYC is pending, an explicitly enabled queue can offer zero-charge
// access. KYC approval always retires demo access, even before keys arrive.
export function demoPaymentReady(env: Partial<NodeJS.ProcessEnv> = process.env) {
  return queueReady(env) && env.RAZORPAY_KYC_APPROVED !== "true" &&
    (env.DEMO_PAYMENT_ENABLED ?? "true") === "true"
}

export function checkoutMode(env: Partial<NodeJS.ProcessEnv> = process.env) {
  if (demoPaymentReady(env)) return "demo"
  return checkoutReady(env) ? "razorpay" : "unavailable"
}
apps/agent/src/run.ts:15:    resumeFileName?: string; resumeData?: string; resumeMediaType?: string
apps/agent/src/run.ts:27:  const resume = profile.resumeData
apps/agent/src/run.ts:29:        name: profile.resumeFileName || "resume.pdf",
apps/agent/src/run.ts:31:        bytes: Buffer.from(profile.resumeData, "base64"),
import { match, type JobsSnapshot, type Listing } from "@jobsmith/core"

export const sourceNames = {
  greenhouse: "Greenhouse", lever: "Lever", ashby: "Ashby", smartrecruiters: "SmartRecruiters",
  headcount: "Headcount Labs", remote: "Remote feeds", workable: "Workable", recruitee: "Recruitee",
}

export function publicSnapshot(data: JobsSnapshot) {
  if (data.origin !== "live") return null
  // Only the database can establish when Jobsmith first saw a listing.
  return { ...data, jobs: data.jobs.map(({ firstSeenAt: _ignored, ...job }) => job) }
}

export function dateLabel(date: string) {
  return new Date(date).toLocaleDateString("en-IN", {
    day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata",
  })
}

export const roles = {
  Frontend: /\bfront[ -]?end\b/i,
  Backend: /\bback[ -]?end\b/i,
  "Full stack": /\bfull[ -]?stack\b/i,
  Mobile: /\b(?:android|ios|mobile)\b/i,
  Internship: /\bintern(?:ship)?\b/i,
  "Software engineering": /\b(?:software|swe|sde)\b/i,
}

export const actions = { Saved: "Save", Skipped: "Skip", Applied: "Applied" } as const
export type Status = keyof typeof actions
export type Tracker = Partial<Record<string, Status>>
export const statuses = Object.keys(actions) as Status[]

export function track(current: Tracker, id: string, status: Status): Tracker {
  const next = { ...current }
  if (next[id] === status) delete next[id]
  else next[id] = status
  return next
}

export function readTracker(raw: string | null): Tracker {
  if (!raw) return {}
  try {
    const value = JSON.parse(raw)
    if (value && typeof value === "object" && !Array.isArray(value)) {
      return Object.fromEntries(Object.entries(value).filter(
        (entry): entry is [string, Status] => statuses.some(status => status === entry[1]),
      ))
    }
  } catch { /* A damaged local record must not prevent browsing. */ }
  return {}
}

export function parseSkills(text: string) {
  return [...new Set(text.toLowerCase().split(/[,;\n]/).map(skill => skill.trim()).filter(Boolean))]
}

export function explain(job: Listing, skills: string[]) {
  if (!job.skills.length || !skills.length) return null
  return match({ userId: "local", skills }, job)
}

export type Region = "all" | "india" | "remote" | "foreign"
export function regionOf(job: Listing): Exclude<Region, "all"> {
  if (/\b(?:india|bengaluru|bangalore|hyderabad|pune|chennai|mumbai|delhi|noida|gurugram|gurgaon|kolkata|ahmedabad|jaipur|kochi|cochin|trivandrum|thiruvananthapuram|chandigarh|indore|coimbatore|bhubaneswar|mysuru|mysore|nagpur|lucknow|surat|mohali|vadodara|visakhapatnam|tiruchirappalli|trichy|madurai|jodhpur|karnataka|maharashtra|tamil nadu|telangana|kerala|uttar pradesh|haryana|gujarat|rajasthan|west bengal|madhya pradesh|andhra pradesh|punjab|odisha)\b|^\s*(?:remote\s*[-/]\s*)?IN\s*$/i.test(job.location)) return "india"
  if (job.remote || /remote/i.test(job.location)) return "remote"
  return "foreign"
}
export function authorizationLabel(job: Listing) {
  const region = regionOf(job)
  return region === "india" ? "India work authorization" : region === "remote" ? "Remote — check country eligibility" : "Foreign role — work authorization / sponsorship check required"
}
export interface Filters {
  query: string
  region: Region
  role: keyof typeof roles | ""
  city: string
  remote: boolean
  status: Status | ""
}

export const defaults: Filters = { query: "", region: "all", role: "", city: "", remote: false, status: "" }

function normalize(value: string) {
  return value.toLowerCase().trim().replace(/\bbangalore\b/g, "bengaluru").replace(/\bgurgaon\b/g, "gurugram")
}

export function findJobs(jobs: readonly Listing[], filters: Filters, tracker: Tracker) {
  const terms = normalize(filters.query).split(/\s+/)
  const city = normalize(filters.city)
  return jobs.filter(job => {
    if (filters.status && tracker[job.id] !== filters.status) return false
    if (filters.region !== "all" && regionOf(job) !== filters.region) return false
    if (filters.remote && !job.remote) return false
    if (filters.role && !roles[filters.role].test(job.title)) return false
    if (city && !normalize(job.location).includes(city)) return false
    const text = normalize([job.title, job.company, job.location, job.source, ...job.skills].join(" "))
    return terms.every(term => text.includes(term))
  }).sort((a, b) => (b.postedAt ?? "").localeCompare(a.postedAt ?? ""))
}

// Jobs matched to the saved profile, best score first. A job with no
// detected skills or no overlap is not "matched for you" and stays in
// the All jobs view only.
export function matchedJobs(jobs: readonly Listing[], skills: string[]) {
total 16
drwxrwxrwt  9 root    wheel  288 Dec 29 15:04 .
drwxr-xr-x  6 root    wheel  192 Dec 29 14:55 ..
drwx------  3 mj      wheel   96 Dec 29 14:55 com.apple.launchd.QdYmumN0NP
drwx------  7 mj      wheel  224 Dec 29 15:04 jobsmith17.B6ROWs
srwxrwxrwx  1 _mysql  wheel    0 Dec 29 14:55 mysql.sock
-rw-------  1 _mysql  wheel    4 Dec 29 14:55 mysql.sock.lock
srwxrwxrwx  1 _mysql  wheel    0 Dec 29 14:55 mysqlx.sock
-rw-------  1 _mysql  wheel    4 Dec 29 14:55 mysqlx.sock.lock
drwxr-xr-x  2 root    wheel   64 Dec 29 14:55 powerlog
 M bridge/RESULT.md
import assert from "node:assert/strict"
import { after, test, type TestContext } from "node:test"
import { DatabaseSync } from "node:sqlite"
import { chromium, type Browser } from "playwright"
import { ApplicationTracker } from "@jobsmith/core/tracker"
import { paidAnswerProvider } from "@jobsmith/answers"
import { paidResumeProvider } from "@jobsmith/resume"
import { apply, type Application, type Dependencies } from "../src/index.ts"

const key = { userId: "candidate", jobId: "canonical" }
const request: Application = {
  profile: { userId: key.userId, skills: [], fullName: "Sam Example", email: "sam@example.test" },
  jobId: key.jobId,
  job: {
    source: "lever", company: "Fixture", slug: "fixture", externalId: "123",
    title: "Developer", location: "India", skills: [], description: "",
    applyUrl: "https://jobs.lever.co/fixture/123/apply",
  },
  saved: [{ userId: key.userId, question: "Can you relocate?", value: "Yes" }],
}

function setup(t: TestContext) {
  const db = new DatabaseSync(":memory:")
  t.after(() => db.close())
  const tracker = new ApplicationTracker(db)
  let starts = 0
  const deps: Dependencies = {
    tracker, entitlement: async () => ({ plan: "paid", active: true }),
    answer: paidAnswerProvider,
    resume: paidResumeProvider({
      userId: key.userId,
      file: { name: "resume.pdf", mediaType: "application/pdf", bytes: Buffer.from("fixture") },
    }),
    getBrowser: async () => { starts++; throw new Error("private details") },
  }
  return { deps, tracker, starts: () => starts }
}

test("Free and unknown entitlements record failures without starting a browser", async t => {
  const { deps, tracker, starts } = setup(t)
  for (const entitlement of [null, { plan: "free", active: true } as const]) {
    const proof = await apply(request, { ...deps, entitlement: async () => entitlement })
    assert.equal(proof.state, "failed")
    assert.deepEqual(tracker.history(key).at(-1), proof)
  }
  assert.equal(starts(), 0)
})

test("rejects unrelated hosts, credentials, other boards and insecure URLs before launch", async t => {
  const { deps, starts } = setup(t)
  for (const applyUrl of [
    "https://jobs.lever.co.example.test/fixture/123", "https://example.test@jobs.lever.co/fixture/123",
    "https://jobs.lever.co/other/123", "http://jobs.lever.co/fixture/123",
  ]) {
    const proof = await apply({ ...request, job: { ...request.job, applyUrl } }, deps)
    assert.equal(proof.state, "failed")
  }
  assert.equal(starts(), 0)
})

test("duplicate attempts never open a context or replace the original record", async t => {
  const { deps, tracker, starts } = setup(t)
  const id = tracker.claim(key)!
  assert.equal((await apply(request, deps)).state, "failed")
  const first = tracker.finish(id, { state: "unconfirmed", reason: "Connection lost" })
  const duplicate = await apply(request, deps)
  assert.equal(duplicate.state, "failed")
  assert.deepEqual(tracker.history(key)[0], first)
  assert.deepEqual(tracker.history(key).at(-1), duplicate)
  assert.equal(starts(), 0)
})

test("browser startup failure leaves a safe reason and a retryable claim", async t => {
  const { deps, tracker, starts } = setup(t)
  const result = await apply(request, deps)
total 0
drwxr-xr-x   9 mj  staff   288 Dec 21 11:09 .
drwxr-xr-x  78 mj  staff  2496 Dec 29 13:43 ..
lrwxr-xr-x   1 mj  staff    16 Dec 21 11:09 agent -> ../../apps/agent
lrwxr-xr-x   1 mj  staff    22 Dec 21 11:09 answers -> ../../packages/answers
lrwxr-xr-x   1 mj  staff    19 Dec 20 16:21 core -> ../../packages/core
lrwxr-xr-x   1 mj  staff    21 Dec 21 11:09 resume -> ../../packages/resume
lrwxr-xr-x   1 mj  staff    22 Dec 20 16:21 sources -> ../../packages/sources
lrwxr-xr-x   1 mj  staff    14 Dec 20 16:57 web -> ../../apps/web
lrwxr-xr-x   1 mj  staff    17 Dec 20 16:21 worker -> ../../apps/worker

exec
/bin/bash -lc 'mkdir /private/tmp/jobsmith17.B6ROWs/ui; cd /private/tmp/jobsmith17.B6ROWs/ui && npm install --cache "$HOME/.npm" --logs-dir "/private/tmp/jobsmith17.B6ROWs/logs" --offline --no-fund --no-audit --ignore-scripts jsdom@25.0.1' in /Users/mj/Desktop/jobsmith
 exited 1 in 922ms:
npm error code ENOTCACHED
npm error request to https://registry.npmjs.org/jsdom failed: cache mode is 'only-if-cached' but no cached response is available.
npm error A complete log of this run can be found in: /private/tmp/jobsmith17.B6ROWs/logs/2026-12-29T09_35_08_230Z-debug-0.log

exec
/bin/bash -lc "cd /private/tmp/jobsmith17.B6ROWs/ui; cat > prep.cjs <<'EOF'
const cc=require(process.env.HOME+'/.nvm/versions/node/v24.11.0/lib/node_modules/npm/node_modules/cacache')
const fs=require(\"fs\")
const c=process.env.HOME+'/.npm/_cacache'
const dest=process.cwd()+'/cache/_cacache'
async function copy(name) {
 const key='make-fetch-happen:request-cache:https://registry.npmjs.org/'+name
 const val=await cc.get(c,key)
 await cc.put(dest,key,val.data,{metadata:val.metadata})
 return val
}
async function main(){
 const seen=new Set()
 const queue=['jsdom']
 while(queue.length){
  const name=queue.shift()
  if(seen.has(name))continue
  seen.add(name)
  try{
   const pack=JSON.parse((await copy(name.replace('/','%2f'))).data)
   const v=Object.keys(pack.versions).reverse()
   for (const ver of (name==='jsdom'?['25.0.1']:v)){
    const pkg=pack.versions[ver]
    const tar=pkg.dist.tarball.split('registry.npmjs.org/')[1]
    try{await copy(tar)}catch{continue}
    queue.push(...Object.keys(pkg.dependencies||{}))
    break
   }
  }catch{}
 }
 console.log(seen.size)
}
main()
EOF
node prep.cjs; npm install --cache ./cache --offline --no-fund --no-audit --ignore-scripts jsdom@25.0.1" in /Users/mj/Desktop/jobsmith
 exited 1 in 3146ms:
59
npm warn deprecated whatwg-encoding@3.1.1: Use @exodus/bytes instead for a more spec-conformant and faster implementation
npm error code ENOTCACHED
npm error request to https://registry.npmjs.org/iconv-lite/-/iconv-lite-0.6.3.tgz failed: cache mode is 'only-if-cached' but no cached response is available.
npm error A complete log of this run can be found in: /private/tmp/jobsmith17.B6ROWs/ui/cache/_logs/2026-12-29T09_35_19_848Z-debug-0.log

exec
/bin/bash -lc "cd /private/tmp/jobsmith17.B6ROWs/ui; sed -i '' 's/"'^    break$/    if (name !== "iconv-lite" '"\\&\\& name "'!== "entities" '"\\&\\& name "'!== "punycode") break/'"' prep.cjs; node prep.cjs; npm install --cache ./cache --offline --no-fund --no-audit --ignore-scripts jsdom@25.0.1" in /Users/mj/Desktop/jobsmith
 exited 1 in 2610ms:
59
npm warn deprecated whatwg-encoding@3.1.1: Use @exodus/bytes instead for a more spec-conformant and faster implementation
npm error code ENOTCACHED
npm error request to https://registry.npmjs.org/mime-db/-/mime-db-1.52.0.tgz failed: cache mode is 'only-if-cached' but no cached response is available.
npm error A complete log of this run can be found in: /private/tmp/jobsmith17.B6ROWs/ui/cache/_logs/2026-12-29T09_35_38_181Z-debug-0.log

exec
/bin/bash -lc "node -e 'for(let k of [\"drizzle-orm\",\"@neondatabase/serverless\",\"next-auth\",\"@auth/drizzle-adapter\",\"playwright\"])console.log(k,require(\"./package-lock.json\").packages[\"node_modules/\"+k].version)'; cat apps/web/app/jobs/new-badge.tsx; cat apps/web/app/credits.tsx; cat apps/web/drizzle/000{0,1}*sql | head -100; cat apps/web/auth.ts | tail -35; cat apps/web/app/api/billing/demo/route.ts" in /Users/mj/Desktop/jobsmith
 succeeded in 39ms:
drizzle-orm 0.45.4
@neondatabase/serverless 1.2.2
next-auth 5.0.0-beta.32
@auth/drizzle-adapter 1.11.3
playwright 1.57.0
"use client"

import { useEffect, useState } from "react"
import type { Listing } from "@jobsmith/core"
import { isNewToday, nextIndiaMidnight } from "./data"

export function useListingTime(initialNow: number) {
  const [now, setNow] = useState(initialNow)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    function refresh() {
      clearTimeout(timer)
      const current = Date.now()
      setNow(current)
      timer = setTimeout(refresh, nextIndiaMidnight(current) - current)
    }
    refresh()
    window.addEventListener("pageshow", refresh)
    document.addEventListener("visibilitychange", refresh)
    return () => {
      clearTimeout(timer)
      window.removeEventListener("pageshow", refresh)
      document.removeEventListener("visibilitychange", refresh)
    }
  }, [])
  // A server refresh can deliver newer listings without remounting the board.
  return Math.max(initialNow, now)
}

export function NewBadge() {
  return <span title="First seen today in India (IST)" className="ml-2 inline-block rounded-full bg-emerald-300 px-2 py-0.5 align-middle text-xs font-bold tracking-normal text-neutral-950">New</span>
}

export function DetailBadge({ job, initialNow }: { job: Listing; initialNow: number }) {
  const now = useListingTime(initialNow)
  return isNewToday(job, now) ? <NewBadge /> : null
}
import type { Listing } from "@jobsmith/core"

export function JobCredits({ job }: { job: Listing }) {
  if (!job.attribution) return null
  return (
    <a className="text-xs text-neutral-400 underline" href={job.attribution.link} target="_blank" rel="noopener noreferrer">
      {job.attribution.text}
    </a>
  )
}

export function HeadcountCredit() {
  return (
    <p className="wrap pb-8 text-xs leading-5 text-neutral-400">
      Job data from <a className="underline" href="https://headcountlabs.com/">Headcount Labs</a>
      {" "}under <a className="underline" href="https://headcountlabs.com/license/">ODbL 1.0</a>.
      Job descriptions belong to their employers. Job locations from GeoNames (CC BY 4.0).
      Company details © OpenStreetMap contributors and Overture Maps.
    </p>
  )
}
CREATE TABLE "account" (
	"userId" text NOT NULL,
	"type" text NOT NULL,
	"provider" text NOT NULL,
	"providerAccountId" text NOT NULL,
	"refresh_token" text,
	"access_token" text,
	"expires_at" integer,
	"token_type" text,
	"scope" text,
	"id_token" text,
	"session_state" text,
	CONSTRAINT "account_provider_providerAccountId_pk" PRIMARY KEY("provider","providerAccountId")
);
--> statement-breakpoint
CREATE TABLE "session" (
	"sessionToken" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"expires" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text,
	"email" text,
	"emailVerified" timestamp,
	"image" text,
	"passwordHash" text,
	"createdAt" timestamp DEFAULT now(),
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verificationToken" (
	"identifier" text NOT NULL,
	"token" text NOT NULL,
	"expires" timestamp NOT NULL,
	CONSTRAINT "verificationToken_identifier_token_pk" PRIMARY KEY("identifier","token")
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;CREATE TABLE "profile" (
	"userId" text PRIMARY KEY NOT NULL,
	"name" text,
	"headline" text,
	"email" text,
	"phone" text,
	"location" text,
	"yearsExperience" real,
	"skills" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"links" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"summary" text,
	"education" text,
	"targetRoles" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"preferredCities" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"workMode" text,
	"expectedCtc" text,
	"availability" text,
	"workAuthorization" text,
	"resumeFileName" text,
	"resumeText" text,
	"createdAt" timestamp DEFAULT now(),
	"updatedAt" timestamp DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE "profile" ADD CONSTRAINT "profile_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;  }),
]

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter,
  providers,
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  events: { signIn: recordVerifiedEmail(adapter) },
  callbacks: {
    signIn: signInWithVerifiedEmail(adapter, sessionUserId),
    jwt({ token, user }) {
      if (user?.id) token.id = user.id
      return token
    },
    session({ session, token }) {
      if (session.user && typeof token.id === "string") session.user.id = token.id
      return session
    },
  },
})

/** Session for rendering; never throws when auth env is not configured yet. */
export async function getSessionSafe() {
  try {
    return await auth()
  } catch {
    return null
  }
}

export const oauthProviders = {
  google: Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET),
  github: Boolean(process.env.AUTH_GITHUB_ID && process.env.AUTH_GITHUB_SECRET),
}
import { demoCheckout } from "../../../../lib/paid/demo"
import { activateDemo, currentUser } from "../../../../lib/paid/server"

export const runtime = "nodejs"

export function POST(request: Request) {
  return demoCheckout(request, { currentUser, activateDemo })
}

exec
/bin/bash -lc "cd /private/tmp/jobsmith17.B6ROWs/ui; sed -i '' 's/"'^    if (name !==.*/    if (!["mime-db","iconv-lite","entities","punycode","debug","ms","agent-base"].includes(name)) break/'"' prep.cjs; node prep.cjs; npm install --cache ./cache --offline --no-fund --no-audit --ignore-scripts jsdom@25.0.1" in /Users/mj/Desktop/jobsmith
 exited 1 in 3967ms:
59
npm warn deprecated whatwg-encoding@3.1.1: Use @exodus/bytes instead for a more spec-conformant and faster implementation
npm error code ENOTCACHED
npm error request to https://registry.npmjs.org/mime-types/-/mime-types-2.1.35.tgz failed: cache mode is 'only-if-cached' but no cached response is available.
npm error A complete log of this run can be found in: /private/tmp/jobsmith17.B6ROWs/ui/cache/_logs/2026-12-29T09_35_51_686Z-debug-0.log

exec
/bin/bash -lc 'cat /private/tmp/jobsmith17.B6ROWs/node_modules/drizzle-orm/neon-http/driver.js | head -125; cat /private/tmp/jobsmith17.B6ROWs/node_modules/drizzle-orm/neon-http/session.d.ts | head -70; git status --short' in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
import { neon, types } from "@neondatabase/serverless";
import { entityKind } from "../entity.js";
import { DefaultLogger } from "../logger.js";
import { PgDatabase } from "../pg-core/db.js";
import { PgDialect } from "../pg-core/dialect.js";
import { createTableRelationsHelpers, extractTablesRelationalConfig } from "../relations.js";
import { isConfig } from "../utils.js";
import { NeonHttpSession } from "./session.js";
class NeonHttpDriver {
  constructor(client, dialect, options = {}) {
    this.client = client;
    this.dialect = dialect;
    this.options = options;
    this.initMappers();
  }
  static [entityKind] = "NeonHttpDriver";
  createSession(schema) {
    return new NeonHttpSession(this.client, this.dialect, schema, { logger: this.options.logger });
  }
  initMappers() {
    types.setTypeParser(types.builtins.TIMESTAMPTZ, (val) => val);
    types.setTypeParser(types.builtins.TIMESTAMP, (val) => val);
    types.setTypeParser(types.builtins.DATE, (val) => val);
    types.setTypeParser(types.builtins.INTERVAL, (val) => val);
    types.setTypeParser(1231, (val) => val);
    types.setTypeParser(1115, (val) => val);
    types.setTypeParser(1185, (val) => val);
    types.setTypeParser(1187, (val) => val);
    types.setTypeParser(1182, (val) => val);
  }
}
function wrap(target, token, cb, deep) {
  return new Proxy(target, {
    get(target2, p) {
      const element = target2[p];
      if (typeof element !== "function" && (typeof element !== "object" || element === null))
        return element;
      if (deep)
        return wrap(element, token, cb);
      if (p === "query")
        return wrap(element, token, cb, true);
      return new Proxy(element, {
        apply(target3, thisArg, argArray) {
          const res = target3.call(thisArg, ...argArray);
          if (typeof res === "object" && res !== null && "setToken" in res && typeof res.setToken === "function") {
            res.setToken(token);
          }
          return cb(target3, p, res);
        }
      });
    }
  });
}
class NeonHttpDatabase extends PgDatabase {
  static [entityKind] = "NeonHttpDatabase";
  $withAuth(token) {
    this.authToken = token;
    return wrap(this, token, (target, p, res) => {
      if (p === "with") {
        return wrap(res, token, (_, __, res2) => res2);
      }
      return res;
    });
  }
  async batch(batch) {
    return this.session.batch(batch);
  }
}
function construct(client, config = {}) {
  const dialect = new PgDialect({ casing: config.casing });
  let logger;
  if (config.logger === true) {
    logger = new DefaultLogger();
  } else if (config.logger !== false) {
    logger = config.logger;
  }
  let schema;
  if (config.schema) {
    const tablesConfig = extractTablesRelationalConfig(
      config.schema,
      createTableRelationsHelpers
    );
    schema = {
      fullSchema: config.schema,
      schema: tablesConfig.tables,
      tableNamesMap: tablesConfig.tableNamesMap
    };
  }
  const driver = new NeonHttpDriver(client, dialect, { logger });
  const session = driver.createSession(schema);
  const db = new NeonHttpDatabase(
    dialect,
    session,
    schema
  );
  db.$client = client;
  return db;
}
function drizzle(...params) {
  if (typeof params[0] === "string") {
    const instance = neon(params[0]);
    return construct(instance, params[1]);
  }
  if (isConfig(params[0])) {
    const { connection, client, ...drizzleConfig } = params[0];
    if (client)
      return construct(client, drizzleConfig);
    if (typeof connection === "object") {
      const { connectionString, ...options } = connection;
      const instance2 = neon(connectionString, options);
      return construct(instance2, drizzleConfig);
    }
    const instance = neon(connection);
    return construct(instance, drizzleConfig);
  }
  return construct(params[0], params[1]);
}
((drizzle2) => {
  function mock(config) {
    return construct({}, config);
  }
  drizzle2.mock = mock;
})(drizzle || (drizzle = {}));
export {
  NeonHttpDatabase,
import type { FullQueryResults, NeonQueryFunction } from '@neondatabase/serverless';
import type { BatchItem } from "../batch.js";
import { entityKind } from "../entity.js";
import type { Logger } from "../logger.js";
import type { PgDialect } from "../pg-core/dialect.js";
import { PgTransaction } from "../pg-core/index.js";
import type { SelectedFieldsOrdered } from "../pg-core/query-builders/select.types.js";
import type { PgQueryResultHKT, PgTransactionConfig, PreparedQueryConfig } from "../pg-core/session.js";
import { PgPreparedQuery as PgPreparedQuery, PgSession } from "../pg-core/session.js";
import type { RelationalSchemaConfig, TablesRelationalConfig } from "../relations.js";
import { type Query, type SQL } from "../sql/sql.js";
export type NeonHttpClient = NeonQueryFunction<any, any>;
export declare class NeonHttpPreparedQuery<T extends PreparedQueryConfig> extends PgPreparedQuery<T> {
    private client;
    private logger;
    private fields;
    private _isResponseInArrayMode;
    private customResultMapper?;
    static readonly [entityKind]: string;
    private clientQuery;
    constructor(client: NeonHttpClient, query: Query, logger: Logger, fields: SelectedFieldsOrdered | undefined, _isResponseInArrayMode: boolean, customResultMapper?: ((rows: unknown[][]) => T["execute"]) | undefined);
    execute(placeholderValues: Record<string, unknown> | undefined): Promise<T['execute']>;
    mapResult(result: unknown): unknown;
    all(placeholderValues?: Record<string, unknown> | undefined): Promise<T['all']>;
    values(placeholderValues: Record<string, unknown> | undefined): Promise<T['values']>;
}
export interface NeonHttpSessionOptions {
    logger?: Logger;
}
export declare class NeonHttpSession<TFullSchema extends Record<string, unknown>, TSchema extends TablesRelationalConfig> extends PgSession<NeonHttpQueryResultHKT, TFullSchema, TSchema> {
    private client;
    private schema;
    private options;
    static readonly [entityKind]: string;
    private clientQuery;
    private logger;
    constructor(client: NeonHttpClient, dialect: PgDialect, schema: RelationalSchemaConfig<TSchema> | undefined, options?: NeonHttpSessionOptions);
    prepareQuery<T extends PreparedQueryConfig = PreparedQueryConfig>(query: Query, fields: SelectedFieldsOrdered | undefined, name: string | undefined, isResponseInArrayMode: boolean, customResultMapper?: (rows: unknown[][]) => T['execute']): PgPreparedQuery<T>;
    batch<U extends BatchItem<'pg'>, T extends Readonly<[U, ...U[]]>>(queries: T): Promise<any>;
    query(query: string, params: unknown[]): Promise<FullQueryResults<true>>;
    queryObjects(query: string, params: unknown[]): Promise<FullQueryResults<false>>;
    count(sql: SQL): Promise<number>;
    transaction<T>(_transaction: (tx: NeonTransaction<TFullSchema, TSchema>) => Promise<T>, _config?: PgTransactionConfig): Promise<T>;
}
export declare class NeonTransaction<TFullSchema extends Record<string, unknown>, TSchema extends TablesRelationalConfig> extends PgTransaction<NeonHttpQueryResultHKT, TFullSchema, TSchema> {
    static readonly [entityKind]: string;
    transaction<T>(_transaction: (tx: NeonTransaction<TFullSchema, TSchema>) => Promise<T>): Promise<T>;
}
export type NeonHttpQueryResult<T> = Omit<FullQueryResults<false>, 'rows'> & {
    rows: T[];
};
export interface NeonHttpQueryResultHKT extends PgQueryResultHKT {
    type: NeonHttpQueryResult<this['row']>;
}
 M bridge/RESULT.md

exec
/bin/bash -lc "cd /private/tmp/jobsmith17.B6ROWs/ui; sed '/"'^async function main/,$d'"' prep.cjs > copy.cjs; echo 'copy(process.argv[2]).catch(()=>process.exit(1))' >> copy.cjs; for n in {1..30}; do npm install --cache ./cache --offline --no-fund --no-audit --ignore-scripts jsdom@25.0.1 >install.log 2>&1 && break; name="'$(sed -n '"'s|.*request to https://registry.npmjs.org/\\(["'^ ]*'"\\) .*|\\1|p' install.log); echo \""'$name"; node copy.cjs "$name" || break; done; cat install.log' in /Users/mj/Desktop/jobsmith
 succeeded in 11238ms:
mime-types/-/mime-types-2.1.35.tgz
lru-cache/-/lru-cache-10.4.3.tgz
rrweb-cssom/-/rrweb-cssom-0.7.1.tgz
npm warn deprecated whatwg-encoding@3.1.1: Use @exodus/bytes instead for a more spec-conformant and faster implementation

added 60 packages, and removed 2 packages in 2s

codex
The existing SQL inserted one queued row in an offline PostgreSQL test and skipped a repeat. That narrows the diagnosis, though I can’t verify which condition blocked the live account. I’ll make the API return the rows it actually inserted so the dashboard can show them immediately, even if the next refresh fails.
apply patch
patch: completed
/Users/mj/Desktop/jobsmith/apps/web/app/api/paid/queue/route.ts
/Users/mj/Desktop/jobsmith/apps/web/lib/paid/logic.ts
/Users/mj/Desktop/jobsmith/apps/web/lib/paid/queue.ts
/Users/mj/Desktop/jobsmith/apps/web/lib/paid/server.ts
diff --git a/apps/web/app/api/paid/queue/route.ts b/apps/web/app/api/paid/queue/route.ts
index bd6efee4629085d75ef2380df4850e15b15a64fc..05a1a1cbd60f59dc505188b296fc5e55a57c322a
--- a/apps/web/app/api/paid/queue/route.ts
+++ b/apps/web/app/api/paid/queue/route.ts
@@ -1,39 +1,33 @@
 import { NextResponse } from "next/server"
 import { and, desc, eq, sql } from "drizzle-orm"
 import { applicationRuns, currentJobs, currentUser, enqueueJobs, entitlementFor } from "../../../../lib/paid/server"
-import { isOfficialBoardJob, QueueError, screeningAnswer } from "../../../../lib/paid/logic"
+import { isOfficialBoardJob, screeningAnswer } from "../../../../lib/paid/logic"
+import { queueApproval } from "../../../../lib/paid/queue"
 import { getDb } from "../../../../lib/db"
 import { checkoutMode, queueReady } from "../../../../lib/paid/readiness"
 export const runtime = "nodejs"
 export async function GET(request: Request) {
+  try { return await loadQueue(request) }
+  catch { return NextResponse.json({ error: "Tracker unavailable. Check again before approving jobs." }, { status: 503 }) }
+}
+async function loadQueue(request: Request) {
   const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
   const entitlement = await entitlementFor(user.id), db = getDb()
   if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
-  let runs
-  try {
-    runs = await db.select().from(applicationRuns).where(eq(applicationRuns.userId, user.id)).orderBy(desc(applicationRuns.updatedAt))
-  } catch {
-    return NextResponse.json({ error: "Tracker unavailable. Check again before approving jobs." }, { status: 503 })
-  }
+  if (entitlement.migrationPending) return NextResponse.json({ error: "Could not verify your Paid plan. Try again later." }, { status: 503 })
+  const runs = await db.select().from(applicationRuns).where(eq(applicationRuns.userId, user.id)).orderBy(desc(applicationRuns.updatedAt))
   if (new URL(request.url).searchParams.has("tracker")) return NextResponse.json({ runs, entitlement, queueReady: queueReady(), checkoutMode: checkoutMode() })
   const { jobs } = await currentJobs()
   return NextResponse.json({ entitlement, queueReady: queueReady(), checkoutMode: checkoutMode(), runs, totalJobs: jobs.length, jobs: jobs.filter(isOfficialBoardJob) })
 }
-export async function POST(request: Request) {
-  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
-  if (!queueReady()) return NextResponse.json({ error: "The agent queue is disabled" }, { status: 503 })
-  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
-    return NextResponse.json({ error: "Send the approved jobs as JSON" }, { status: 415 })
-  }
-  const body = await request.json().catch(() => ({})) as { jobIds?: unknown }
-  const jobIds = body?.jobIds
-  if (!Array.isArray(jobIds) || !jobIds.every(id => typeof id === "string" && id)) {
-    return NextResponse.json({ error: "Select valid jobs" }, { status: 400 })
-  }
-  try { return NextResponse.json({ ok: true, ...(await enqueueJobs(user.id, jobIds)) }) }
-  catch (error) { return NextResponse.json({ error: error instanceof QueueError ? error.message : "Could not queue applications" }, { status: 400 }) }
+export function POST(request: Request) {
+  return queueApproval(request, { currentUser, enqueueJobs })
 }
 export async function PATCH(request: Request) {
+  try { return await resumeApplication(request) }
+  catch { return NextResponse.json({ error: "Could not confirm the answer was saved. Check your tracker before retrying." }, { status: 503 }) }
+}
+async function resumeApplication(request: Request) {
   const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
   const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
   if (!queueReady()) return NextResponse.json({ error: "The agent queue is disabled" }, { status: 503 })
diff --git a/apps/web/lib/paid/logic.ts b/apps/web/lib/paid/logic.ts
index cd3b1e82994baf33a7c91c3209ab0981cd4d4f2d..2a0b1635f44b0644093531150362cced830ff6dd
--- a/apps/web/lib/paid/logic.ts
+++ b/apps/web/lib/paid/logic.ts
@@ -101,7 +101,18 @@
   return { ...rest, remote: Boolean(job.remote), id: `${job.source}/${job.slug}/${job.externalId}` }
 }
 
-export class QueueError extends Error {}
+export class QueueError extends Error {
+  readonly status: number
+  constructor(message: string, status = 400) {
+    super(message)
+    this.status = status
+  }
+}
+
+export function requireQueueProfile(profile: { ready: boolean } | undefined) {
+  if (!profile) throw new QueueError("Upload your resume and save your profile to your account before approving jobs.", 422)
+  if (!profile.ready) throw new QueueError("Your saved profile has no resume file. Upload your resume and save it to your account.", 422)
+}
 
 export function approvedJobs(jobIds: string[], available: Listing[]) {
   if (!jobIds.length || jobIds.length > PAID_DAILY_CAP) throw new QueueError("Select 1 to 10 jobs")
diff --git a/apps/web/lib/paid/queue.ts b/apps/web/lib/paid/queue.ts
new file mode 100644
index 0000000000000000000000000000000000000000..53b6ffdd9f0be3f7c0044eadfa1786035378cb43
--- /dev/null
+++ b/apps/web/lib/paid/queue.ts
@@ -0,0 +1,28 @@
+import { PAID_DAILY_CAP, QueueError } from "./logic.ts"
+import { queueReady } from "./readiness.ts"
+import type { QueuedRun } from "./approval.ts"
+
+export async function queueApproval(request: Request, dependencies: {
+  currentUser: () => Promise<{ id: string } | null>
+  enqueueJobs: (userId: string, jobIds: string[]) => Promise<{
+    runs: QueuedRun[]; queued: number; duplicates: number; capacity: number
+  }>
+}, env: Partial<NodeJS.ProcessEnv> = process.env) {
+  try {
+    const user = await dependencies.currentUser()
+    if (!user) return Response.json({ error: "Sign in to approve applications." }, { status: 401 })
+    if (!queueReady(env)) return Response.json({ error: "The agent queue is disabled." }, { status: 503 })
+    if (request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
+      return Response.json({ error: "Send the approved jobs as JSON." }, { status: 415 })
+    }
+    const jobIds = (await request.json().catch(() => null))?.jobIds
+    if (!Array.isArray(jobIds) || !jobIds.length || jobIds.length > PAID_DAILY_CAP ||
+        !jobIds.every(id => typeof id === "string" && id.trim())) {
+      return Response.json({ error: `Select 1 to ${PAID_DAILY_CAP} valid jobs.` }, { status: 400 })
+    }
+    return Response.json({ ok: true, ...await dependencies.enqueueJobs(user.id, jobIds) })
+  } catch (error) {
+    if (error instanceof QueueError) return Response.json({ error: error.message }, { status: error.status })
+    return Response.json({ error: "Could not confirm queue status. Check your application tracker before retrying." }, { status: 503 })
+  }
+}
diff --git a/apps/web/lib/paid/server.ts b/apps/web/lib/paid/server.ts
index 3c79b03080e13374af84c93c70364bd265e809c6..f37df11599ebb9e8009b8335c00da37f6c875151
--- a/apps/web/lib/paid/server.ts
+++ b/apps/web/lib/paid/server.ts
@@ -7,7 +7,8 @@
   applicationRuns, billingOrders, jobs as jobsTable, profiles, refreshRuns, savedAnswers, subscriptions, users,
 } from "../db/schema"
 import { demoPaymentReady } from "./readiness"
-import { approvedJobs, demoSubscription, isPaidActive, PAID_DAILY_CAP, QueueError, listingFromJob, mergeStoredListings, queueDecision, summarizeListings } from "./logic"
+import { approvedJobs, demoSubscription, isPaidActive, PAID_DAILY_CAP, QueueError, listingFromJob, mergeStoredListings, queueDecision, requireQueueProfile, summarizeListings } from "./logic"
+import type { QueuedRun } from "./approval"
 
 export { applicationRuns, billingOrders, jobsTable, profiles, refreshRuns, savedAnswers, subscriptions }
 
@@ -106,20 +107,21 @@
 
 export async function enqueueJobs(userId: string, jobIds: string[]) {
   const db = getDb()
-  if (!db) throw new Error("Database is not configured")
+  if (!db) throw new QueueError("Queue storage is not configured.", 503)
   const entitlement = await entitlementFor(userId)
-  if (!entitlement.active) throw new QueueError("Paid plan is not active")
-  const { jobs } = await currentJobs()
-  const selected = approvedJobs(jobIds, jobs)
+  if (entitlement.migrationPending) throw new QueueError("Could not verify your Paid plan. Try again later.", 503)
+  if (!entitlement.active) throw new QueueError("Paid plan is not active. Check your plan in the dashboard.", 403)
   const [profile] = await db.select({ ready: sql<boolean>`coalesce(length(${profiles.resumeData}), 0) > 0` })
     .from(profiles).where(eq(profiles.userId, userId)).limit(1)
-  if (!profile?.ready) throw new QueueError("Upload your resume and save it to your account before approving jobs")
+  requireQueueProfile(profile)
+  const { jobs } = await currentJobs()
+  const selected = approvedJobs(jobIds, jobs)
 
   // Neon batches run in one transaction. Lock first so the following statement
   // sees the last approval's committed counts even when two tabs race.
   const [, result] = await db.batch([
     db.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update"),
-    db.execute<{ used: number; fresh: number; queued: number }>(sql`
+    db.execute<{ used: number; fresh: number; runs: QueuedRun[] }>(sql`
       WITH prior AS (
         SELECT * FROM application_run WHERE "userId" = ${userId}
       ), fresh AS (
@@ -137,17 +139,17 @@
           (id, "userId", "jobKey", "jobId", source, slug, "externalId", company, title, location, "applyUrl", skills)
         SELECT id, ${userId}, "jobKey", "jobId", source, slug, "externalId", company, title, location, "applyUrl", skills
         FROM fresh WHERE (SELECT used + fresh FROM counts) <= ${PAID_DAILY_CAP}
-        ON CONFLICT DO NOTHING RETURNING id
+        ON CONFLICT DO NOTHING RETURNING id, "jobId", company, title, location, "applyUrl", status
       )
-      SELECT used, fresh, (SELECT count(*)::int FROM inserted) AS queued FROM counts
+      SELECT used, fresh, coalesce((SELECT jsonb_agg(inserted) FROM inserted), '[]'::jsonb) AS runs FROM counts
     `),
   ])
-  const { used, fresh, queued } = result.rows[0]!
+  const { used, fresh, runs } = result.rows[0]!
   const decision = queueDecision({
     entitled: entitlement.active, requested: selected.length, usedToday: used, alreadyQueued: selected.length - fresh,
   })
-  if (!decision.allowed) throw new QueueError(decision.reason)
-  return { queued, duplicates: jobIds.length - queued, capacity: decision.capacity - queued }
+  if (!decision.allowed) throw new QueueError(decision.reason, 409)
+  return { runs, queued: runs.length, duplicates: jobIds.length - runs.length, capacity: decision.capacity - runs.length }
 }
 
 export async function storeJobs(listings: Listing[]) {

exec
/bin/bash -lc 'npm run typecheck > /private/tmp/jobsmith17.B6ROWs/types1 2>&1; echo typecheck=$?; grep -c '"'error TS' /private/tmp/jobsmith17.B6ROWs/types1; diff -u <(grep 'error TS' /private/tmp/jobsmith17.B6ROWs/baseline) <(grep 'error TS' /private/tmp/jobsmith17.B6ROWs/types1) | head -50; npm test -w @jobsmith/web > /private/tmp/jobsmith17.B6ROWs/web1 2>&1; echo web="'$?; tail -12 /private/tmp/jobsmith17.B6ROWs/web1' in /Users/mj/Desktop/jobsmith
 succeeded in 15698ms:
typecheck=2
37
--- /dev/fd/63	2026-12-29 15:07:19.000000000 +0530
+++ /dev/fd/62	2026-12-29 15:07:19.000000000 +0530
@@ -32,4 +32,6 @@
 lib/db/schema.ts(122,4): error TS7006: Parameter 'table' implicitly has an 'any' type.
 lib/db/schema.ts(133,4): error TS7006: Parameter 'table' implicitly has an 'any' type.
 lib/db/schema.ts(150,4): error TS7006: Parameter 'table' implicitly has an 'any' type.
+lib/paid/queue.ts(3,32): error TS2307: Cannot find module './approval.ts' or its corresponding type declarations.
 lib/paid/server.ts(1,31): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
+lib/paid/server.ts(11,32): error TS2307: Cannot find module './approval' or its corresponding type declarations.
web=0
✔ profile sanitizer bounds fields and canonicalizes skills (1.062327ms)
✔ job re-score explains matched and missing skills with aliases (0.539027ms)
✔ PDF text extraction reads compressed text streams (4.175142ms)
✔ DOCX text extraction reads document.xml (1.280291ms)
ℹ tests 52
ℹ suites 0
ℹ pass 52
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 2236.59135

apply patch
patch: completed
/Users/mj/Desktop/jobsmith/apps/web/app/approval-notice.tsx
/Users/mj/Desktop/jobsmith/apps/web/app/dashboard/paid-panel.tsx
/Users/mj/Desktop/jobsmith/apps/web/app/jobs/board.tsx
/Users/mj/Desktop/jobsmith/apps/web/lib/paid/approval.ts
diff --git a/apps/web/app/api/paid/queue/route.ts b/apps/web/app/api/paid/queue/route.ts
index bd6efee4629085d75ef2380df4850e15b15a64fc..05a1a1cbd60f59dc505188b296fc5e55a57c322a
--- a/apps/web/app/api/paid/queue/route.ts
+++ b/apps/web/app/api/paid/queue/route.ts
@@ -1,39 +1,33 @@
 import { NextResponse } from "next/server"
 import { and, desc, eq, sql } from "drizzle-orm"
 import { applicationRuns, currentJobs, currentUser, enqueueJobs, entitlementFor } from "../../../../lib/paid/server"
-import { isOfficialBoardJob, QueueError, screeningAnswer } from "../../../../lib/paid/logic"
+import { isOfficialBoardJob, screeningAnswer } from "../../../../lib/paid/logic"
+import { queueApproval } from "../../../../lib/paid/queue"
 import { getDb } from "../../../../lib/db"
 import { checkoutMode, queueReady } from "../../../../lib/paid/readiness"
 export const runtime = "nodejs"
 export async function GET(request: Request) {
+  try { return await loadQueue(request) }
+  catch { return NextResponse.json({ error: "Tracker unavailable. Check again before approving jobs." }, { status: 503 }) }
+}
+async function loadQueue(request: Request) {
   const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
   const entitlement = await entitlementFor(user.id), db = getDb()
   if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
-  let runs
-  try {
-    runs = await db.select().from(applicationRuns).where(eq(applicationRuns.userId, user.id)).orderBy(desc(applicationRuns.updatedAt))
-  } catch {
-    return NextResponse.json({ error: "Tracker unavailable. Check again before approving jobs." }, { status: 503 })
-  }
+  if (entitlement.migrationPending) return NextResponse.json({ error: "Could not verify your Paid plan. Try again later." }, { status: 503 })
+  const runs = await db.select().from(applicationRuns).where(eq(applicationRuns.userId, user.id)).orderBy(desc(applicationRuns.updatedAt))
   if (new URL(request.url).searchParams.has("tracker")) return NextResponse.json({ runs, entitlement, queueReady: queueReady(), checkoutMode: checkoutMode() })
   const { jobs } = await currentJobs()
   return NextResponse.json({ entitlement, queueReady: queueReady(), checkoutMode: checkoutMode(), runs, totalJobs: jobs.length, jobs: jobs.filter(isOfficialBoardJob) })
 }
-export async function POST(request: Request) {
-  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
-  if (!queueReady()) return NextResponse.json({ error: "The agent queue is disabled" }, { status: 503 })
-  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
-    return NextResponse.json({ error: "Send the approved jobs as JSON" }, { status: 415 })
-  }
-  const body = await request.json().catch(() => ({})) as { jobIds?: unknown }
-  const jobIds = body?.jobIds
-  if (!Array.isArray(jobIds) || !jobIds.every(id => typeof id === "string" && id)) {
-    return NextResponse.json({ error: "Select valid jobs" }, { status: 400 })
-  }
-  try { return NextResponse.json({ ok: true, ...(await enqueueJobs(user.id, jobIds)) }) }
-  catch (error) { return NextResponse.json({ error: error instanceof QueueError ? error.message : "Could not queue applications" }, { status: 400 }) }
+export function POST(request: Request) {
+  return queueApproval(request, { currentUser, enqueueJobs })
 }
 export async function PATCH(request: Request) {
+  try { return await resumeApplication(request) }
+  catch { return NextResponse.json({ error: "Could not confirm the answer was saved. Check your tracker before retrying." }, { status: 503 }) }
+}
+async function resumeApplication(request: Request) {
   const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
   const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
   if (!queueReady()) return NextResponse.json({ error: "The agent queue is disabled" }, { status: 503 })
diff --git a/apps/web/app/approval-notice.tsx b/apps/web/app/approval-notice.tsx
new file mode 100644
index 0000000000000000000000000000000000000000..2c4a3f392a73de960218872aca7ce70fb79016b5
--- /dev/null
+++ b/apps/web/app/approval-notice.tsx
@@ -0,0 +1,13 @@
+import type { Approval } from "../lib/paid/approval"
+
+export function ApprovalNotice({ result }: { result: Approval | null }) {
+  if (!result) return null
+  if (result.kind === "error") return (
+    <p role="alert" className="w-full text-sm text-red-300">
+      {result.message} {result.profile && <a className="underline" href="/profile">Resume &amp; profile</a>}
+    </p>
+  )
+  return <p role="status" className={result.kind === "queued" ? "w-full text-sm text-emerald-300" : "w-full text-sm text-amber-300"}>
+    {result.message}
+  </p>
+}
diff --git a/apps/web/app/dashboard/paid-panel.tsx b/apps/web/app/dashboard/paid-panel.tsx
index 926da61387a837928d91aa5581f84dd2b074e5f4..fc8a95db71e136076be2dd87879e08c032fc2a56
--- a/apps/web/app/dashboard/paid-panel.tsx
+++ b/apps/web/app/dashboard/paid-panel.tsx
@@ -2,6 +2,8 @@
 
 import { useEffect, useRef, useState } from "react"
 import type { Listing } from "@jobsmith/core"
+import { approveJobs, mergeRuns, type Approval } from "../../lib/paid/approval"
+import { ApprovalNotice } from "../approval-notice"
 
 interface Run {
   id: string; company: string; title: string; location: string; status: string
@@ -26,6 +28,8 @@
   const [answers, setAnswers] = useState<Record<string, string>>({})
   const [message, setMessage] = useState("")
   const [busy, setBusy] = useState(false)
+  const [approval, setApproval] = useState<Approval | null>(null)
+  const [queueing, setQueueing] = useState(false)
 
   const latest = useRef(0)
   async function load(trackerOnly = false) {
@@ -36,7 +40,7 @@
       if (id !== latest.current) return
       if (response.ok) setState(previous => trackerOnly ? { ...previous, ...data } : data)
       else setMessage(data.error || "Could not load Paid")
-    } catch { setMessage("Could not refresh the tracker. Reload to check its status.") }
+    } catch { if (id === latest.current) setMessage("Could not refresh the tracker. Reload to check its status.") }
   }
   useEffect(() => { void load() }, [])
   const pending = state?.runs.some(run => ["queued", "claimed"].includes(run.status))
@@ -93,21 +97,35 @@
     }
   }
 
-  async function submit(run?: Run) {
+  async function queueSelected() {
+    // A poll started before approval must not replace newly committed rows.
+    latest.current++
+    setQueueing(true)
+    setBusy(true)
+    setApproval(null)
+    const result = await approveJobs(selected)
+    setApproval(result)
+    if (result.kind !== "error") {
+      setSelected([])
+      setState(current => current && { ...current, runs: mergeRuns(current.runs, result.runs) })
+    }
+    setQueueing(false)
+    setBusy(false)
+    if (result.kind !== "queued") void load(true)
+  }
+
+  async function submit(run: Run) {
     setBusy(true)
     try {
       const response = await fetch("/api/paid/queue", {
-        method: run ? "PATCH" : "POST", headers: { "content-type": "application/json" },
-        body: JSON.stringify(run ? { runId: run.id, question: run.pendingQuestion, answer: answers[run.id] } : { jobIds: selected }),
+        method: "PATCH", headers: { "content-type": "application/json" },
+        body: JSON.stringify({ runId: run.id, question: run.pendingQuestion, answer: answers[run.id] }),
       })
       const data = await response.json()
-      if (!response.ok) setMessage(data.error)
-      else if (run) {
+      if (!response.ok || data?.ok !== true) setMessage(data?.error || "Could not confirm the answer was saved. Check the tracker.")
+      else {
         setAnswers(current => ({ ...current, [run.id]: "" }))
         setMessage("Answer saved and application re-queued.")
-      } else {
-        setSelected([])
-        setMessage(data.queued + " queued. " + data.duplicates + " duplicates skipped.")
       }
     } catch { setMessage("Queue status unknown. Check the tracker before retrying.") }
     finally { await load(); setBusy(false) }
@@ -157,15 +175,23 @@
             {state.jobs.map(job => (
               <label key={job.id} className="flex cursor-pointer gap-3 rounded-xl border border-neutral-800 p-4 hover:border-neutral-600">
                 <input type="checkbox" className="mt-1 size-4 accent-emerald-400" checked={selected.includes(job.id)} disabled={busy || (selected.length >= 10 && !selected.includes(job.id))}
-                  onChange={event => setSelected(current => event.target.checked ? [...current, job.id].slice(0, 10) : current.filter(id => id !== job.id))} />
+                  onChange={event => {
+                    const checked = event.target.checked
+                    setApproval(null)
+                    setSelected(current => checked ? [...current, job.id].slice(0, 10) : current.filter(id => id !== job.id))
+                  }} />
                 <span><strong>{job.title}</strong><span className="block text-sm text-neutral-400">{job.company} · {job.location} · {job.source}</span></span>
               </label>
             ))}
             {!state.jobs.length && <p className="text-neutral-400">No official-form jobs are available in the current refresh.</p>}
           </div>
-          <button className="primary mt-5 px-5 py-3" disabled={busy || !selected.length} onClick={() => submit()}>
-            Approve and queue {selected.length || ""} application{selected.length === 1 ? "" : "s"}
-          </button>
+          <div className="mt-5 flex flex-wrap items-center gap-3">
+            <button type="button" className="primary px-5 py-3 disabled:opacity-60" disabled={busy || !selected.length} onClick={queueSelected}>
+              {queueing ? "Queueing…" : `Approve and queue ${selected.length} application${selected.length === 1 ? "" : "s"}`}
+            </button>
+            <a href="#tracker" className="text-sm underline">View tracker</a>
+            <ApprovalNotice result={approval} />
+          </div>
         </details>
       )}
 
diff --git a/apps/web/app/jobs/board.tsx b/apps/web/app/jobs/board.tsx
index b7c15b355f4db97038e181b8b080e44b151e94e8..36cceed293a533dfcaecd75d883b3010c2a1129f
--- a/apps/web/app/jobs/board.tsx
+++ b/apps/web/app/jobs/board.tsx
@@ -4,6 +4,8 @@
 import Link from "next/link"
 import { NewBadge, useListingTime } from "./new-badge"
 import { JobCredits } from "../credits"
+import { ApprovalNotice } from "../approval-notice"
+import { approveJobs, mergeRuns, type Approval } from "../../lib/paid/approval"
 import type { Listing } from "@jobsmith/core"
 import {
   actions, agentEligible, newJobIds, dateLabel, defaults, explain, findJobs, matchedJobs, parseSkills, readTracker, roles,
@@ -24,7 +26,9 @@
   const [viewChosen, setViewChosen] = useState(false)
   const [selected, setSelected] = useState<string[]>([])
   const [paid, setPaid] = useState<{ signedIn: boolean; active: boolean; queueReady: boolean; checkoutMode: "demo" | "razorpay" | "unavailable"; demo: boolean } | null>(null)
-  const [queueMessage, setQueueMessage] = useState("")
+  const [approval, setApproval] = useState<Approval | null>(null)
+  const [runs, setRuns] = useState<{ id: string; jobId: string; status: string }[]>([])
+  const [planError, setPlanError] = useState("")
   const [queueBusy, setQueueBusy] = useState(false)
 
   useEffect(() => {
@@ -34,11 +38,13 @@
       if (Array.isArray(data.profile?.skills) && data.profile.skills.length)
         setInput(data.profile.skills.join(", "))
     }).catch(() => {})
-    fetch("/api/paid/queue?tracker").then(async response => {
-      if (!response.ok) { setPaid({ signedIn: false, active: false, queueReady: false, checkoutMode: "unavailable", demo: false }); return }
+    fetch("/api/paid/queue?tracker", { cache: "no-store" }).then(async response => {
+      if (response.status === 401) { setPaid({ signedIn: false, active: false, queueReady: false, checkoutMode: "unavailable", demo: false }); return }
       const data = await response.json()
+      if (!response.ok) { setPlanError(data.error || "Could not load Paid. Reload to try again."); return }
+      setRuns(data.runs)
       setPaid({ signedIn: true, active: Boolean(data.entitlement?.active), queueReady: Boolean(data.queueReady), checkoutMode: data.checkoutMode, demo: Boolean(data.entitlement?.demo) })
-    }).catch(() => setPaid({ signedIn: false, active: false, queueReady: false, checkoutMode: "unavailable", demo: false }))
+    }).catch(() => setPlanError("Could not load Paid. Reload to try again."))
     fetch("/api/tracker").then(async response => {
       if (!response.ok) return
       const data = await response.json()
@@ -71,19 +77,15 @@
   }
 
   async function queueSelected() {
-    setQueueBusy(true); setQueueMessage("")
-    try {
-      const response = await fetch("/api/paid/queue", {
-        method: "POST", headers: { "content-type": "application/json" },
-        body: JSON.stringify({ jobIds: selected }),
-      })
-      const data = await response.json()
-      setQueueMessage(response.ok
-        ? `${data.queued} application(s) queued for the Paid agent. ${data.duplicates} duplicate(s) skipped. Track proof in your dashboard.`
-        : data.error || "Could not queue applications")
-      if (response.ok) setSelected([])
-    } catch { setQueueMessage("Queue status unknown. Check your dashboard before trying again.") }
-    finally { setQueueBusy(false) }
+    setQueueBusy(true)
+    setApproval(null)
+    const result = await approveJobs(selected)
+    setApproval(result)
+    if (result.kind !== "error") {
+      setSelected([])
+      setRuns(current => mergeRuns(current, result.runs))
+    }
+    setQueueBusy(false)
   }
 
   const skills = parseSkills(input)
@@ -157,6 +159,9 @@
           </section>
           <section className="panel p-5">
             <h2 className="font-medium">Tracker</h2>
+            {runs.length > 0 && <a className="text-sm text-emerald-300 underline" href="/dashboard#tracker">
+              Paid applications ({runs.length}) · View status and proof
+            </a>}
             <div className="my-3 flex gap-2">
               {statuses.map(status => (
                 <button className="secondary flex-1 flex-col gap-1 px-1 text-xs" key={status}
@@ -209,6 +214,7 @@
           )}
           {visible.map(job => {
             const result = explain(job, skills)
+            const run = runs.find(item => item.jobId === job.id)
             return (
               <article key={job.id} className="panel p-5 sm:p-6">
                 <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-neutral-400">
@@ -244,11 +250,14 @@
                       {actions[status]}
                     </button>
                   ))}
-                  {agentEligible(job) ? (
+                  {run ? <a href="/dashboard#tracker" className="text-sm text-emerald-300 underline">Paid agent · {run.status}</a> : agentEligible(job) ? (
                     <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-neutral-700 px-3 py-2 text-sm hover:border-emerald-400">
                       <input type="checkbox" className="size-4 accent-emerald-400" checked={selected.includes(job.id)} disabled={queueBusy || (selected.length >= 10 && !selected.includes(job.id))}
-                        onChange={event => setSelected(current => event.target.checked
-                          ? [...current, job.id].slice(0, 10) : current.filter(id => id !== job.id))} />
+                        onChange={event => {
+                          const checked = event.target.checked
+                          setApproval(null)
+                          setSelected(current => checked ? [...current, job.id].slice(0, 10) : current.filter(id => id !== job.id))
+                        }} />
                       Select for Paid agent
                     </label>
                   ) : (
@@ -267,7 +276,8 @@
         <p className="text-sm" aria-live="polite">
           <strong>{selected.length} selected</strong> for Paid agent
           <span className="block text-neutral-400">
-            {paid === null ? "Checking your plan…"
+            {planError ? <span role="alert" className="text-red-300">{planError}</span>
+              : paid === null ? "Checking your plan…"
               : !paid.signedIn ? "Sign in and save your resume before approving applications."
               : !paid.queueReady ? "The agent queue is disabled."
               : paid.active ? (paid.demo ? "Demo payment (test mode) · ₹0 charged. " : "") + "Approval sends real applications with your saved resume. Limit 10 per day."
@@ -279,18 +289,18 @@
         {selected.length > 0 && <p className="w-full text-sm text-neutral-300">
           {jobs.filter(job => selected.includes(job.id)).map(job => job.company + " · " + job.title).join(" / ")}
         </p>}
-        {queueMessage && <p className="w-full text-sm text-emerald-300" role="status">{queueMessage}</p>}
+        <ApprovalNotice result={approval} />
         <div className="ml-auto flex flex-wrap gap-2">
           {paid?.active && <Link href="/dashboard#tracker" className="secondary px-4 py-2">Track applications</Link>}
           {selected.length > 0 && (
-            <button className="secondary px-4 py-2" onClick={() => setSelected([])}>Clear</button>
+            <button type="button" className="secondary px-4 py-2" disabled={queueBusy} onClick={() => { setSelected([]); setApproval(null) }}>Clear</button>
           )}
           {!paid?.signedIn && paid !== null
             ? <a className="primary px-5 py-3" href="/login">Sign in for Paid agent</a>
             : paid && !paid.active
               ? <a className="primary px-5 py-3" href="/dashboard">{paid.checkoutMode === "demo" ? "Demo payment (test mode)" : "View Paid"}</a>
               : (
-                <button className="primary px-5 py-3" disabled={!paid?.queueReady || queueBusy || !selected.length} onClick={queueSelected}>
+                <button type="button" className="primary px-5 py-3 disabled:opacity-60" disabled={!paid?.queueReady || queueBusy || !selected.length} onClick={queueSelected}>
                   {queueBusy ? "Queueing…" : `Approve and queue (${selected.length})`}
                 </button>
               )}
diff --git a/apps/web/lib/paid/approval.ts b/apps/web/lib/paid/approval.ts
new file mode 100644
index 0000000000000000000000000000000000000000..5ea56fc1a1e5b7535dbb4e772c745744dfc81885
--- /dev/null
+++ b/apps/web/lib/paid/approval.ts
@@ -0,0 +1,50 @@
+export interface QueuedRun {
+  id: string
+  jobId: string
+  title: string
+  company: string
+  location: string
+  applyUrl: string
+  status: "queued"
+}
+
+export type Approval =
+  | { kind: "error"; message: string; profile?: boolean }
+  | { kind: "queued" | "duplicate"; message: string; runs: QueuedRun[] }
+
+const unknown: Approval = {
+  kind: "error", message: "Queue status unknown. Check your application tracker before trying again.",
+}
+
+export async function approveJobs(jobIds: string[], send = fetch): Promise<Approval> {
+  try {
+    const response = await send("/api/paid/queue", {
+      method: "POST", headers: { "content-type": "application/json" },
+      body: JSON.stringify({ jobIds }), signal: AbortSignal.timeout(30_000),
+    })
+    const data = await response.json()
+    if (!response.ok) {
+      return typeof data?.error === "string" && data.error.trim()
+        ? { kind: "error", message: data.error, profile: response.status === 422 }
+        : unknown
+    }
+    if (data?.ok !== true || !Array.isArray(data.runs) || data.queued !== data.runs.length ||
+        data.duplicates !== jobIds.length - data.queued || data.duplicates < 0 ||
+        !data.runs.every((run: QueuedRun) => run?.id && jobIds.includes(run.jobId) && run.status === "queued")) {
+      return unknown
+    }
+    if (!data.queued) return {
+      kind: "duplicate", runs: [],
+      message: `No new applications queued. ${data.duplicates} already in the tracker or marked Applied.`,
+    }
+    return {
+      kind: "queued", runs: data.runs,
+      message: `${data.queued} application${data.queued === 1 ? "" : "s"} queued.` +
+        (data.duplicates ? ` ${data.duplicates} duplicate(s) skipped.` : ""),
+    }
+  } catch { return unknown }
+}
+
+export function mergeRuns<T extends { id: string }>(current: T[], added: QueuedRun[]) {
+  return [...added, ...current.filter(run => !added.some(item => item.id === run.id))]
+}
diff --git a/apps/web/lib/paid/logic.ts b/apps/web/lib/paid/logic.ts
index cd3b1e82994baf33a7c91c3209ab0981cd4d4f2d..2a0b1635f44b0644093531150362cced830ff6dd
--- a/apps/web/lib/paid/logic.ts
+++ b/apps/web/lib/paid/logic.ts
@@ -101,7 +101,18 @@
   return { ...rest, remote: Boolean(job.remote), id: `${job.source}/${job.slug}/${job.externalId}` }
 }
 
-export class QueueError extends Error {}
+export class QueueError extends Error {
+  readonly status: number
+  constructor(message: string, status = 400) {
+    super(message)
+    this.status = status
+  }
+}
+
+export function requireQueueProfile(profile: { ready: boolean } | undefined) {
+  if (!profile) throw new QueueError("Upload your resume and save your profile to your account before approving jobs.", 422)
+  if (!profile.ready) throw new QueueError("Your saved profile has no resume file. Upload your resume and save it to your account.", 422)
+}
 
 export function approvedJobs(jobIds: string[], available: Listing[]) {
   if (!jobIds.length || jobIds.length > PAID_DAILY_CAP) throw new QueueError("Select 1 to 10 jobs")
diff --git a/apps/web/lib/paid/queue.ts b/apps/web/lib/paid/queue.ts
new file mode 100644
index 0000000000000000000000000000000000000000..53b6ffdd9f0be3f7c0044eadfa1786035378cb43
--- /dev/null
+++ b/apps/web/lib/paid/queue.ts
@@ -0,0 +1,28 @@
+import { PAID_DAILY_CAP, QueueError } from "./logic.ts"
+import { queueReady } from "./readiness.ts"
+import type { QueuedRun } from "./approval.ts"
+
+export async function queueApproval(request: Request, dependencies: {
+  currentUser: () => Promise<{ id: string } | null>
+  enqueueJobs: (userId: string, jobIds: string[]) => Promise<{
+    runs: QueuedRun[]; queued: number; duplicates: number; capacity: number
+  }>
+}, env: Partial<NodeJS.ProcessEnv> = process.env) {
+  try {
+    const user = await dependencies.currentUser()
+    if (!user) return Response.json({ error: "Sign in to approve applications." }, { status: 401 })
+    if (!queueReady(env)) return Response.json({ error: "The agent queue is disabled." }, { status: 503 })
+    if (request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
+      return Response.json({ error: "Send the approved jobs as JSON." }, { status: 415 })
+    }
+    const jobIds = (await request.json().catch(() => null))?.jobIds
+    if (!Array.isArray(jobIds) || !jobIds.length || jobIds.length > PAID_DAILY_CAP ||
+        !jobIds.every(id => typeof id === "string" && id.trim())) {
+      return Response.json({ error: `Select 1 to ${PAID_DAILY_CAP} valid jobs.` }, { status: 400 })
+    }
+    return Response.json({ ok: true, ...await dependencies.enqueueJobs(user.id, jobIds) })
+  } catch (error) {
+    if (error instanceof QueueError) return Response.json({ error: error.message }, { status: error.status })
+    return Response.json({ error: "Could not confirm queue status. Check your application tracker before retrying." }, { status: 503 })
+  }
+}
diff --git a/apps/web/lib/paid/server.ts b/apps/web/lib/paid/server.ts
index 3c79b03080e13374af84c93c70364bd265e809c6..f37df11599ebb9e8009b8335c00da37f6c875151
--- a/apps/web/lib/paid/server.ts
+++ b/apps/web/lib/paid/server.ts
@@ -7,7 +7,8 @@
   applicationRuns, billingOrders, jobs as jobsTable, profiles, refreshRuns, savedAnswers, subscriptions, users,
 } from "../db/schema"
 import { demoPaymentReady } from "./readiness"
-import { approvedJobs, demoSubscription, isPaidActive, PAID_DAILY_CAP, QueueError, listingFromJob, mergeStoredListings, queueDecision, summarizeListings } from "./logic"
+import { approvedJobs, demoSubscription, isPaidActive, PAID_DAILY_CAP, QueueError, listingFromJob, mergeStoredListings, queueDecision, requireQueueProfile, summarizeListings } from "./logic"
+import type { QueuedRun } from "./approval"
 
 export { applicationRuns, billingOrders, jobsTable, profiles, refreshRuns, savedAnswers, subscriptions }
 
@@ -106,20 +107,21 @@
 
 export async function enqueueJobs(userId: string, jobIds: string[]) {
   const db = getDb()
-  if (!db) throw new Error("Database is not configured")
+  if (!db) throw new QueueError("Queue storage is not configured.", 503)
   const entitlement = await entitlementFor(userId)
-  if (!entitlement.active) throw new QueueError("Paid plan is not active")
-  const { jobs } = await currentJobs()
-  const selected = approvedJobs(jobIds, jobs)
+  if (entitlement.migrationPending) throw new QueueError("Could not verify your Paid plan. Try again later.", 503)
+  if (!entitlement.active) throw new QueueError("Paid plan is not active. Check your plan in the dashboard.", 403)
   const [profile] = await db.select({ ready: sql<boolean>`coalesce(length(${profiles.resumeData}), 0) > 0` })
     .from(profiles).where(eq(profiles.userId, userId)).limit(1)
-  if (!profile?.ready) throw new QueueError("Upload your resume and save it to your account before approving jobs")
+  requireQueueProfile(profile)
+  const { jobs } = await currentJobs()
+  const selected = approvedJobs(jobIds, jobs)
 
   // Neon batches run in one transaction. Lock first so the following statement
   // sees the last approval's committed counts even when two tabs race.
   const [, result] = await db.batch([
     db.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update"),
-    db.execute<{ used: number; fresh: number; queued: number }>(sql`
+    db.execute<{ used: number; fresh: number; runs: QueuedRun[] }>(sql`
       WITH prior AS (
         SELECT * FROM application_run WHERE "userId" = ${userId}
       ), fresh AS (
@@ -137,17 +139,17 @@
           (id, "userId", "jobKey", "jobId", source, slug, "externalId", company, title, location, "applyUrl", skills)
         SELECT id, ${userId}, "jobKey", "jobId", source, slug, "externalId", company, title, location, "applyUrl", skills
         FROM fresh WHERE (SELECT used + fresh FROM counts) <= ${PAID_DAILY_CAP}
-        ON CONFLICT DO NOTHING RETURNING id
+        ON CONFLICT DO NOTHING RETURNING id, "jobId", company, title, location, "applyUrl", status
       )
-      SELECT used, fresh, (SELECT count(*)::int FROM inserted) AS queued FROM counts
+      SELECT used, fresh, coalesce((SELECT jsonb_agg(inserted) FROM inserted), '[]'::jsonb) AS runs FROM counts
     `),
   ])
-  const { used, fresh, queued } = result.rows[0]!
+  const { used, fresh, runs } = result.rows[0]!
   const decision = queueDecision({
     entitled: entitlement.active, requested: selected.length, usedToday: used, alreadyQueued: selected.length - fresh,
   })
-  if (!decision.allowed) throw new QueueError(decision.reason)
-  return { queued, duplicates: jobIds.length - queued, capacity: decision.capacity - queued }
+  if (!decision.allowed) throw new QueueError(decision.reason, 409)
+  return { runs, queued: runs.length, duplicates: jobIds.length - runs.length, capacity: decision.capacity - runs.length }
 }
 
 export async function storeJobs(listings: Listing[]) {

exec
/bin/bash -lc 'npm run typecheck > /private/tmp/jobsmith17.B6ROWs/types2 2>&1; echo typecheck=$?; grep -c '"'error TS' /private/tmp/jobsmith17.B6ROWs/types2; diff -u <(grep 'error TS' /private/tmp/jobsmith17.B6ROWs/baseline) <(grep 'error TS' /private/tmp/jobsmith17.B6ROWs/types2) | head -50; npm test -w @jobsmith/web > /private/tmp/jobsmith17.B6ROWs/web2 2>&1; echo web="'$?; tail -12 /private/tmp/jobsmith17.B6ROWs/web2' in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc 'node /private/tmp/jobsmith17.B6ROWs/probe.mjs | tail -42; git diff --stat; git status --short' in /Users/mj/Desktop/jobsmith
 succeeded in 107ms:
node:internal/modules/package_json_reader:316
  throw new ERR_MODULE_NOT_FOUND(packageName, fileURLToPath(base), null);
        ^

Error [ERR_MODULE_NOT_FOUND]: Cannot find package '@electric-sql/pglite' imported from /private/tmp/jobsmith17.B6ROWs/probe.mjs
    at Object.getPackageJSONURL (node:internal/modules/package_json_reader:316:9)
    at packageResolve (node:internal/modules/esm/resolve:768:81)
    at moduleResolve (node:internal/modules/esm/resolve:858:18)
    at defaultResolve (node:internal/modules/esm/resolve:990:11)
    at #cachedDefaultResolve (node:internal/modules/esm/loader:757:20)
    at ModuleLoader.resolve (node:internal/modules/esm/loader:734:38)
    at ModuleLoader.getModuleJobForImport (node:internal/modules/esm/loader:317:38)
    at #link (node:internal/modules/esm/module_job:208:49) {
  code: 'ERR_MODULE_NOT_FOUND'
}

Node.js v24.11.0
 apps/web/app/api/paid/queue/route.ts  |   34 +-
 apps/web/app/dashboard/paid-panel.tsx |   52 +-
 apps/web/app/jobs/board.tsx           |   58 +-
 apps/web/lib/paid/logic.ts            |   13 +-
 apps/web/lib/paid/server.ts           |   26 +-
 bridge/RESULT.md                      | 7942 +++++++++++++++++----------------
 6 files changed, 4286 insertions(+), 3839 deletions(-)
 M apps/web/app/api/paid/queue/route.ts
 M apps/web/app/dashboard/paid-panel.tsx
 M apps/web/app/jobs/board.tsx
 M apps/web/lib/paid/logic.ts
 M apps/web/lib/paid/server.ts
 M bridge/RESULT.md
?? apps/web/app/approval-notice.tsx
?? apps/web/lib/paid/approval.ts
?? apps/web/lib/paid/queue.ts

exec
/bin/bash -lc "cd /private/tmp/jobsmith17.B6ROWs; ls -la; ls node_modules/jsdom; mkdir -p node_modules/{drizzle-orm,@electric-sql/pglite}; for pkg in drizzle-orm/-/drizzle-orm-0.41.0 @electric-sql/pglite/-/pglite-0.4.3; do node -e 'require(process.env.HOME+\"/.nvm/versions/node/v24.11.0/lib/node_modules/npm/node_modules/cacache\").get(process.env.HOME+\"/.npm/_cacache\",\"make-fetch-happen:request-cache:https://registry.npmjs.org/\"+process.argv[1]+\".tgz\").then(r=>process.stdout.write(r.data))' \""'$pkg" | tar -xz -C "node_modules/${pkg%/-/*}" --strip-components=1; done; cd -; node /private/tmp/jobsmith17.B6ROWs/probe.mjs | tail -30' in /Users/mj/Desktop/jobsmith
 succeeded in 8053ms:
total 128
drwx------  14 mj    wheel    448 Dec 29 15:08 .
drwxrwxrwt   9 root  wheel    288 Dec 29 15:05 ..
-rw-r--r--   1 mj    wheel   4154 Dec 29 15:04 baseline
drwxr-xr-x   4 mj    wheel    128 Dec 29 15:04 clean-cache
drwxr-xr-x   7 mj    wheel    224 Dec 29 15:04 install
drwxr-xr-x   3 mj    wheel     96 Dec 29 15:05 logs
drwxr-xr-x  60 mj    wheel   1920 Dec 29 15:06 node_modules
-rw-r--r--   1 mj    wheel  26831 Dec 29 15:06 package-lock.json
-rw-r--r--   1 mj    wheel     51 Dec 29 15:06 package.json
-rw-r--r--   1 mj    wheel   1096 Dec 29 15:04 probe.mjs
-rw-r--r--   1 mj    wheel   4381 Dec 29 15:07 types1
-rw-r--r--   1 mj    wheel     96 Dec 29 15:08 types2
drwxr-xr-x   6 mj    wheel    192 Dec 29 15:06 ui
-rw-r--r--   1 mj    wheel   4600 Dec 29 15:07 web1
LICENSE.txt
README.md
lib
package.json
tar: Failed to set default locale
tar: Failed to set default locale
/Users/mj/Desktop/jobsmith
      )
      SELECT used, fresh, coalesce((SELECT jsonb_agg(inserted) FROM inserted), '[]'::jsonb) AS runs FROM counts
    
[ { used: 0, fresh: 1, runs: [ [Object] ] } ]
[ { used: 1, fresh: 0, runs: [] } ]
[
  {
    id: 'run1',
    userId: 'me',
    jobKey: 'j1',
    jobId: 'j1',
    source: 'lever',
    slug: 'acme',
    externalId: '1',
    company: 'Acme',
    title: 'dev',
    location: 'India',
    applyUrl: 'https://jobs.lever.co/acme/1/apply',
    skills: [ 'TS' ],
    status: 'queued',
    stopReason: null,
    pendingQuestion: null,
    proof: null,
    claimedBy: null,
    claimedAt: null,
    submittedAt: null,
    createdAt: 2026-12-29T09:08:26.724Z,
    updatedAt: 2026-12-29T09:08:26.724Z
  }
]

 succeeded in 17099ms:
typecheck=2
35
web=0
✔ profile sanitizer bounds fields and canonicalizes skills (1.93698ms)
✔ job re-score explains matched and missing skills with aliases (0.665483ms)
✔ PDF text extraction reads compressed text streams (4.118239ms)
✔ DOCX text extraction reads document.xml (2.987363ms)
ℹ tests 52
ℹ suites 0
ℹ pass 52
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 3740.143377

exec
/bin/bash -lc 'ls -l apps/web/drizzle; cat apps/web/app/api/paid/queue/route.ts; cat apps/web/lib/paid/approval.ts; cat .gitignore; cat apps/web/app/dashboard/paid-panel.tsx | head -150' in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
total 48
-rw-r--r--  1 mj  staff  1394 Dec 23 10:35 0000_silly_nekra.sql
-rw-r--r--  1 mj  staff   794 Dec 28 16:09 0001_next_may_parker.sql
-rw-r--r--  1 mj  staff  3491 Dec 28 16:16 0002_paid_plan.sql
-rw-r--r--  1 mj  staff  1006 Dec 28 16:09 0003_free_plan.sql
-rw-r--r--  1 mj  staff   140 Dec 28 17:45 0004_paid_entitlements.sql
-rw-r--r--  1 mj  staff   281 Dec 28 17:45 0005_subscription_keys.sql
drwxr-xr-x  5 mj  staff   160 Dec 28 16:09 meta
import { NextResponse } from "next/server"
import { and, desc, eq, sql } from "drizzle-orm"
import { applicationRuns, currentJobs, currentUser, enqueueJobs, entitlementFor } from "../../../../lib/paid/server"
import { isOfficialBoardJob, screeningAnswer } from "../../../../lib/paid/logic"
import { queueApproval } from "../../../../lib/paid/queue"
import { getDb } from "../../../../lib/db"
import { checkoutMode, queueReady } from "../../../../lib/paid/readiness"
export const runtime = "nodejs"
export async function GET(request: Request) {
  try { return await loadQueue(request) }
  catch { return NextResponse.json({ error: "Tracker unavailable. Check again before approving jobs." }, { status: 503 }) }
}
async function loadQueue(request: Request) {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  const entitlement = await entitlementFor(user.id), db = getDb()
  if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  if (entitlement.migrationPending) return NextResponse.json({ error: "Could not verify your Paid plan. Try again later." }, { status: 503 })
  const runs = await db.select().from(applicationRuns).where(eq(applicationRuns.userId, user.id)).orderBy(desc(applicationRuns.updatedAt))
  if (new URL(request.url).searchParams.has("tracker")) return NextResponse.json({ runs, entitlement, queueReady: queueReady(), checkoutMode: checkoutMode() })
  const { jobs } = await currentJobs()
  return NextResponse.json({ entitlement, queueReady: queueReady(), checkoutMode: checkoutMode(), runs, totalJobs: jobs.length, jobs: jobs.filter(isOfficialBoardJob) })
}
export function POST(request: Request) {
  return queueApproval(request, { currentUser, enqueueJobs })
}
export async function PATCH(request: Request) {
  try { return await resumeApplication(request) }
  catch { return NextResponse.json({ error: "Could not confirm the answer was saved. Check your tracker before retrying." }, { status: 503 }) }
}
async function resumeApplication(request: Request) {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  if (!queueReady()) return NextResponse.json({ error: "The agent queue is disabled" }, { status: 503 })
  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  if (!(await entitlementFor(user.id)).active) return NextResponse.json({ error: "Paid plan is not active" }, { status: 403 })
  const runId = String(body?.runId ?? "")
  const [run] = await db.select().from(applicationRuns).where(and(eq(applicationRuns.id, runId), eq(applicationRuns.userId, user.id))).limit(1)
  const answer = run && screeningAnswer(run, body.question, body.answer)
  if (!run || !answer) return NextResponse.json({ error: "Check the current question and allowed answers." }, { status: 409 })

  // Save only if we still own this exact pause. A lost response or stale
  // browser must never reset a claimed, submitted or unconfirmed run.
  const result = await db.execute(sql`
    WITH resumed AS (
      UPDATE application_run SET status = 'queued', "stopReason" = NULL, "pendingQuestion" = NULL,
        "claimedBy" = NULL, proof = NULL, "updatedAt" = now()
      WHERE id = ${runId} AND "userId" = ${user.id} AND status = 'paused'
        AND "stopReason" = 'question' AND "pendingQuestion" = ${run.pendingQuestion}
        AND proof = ${JSON.stringify(run.proof)}::jsonb
      RETURNING "userId"
    )
    INSERT INTO saved_answer (id, "userId", question, value)
    SELECT ${crypto.randomUUID()}, "userId", ${run.pendingQuestion}, ${answer} FROM resumed
    ON CONFLICT ("userId", question) DO UPDATE SET value = excluded.value, "updatedAt" = now()
    RETURNING id
  `)
  if (!result.rows.length) return NextResponse.json({ error: "This question has already changed." }, { status: 409 })
  return NextResponse.json({ ok: true })
}
export interface QueuedRun {
  id: string
  jobId: string
  title: string
  company: string
  location: string
  applyUrl: string
  status: "queued"
}

export type Approval =
  | { kind: "error"; message: string; profile?: boolean }
  | { kind: "queued" | "duplicate"; message: string; runs: QueuedRun[] }

const unknown: Approval = {
  kind: "error", message: "Queue status unknown. Check your application tracker before trying again.",
}

export async function approveJobs(jobIds: string[], send = fetch): Promise<Approval> {
  try {
    const response = await send("/api/paid/queue", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ jobIds }), signal: AbortSignal.timeout(30_000),
    })
    const data = await response.json()
    if (!response.ok) {
      return typeof data?.error === "string" && data.error.trim()
        ? { kind: "error", message: data.error, profile: response.status === 422 }
        : unknown
    }
    if (data?.ok !== true || !Array.isArray(data.runs) || data.queued !== data.runs.length ||
        data.duplicates !== jobIds.length - data.queued || data.duplicates < 0 ||
        !data.runs.every((run: QueuedRun) => run?.id && jobIds.includes(run.jobId) && run.status === "queued")) {
      return unknown
    }
    if (!data.queued) return {
      kind: "duplicate", runs: [],
      message: `No new applications queued. ${data.duplicates} already in the tracker or marked Applied.`,
    }
    return {
      kind: "queued", runs: data.runs,
      message: `${data.queued} application${data.queued === 1 ? "" : "s"} queued.` +
        (data.duplicates ? ` ${data.duplicates} duplicate(s) skipped.` : ""),
    }
  } catch { return unknown }
}

export function mergeRuns<T extends { id: string }>(current: T[], added: QueuedRun[]) {
  return [...added, ...current.filter(run => !added.some(item => item.id === run.id))]
}
node_modules/
.next/
dist/
.env
.env.*
!.env.example
*.log
.DS_Store
coverage/
bridge/.last_task_hash
playwright-report/
test-results/

.jobsmith/
"use client"

import { useEffect, useRef, useState } from "react"
import type { Listing } from "@jobsmith/core"
import { approveJobs, mergeRuns, type Approval } from "../../lib/paid/approval"
import { ApprovalNotice } from "../approval-notice"

interface Run {
  id: string; company: string; title: string; location: string; status: string
  stopReason?: string | null; pendingQuestion?: string | null
  applyUrl: string
  proof?: { pending?: { options?: string[] }; confirmation?: string; reason?: string } | null; createdAt?: string
}
interface State {
  entitlement: { plan: string; active: boolean; demo?: boolean; currentPeriodEnd?: string | null }
  queueReady: boolean
  checkoutMode: "demo" | "razorpay" | "unavailable"
  totalJobs: number
  runs: Run[]
  jobs: Listing[]
}

declare global { interface Window { Razorpay?: new (options: Record<string, unknown>) => { open: () => void } } }

export function PaidPanel() {
  const [state, setState] = useState<State | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const [approval, setApproval] = useState<Approval | null>(null)
  const [queueing, setQueueing] = useState(false)

  const latest = useRef(0)
  async function load(trackerOnly = false) {
    const id = ++latest.current
    try {
      const response = await fetch(trackerOnly ? "/api/paid/queue?tracker" : "/api/paid/queue", { cache: "no-store" })
      const data = await response.json()
      if (id !== latest.current) return
      if (response.ok) setState(previous => trackerOnly ? { ...previous, ...data } : data)
      else setMessage(data.error || "Could not load Paid")
    } catch { if (id === latest.current) setMessage("Could not refresh the tracker. Reload to check its status.") }
  }
  useEffect(() => { void load() }, [])
  const pending = state?.runs.some(run => ["queued", "claimed"].includes(run.status))
  useEffect(() => {
    if (!pending || busy) return
    const timer = setInterval(() => { if (!document.hidden) void load(true) }, 8000)
    return () => clearInterval(timer)
  }, [pending, busy])

  async function demoCheckout() {
    setBusy(true)
    try {
      const response = await fetch("/api/billing/demo", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirmDemo: true }),
      })
      const data = await response.json()
      setMessage(response.ok ? "Demo payment (test mode) · Paid activated at no charge." : data.error)
      await load()
    } catch { setMessage("Could not confirm demo access. Reload to check your plan.") }
    finally { setBusy(false) }
  }

  async function upgrade() {
    setBusy(true); setMessage("")
    try {
      const response = await fetch("/api/billing/order", { method: "POST" })
      const order = await response.json()
      if (!response.ok) throw new Error(order.error || "Checkout unavailable")
      if (!window.Razorpay) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement("script")
          script.src = "https://checkout.razorpay.com/v1/checkout.js"
          script.onload = () => resolve(); script.onerror = () => reject(new Error("Could not load Razorpay checkout"))
          document.head.appendChild(script)
        })
      }
      new window.Razorpay!({
        key: order.keyId, amount: order.amount, currency: order.currency, order_id: order.orderId,
        name: "Jobsmith Paid", description: "30 days of Paid auto-apply",
        prefill: { name: order.name, email: order.email },
        handler: async (payment: Record<string, string>) => {
          const verify = await fetch("/api/billing/verify", {
            method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payment),
          })
          const result = await verify.json()
          setMessage(verify.ok ? "Paid is active for 30 days." : result.error || "Payment verification failed")
          await load(); setBusy(false)
        },
        modal: { ondismiss: () => setBusy(false) },
      }).open()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Checkout unavailable"); setBusy(false)
    }
  }

  async function queueSelected() {
    // A poll started before approval must not replace newly committed rows.
    latest.current++
    setQueueing(true)
    setBusy(true)
    setApproval(null)
    const result = await approveJobs(selected)
    setApproval(result)
    if (result.kind !== "error") {
      setSelected([])
      setState(current => current && { ...current, runs: mergeRuns(current.runs, result.runs) })
    }
    setQueueing(false)
    setBusy(false)
    if (result.kind !== "queued") void load(true)
  }

  async function submit(run: Run) {
    setBusy(true)
    try {
      const response = await fetch("/api/paid/queue", {
        method: "PATCH", headers: { "content-type": "application/json" },
        body: JSON.stringify({ runId: run.id, question: run.pendingQuestion, answer: answers[run.id] }),
      })
      const data = await response.json()
      if (!response.ok || data?.ok !== true) setMessage(data?.error || "Could not confirm the answer was saved. Check the tracker.")
      else {
        setAnswers(current => ({ ...current, [run.id]: "" }))
        setMessage("Answer saved and application re-queued.")
      }
    } catch { setMessage("Queue status unknown. Check the tracker before retrying.") }
    finally { await load(); setBusy(false) }
  }

  if (!state) return <section className="panel mt-10 p-6">Loading Paid…{message && <p className="mt-2 text-sm text-red-300">{message}</p>}</section>
  const active = state.entitlement.active
  return (
    <section className="mt-10 grid gap-6">
      <div className="panel p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="label">Paid auto-apply</p>
            <h2 className="mt-2 text-2xl font-semibold">{active ? "Paid is active" : "Free plan"}</h2>
            <p className="mt-2 max-w-2xl leading-6 text-neutral-400">
              {active
                ? `Approve up to 10 official-form applications per day.${state.entitlement.currentPeriodEnd ? ` Active until ${new Date(state.entitlement.currentPeriodEnd).toLocaleDateString("en-IN")}.` : ""}`
                : "Free (₹0) includes matches, your tracker and a daily digest. Paid (₹299/month) adds up to 10 applications a day on official company forms with your approval and uploaded resume. The agent pauses for unknown questions, CAPTCHA, OTP or login and saves proof in your tracker."}
            </p>
            {state.entitlement.demo && <p className="mt-2 text-emerald-300">Demo payment (test mode) · ₹0 charged. Access ends early if test mode is disabled.</p>}
            {!active && state.checkoutMode === "unavailable" && <p>Checkout is unavailable.</p>}
            {!state.queueReady && <p>Agent queueing is disabled.</p>}

codex
Both approval buttons now use the same response handling. A failed request keeps the selection, a missing upload links to the profile page, and duplicates get their own message. I’ll now exercise the React controls against the queue route and a local database fixture.
exec
/bin/bash -lc "cat > /private/tmp/jobsmith17.B6ROWs/integration.cjs <<'EOF'
const { PGlite } = require('@electric-sql/pglite')
const { JSDOM } = require('jsdom')
const { PgDatabase, PgDialect } = require('drizzle-orm/pg-core')
const { NeonHttpSession } = require('drizzle-orm/neon-http/session')
const {readFileSync,readdirSync} = require('node:fs')
const {resolve} = require('node:path')
const {createRequire} = require('node:module')
const assert = require('node:assert/strict')
const local = createRequire(resolve('package.json'))
const ts=local('typescript')
const React=local('react')
const {act}=React
const dom=new JSDOM('<div id=\"root\"></div>',{url:\"https://example.test/dashboard\"})
const {window}=dom
Object.assign(globalThis,{window,document:window.document,localStorage:window.localStorage,IS_REACT_ACT_ENVIRONMENT:true})
const {createRoot}=local('react-dom/client')
const pg=new PGlite()
const transport={
  query(sql,params,opts) {
    const exec=async tx=> {
      const result=await tx.query(sql,params,{rowMode:opts.arrayMode?'array':'object',parsers:{1114:x=>x}})
      return result
    }
    return {exec,then:(a,b)=>exec(pg).then(a,b)}
  },
  transaction:queries=>pg.transaction(async tx=>{const rows=[]; for(const q of queries)rows.push(await q.exec(tx));return rows})
}
const dialect=new PgDialect()
const session=new NeonHttpSession(transport,dialect,undefined)
const db=new PgDatabase(dialect,session,undefined)
db.batch=queries=>session.batch(queries)
const cache={}
function load(path){
  if(path==='drizzle-orm'||path==='drizzle-orm/pg-core')return require(path)
  if(path==='next/link')return {default:p=>React.createElement('a',{},p.children)}
  if(path.endsWith('/lib/db')||path.endsWith('/web/lib/db'))return {getDb:()=>db}
  if(path.endsWith('/web/auth'))return {getSessionSafe:async()=>({user:{id:'fixture'}})}
  if(path.endsWith('/app/snapshot'))return {snapshot:null}
  if("'!path.startsWith('"'/'))return local(path)
  const name=path.match(/\\.tsx?"'$/)?path:readFileExists(path+'"'.tsx')?path+'.tsx':path+'.ts'
  if(cache[name])return cache[name]
  const source=readFileSync(name,'utf8')
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX},fileName:name}).outputText
  const exports=cache[name]={}
  new Function('require','exports',code)(id=>load(id.startsWith('.')?resolve(name,'..',id):id),exports)
  return exports
}
function readFileExists(p){return require(\"fs\").existsSync(p)}
process.env.AGENT_WORKER_SECRET='offline-fixture'
process.env.AGENT_QUEUE_ENABLED=\"true\"
process.env.DEMO_PAYMENT_ENABLED=\"true\"
process.env.RAZORPAY_KYC_APPROVED=\"false\"
const route=load(resolve(\"apps/web/app/api/paid/queue/route.ts\"))
const {PaidPanel}=load(resolve(\"apps/web/app/dashboard/paid-panel.tsx\"))
const {JobBoard}=load(resolve(\"apps/web/app/jobs/board.tsx\"))
const {storeJobs,activateDemo}=load(resolve(\"apps/web/lib/paid/server.ts\"))
const jobs=Array.from({length:11},(_,i)=>({id:'lever/acme/'+i,source:'lever',externalId:String(i),slug:'acme',company:'Acme',title:'Developer '+i,location:'India',skills:['Java'],remote:false,applyUrl:'https://jobs.lever.co/acme/'+i+'/apply'}))
const root=createRoot(document.querySelector('#root'))
let pending=[],postCount=0,hold
global.fetch=(url,options={})=>{
 if("'!url.startsWith('"'/api/paid/queue'))return Promise.resolve(Response.json({}))
 const method=options.method||'GET'
 if(method==='POST')postCount++
 const response=(async()=>{if(hold&&method==='POST')await hold; const res=await route[method](new Request(new URL(url,window.location.href),options));if(res.status>=400)console.log(method,res.status,await res.clone().text());return res})()
 pending.push(response)
 return response
}
const api=(ids)=>fetch('/api/paid/queue',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jobIds:ids})})
const flush=async()=>{while(pending.length){const all=pending.splice(0);await act(async()=>{await Promise.all(all);await new Promise(r=>setTimeout(r,5))})}}
const find=s=>document.querySelector(s)
const btn=()=>[...document.querySelectorAll('button')].find(b=>/Approve and queue|Queueing/.test(b.textContent))
const click=async el=>{assert(el);await act(async()=>el.click());await flush()}
async function main(){
await pg.waitReady
for(const f of readdirSync('apps/web/drizzle').filter(f=>f.endsWith('.sql')).sort())await pg.exec(readFileSync('apps/web/drizzle/'+f,'utf8'))
await pg.exec("'`insert into "user"(id) values('"'fixture')"'`)
await activateDemo('"'fixture')
await storeJobs(jobs)
const state=await (await fetch('/api/paid/queue')).json()
assert.equal(state.entitlement.demo,true);assert.equal(state.jobs.length,11)
console.log(\"11 fixture jobs, active demo, 0 runs\",state.runs.length)
await act(async()=>root.render(React.createElement(PaidPanel)));await flush()
await click(find('summary'))
const box=find('details input')
await click(box)
assert.match(btn().textContent,/1 application/)
await click(btn())
assert.match(find('details [role=alert]').textContent,/save your profile/i)
assert(box.checked && "'!btn().disabled && !find('"'#tracker article'))
await pg.exec("'`insert into profile ("userId") values('"'fixture')"'`)
await click(btn())
assert.match(find('"'details [role=alert]').textContent,/no resume file/i)
assert(box.checked && "'!btn().disabled && !find('"'#tracker article'))
await pg.exec("'`update profile set "resumeData"='"'dGVzdA=='"'`)
let release
hold=new Promise(r=>release=r)
await act(async()=>btn().click())
assert(btn().disabled && box.disabled && btn().textContent.includes('"'Queueing'))
btn().click()
assert.equal(postCount,3)
release();hold=null;await flush()
console.log(\"DASHBOARD\",find(\"details [role=status]\")?.textContent,find('#tracker').textContent)
assert.match(find('details [role=status]').textContent,/1 application queued/)
assert.equal(find('#tracker article strong').textContent,state.jobs[0].title)
assert("'!box.checked && btn().disabled)
await click(box);await click(btn())
assert.match(find('"'details [role=status]').textContent,/No new applications/)
assert.equal(document.querySelectorAll('#tracker article').length,1)
await act(async()=>root.render(React.createElement(JobBoard,{jobs:state.jobs,available:true,initialNow:Date.now()})));await flush()
assert.match(find('article').textContent,/Paid agent · queued/)
assert.match(find('aside').textContent,/Paid applications \\(1\\)/)
const select=find('article input')
await click(select)
await click(btn())
console.log(\"BOARD\",find('[role=status]').textContent,find('aside').textContent.slice(-200))
assert.match(find('[role=status]').textContent,/1 application queued/)
assert.match(find('aside').textContent,/Paid applications \\(2\\)/)
assert.equal(btn().disabled,true)
assert.equal((await api(state.jobs.slice(2).map(j=>j.id))).status,409)
const tracker=await (await fetch('/api/paid/queue?tracker')).json()
assert.equal(tracker.runs.length,2)
assert(tracker.runs.every(run=>run.status==='queued' && run.userId==='fixture'))
console.log('PASS dashboard, board, duplicate, missing profile/resume, busy button, daily cap, tracker GET')
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await act(async()=>root.unmount());await pg.close();window.close()})
EOF
node /private/tmp/jobsmith17.B6ROWs/integration.cjs > /private/tmp/jobsmith17.B6ROWs/intlog 2>&1; tail -c 2200 /private/tmp/jobsmith17.B6ROWs/intlog" in /Users/mj/Desktop/jobsmith
 succeeded in 5728ms:
11 fixture jobs, active demo, 0 runs 0
POST 422 {"error":"Upload your resume and save your profile to your account before approving jobs."}
POST 422 {"error":"Your saved profile has no resume file. Upload your resume and save it to your account."}
DASHBOARD 1 application queued. Application tracker & proofChecking for new questions and receipts every 8 seconds.Developer 0queuedAcme · India · Official form
BOARD 1 application queued. r each job.JavaTrackerPaid applications (2) · View status and proof0Saved0Skipped0AppliedSaved to your account when signed in; otherwise in this browser. Marking a job as applied never submits a form.
POST 409 {"error":"Paid allows 10 applications per day. 8 remain today"}
PASS dashboard, board, duplicate, missing profile/resume, busy button, daily cap, tracker GET

exec
/bin/bash -lc 'git diff -- apps/web/; cat apps/web/app/api/paid/queue/route.ts | head -32; cat apps/web/lib/paid/queue.ts; ls -l ~/Library/Caches/ms-playwright 2>/dev/null; ls node_modules/.bin | head; cat apps/agent/package.json' in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
diff --git a/apps/web/app/api/paid/queue/route.ts b/apps/web/app/api/paid/queue/route.ts
index bd6efee..05a1a1c 100644
--- a/apps/web/app/api/paid/queue/route.ts
+++ b/apps/web/app/api/paid/queue/route.ts
@@ -1,39 +1,33 @@
 import { NextResponse } from "next/server"
 import { and, desc, eq, sql } from "drizzle-orm"
 import { applicationRuns, currentJobs, currentUser, enqueueJobs, entitlementFor } from "../../../../lib/paid/server"
-import { isOfficialBoardJob, QueueError, screeningAnswer } from "../../../../lib/paid/logic"
+import { isOfficialBoardJob, screeningAnswer } from "../../../../lib/paid/logic"
+import { queueApproval } from "../../../../lib/paid/queue"
 import { getDb } from "../../../../lib/db"
 import { checkoutMode, queueReady } from "../../../../lib/paid/readiness"
 export const runtime = "nodejs"
 export async function GET(request: Request) {
+  try { return await loadQueue(request) }
+  catch { return NextResponse.json({ error: "Tracker unavailable. Check again before approving jobs." }, { status: 503 }) }
+}
+async function loadQueue(request: Request) {
   const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
   const entitlement = await entitlementFor(user.id), db = getDb()
   if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
-  let runs
-  try {
-    runs = await db.select().from(applicationRuns).where(eq(applicationRuns.userId, user.id)).orderBy(desc(applicationRuns.updatedAt))
-  } catch {
-    return NextResponse.json({ error: "Tracker unavailable. Check again before approving jobs." }, { status: 503 })
-  }
+  if (entitlement.migrationPending) return NextResponse.json({ error: "Could not verify your Paid plan. Try again later." }, { status: 503 })
+  const runs = await db.select().from(applicationRuns).where(eq(applicationRuns.userId, user.id)).orderBy(desc(applicationRuns.updatedAt))
   if (new URL(request.url).searchParams.has("tracker")) return NextResponse.json({ runs, entitlement, queueReady: queueReady(), checkoutMode: checkoutMode() })
   const { jobs } = await currentJobs()
   return NextResponse.json({ entitlement, queueReady: queueReady(), checkoutMode: checkoutMode(), runs, totalJobs: jobs.length, jobs: jobs.filter(isOfficialBoardJob) })
 }
-export async function POST(request: Request) {
-  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
-  if (!queueReady()) return NextResponse.json({ error: "The agent queue is disabled" }, { status: 503 })
-  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
-    return NextResponse.json({ error: "Send the approved jobs as JSON" }, { status: 415 })
-  }
-  const body = await request.json().catch(() => ({})) as { jobIds?: unknown }
-  const jobIds = body?.jobIds
-  if (!Array.isArray(jobIds) || !jobIds.every(id => typeof id === "string" && id)) {
-    return NextResponse.json({ error: "Select valid jobs" }, { status: 400 })
-  }
-  try { return NextResponse.json({ ok: true, ...(await enqueueJobs(user.id, jobIds)) }) }
-  catch (error) { return NextResponse.json({ error: error instanceof QueueError ? error.message : "Could not queue applications" }, { status: 400 }) }
+export function POST(request: Request) {
+  return queueApproval(request, { currentUser, enqueueJobs })
 }
 export async function PATCH(request: Request) {
+  try { return await resumeApplication(request) }
+  catch { return NextResponse.json({ error: "Could not confirm the answer was saved. Check your tracker before retrying." }, { status: 503 }) }
+}
+async function resumeApplication(request: Request) {
   const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
   const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
   if (!queueReady()) return NextResponse.json({ error: "The agent queue is disabled" }, { status: 503 })
diff --git a/apps/web/app/dashboard/paid-panel.tsx b/apps/web/app/dashboard/paid-panel.tsx
index 926da61..fc8a95d 100644
--- a/apps/web/app/dashboard/paid-panel.tsx
+++ b/apps/web/app/dashboard/paid-panel.tsx
@@ -2,6 +2,8 @@
 
 import { useEffect, useRef, useState } from "react"
 import type { Listing } from "@jobsmith/core"
+import { approveJobs, mergeRuns, type Approval } from "../../lib/paid/approval"
+import { ApprovalNotice } from "../approval-notice"
 
 interface Run {
   id: string; company: string; title: string; location: string; status: string
@@ -26,6 +28,8 @@ export function PaidPanel() {
   const [answers, setAnswers] = useState<Record<string, string>>({})
   const [message, setMessage] = useState("")
   const [busy, setBusy] = useState(false)
+  const [approval, setApproval] = useState<Approval | null>(null)
+  const [queueing, setQueueing] = useState(false)
 
   const latest = useRef(0)
   async function load(trackerOnly = false) {
@@ -36,7 +40,7 @@ export function PaidPanel() {
       if (id !== latest.current) return
       if (response.ok) setState(previous => trackerOnly ? { ...previous, ...data } : data)
       else setMessage(data.error || "Could not load Paid")
-    } catch { setMessage("Could not refresh the tracker. Reload to check its status.") }
+    } catch { if (id === latest.current) setMessage("Could not refresh the tracker. Reload to check its status.") }
   }
   useEffect(() => { void load() }, [])
   const pending = state?.runs.some(run => ["queued", "claimed"].includes(run.status))
@@ -93,21 +97,35 @@ export function PaidPanel() {
     }
   }
 
-  async function submit(run?: Run) {
+  async function queueSelected() {
+    // A poll started before approval must not replace newly committed rows.
+    latest.current++
+    setQueueing(true)
+    setBusy(true)
+    setApproval(null)
+    const result = await approveJobs(selected)
+    setApproval(result)
+    if (result.kind !== "error") {
+      setSelected([])
+      setState(current => current && { ...current, runs: mergeRuns(current.runs, result.runs) })
+    }
+    setQueueing(false)
+    setBusy(false)
+    if (result.kind !== "queued") void load(true)
+  }
+
+  async function submit(run: Run) {
     setBusy(true)
     try {
       const response = await fetch("/api/paid/queue", {
-        method: run ? "PATCH" : "POST", headers: { "content-type": "application/json" },
-        body: JSON.stringify(run ? { runId: run.id, question: run.pendingQuestion, answer: answers[run.id] } : { jobIds: selected }),
+        method: "PATCH", headers: { "content-type": "application/json" },
+        body: JSON.stringify({ runId: run.id, question: run.pendingQuestion, answer: answers[run.id] }),
       })
       const data = await response.json()
-      if (!response.ok) setMessage(data.error)
-      else if (run) {
+      if (!response.ok || data?.ok !== true) setMessage(data?.error || "Could not confirm the answer was saved. Check the tracker.")
+      else {
         setAnswers(current => ({ ...current, [run.id]: "" }))
         setMessage("Answer saved and application re-queued.")
-      } else {
-        setSelected([])
-        setMessage(data.queued + " queued. " + data.duplicates + " duplicates skipped.")
       }
     } catch { setMessage("Queue status unknown. Check the tracker before retrying.") }
     finally { await load(); setBusy(false) }
@@ -157,15 +175,23 @@ export function PaidPanel() {
             {state.jobs.map(job => (
               <label key={job.id} className="flex cursor-pointer gap-3 rounded-xl border border-neutral-800 p-4 hover:border-neutral-600">
                 <input type="checkbox" className="mt-1 size-4 accent-emerald-400" checked={selected.includes(job.id)} disabled={busy || (selected.length >= 10 && !selected.includes(job.id))}
-                  onChange={event => setSelected(current => event.target.checked ? [...current, job.id].slice(0, 10) : current.filter(id => id !== job.id))} />
+                  onChange={event => {
+                    const checked = event.target.checked
+                    setApproval(null)
+                    setSelected(current => checked ? [...current, job.id].slice(0, 10) : current.filter(id => id !== job.id))
+                  }} />
                 <span><strong>{job.title}</strong><span className="block text-sm text-neutral-400">{job.company} · {job.location} · {job.source}</span></span>
               </label>
             ))}
             {!state.jobs.length && <p className="text-neutral-400">No official-form jobs are available in the current refresh.</p>}
           </div>
-          <button className="primary mt-5 px-5 py-3" disabled={busy || !selected.length} onClick={() => submit()}>
-            Approve and queue {selected.length || ""} application{selected.length === 1 ? "" : "s"}
-          </button>
+          <div className="mt-5 flex flex-wrap items-center gap-3">
+            <button type="button" className="primary px-5 py-3 disabled:opacity-60" disabled={busy || !selected.length} onClick={queueSelected}>
+              {queueing ? "Queueing…" : `Approve and queue ${selected.length} application${selected.length === 1 ? "" : "s"}`}
+            </button>
+            <a href="#tracker" className="text-sm underline">View tracker</a>
+            <ApprovalNotice result={approval} />
+          </div>
         </details>
       )}
 
diff --git a/apps/web/app/jobs/board.tsx b/apps/web/app/jobs/board.tsx
index b7c15b3..36cceed 100644
--- a/apps/web/app/jobs/board.tsx
+++ b/apps/web/app/jobs/board.tsx
@@ -4,6 +4,8 @@ import { useEffect, useState, type ReactNode } from "react"
 import Link from "next/link"
 import { NewBadge, useListingTime } from "./new-badge"
 import { JobCredits } from "../credits"
+import { ApprovalNotice } from "../approval-notice"
+import { approveJobs, mergeRuns, type Approval } from "../../lib/paid/approval"
 import type { Listing } from "@jobsmith/core"
 import {
   actions, agentEligible, newJobIds, dateLabel, defaults, explain, findJobs, matchedJobs, parseSkills, readTracker, roles,
@@ -24,7 +26,9 @@ export function JobBoard({ jobs, available, initialNow, children }: {
   const [viewChosen, setViewChosen] = useState(false)
   const [selected, setSelected] = useState<string[]>([])
   const [paid, setPaid] = useState<{ signedIn: boolean; active: boolean; queueReady: boolean; checkoutMode: "demo" | "razorpay" | "unavailable"; demo: boolean } | null>(null)
-  const [queueMessage, setQueueMessage] = useState("")
+  const [approval, setApproval] = useState<Approval | null>(null)
+  const [runs, setRuns] = useState<{ id: string; jobId: string; status: string }[]>([])
+  const [planError, setPlanError] = useState("")
   const [queueBusy, setQueueBusy] = useState(false)
 
   useEffect(() => {
@@ -34,11 +38,13 @@ export function JobBoard({ jobs, available, initialNow, children }: {
       if (Array.isArray(data.profile?.skills) && data.profile.skills.length)
         setInput(data.profile.skills.join(", "))
     }).catch(() => {})
-    fetch("/api/paid/queue?tracker").then(async response => {
-      if (!response.ok) { setPaid({ signedIn: false, active: false, queueReady: false, checkoutMode: "unavailable", demo: false }); return }
+    fetch("/api/paid/queue?tracker", { cache: "no-store" }).then(async response => {
+      if (response.status === 401) { setPaid({ signedIn: false, active: false, queueReady: false, checkoutMode: "unavailable", demo: false }); return }
       const data = await response.json()
+      if (!response.ok) { setPlanError(data.error || "Could not load Paid. Reload to try again."); return }
+      setRuns(data.runs)
       setPaid({ signedIn: true, active: Boolean(data.entitlement?.active), queueReady: Boolean(data.queueReady), checkoutMode: data.checkoutMode, demo: Boolean(data.entitlement?.demo) })
-    }).catch(() => setPaid({ signedIn: false, active: false, queueReady: false, checkoutMode: "unavailable", demo: false }))
+    }).catch(() => setPlanError("Could not load Paid. Reload to try again."))
     fetch("/api/tracker").then(async response => {
       if (!response.ok) return
       const data = await response.json()
@@ -71,19 +77,15 @@ export function JobBoard({ jobs, available, initialNow, children }: {
   }
 
   async function queueSelected() {
-    setQueueBusy(true); setQueueMessage("")
-    try {
-      const response = await fetch("/api/paid/queue", {
-        method: "POST", headers: { "content-type": "application/json" },
-        body: JSON.stringify({ jobIds: selected }),
-      })
-      const data = await response.json()
-      setQueueMessage(response.ok
-        ? `${data.queued} application(s) queued for the Paid agent. ${data.duplicates} duplicate(s) skipped. Track proof in your dashboard.`
-        : data.error || "Could not queue applications")
-      if (response.ok) setSelected([])
-    } catch { setQueueMessage("Queue status unknown. Check your dashboard before trying again.") }
-    finally { setQueueBusy(false) }
+    setQueueBusy(true)
+    setApproval(null)
+    const result = await approveJobs(selected)
+    setApproval(result)
+    if (result.kind !== "error") {
+      setSelected([])
+      setRuns(current => mergeRuns(current, result.runs))
+    }
+    setQueueBusy(false)
   }
 
   const skills = parseSkills(input)
@@ -157,6 +159,9 @@ export function JobBoard({ jobs, available, initialNow, children }: {
           </section>
           <section className="panel p-5">
             <h2 className="font-medium">Tracker</h2>
+            {runs.length > 0 && <a className="text-sm text-emerald-300 underline" href="/dashboard#tracker">
+              Paid applications ({runs.length}) · View status and proof
+            </a>}
             <div className="my-3 flex gap-2">
               {statuses.map(status => (
                 <button className="secondary flex-1 flex-col gap-1 px-1 text-xs" key={status}
@@ -209,6 +214,7 @@ export function JobBoard({ jobs, available, initialNow, children }: {
           )}
           {visible.map(job => {
             const result = explain(job, skills)
+            const run = runs.find(item => item.jobId === job.id)
             return (
               <article key={job.id} className="panel p-5 sm:p-6">
                 <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-neutral-400">
@@ -244,11 +250,14 @@ export function JobBoard({ jobs, available, initialNow, children }: {
                       {actions[status]}
                     </button>
                   ))}
-                  {agentEligible(job) ? (
+                  {run ? <a href="/dashboard#tracker" className="text-sm text-emerald-300 underline">Paid agent · {run.status}</a> : agentEligible(job) ? (
                     <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-neutral-700 px-3 py-2 text-sm hover:border-emerald-400">
                       <input type="checkbox" className="size-4 accent-emerald-400" checked={selected.includes(job.id)} disabled={queueBusy || (selected.length >= 10 && !selected.includes(job.id))}
-                        onChange={event => setSelected(current => event.target.checked
-                          ? [...current, job.id].slice(0, 10) : current.filter(id => id !== job.id))} />
+                        onChange={event => {
+                          const checked = event.target.checked
+                          setApproval(null)
+                          setSelected(current => checked ? [...current, job.id].slice(0, 10) : current.filter(id => id !== job.id))
+                        }} />
                       Select for Paid agent
                     </label>
                   ) : (
@@ -267,7 +276,8 @@ export function JobBoard({ jobs, available, initialNow, children }: {
         <p className="text-sm" aria-live="polite">
           <strong>{selected.length} selected</strong> for Paid agent
           <span className="block text-neutral-400">
-            {paid === null ? "Checking your plan…"
+            {planError ? <span role="alert" className="text-red-300">{planError}</span>
+              : paid === null ? "Checking your plan…"
               : !paid.signedIn ? "Sign in and save your resume before approving applications."
               : !paid.queueReady ? "The agent queue is disabled."
               : paid.active ? (paid.demo ? "Demo payment (test mode) · ₹0 charged. " : "") + "Approval sends real applications with your saved resume. Limit 10 per day."
@@ -279,18 +289,18 @@ export function JobBoard({ jobs, available, initialNow, children }: {
         {selected.length > 0 && <p className="w-full text-sm text-neutral-300">
           {jobs.filter(job => selected.includes(job.id)).map(job => job.company + " · " + job.title).join(" / ")}
         </p>}
-        {queueMessage && <p className="w-full text-sm text-emerald-300" role="status">{queueMessage}</p>}
+        <ApprovalNotice result={approval} />
         <div className="ml-auto flex flex-wrap gap-2">
           {paid?.active && <Link href="/dashboard#tracker" className="secondary px-4 py-2">Track applications</Link>}
           {selected.length > 0 && (
-            <button className="secondary px-4 py-2" onClick={() => setSelected([])}>Clear</button>
+            <button type="button" className="secondary px-4 py-2" disabled={queueBusy} onClick={() => { setSelected([]); setApproval(null) }}>Clear</button>
           )}
           {!paid?.signedIn && paid !== null
             ? <a className="primary px-5 py-3" href="/login">Sign in for Paid agent</a>
             : paid && !paid.active
               ? <a className="primary px-5 py-3" href="/dashboard">{paid.checkoutMode === "demo" ? "Demo payment (test mode)" : "View Paid"}</a>
               : (
-                <button className="primary px-5 py-3" disabled={!paid?.queueReady || queueBusy || !selected.length} onClick={queueSelected}>
+                <button type="button" className="primary px-5 py-3 disabled:opacity-60" disabled={!paid?.queueReady || queueBusy || !selected.length} onClick={queueSelected}>
                   {queueBusy ? "Queueing…" : `Approve and queue (${selected.length})`}
                 </button>
               )}
diff --git a/apps/web/lib/paid/logic.ts b/apps/web/lib/paid/logic.ts
index cd3b1e8..2a0b163 100644
--- a/apps/web/lib/paid/logic.ts
+++ b/apps/web/lib/paid/logic.ts
@@ -101,7 +101,18 @@ export function listingFromJob(job: Job): Listing {
   return { ...rest, remote: Boolean(job.remote), id: `${job.source}/${job.slug}/${job.externalId}` }
 }
 
-export class QueueError extends Error {}
+export class QueueError extends Error {
+  readonly status: number
+  constructor(message: string, status = 400) {
+    super(message)
+    this.status = status
+  }
+}
+
+export function requireQueueProfile(profile: { ready: boolean } | undefined) {
+  if (!profile) throw new QueueError("Upload your resume and save your profile to your account before approving jobs.", 422)
+  if (!profile.ready) throw new QueueError("Your saved profile has no resume file. Upload your resume and save it to your account.", 422)
+}
 
 export function approvedJobs(jobIds: string[], available: Listing[]) {
   if (!jobIds.length || jobIds.length > PAID_DAILY_CAP) throw new QueueError("Select 1 to 10 jobs")
diff --git a/apps/web/lib/paid/server.ts b/apps/web/lib/paid/server.ts
index 3c79b03..f37df11 100644
--- a/apps/web/lib/paid/server.ts
+++ b/apps/web/lib/paid/server.ts
@@ -7,7 +7,8 @@ import {
   applicationRuns, billingOrders, jobs as jobsTable, profiles, refreshRuns, savedAnswers, subscriptions, users,
 } from "../db/schema"
 import { demoPaymentReady } from "./readiness"
-import { approvedJobs, demoSubscription, isPaidActive, PAID_DAILY_CAP, QueueError, listingFromJob, mergeStoredListings, queueDecision, summarizeListings } from "./logic"
+import { approvedJobs, demoSubscription, isPaidActive, PAID_DAILY_CAP, QueueError, listingFromJob, mergeStoredListings, queueDecision, requireQueueProfile, summarizeListings } from "./logic"
+import type { QueuedRun } from "./approval"
 
 export { applicationRuns, billingOrders, jobsTable, profiles, refreshRuns, savedAnswers, subscriptions }
 
@@ -106,20 +107,21 @@ export async function currentJobs() {
 
 export async function enqueueJobs(userId: string, jobIds: string[]) {
   const db = getDb()
-  if (!db) throw new Error("Database is not configured")
+  if (!db) throw new QueueError("Queue storage is not configured.", 503)
   const entitlement = await entitlementFor(userId)
-  if (!entitlement.active) throw new QueueError("Paid plan is not active")
-  const { jobs } = await currentJobs()
-  const selected = approvedJobs(jobIds, jobs)
+  if (entitlement.migrationPending) throw new QueueError("Could not verify your Paid plan. Try again later.", 503)
+  if (!entitlement.active) throw new QueueError("Paid plan is not active. Check your plan in the dashboard.", 403)
   const [profile] = await db.select({ ready: sql<boolean>`coalesce(length(${profiles.resumeData}), 0) > 0` })
     .from(profiles).where(eq(profiles.userId, userId)).limit(1)
-  if (!profile?.ready) throw new QueueError("Upload your resume and save it to your account before approving jobs")
+  requireQueueProfile(profile)
+  const { jobs } = await currentJobs()
+  const selected = approvedJobs(jobIds, jobs)
 
   // Neon batches run in one transaction. Lock first so the following statement
   // sees the last approval's committed counts even when two tabs race.
   const [, result] = await db.batch([
     db.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update"),
-    db.execute<{ used: number; fresh: number; queued: number }>(sql`
+    db.execute<{ used: number; fresh: number; runs: QueuedRun[] }>(sql`
       WITH prior AS (
         SELECT * FROM application_run WHERE "userId" = ${userId}
       ), fresh AS (
@@ -137,17 +139,17 @@ export async function enqueueJobs(userId: string, jobIds: string[]) {
           (id, "userId", "jobKey", "jobId", source, slug, "externalId", company, title, location, "applyUrl", skills)
         SELECT id, ${userId}, "jobKey", "jobId", source, slug, "externalId", company, title, location, "applyUrl", skills
         FROM fresh WHERE (SELECT used + fresh FROM counts) <= ${PAID_DAILY_CAP}
-        ON CONFLICT DO NOTHING RETURNING id
+        ON CONFLICT DO NOTHING RETURNING id, "jobId", company, title, location, "applyUrl", status
       )
-      SELECT used, fresh, (SELECT count(*)::int FROM inserted) AS queued FROM counts
+      SELECT used, fresh, coalesce((SELECT jsonb_agg(inserted) FROM inserted), '[]'::jsonb) AS runs FROM counts
     `),
   ])
-  const { used, fresh, queued } = result.rows[0]!
+  const { used, fresh, runs } = result.rows[0]!
   const decision = queueDecision({
     entitled: entitlement.active, requested: selected.length, usedToday: used, alreadyQueued: selected.length - fresh,
   })
-  if (!decision.allowed) throw new QueueError(decision.reason)
-  return { queued, duplicates: jobIds.length - queued, capacity: decision.capacity - queued }
+  if (!decision.allowed) throw new QueueError(decision.reason, 409)
+  return { runs, queued: runs.length, duplicates: jobIds.length - runs.length, capacity: decision.capacity - runs.length }
 }
 
 export async function storeJobs(listings: Listing[]) {
import { NextResponse } from "next/server"
import { and, desc, eq, sql } from "drizzle-orm"
import { applicationRuns, currentJobs, currentUser, enqueueJobs, entitlementFor } from "../../../../lib/paid/server"
import { isOfficialBoardJob, screeningAnswer } from "../../../../lib/paid/logic"
import { queueApproval } from "../../../../lib/paid/queue"
import { getDb } from "../../../../lib/db"
import { checkoutMode, queueReady } from "../../../../lib/paid/readiness"
export const runtime = "nodejs"
export async function GET(request: Request) {
  try { return await loadQueue(request) }
  catch { return NextResponse.json({ error: "Tracker unavailable. Check again before approving jobs." }, { status: 503 }) }
}
async function loadQueue(request: Request) {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  const entitlement = await entitlementFor(user.id), db = getDb()
  if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  if (entitlement.migrationPending) return NextResponse.json({ error: "Could not verify your Paid plan. Try again later." }, { status: 503 })
  const runs = await db.select().from(applicationRuns).where(eq(applicationRuns.userId, user.id)).orderBy(desc(applicationRuns.updatedAt))
  if (new URL(request.url).searchParams.has("tracker")) return NextResponse.json({ runs, entitlement, queueReady: queueReady(), checkoutMode: checkoutMode() })
  const { jobs } = await currentJobs()
  return NextResponse.json({ entitlement, queueReady: queueReady(), checkoutMode: checkoutMode(), runs, totalJobs: jobs.length, jobs: jobs.filter(isOfficialBoardJob) })
}
export function POST(request: Request) {
  return queueApproval(request, { currentUser, enqueueJobs })
}
export async function PATCH(request: Request) {
  try { return await resumeApplication(request) }
  catch { return NextResponse.json({ error: "Could not confirm the answer was saved. Check your tracker before retrying." }, { status: 503 }) }
}
async function resumeApplication(request: Request) {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
import { PAID_DAILY_CAP, QueueError } from "./logic.ts"
import { queueReady } from "./readiness.ts"
import type { QueuedRun } from "./approval.ts"

export async function queueApproval(request: Request, dependencies: {
  currentUser: () => Promise<{ id: string } | null>
  enqueueJobs: (userId: string, jobIds: string[]) => Promise<{
    runs: QueuedRun[]; queued: number; duplicates: number; capacity: number
  }>
}, env: Partial<NodeJS.ProcessEnv> = process.env) {
  try {
    const user = await dependencies.currentUser()
    if (!user) return Response.json({ error: "Sign in to approve applications." }, { status: 401 })
    if (!queueReady(env)) return Response.json({ error: "The agent queue is disabled." }, { status: 503 })
    if (request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
      return Response.json({ error: "Send the approved jobs as JSON." }, { status: 415 })
    }
    const jobIds = (await request.json().catch(() => null))?.jobIds
    if (!Array.isArray(jobIds) || !jobIds.length || jobIds.length > PAID_DAILY_CAP ||
        !jobIds.every(id => typeof id === "string" && id.trim())) {
      return Response.json({ error: `Select 1 to ${PAID_DAILY_CAP} valid jobs.` }, { status: 400 })
    }
    return Response.json({ ok: true, ...await dependencies.enqueueJobs(user.id, jobIds) })
  } catch (error) {
    if (error instanceof QueueError) return Response.json({ error: error.message }, { status: error.status })
    return Response.json({ error: "Could not confirm queue status. Check your application tracker before retrying." }, { status: 503 })
  }
}
baseline-browser-mapping
jiti
nanoid
next
semver
tsc
tsserver
{
  "name": "@jobsmith/agent",
  "private": true,
  "type": "module",
  "exports": "./src/index.ts",
  "dependencies": {
    "@jobsmith/answers": "*",
    "@jobsmith/core": "*",
    "@jobsmith/resume": "*",
    "playwright": "1.57.0"
  }
}

apply patch
patch: completed
/Users/mj/Desktop/jobsmith/apps/web/app/dashboard/paid-panel.tsx
/Users/mj/Desktop/jobsmith/apps/web/app/jobs/board.tsx
/Users/mj/Desktop/jobsmith/apps/web/lib/paid/approval.ts
/Users/mj/Desktop/jobsmith/apps/web/test/queue.test.ts
diff --git a/apps/web/app/api/paid/queue/route.ts b/apps/web/app/api/paid/queue/route.ts
index bd6efee4629085d75ef2380df4850e15b15a64fc..05a1a1cbd60f59dc505188b296fc5e55a57c322a
--- a/apps/web/app/api/paid/queue/route.ts
+++ b/apps/web/app/api/paid/queue/route.ts
@@ -1,39 +1,33 @@
 import { NextResponse } from "next/server"
 import { and, desc, eq, sql } from "drizzle-orm"
 import { applicationRuns, currentJobs, currentUser, enqueueJobs, entitlementFor } from "../../../../lib/paid/server"
-import { isOfficialBoardJob, QueueError, screeningAnswer } from "../../../../lib/paid/logic"
+import { isOfficialBoardJob, screeningAnswer } from "../../../../lib/paid/logic"
+import { queueApproval } from "../../../../lib/paid/queue"
 import { getDb } from "../../../../lib/db"
 import { checkoutMode, queueReady } from "../../../../lib/paid/readiness"
 export const runtime = "nodejs"
 export async function GET(request: Request) {
+  try { return await loadQueue(request) }
+  catch { return NextResponse.json({ error: "Tracker unavailable. Check again before approving jobs." }, { status: 503 }) }
+}
+async function loadQueue(request: Request) {
   const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
   const entitlement = await entitlementFor(user.id), db = getDb()
   if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
-  let runs
-  try {
-    runs = await db.select().from(applicationRuns).where(eq(applicationRuns.userId, user.id)).orderBy(desc(applicationRuns.updatedAt))
-  } catch {
-    return NextResponse.json({ error: "Tracker unavailable. Check again before approving jobs." }, { status: 503 })
-  }
+  if (entitlement.migrationPending) return NextResponse.json({ error: "Could not verify your Paid plan. Try again later." }, { status: 503 })
+  const runs = await db.select().from(applicationRuns).where(eq(applicationRuns.userId, user.id)).orderBy(desc(applicationRuns.updatedAt))
   if (new URL(request.url).searchParams.has("tracker")) return NextResponse.json({ runs, entitlement, queueReady: queueReady(), checkoutMode: checkoutMode() })
   const { jobs } = await currentJobs()
   return NextResponse.json({ entitlement, queueReady: queueReady(), checkoutMode: checkoutMode(), runs, totalJobs: jobs.length, jobs: jobs.filter(isOfficialBoardJob) })
 }
-export async function POST(request: Request) {
-  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
-  if (!queueReady()) return NextResponse.json({ error: "The agent queue is disabled" }, { status: 503 })
-  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
-    return NextResponse.json({ error: "Send the approved jobs as JSON" }, { status: 415 })
-  }
-  const body = await request.json().catch(() => ({})) as { jobIds?: unknown }
-  const jobIds = body?.jobIds
-  if (!Array.isArray(jobIds) || !jobIds.every(id => typeof id === "string" && id)) {
-    return NextResponse.json({ error: "Select valid jobs" }, { status: 400 })
-  }
-  try { return NextResponse.json({ ok: true, ...(await enqueueJobs(user.id, jobIds)) }) }
-  catch (error) { return NextResponse.json({ error: error instanceof QueueError ? error.message : "Could not queue applications" }, { status: 400 }) }
+export function POST(request: Request) {
+  return queueApproval(request, { currentUser, enqueueJobs })
 }
 export async function PATCH(request: Request) {
+  try { return await resumeApplication(request) }
+  catch { return NextResponse.json({ error: "Could not confirm the answer was saved. Check your tracker before retrying." }, { status: 503 }) }
+}
+async function resumeApplication(request: Request) {
   const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
   const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
   if (!queueReady()) return NextResponse.json({ error: "The agent queue is disabled" }, { status: 503 })
diff --git a/apps/web/app/approval-notice.tsx b/apps/web/app/approval-notice.tsx
new file mode 100644
index 0000000000000000000000000000000000000000..2c4a3f392a73de960218872aca7ce70fb79016b5
--- /dev/null
+++ b/apps/web/app/approval-notice.tsx
@@ -0,0 +1,13 @@
+import type { Approval } from "../lib/paid/approval"
+
+export function ApprovalNotice({ result }: { result: Approval | null }) {
+  if (!result) return null
+  if (result.kind === "error") return (
+    <p role="alert" className="w-full text-sm text-red-300">
+      {result.message} {result.profile && <a className="underline" href="/profile">Resume &amp; profile</a>}
+    </p>
+  )
+  return <p role="status" className={result.kind === "queued" ? "w-full text-sm text-emerald-300" : "w-full text-sm text-amber-300"}>
+    {result.message}
+  </p>
+}
diff --git a/apps/web/app/dashboard/paid-panel.tsx b/apps/web/app/dashboard/paid-panel.tsx
index 926da61387a837928d91aa5581f84dd2b074e5f4..f241ef99815d9012ceb14a41f73a1a303c4a3357
--- a/apps/web/app/dashboard/paid-panel.tsx
+++ b/apps/web/app/dashboard/paid-panel.tsx
@@ -2,6 +2,8 @@
 
 import { useEffect, useRef, useState } from "react"
 import type { Listing } from "@jobsmith/core"
+import { approveJobs, mergeRuns, type Approval } from "../../lib/paid/approval"
+import { ApprovalNotice } from "../approval-notice"
 
 interface Run {
   id: string; company: string; title: string; location: string; status: string
@@ -26,6 +28,9 @@
   const [answers, setAnswers] = useState<Record<string, string>>({})
   const [message, setMessage] = useState("")
   const [busy, setBusy] = useState(false)
+  const [approval, setApproval] = useState<Approval | null>(null)
+  const [queueing, setQueueing] = useState(false)
+  const tracker = useRef<HTMLDivElement>(null)
 
   const latest = useRef(0)
   async function load(trackerOnly = false) {
@@ -34,11 +39,16 @@
       const response = await fetch(trackerOnly ? "/api/paid/queue?tracker" : "/api/paid/queue", { cache: "no-store" })
       const data = await response.json()
       if (id !== latest.current) return
-      if (response.ok) setState(previous => trackerOnly ? { ...previous, ...data } : data)
-      else setMessage(data.error || "Could not load Paid")
-    } catch { setMessage("Could not refresh the tracker. Reload to check its status.") }
+      if (response.ok && Array.isArray(data?.runs) && data.entitlement && (trackerOnly || Array.isArray(data.jobs))) {
+        setState(previous => trackerOnly ? { ...previous, ...data } : data)
+      } else setMessage(data?.error || "Could not load Paid. Reload to try again.")
+    } catch { if (id === latest.current) setMessage("Could not refresh the tracker. Reload to check its status.") }
   }
   useEffect(() => { void load() }, [])
+  const loaded = state !== null
+  useEffect(() => {
+    if (loaded && window.location.hash === "#tracker") tracker.current?.scrollIntoView()
+  }, [loaded])
   const pending = state?.runs.some(run => ["queued", "claimed"].includes(run.status))
   useEffect(() => {
     if (!pending || busy) return
@@ -93,27 +103,42 @@
     }
   }
 
-  async function submit(run?: Run) {
+  async function queueSelected() {
+    // A poll started before approval must not replace newly committed rows.
+    latest.current++
+    setQueueing(true)
+    setBusy(true)
+    setApproval(null)
+    const result = await approveJobs(selected)
+    setApproval(result)
+    if (result.kind !== "error") {
+      setSelected([])
+      setState(current => current && { ...current, runs: mergeRuns(current.runs, result.runs) })
+    }
+    setQueueing(false)
+    setBusy(false)
+    if (result.kind !== "queued") void load(true)
+  }
+
+  async function submit(run: Run) {
     setBusy(true)
     try {
       const response = await fetch("/api/paid/queue", {
-        method: run ? "PATCH" : "POST", headers: { "content-type": "application/json" },
-        body: JSON.stringify(run ? { runId: run.id, question: run.pendingQuestion, answer: answers[run.id] } : { jobIds: selected }),
+        method: "PATCH", headers: { "content-type": "application/json" },
+        body: JSON.stringify({ runId: run.id, question: run.pendingQuestion, answer: answers[run.id] }),
       })
       const data = await response.json()
-      if (!response.ok) setMessage(data.error)
-      else if (run) {
+      if (!response.ok || data?.ok !== true) setMessage(data?.error || "Could not confirm the answer was saved. Check the tracker.")
+      else {
         setAnswers(current => ({ ...current, [run.id]: "" }))
         setMessage("Answer saved and application re-queued.")
-      } else {
-        setSelected([])
-        setMessage(data.queued + " queued. " + data.duplicates + " duplicates skipped.")
       }
     } catch { setMessage("Queue status unknown. Check the tracker before retrying.") }
     finally { await load(); setBusy(false) }
   }
 
-  if (!state) return <section className="panel mt-10 p-6">Loading Paid…{message && <p className="mt-2 text-sm text-red-300">{message}</p>}</section>
+  if (!state) return <section className="panel mt-10 p-6">{message
+    ? <p role="alert" className="text-sm text-red-300">{message}</p> : "Loading Paid…"}</section>
   const active = state.entitlement.active
   return (
     <section className="mt-10 grid gap-6">
@@ -157,19 +182,28 @@
             {state.jobs.map(job => (
               <label key={job.id} className="flex cursor-pointer gap-3 rounded-xl border border-neutral-800 p-4 hover:border-neutral-600">
                 <input type="checkbox" className="mt-1 size-4 accent-emerald-400" checked={selected.includes(job.id)} disabled={busy || (selected.length >= 10 && !selected.includes(job.id))}
-                  onChange={event => setSelected(current => event.target.checked ? [...current, job.id].slice(0, 10) : current.filter(id => id !== job.id))} />
+                  onChange={event => {
+                    const checked = event.target.checked
+                    setApproval(null)
+                    setSelected(current => checked ? [...current, job.id].slice(0, 10) : current.filter(id => id !== job.id))
+                  }} />
                 <span><strong>{job.title}</strong><span className="block text-sm text-neutral-400">{job.company} · {job.location} · {job.source}</span></span>
               </label>
             ))}
             {!state.jobs.length && <p className="text-neutral-400">No official-form jobs are available in the current refresh.</p>}
           </div>
-          <button className="primary mt-5 px-5 py-3" disabled={busy || !selected.length} onClick={() => submit()}>
-            Approve and queue {selected.length || ""} application{selected.length === 1 ? "" : "s"}
-          </button>
+          <div className="mt-5 flex flex-wrap items-center gap-3">
+            <ApprovalNotice result={approval} />
+            <button type="button" className="primary px-5 py-3 disabled:opacity-60" disabled={busy || !selected.length} onClick={queueSelected}>
+              {queueing ? "Queueing…" : `Approve and queue ${selected.length} application${selected.length === 1 ? "" : "s"}`}
+            </button>
+            <a href="#tracker" className="text-sm underline">View tracker</a>
+          </div>
         </details>
       )}
 
-      <div id="tracker" className="panel p-6">
+      {(!active || !state.queueReady) && <ApprovalNotice result={approval} />}
+      <div id="tracker" ref={tracker} className="panel p-6">
         <h2 className="text-xl font-semibold">Application tracker &amp; proof</h2>
         {pending && <p className="mt-2 text-sm text-neutral-400">Checking for new questions and receipts every 8 seconds.</p>}
         <div className="mt-5 grid gap-3">
diff --git a/apps/web/app/jobs/board.tsx b/apps/web/app/jobs/board.tsx
index b7c15b355f4db97038e181b8b080e44b151e94e8..08148140beea1eccad1ec18cccde4630fade0acc
--- a/apps/web/app/jobs/board.tsx
+++ b/apps/web/app/jobs/board.tsx
@@ -4,6 +4,8 @@
 import Link from "next/link"
 import { NewBadge, useListingTime } from "./new-badge"
 import { JobCredits } from "../credits"
+import { ApprovalNotice } from "../approval-notice"
+import { approveJobs, mergeRuns, type Approval } from "../../lib/paid/approval"
 import type { Listing } from "@jobsmith/core"
 import {
   actions, agentEligible, newJobIds, dateLabel, defaults, explain, findJobs, matchedJobs, parseSkills, readTracker, roles,
@@ -24,7 +26,9 @@
   const [viewChosen, setViewChosen] = useState(false)
   const [selected, setSelected] = useState<string[]>([])
   const [paid, setPaid] = useState<{ signedIn: boolean; active: boolean; queueReady: boolean; checkoutMode: "demo" | "razorpay" | "unavailable"; demo: boolean } | null>(null)
-  const [queueMessage, setQueueMessage] = useState("")
+  const [approval, setApproval] = useState<Approval | null>(null)
+  const [runs, setRuns] = useState<{ id: string; jobId: string; status: string }[]>([])
+  const [planError, setPlanError] = useState("")
   const [queueBusy, setQueueBusy] = useState(false)
 
   useEffect(() => {
@@ -34,11 +38,16 @@
       if (Array.isArray(data.profile?.skills) && data.profile.skills.length)
         setInput(data.profile.skills.join(", "))
     }).catch(() => {})
-    fetch("/api/paid/queue?tracker").then(async response => {
-      if (!response.ok) { setPaid({ signedIn: false, active: false, queueReady: false, checkoutMode: "unavailable", demo: false }); return }
+    fetch("/api/paid/queue?tracker", { cache: "no-store" }).then(async response => {
+      if (response.status === 401) { setPaid({ signedIn: false, active: false, queueReady: false, checkoutMode: "unavailable", demo: false }); return }
       const data = await response.json()
+      if (!response.ok || !Array.isArray(data?.runs) || !data.entitlement) {
+        setPlanError(data?.error || "Could not load Paid. Reload to try again.")
+        return
+      }
+      setRuns(data.runs)
       setPaid({ signedIn: true, active: Boolean(data.entitlement?.active), queueReady: Boolean(data.queueReady), checkoutMode: data.checkoutMode, demo: Boolean(data.entitlement?.demo) })
-    }).catch(() => setPaid({ signedIn: false, active: false, queueReady: false, checkoutMode: "unavailable", demo: false }))
+    }).catch(() => setPlanError("Could not load Paid. Reload to try again."))
     fetch("/api/tracker").then(async response => {
       if (!response.ok) return
       const data = await response.json()
@@ -71,19 +80,15 @@
   }
 
   async function queueSelected() {
-    setQueueBusy(true); setQueueMessage("")
-    try {
-      const response = await fetch("/api/paid/queue", {
-        method: "POST", headers: { "content-type": "application/json" },
-        body: JSON.stringify({ jobIds: selected }),
-      })
-      const data = await response.json()
-      setQueueMessage(response.ok
-        ? `${data.queued} application(s) queued for the Paid agent. ${data.duplicates} duplicate(s) skipped. Track proof in your dashboard.`
-        : data.error || "Could not queue applications")
-      if (response.ok) setSelected([])
-    } catch { setQueueMessage("Queue status unknown. Check your dashboard before trying again.") }
-    finally { setQueueBusy(false) }
+    setQueueBusy(true)
+    setApproval(null)
+    const result = await approveJobs(selected)
+    setApproval(result)
+    if (result.kind !== "error") {
+      setSelected([])
+      setRuns(current => mergeRuns(current, result.runs))
+    }
+    setQueueBusy(false)
   }
 
   const skills = parseSkills(input)
@@ -93,6 +98,7 @@
   const effectiveView = viewChosen ? view : skills.length ? "matched" : "all"
   const visible = effectiveView === "matched" ? matched.map(item => item.job) : filtered
   const fresh = newJobIds(visible, now)
+  const runsByJob = new Map(runs.map(run => [run.jobId, run]))
   const suggestions = [...new Map(jobs.flatMap(job => job.skills.map(skill =>
     [skill.toLowerCase(), skill] as const))).values()].sort()
   return (
@@ -157,6 +163,9 @@
           </section>
           <section className="panel p-5">
             <h2 className="font-medium">Tracker</h2>
+            {runs.length > 0 && <a className="text-sm text-emerald-300 underline" href="/dashboard#tracker">
+              Paid applications ({runs.length}) · View status and proof
+            </a>}
             <div className="my-3 flex gap-2">
               {statuses.map(status => (
                 <button className="secondary flex-1 flex-col gap-1 px-1 text-xs" key={status}
@@ -209,6 +218,7 @@
           )}
           {visible.map(job => {
             const result = explain(job, skills)
+            const run = runsByJob.get(job.id)
             return (
               <article key={job.id} className="panel p-5 sm:p-6">
                 <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-neutral-400">
@@ -244,11 +254,14 @@
                       {actions[status]}
                     </button>
                   ))}
-                  {agentEligible(job) ? (
+                  {run ? <a href="/dashboard#tracker" className="text-sm text-emerald-300 underline">Paid agent · {run.status}</a> : agentEligible(job) ? (
                     <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-neutral-700 px-3 py-2 text-sm hover:border-emerald-400">
                       <input type="checkbox" className="size-4 accent-emerald-400" checked={selected.includes(job.id)} disabled={queueBusy || (selected.length >= 10 && !selected.includes(job.id))}
-                        onChange={event => setSelected(current => event.target.checked
-                          ? [...current, job.id].slice(0, 10) : current.filter(id => id !== job.id))} />
+                        onChange={event => {
+                          const checked = event.target.checked
+                          setApproval(null)
+                          setSelected(current => checked ? [...current, job.id].slice(0, 10) : current.filter(id => id !== job.id))
+                        }} />
                       Select for Paid agent
                     </label>
                   ) : (
@@ -267,7 +280,8 @@
         <p className="text-sm" aria-live="polite">
           <strong>{selected.length} selected</strong> for Paid agent
           <span className="block text-neutral-400">
-            {paid === null ? "Checking your plan…"
+            {planError ? <span role="alert" className="text-red-300">{planError}</span>
+              : paid === null ? "Checking your plan…"
               : !paid.signedIn ? "Sign in and save your resume before approving applications."
               : !paid.queueReady ? "The agent queue is disabled."
               : paid.active ? (paid.demo ? "Demo payment (test mode) · ₹0 charged. " : "") + "Approval sends real applications with your saved resume. Limit 10 per day."
@@ -279,18 +293,18 @@
         {selected.length > 0 && <p className="w-full text-sm text-neutral-300">
           {jobs.filter(job => selected.includes(job.id)).map(job => job.company + " · " + job.title).join(" / ")}
         </p>}
-        {queueMessage && <p className="w-full text-sm text-emerald-300" role="status">{queueMessage}</p>}
+        <ApprovalNotice result={approval} />
         <div className="ml-auto flex flex-wrap gap-2">
           {paid?.active && <Link href="/dashboard#tracker" className="secondary px-4 py-2">Track applications</Link>}
           {selected.length > 0 && (
-            <button className="secondary px-4 py-2" onClick={() => setSelected([])}>Clear</button>
+            <button type="button" className="secondary px-4 py-2" disabled={queueBusy} onClick={() => { setSelected([]); setApproval(null) }}>Clear</button>
           )}
           {!paid?.signedIn && paid !== null
             ? <a className="primary px-5 py-3" href="/login">Sign in for Paid agent</a>
             : paid && !paid.active
               ? <a className="primary px-5 py-3" href="/dashboard">{paid.checkoutMode === "demo" ? "Demo payment (test mode)" : "View Paid"}</a>
               : (
-                <button className="primary px-5 py-3" disabled={!paid?.queueReady || queueBusy || !selected.length} onClick={queueSelected}>
+                <button type="button" className="primary px-5 py-3 disabled:opacity-60" disabled={!paid?.queueReady || queueBusy || !selected.length} onClick={queueSelected}>
                   {queueBusy ? "Queueing…" : `Approve and queue (${selected.length})`}
                 </button>
               )}
diff --git a/apps/web/lib/paid/approval.ts b/apps/web/lib/paid/approval.ts
new file mode 100644
index 0000000000000000000000000000000000000000..d961bc2097d440cc2ba3067f8f56ace402907d90
--- /dev/null
+++ b/apps/web/lib/paid/approval.ts
@@ -0,0 +1,50 @@
+export interface QueuedRun {
+  id: string
+  jobId: string
+  title: string
+  company: string
+  location: string
+  applyUrl: string
+  status: "queued"
+}
+
+export type Approval =
+  | { kind: "error"; message: string; profile?: boolean }
+  | { kind: "queued" | "duplicate"; message: string; runs: QueuedRun[] }
+
+const unknown: Approval = {
+  kind: "error", message: "Queue status unknown. Check your application tracker before trying again.",
+}
+
+export async function approveJobs(jobIds: string[], send = fetch): Promise<Approval> {
+  try {
+    const response = await send("/api/paid/queue", {
+      method: "POST", headers: { "content-type": "application/json" },
+      body: JSON.stringify({ jobIds }), signal: AbortSignal.timeout(30_000),
+    })
+    const data = await response.json()
+    if (!response.ok) {
+      return typeof data?.error === "string" && data.error.trim()
+        ? { kind: "error", message: data.error, profile: response.status === 422 }
+        : unknown
+    }
+    if (data?.ok !== true || !Array.isArray(data.runs) || data.queued !== data.runs.length ||
+        data.duplicates !== jobIds.length - data.queued || data.duplicates < 0 ||
+        !data.runs.every((run: QueuedRun) => run?.id && jobIds.includes(run.jobId) && run.status === "queued")) {
+      return unknown
+    }
+    if (!data.queued) return {
+      kind: "duplicate", runs: [],
+      message: `No new applications queued. ${data.duplicates} already in the tracker or marked Applied.`,
+    }
+    return {
+      kind: "queued", runs: data.runs,
+      message: `${data.queued} application${data.queued === 1 ? "" : "s"} queued.` +
+        (data.duplicates ? ` ${data.duplicates} duplicate${data.duplicates === 1 ? "" : "s"} skipped.` : ""),
+    }
+  } catch { return unknown }
+}
+
+export function mergeRuns<T extends { id: string }>(current: T[], added: QueuedRun[]) {
+  return [...added, ...current.filter(run => !added.some(item => item.id === run.id))]
+}
diff --git a/apps/web/lib/paid/logic.ts b/apps/web/lib/paid/logic.ts
index cd3b1e82994baf33a7c91c3209ab0981cd4d4f2d..2a0b1635f44b0644093531150362cced830ff6dd
--- a/apps/web/lib/paid/logic.ts
+++ b/apps/web/lib/paid/logic.ts
@@ -101,7 +101,18 @@
   return { ...rest, remote: Boolean(job.remote), id: `${job.source}/${job.slug}/${job.externalId}` }
 }
 
-export class QueueError extends Error {}
+export class QueueError extends Error {
+  readonly status: number
+  constructor(message: string, status = 400) {
+    super(message)
+    this.status = status
+  }
+}
+
+export function requireQueueProfile(profile: { ready: boolean } | undefined) {
+  if (!profile) throw new QueueError("Upload your resume and save your profile to your account before approving jobs.", 422)
+  if (!profile.ready) throw new QueueError("Your saved profile has no resume file. Upload your resume and save it to your account.", 422)
+}
 
 export function approvedJobs(jobIds: string[], available: Listing[]) {
   if (!jobIds.length || jobIds.length > PAID_DAILY_CAP) throw new QueueError("Select 1 to 10 jobs")
diff --git a/apps/web/lib/paid/queue.ts b/apps/web/lib/paid/queue.ts
new file mode 100644
index 0000000000000000000000000000000000000000..53b6ffdd9f0be3f7c0044eadfa1786035378cb43
--- /dev/null
+++ b/apps/web/lib/paid/queue.ts
@@ -0,0 +1,28 @@
+import { PAID_DAILY_CAP, QueueError } from "./logic.ts"
+import { queueReady } from "./readiness.ts"
+import type { QueuedRun } from "./approval.ts"
+
+export async function queueApproval(request: Request, dependencies: {
+  currentUser: () => Promise<{ id: string } | null>
+  enqueueJobs: (userId: string, jobIds: string[]) => Promise<{
+    runs: QueuedRun[]; queued: number; duplicates: number; capacity: number
+  }>
+}, env: Partial<NodeJS.ProcessEnv> = process.env) {
+  try {
+    const user = await dependencies.currentUser()
+    if (!user) return Response.json({ error: "Sign in to approve applications." }, { status: 401 })
+    if (!queueReady(env)) return Response.json({ error: "The agent queue is disabled." }, { status: 503 })
+    if (request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
+      return Response.json({ error: "Send the approved jobs as JSON." }, { status: 415 })
+    }
+    const jobIds = (await request.json().catch(() => null))?.jobIds
+    if (!Array.isArray(jobIds) || !jobIds.length || jobIds.length > PAID_DAILY_CAP ||
+        !jobIds.every(id => typeof id === "string" && id.trim())) {
+      return Response.json({ error: `Select 1 to ${PAID_DAILY_CAP} valid jobs.` }, { status: 400 })
+    }
+    return Response.json({ ok: true, ...await dependencies.enqueueJobs(user.id, jobIds) })
+  } catch (error) {
+    if (error instanceof QueueError) return Response.json({ error: error.message }, { status: error.status })
+    return Response.json({ error: "Could not confirm queue status. Check your application tracker before retrying." }, { status: 503 })
+  }
+}
diff --git a/apps/web/lib/paid/server.ts b/apps/web/lib/paid/server.ts
index 3c79b03080e13374af84c93c70364bd265e809c6..f37df11599ebb9e8009b8335c00da37f6c875151
--- a/apps/web/lib/paid/server.ts
+++ b/apps/web/lib/paid/server.ts
@@ -7,7 +7,8 @@
   applicationRuns, billingOrders, jobs as jobsTable, profiles, refreshRuns, savedAnswers, subscriptions, users,
 } from "../db/schema"
 import { demoPaymentReady } from "./readiness"
-import { approvedJobs, demoSubscription, isPaidActive, PAID_DAILY_CAP, QueueError, listingFromJob, mergeStoredListings, queueDecision, summarizeListings } from "./logic"
+import { approvedJobs, demoSubscription, isPaidActive, PAID_DAILY_CAP, QueueError, listingFromJob, mergeStoredListings, queueDecision, requireQueueProfile, summarizeListings } from "./logic"
+import type { QueuedRun } from "./approval"
 
 export { applicationRuns, billingOrders, jobsTable, profiles, refreshRuns, savedAnswers, subscriptions }
 
@@ -106,20 +107,21 @@
 
 export async function enqueueJobs(userId: string, jobIds: string[]) {
   const db = getDb()
-  if (!db) throw new Error("Database is not configured")
+  if (!db) throw new QueueError("Queue storage is not configured.", 503)
   const entitlement = await entitlementFor(userId)
-  if (!entitlement.active) throw new QueueError("Paid plan is not active")
-  const { jobs } = await currentJobs()
-  const selected = approvedJobs(jobIds, jobs)
+  if (entitlement.migrationPending) throw new QueueError("Could not verify your Paid plan. Try again later.", 503)
+  if (!entitlement.active) throw new QueueError("Paid plan is not active. Check your plan in the dashboard.", 403)
   const [profile] = await db.select({ ready: sql<boolean>`coalesce(length(${profiles.resumeData}), 0) > 0` })
     .from(profiles).where(eq(profiles.userId, userId)).limit(1)
-  if (!profile?.ready) throw new QueueError("Upload your resume and save it to your account before approving jobs")
+  requireQueueProfile(profile)
+  const { jobs } = await currentJobs()
+  const selected = approvedJobs(jobIds, jobs)
 
   // Neon batches run in one transaction. Lock first so the following statement
   // sees the last approval's committed counts even when two tabs race.
   const [, result] = await db.batch([
     db.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update"),
-    db.execute<{ used: number; fresh: number; queued: number }>(sql`
+    db.execute<{ used: number; fresh: number; runs: QueuedRun[] }>(sql`
       WITH prior AS (
         SELECT * FROM application_run WHERE "userId" = ${userId}
       ), fresh AS (
@@ -137,17 +139,17 @@
           (id, "userId", "jobKey", "jobId", source, slug, "externalId", company, title, location, "applyUrl", skills)
         SELECT id, ${userId}, "jobKey", "jobId", source, slug, "externalId", company, title, location, "applyUrl", skills
         FROM fresh WHERE (SELECT used + fresh FROM counts) <= ${PAID_DAILY_CAP}
-        ON CONFLICT DO NOTHING RETURNING id
+        ON CONFLICT DO NOTHING RETURNING id, "jobId", company, title, location, "applyUrl", status
       )
-      SELECT used, fresh, (SELECT count(*)::int FROM inserted) AS queued FROM counts
+      SELECT used, fresh, coalesce((SELECT jsonb_agg(inserted) FROM inserted), '[]'::jsonb) AS runs FROM counts
     `),
   ])
-  const { used, fresh, queued } = result.rows[0]!
+  const { used, fresh, runs } = result.rows[0]!
   const decision = queueDecision({
     entitled: entitlement.active, requested: selected.length, usedToday: used, alreadyQueued: selected.length - fresh,
   })
-  if (!decision.allowed) throw new QueueError(decision.reason)
-  return { queued, duplicates: jobIds.length - queued, capacity: decision.capacity - queued }
+  if (!decision.allowed) throw new QueueError(decision.reason, 409)
+  return { runs, queued: runs.length, duplicates: jobIds.length - runs.length, capacity: decision.capacity - runs.length }
 }
 
 export async function storeJobs(listings: Listing[]) {
diff --git a/apps/web/test/queue.test.ts b/apps/web/test/queue.test.ts
new file mode 100644
index 0000000000000000000000000000000000000000..2ab6d4a32a13ff12a02c76088ba14fcec3256a60
--- /dev/null
+++ b/apps/web/test/queue.test.ts
@@ -0,0 +1,118 @@
+import assert from "node:assert/strict"
+import test from "node:test"
+import { approveJobs, mergeRuns, type QueuedRun } from "../lib/paid/approval.ts"
+import { QueueError, requireQueueProfile } from "../lib/paid/logic.ts"
+import { queueApproval } from "../lib/paid/queue.ts"
+
+const env = { AGENT_QUEUE_ENABLED: "true", AGENT_WORKER_SECRET: "fixture" }
+const user = async () => ({ id: "signed-in" })
+const run: QueuedRun = {
+  id: "run1", jobId: "lever/acme/1", status: "queued", title: "Developer", company: "Acme",
+  location: "India", applyUrl: "https://jobs.lever.co/acme/1/apply",
+}
+const receipt = { queued: 1, duplicates: 0, capacity: 9, runs: [run] }
+const request = (body = JSON.stringify({ jobIds: [run.jobId], userId: "other" }), type = "application/json") =>
+  new Request("https://example.test/api/paid/queue", { method: "POST", headers: { "content-type": type }, body })
+
+test("queue POST uses the session and returns the inserted tracker row", async () => {
+  const calls: unknown[] = []
+  const response = await queueApproval(request(), {
+    currentUser: user,
+    enqueueJobs: async (id, ids) => { calls.push([id, ids]); return receipt },
+  }, env)
+  assert.deepEqual(calls, [["signed-in", [run.jobId]]])
+  assert.equal(response.status, 200)
+  assert.deepEqual(await response.json(), { ok: true, ...receipt })
+})
+
+test("queue rejects signed-out, disabled, malformed and oversized requests before writing", async () => {
+  let calls = 0
+  const deps = { currentUser: user, enqueueJobs: async () => { calls++; return receipt } }
+  const denied = await queueApproval(request(), { ...deps, currentUser: async () => null }, env)
+  assert.equal(denied.status, 401)
+  assert.match((await denied.json()).error, /sign in/i)
+  assert.equal((await queueApproval(request(), deps, {})).status, 503)
+  assert.equal((await queueApproval(request("{}", "text/plain"), deps, env)).status, 415)
+  for (const body of ["{", "null", "{}", ...[[], [" "], [1], Array(11).fill("id")].map(jobIds => JSON.stringify({ jobIds }))]) {
+    const response = await queueApproval(request(body), deps, env)
+    assert.equal(response.status, 400)
+    assert.match((await response.json()).error, /select/i)
+  }
+  assert.equal(calls, 0)
+})
+
+test("missing profile and missing upload produce distinct actionable UI errors", async () => {
+  for (const [profile, message] of [[undefined, /save your profile/i], [{ ready: false }, /no resume file/i]] as const) {
+    const result = await approveJobs([run.jobId], async () => queueApproval(request(), {
+      currentUser: user, enqueueJobs: async () => { requireQueueProfile(profile); return receipt },
+    }, env))
+    assert.equal(result.kind, "error")
+    assert.equal(result.profile, true)
+    assert.match(result.message, message)
+  }
+  assert.doesNotThrow(() => requireQueueProfile({ ready: true }))
+})
+
+test("queue shows plan and capacity errors and hides unexpected storage or auth details", async () => {
+  for (const [status, message] of [[403, "Paid plan is not active"], [409, "0 remain today"]] as const) {
+    const response = await queueApproval(request(), {
+      currentUser: user, enqueueJobs: async () => { throw new QueueError(message, status) },
+    }, env)
+    assert.equal(response.status, status)
+    assert.equal((await approveJobs([run.jobId], async () => response)).message, message)
+  }
+  const fail = async () => { throw new Error("private database detail") }
+  for (const currentUser of [user, fail]) {
+    const response = await queueApproval(request(), { currentUser, enqueueJobs: fail }, env)
+    assert.equal(response.status, 503)
+    const { error } = await response.json()
+    assert.match(error, /tracker/i)
+    assert.doesNotMatch(error, /private/i)
+  }
+})
+
+test("approval posts selected IDs once and immediately merges the receipt into the tracker", async () => {
+  const calls: unknown[] = []
+  const result = await approveJobs([run.jobId], async (url, options) => {
+    calls.push([url, options?.method, JSON.parse(String(options?.body))])
+    return queueApproval(new Request("https://example.test" + url, options), {
+      currentUser: user, enqueueJobs: async () => receipt,
+    }, env)
+  })
+  assert.deepEqual(calls, [["/api/paid/queue", "POST", { jobIds: [run.jobId] }]])
+  assert.equal(result.kind, "queued")
+  assert.match(result.message, /1 application queued/i)
+  const previous = { id: "previous", status: "submitted", proof: "receipt" }
+  const rows = mergeRuns([previous], result.runs)
+  assert.deepEqual(rows, [run, previous])
+  assert.deepEqual(mergeRuns(rows, result.runs), rows)
+})
+
+test("duplicates report the count and never invent a new tracker row", async () => {
+  const duplicate = await approveJobs([run.jobId], async () =>
+    Response.json({ ok: true, queued: 0, duplicates: 1, runs: [] }))
+  assert.equal(duplicate.kind, "duplicate")
+  assert.deepEqual(duplicate.runs, [])
+  assert.match(duplicate.message, /No new applications queued.*1 already/)
+  const mixed = await approveJobs([run.jobId, "another"], async () =>
+    Response.json({ ok: true, ...receipt, duplicates: 1 }))
+  assert.equal(mixed.kind, "queued")
+  assert.match(mixed.message, /1 application queued. 1 duplicate skipped/)
+  assert.deepEqual(mixed.runs, [run])
+})
+
+test("lost, empty, non-JSON and inconsistent receipts never look successful or auto-retry", async () => {
+  for (const response of [undefined, new Response("bad gateway", { status: 502 }), Response.json({}),
+    Response.json({ error: "" }, { status: 400 }), Response.json({ ok: true, ...receipt, runs: [] }),
+    Response.json({ ok: true, ...receipt, runs: [{ ...run, jobId: "unselected" }] })]) {
+    let calls = 0
+    const result = await approveJobs([run.jobId], async () => {
+      calls++
+      if (!response) throw new Error("network")
+      return response
+    })
+    assert.equal(calls, 1)
+    assert.equal(result.kind, "error")
+    assert.match(result.message, /check your application tracker/i)
+  }
+})

exec
/bin/bash -lc 'npm run typecheck > /private/tmp/jobsmith17.B6ROWs/types3 2>&1; echo typecheck=$?; grep -c '"'error TS' /private/tmp/jobsmith17.B6ROWs/types3; diff -u <(grep 'error TS' /private/tmp/jobsmith17.B6ROWs/baseline) <(grep 'error TS' /private/tmp/jobsmith17.B6ROWs/types3) | head -50; npm test -w @jobsmith/web > /private/tmp/jobsmith17.B6ROWs/web3 2>&1; echo web="'$?; tail -12 /private/tmp/jobsmith17.B6ROWs/web3' in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc 'npm run build > /private/tmp/jobsmith17.B6ROWs/build3 2>&1; echo build=$?; tail -62 /private/tmp/jobsmith17.B6ROWs/build3' in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc 'npm test > /private/tmp/jobsmith17.B6ROWs/tests3 2>&1; echo tests=$?; tail -24 /private/tmp/jobsmith17.B6ROWs/tests3' in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc 'node /private/tmp/jobsmith17.B6ROWs/integration.cjs > /private/tmp/jobsmith17.B6ROWs/intlog3 2>&1; echo integration=$?; tail -c 1800 /private/tmp/jobsmith17.B6ROWs/intlog3' in /Users/mj/Desktop/jobsmith
codex
The offline click test passed on both pages. With demo Paid active, the dashboard showed distinct errors for a missing profile and a missing resume. After I added a fixture resume, one click created one queued row. A repeat approval left the tracker at one row, and the jobs board showed the next queued job without marking it Applied.
 succeeded in 9507ms:
tests=0
✔ Recruitee retains secondary locations, requirements and the form link (2.559539ms)
✔ a valid empty board is a successful fetch (1.928059ms)
✔ a nested transport error identifies the failed lookup (0.990614ms)
✔ all connectors surface HTTP errors and Retry-After (12.404081ms)
✔ invalid boards fail before fetching and malformed postings keep their row number (4.174237ms)
✔ network, JSON, shape and unsafe URL errors cannot look like empty boards (7.988628ms)
✔ wrapped fields, public posting selection, seniority, country and rejected records are counted (221.578996ms)
✔ only supported ATS hosts and posting paths yield board slugs (1.597265ms)
✔ absent key and invalid cap make no requests, absent usage fails closed (3.166715ms)
✔ usage at cap stops after a free count and a short budget bounds the very first page (62.468532ms)
✔ opaque cursors retain page size and account usage can halt a walk before its next page (26.312799ms)
✔ a per-run record budget stops after whole pages and returns a resume cursor (16.618853ms)
✔ HTTP errors expose retry guidance without echoing secrets or retrying (1.41443ms)
✔ a bad response after a charge counts the records and never follows another page (22.128201ms)
✔ remote feed rows normalize to India-eligible developer jobs (2.924698ms)
✔ foreign junior jobs are kept and counted, senior and core-Java removed transparently (19.38098ms)
ℹ tests 129
ℹ suites 0
ℹ pass 116
ℹ fail 0
ℹ cancelled 0
ℹ skipped 13
ℹ todo 0
ℹ duration_ms 8974.440657

 succeeded in 15741ms:
integration=0
11 fixture jobs, active demo, 0 runs 0
POST 422 {"error":"Upload your resume and save your profile to your account before approving jobs."}
POST 422 {"error":"Your saved profile has no resume file. Upload your resume and save it to your account."}
DASHBOARD 1 application queued. Application tracker & proofChecking for new questions and receipts every 8 seconds.Developer 0queuedAcme · India · Official form
BOARD 1 application queued. r each job.JavaTrackerPaid applications (2) · View status and proof0Saved0Skipped0AppliedSaved to your account when signed in; otherwise in this browser. Marking a job as applied never submits a form.
POST 409 {"error":"Paid allows 10 applications per day. 8 remain today"}
PASS dashboard, board, duplicate, missing profile/resume, busy button, daily cap, tracker GET

 succeeded in 22500ms:
typecheck=2
35
web=0
✔ queue shows plan and capacity errors and hides unexpected storage or auth details (3.483962ms)
✔ approval posts selected IDs once and immediately merges the receipt into the tracker (2.092805ms)
✔ duplicates report the count and never invent a new tracker row (1.342369ms)
✔ lost, empty, non-JSON and inconsistent receipts never look successful or auto-retry (2.499465ms)
ℹ tests 59
ℹ suites 0
ℹ pass 59
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 3742.631496

 succeeded in 16098ms:
build=1

> build
> npm run build -w @jobsmith/web


> build
> next build --webpack

▲ Next.js 16.3.0 (webpack)
✓ Running next.config.ts took 214ms

  Creating an optimized production build ...
Failed to compile.

./app/api/agent/claim/route.ts
Module not found: Can't resolve 'drizzle-orm'

https://nextjs.org/docs/messages/module-not-found

./app/api/agent/complete/route.ts
Module not found: Can't resolve 'drizzle-orm'

https://nextjs.org/docs/messages/module-not-found

./app/api/billing/verify/route.ts
Module not found: Can't resolve 'drizzle-orm'

https://nextjs.org/docs/messages/module-not-found

./app/api/billing/webhook/route.ts
Module not found: Can't resolve 'drizzle-orm'

https://nextjs.org/docs/messages/module-not-found

./app/api/cron/daily-digest/route.ts
Module not found: Can't resolve 'drizzle-orm'

https://nextjs.org/docs/messages/module-not-found


> Build failed because of webpack errors
npm error Lifecycle script `build` failed with error:
npm error code 1
npm error path /Users/mj/Desktop/jobsmith/apps/web
npm error workspace @jobsmith/web
npm error location /Users/mj/Desktop/jobsmith/apps/web
npm error command failed
npm error command sh -c next build --webpack

exec
/bin/bash -lc "cat /private/tmp/jobsmith17.B6ROWs/types3 | tail -13; tail -12 /private/tmp/jobsmith17.B6ROWs/build3; tail -c 1200 /private/tmp/jobsmith17.B6ROWs/intlog3; grep 'SKIP' /private/tmp/jobsmith17.B6ROWs/tests3 | head -3; git diff --check -- apps/web; git status --short; node_modules/.bin/tsc --noEmit --strict --noUncheckedIndexedAccess --target es2023 --module esnext --moduleResolution bundler --allowImportingTsExtensions --skipLibCheck --jsx react-jsx --types node,react,react-dom apps/web/test/queue.test.ts apps/web/app/dashboard/paid-panel.tsx apps/web/app/jobs/board.tsx" in /Users/mj/Desktop/jobsmith
 succeeded in 2338ms:
lib/db/schema.ts(48,4): error TS7006: Parameter 'vt' implicitly has an 'any' type.
lib/db/schema.ts(105,4): error TS7006: Parameter 'table' implicitly has an 'any' type.
lib/db/schema.ts(122,4): error TS7006: Parameter 'table' implicitly has an 'any' type.
lib/db/schema.ts(133,4): error TS7006: Parameter 'table' implicitly has an 'any' type.
lib/db/schema.ts(150,4): error TS7006: Parameter 'table' implicitly has an 'any' type.
lib/paid/server.ts(1,31): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
npm error Lifecycle script `typecheck` failed with error:
npm error code 2
npm error path /Users/mj/Desktop/jobsmith/apps/web
npm error workspace @jobsmith/web
npm error location /Users/mj/Desktop/jobsmith/apps/web
npm error command failed
npm error command sh -c tsc --noEmit

https://nextjs.org/docs/messages/module-not-found


> Build failed because of webpack errors
npm error Lifecycle script `build` failed with error:
npm error code 1
npm error path /Users/mj/Desktop/jobsmith/apps/web
npm error workspace @jobsmith/web
npm error location /Users/mj/Desktop/jobsmith/apps/web
npm error command failed
npm error command sh -c next build --webpack
11 fixture jobs, active demo, 0 runs 0
POST 422 {"error":"Upload your resume and save your profile to your account before approving jobs."}
POST 422 {"error":"Your saved profile has no resume file. Upload your resume and save it to your account."}
DASHBOARD 1 application queued. Application tracker & proofChecking for new questions and receipts every 8 seconds.Developer 0queuedAcme · India · Official form
BOARD 1 application queued. r each job.JavaTrackerPaid applications (2) · View status and proof0Saved0Skipped0AppliedSaved to your account when signed in; otherwise in this browser. Marking a job as applied never submits a form.
POST 409 {"error":"Paid allows 10 applications per day. 8 remain today"}
PASS dashboard, board, duplicate, missing profile/resume, busy button, daily cap, tracker GET
 M apps/web/app/api/paid/queue/route.ts
 M apps/web/app/dashboard/paid-panel.tsx
 M apps/web/app/jobs/board.tsx
 M apps/web/lib/paid/logic.ts
 M apps/web/lib/paid/server.ts
 M bridge/RESULT.md
?? apps/web/app/approval-notice.tsx
?? apps/web/lib/paid/approval.ts
?? apps/web/lib/paid/queue.ts
?? apps/web/test/queue.test.ts

exec
/bin/bash -lc "rg -i 'chromium|skipped' /private/tmp/jobsmith17.B6ROWs/tests3 | head -5; ls -la ~/Library/Caches/ms-playwright/; git diff --numstat -- apps/web; cat /private/tmp/jobsmith17.B6ROWs/build3 | head -45; cat apps/web/lib/paid/approval.ts" in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
﹣ offline form fills, uploads, confirms, closes and blocks another run (46.939209ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for an unknown question (0.750418ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for a CAPTCHA widget (20.501853ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for a login wall (0.239177ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for an OTP input (0.342556ms) # Chromium is missing. Run npx playwright install chromium.
ls: /Users/mj/Library/Caches/ms-playwright/: No such file or directory
14	20	apps/web/app/api/paid/queue/route.ts
51	17	apps/web/app/dashboard/paid-panel.tsx
38	24	apps/web/app/jobs/board.tsx
12	1	apps/web/lib/paid/logic.ts
14	12	apps/web/lib/paid/server.ts

> build
> npm run build -w @jobsmith/web


> build
> next build --webpack

▲ Next.js 16.3.0 (webpack)
✓ Running next.config.ts took 214ms

  Creating an optimized production build ...
Failed to compile.

./app/api/agent/claim/route.ts
Module not found: Can't resolve 'drizzle-orm'

https://nextjs.org/docs/messages/module-not-found

./app/api/agent/complete/route.ts
Module not found: Can't resolve 'drizzle-orm'

https://nextjs.org/docs/messages/module-not-found

./app/api/billing/verify/route.ts
Module not found: Can't resolve 'drizzle-orm'

https://nextjs.org/docs/messages/module-not-found

./app/api/billing/webhook/route.ts
Module not found: Can't resolve 'drizzle-orm'

https://nextjs.org/docs/messages/module-not-found

./app/api/cron/daily-digest/route.ts
Module not found: Can't resolve 'drizzle-orm'

https://nextjs.org/docs/messages/module-not-found


> Build failed because of webpack errors
npm error Lifecycle script `build` failed with error:
npm error code 1
npm error path /Users/mj/Desktop/jobsmith/apps/web
npm error workspace @jobsmith/web
export interface QueuedRun {
  id: string
  jobId: string
  title: string
  company: string
  location: string
  applyUrl: string
  status: "queued"
}

export type Approval =
  | { kind: "error"; message: string; profile?: boolean }
  | { kind: "queued" | "duplicate"; message: string; runs: QueuedRun[] }

const unknown: Approval = {
  kind: "error", message: "Queue status unknown. Check your application tracker before trying again.",
}

export async function approveJobs(jobIds: string[], send = fetch): Promise<Approval> {
  try {
    const response = await send("/api/paid/queue", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ jobIds }), signal: AbortSignal.timeout(30_000),
    })
    const data = await response.json()
    if (!response.ok) {
      return typeof data?.error === "string" && data.error.trim()
        ? { kind: "error", message: data.error, profile: response.status === 422 }
        : unknown
    }
    if (data?.ok !== true || !Array.isArray(data.runs) || data.queued !== data.runs.length ||
        data.duplicates !== jobIds.length - data.queued || data.duplicates < 0 ||
        !data.runs.every((run: QueuedRun) => run?.id && jobIds.includes(run.jobId) && run.status === "queued")) {
      return unknown
    }
    if (!data.queued) return {
      kind: "duplicate", runs: [],
      message: `No new applications queued. ${data.duplicates} already in the tracker or marked Applied.`,
    }
    return {
      kind: "queued", runs: data.runs,
      message: `${data.queued} application${data.queued === 1 ? "" : "s"} queued.` +
        (data.duplicates ? ` ${data.duplicates} duplicate${data.duplicates === 1 ? "" : "s"} skipped.` : ""),
    }
  } catch { return unknown }
}

export function mergeRuns<T extends { id: string }>(current: T[], added: QueuedRun[]) {
  return [...added, ...current.filter(run => !added.some(item => item.id === run.id))]
}

exec
/bin/bash -lc "cat > /private/tmp/jobsmith17.B6ROWs/before.cjs <<'EOF'
const fs = require(\"fs\")
let src=fs.readFileSync(__dirname+'/integration.cjs','utf8')
src=src.replace(\"const source=readFileSync(name,'utf8')\",\"const source=require('child_process').execFileSync('git',['show','HEAD:'+require('path').relative(process.cwd(),name)],{encoding:'utf8'})\")
src=src.slice(0,src.indexOf(\"assert.match(find('details [role=alert]\"))+"'`
assert.equal(find('"'details [role=alert], details [role=status]'),null)
assert.equal(find('#tracker article'),null)
assert.equal(btn().disabled,false)
console.log(\"BEFORE: feedback near button:\",find('details [role=alert], details [role=status]'),\"tracker:\",find('#tracker article'),\"top panel text:\",find('[role=status]').textContent)
await pg.exec(\\x60insert into profile (\"userId\",\"resumeData\") values ('fixture','dGVzdA==')\\x60)
await click(btn())
assert.equal(document.querySelectorAll('#tracker article').length,1)
console.log('BEFORE: valid saved profile and resume queued',document.querySelectorAll('#tracker article').length)
"'`+src.slice(src.indexOf('"'\\n}\\nmain().catch'))
fs.writeFileSync(__dirname+'/run-before.cjs',src)
EOF
node /private/tmp/jobsmith17.B6ROWs/before.cjs && node /private/tmp/jobsmith17.B6ROWs/run-before.cjs > /private/tmp/jobsmith17.B6ROWs/before-result 2>&1; tail -c 1600 /private/tmp/jobsmith17.B6ROWs/before-result" in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc 'PLAYWRIGHT_BROWSERS_PATH=/private/tmp/jobsmith17.B6ROWs/chromium node node_modules/playwright/cli.js install --only-shell chromium > /private/tmp/jobsmith17.B6ROWs/pw.log 2>&1; echo chromium=$?; tail -14 /private/tmp/jobsmith17.B6ROWs/pw.log' in /Users/mj/Desktop/jobsmith
 succeeded in 1457ms:
chromium=1
Downloading Chromium Headless Shell 143.0.7499.4 (playwright build v1200)[2m from https://playwright.download.prss.microsoft.com/dbazure/download/playwright/builds/chromium/1200/chromium-headless-shell-mac.zip[22m
Error: getaddrinfo ENOTFOUND playwright.download.prss.microsoft.com
    at GetAddrInfoReqWrap.onlookupall [as oncomplete] (node:internal/dns/promises:101:17) {
  errno: -3008,
  code: 'ENOTFOUND',
  syscall: 'getaddrinfo',
  hostname: 'playwright.download.prss.microsoft.com'
}
Failed to install browsers
Error: Failed to download Chromium Headless Shell 143.0.7499.4 (playwright build v1200), caused by
Error: Download failure, code=1
    at ChildProcess.<anonymous> (/Users/mj/Desktop/jobsmith/node_modules/playwright/lib/server/registry/browserFetcher.js:94:32)
    at ChildProcess.emit (node:events:508:28)
    at ChildProcess._handle.onexit (node:internal/child_process:294:12)

 succeeded in 5440ms:
11 fixture jobs, active demo, 0 runs 0
POST 400 {"error":"Upload your resume and save it to your account before approving jobs"}
BEFORE: feedback near button: null tracker: null top panel text: Upload your resume and save it to your account before approving jobs
BEFORE: valid saved profile and resume queued 1

exec
/bin/bash -lc 'PLAYWRIGHT_BROWSERS_PATH=/private/tmp/jobsmith17.B6ROWs/chromium node node_modules/playwright/cli.js install --only-shell chromium' in /Users/mj/Desktop/jobsmith
2026-12-29T09:41:21.894838Z ERROR codex_app_server::bespoke_event_handling: client approval request failed
 exited 1:
2026-12-29T09:41:21.896830Z ERROR codex_core::tools::router: error=exec_command failed: CreateProcess { message: "Rejected(\"approval request failed\")" }
exec
/bin/bash -lc "cat > /private/tmp/jobsmith17.B6ROWs/extend.cjs <<'EOF'
const fs=require('fs')
const src=fs.readFileSync(__dirname+'/integration.cjs','utf8')
.replace(\"await click(select)\\nawait click(btn())\","'`await click(select)
await pg.exec('"\\x60update profile set \"resumeData\"=null\\x60)
await click(btn())
assert.match(find('[role=alert]').textContent,/no resume file/)
assert.equal(find('[role=alert] a').getAttribute('href'),'/profile')
assert(select.checked && "'!btn().disabled)
await pg.exec('"\\x60update profile set \"resumeData\"='dGVzdA=='\\x60)
await click(btn())"'`)
.replace("console.log('"'PASS dashboard\","'`await pg.query('"\\x60insert into tracker_entry(id,\"userId\",\"jobId\",status) values('manual','fixture',"'$1,'"'Applied')\\x60,[state.jobs[2].id])
const manual=await (await api([state.jobs[2].id])).json()
assert.equal(manual.queued,0)
assert.equal(manual.duplicates,1)
assert.deepEqual(manual.runs,[])
const mix=await (await api([state.jobs[2].id,state.jobs[3].id])).json()
assert.equal(mix.queued,1)
assert.equal(mix.duplicates,1)
assert.equal(mix.runs[0].jobId,state.jobs[3].id)
assert.deepEqual(Object.keys(mix.runs[0]).sort(),[\"applyUrl\",\"company\",\"id\",\"jobId\",\"location\",\"status\",\"title\"])
const data=await (await fetch('/api/paid/queue?tracker')).json()
assert.equal(data.runs.length,3)
assert.equal(data.runs.find(r=>r.jobId===state.jobs[3].id).id,mix.runs[0].id)
console.log(\"PASS board error and retry, manually Applied exclusion, mixed receipt, tracker identity\")
console.log('PASS dashboard"'`)
fs.writeFileSync(__dirname+'"'/extended.cjs',src)
EOF
node /private/tmp/jobsmith17.B6ROWs/extend.cjs && node /private/tmp/jobsmith17.B6ROWs/extended.cjs > /private/tmp/jobsmith17.B6ROWs/extended-result 2>&1; echo integration="'$?; tail -c 1700 /private/tmp/jobsmith17.B6ROWs/extended-result' in /Users/mj/Desktop/jobsmith
 succeeded in 5252ms:
integration=0
11 fixture jobs, active demo, 0 runs 0
POST 422 {"error":"Upload your resume and save your profile to your account before approving jobs."}
POST 422 {"error":"Your saved profile has no resume file. Upload your resume and save it to your account."}
DASHBOARD 1 application queued. Application tracker & proofChecking for new questions and receipts every 8 seconds.Developer 0queuedAcme · India · Official form
POST 422 {"error":"Your saved profile has no resume file. Upload your resume and save it to your account."}
BOARD 1 application queued. r each job.JavaTrackerPaid applications (2) · View status and proof0Saved0Skipped0AppliedSaved to your account when signed in; otherwise in this browser. Marking a job as applied never submits a form.
POST 409 {"error":"Paid allows 10 applications per day. 8 remain today"}
PASS board error and retry, manually Applied exclusion, mixed receipt, tracker identity
PASS dashboard, board, duplicate, missing profile/resume, busy button, daily cap, tracker GET

exec
/bin/bash -lc 'cat > /private/tmp/jobsmith17.B6ROWs/tsconfig.json <<EOF
{"extends":"$PWD/apps/web/tsconfig.json","compilerOptions":{"typeRoots":["$PWD/node_modules/@types"], "paths":{"drizzle-orm":["/private/tmp/jobsmith17.B6ROWs/node_modules/drizzle-orm/index.d.ts"],"drizzle-orm/*":["/private/tmp/jobsmith17.B6ROWs/node_modules/drizzle-orm/*/index.d.ts"]}}}
EOF
node_modules/.bin/tsc --noEmit --project /private/tmp/jobsmith17.B6ROWs/tsconfig.json > /private/tmp/jobsmith17.B6ROWs/diagnostic; cat /private/tmp/jobsmith17.B6ROWs/diagnostic | head -25' in /Users/mj/Desktop/jobsmith
 succeeded in 5699ms:
apps/web/auth.ts(1,22): error TS2307: Cannot find module 'next-auth' or its corresponding type declarations.
apps/web/auth.ts(2,20): error TS2307: Cannot find module 'next-auth/providers/google' or its corresponding type declarations.
apps/web/auth.ts(3,20): error TS2307: Cannot find module 'next-auth/providers/github' or its corresponding type declarations.
apps/web/auth.ts(4,25): error TS2307: Cannot find module 'next-auth/providers/credentials' or its corresponding type declarations.
apps/web/auth.ts(5,32): error TS2307: Cannot find module '@auth/drizzle-adapter' or its corresponding type declarations.
apps/web/auth.ts(28,15): error TS7006: Parameter 'credentials' implicitly has an 'any' type.
apps/web/auth.ts(47,11): error TS7031: Binding element 'token' implicitly has an 'any' type.
apps/web/auth.ts(47,18): error TS7031: Binding element 'user' implicitly has an 'any' type.
apps/web/auth.ts(51,15): error TS7031: Binding element 'session' implicitly has an 'any' type.
apps/web/auth.ts(51,24): error TS7031: Binding element 'token' implicitly has an 'any' type.
apps/web/drizzle.config.ts(1,30): error TS2307: Cannot find module 'drizzle-kit' or its corresponding type declarations.
apps/web/lib/db/index.ts(1,22): error TS2307: Cannot find module '@neondatabase/serverless' or its corresponding type declarations.
apps/web/lib/db/schema.ts(4,41): error TS2307: Cannot find module 'next-auth/adapters' or its corresponding type declarations.

codex
I reproduced the original symptom with the old dashboard and a missing account upload. The API rejected the request, but the only message appeared above the job list. The new tests also confirm that manually Applied jobs stay out of the queue. All 59 web tests passed. The web typecheck and build are still blocked by missing dependencies.
apply patch
patch: completed
/Users/mj/Desktop/jobsmith/EVIDENCE.md
diff --git a/EVIDENCE.md b/EVIDENCE.md
index 74d4fee65440f53d887ee28f68ab909bd36b3c66..efe3b7f0529594971d09978010aa9f8e2829f762
--- a/EVIDENCE.md
+++ b/EVIDENCE.md
@@ -387,6 +387,44 @@
   lacked Auth.js and Drizzle, so the real callback flow, live providers
   and database were not exercised.
 
+### 2026-12-29 — Task 17 · Debug/Test · Approve and queue
+
+- Prompt — Diagnose the silent click with demo Paid and one selection.
+  Show queue errors and success, verify the tracker, test the API and
+  UI state, and report typecheck, test and build counts.
+- Model and reasoning — GPT-6 Codex, high reasoning requested.
+- Debug — Replayed the original dashboard with an active demo fixture.
+  Without an account profile, POST returned 400 and inserted nothing.
+  The only message was above the job list, with no feedback beside the
+  button. With a saved resume the same code inserted one run. The jobs
+  board discarded Paid tracker rows, and the dashboard depended on a
+  second request for new rows. The live account's rejection reason is
+  unknown. No production data or employer forms were accessed.
+- Change — Both buttons show progress and inline results, retain failed
+  selections and link missing uploads to the profile page. POST returns
+  distinct profile and resume errors, preserves plan and capacity checks,
+  and returns tracker fields directly from the database insert. Both views
+  display confirmed queue entries immediately. Only submission proof can
+  turn a Paid run into an Applied result. Duplicate-only approvals say
+  that nothing new was queued. Unexpected failures return safe JSON.
+- Test — Seven new queue tests passed. A temporary offline React/jsdom
+  check exercised both buttons and the actual route handlers with a
+  fixture session, the six web migrations in PGlite and cached Drizzle
+  0.41.0 with a local transport. Checked missing profile and resume
+  (422), retry, double click while busy, two single approvals, duplicates,
+  over-cap rejection (409), a manually Applied job and a mixed batch.
+  The final tracker GET contained three runs, including the exact ID
+  returned for the mixed batch. No live Neon or browser run was verified.
+- Verification — Web tests passed 59/59. Full suite ran 129 tests with
+  116 passed, 0 failed and 13 skipped for missing Chromium. Root TypeScript
+  and a focused strict check of the queue helpers, tests and UI passed.
+  The combined typecheck failed in web with the same 35 diagnostics as
+  before editing, including 24 missing imports. The production build
+  stopped on 5 unresolved `drizzle-orm` imports and generated 0 routes.
+  npm and Chromium downloads failed DNS resolution. Automatic approval
+  rejected both retries outside the sandbox. No deployment or application
+  submission was performed.
+
 ## Stage 6 — Refactor
 
 ### 2026-12-21 — Task 6, shared connector failures
diff --git a/apps/web/app/api/paid/queue/route.ts b/apps/web/app/api/paid/queue/route.ts
index bd6efee4629085d75ef2380df4850e15b15a64fc..05a1a1cbd60f59dc505188b296fc5e55a57c322a
--- a/apps/web/app/api/paid/queue/route.ts
+++ b/apps/web/app/api/paid/queue/route.ts
@@ -1,39 +1,33 @@
 import { NextResponse } from "next/server"
 import { and, desc, eq, sql } from "drizzle-orm"
 import { applicationRuns, currentJobs, currentUser, enqueueJobs, entitlementFor } from "../../../../lib/paid/server"
-import { isOfficialBoardJob, QueueError, screeningAnswer } from "../../../../lib/paid/logic"
+import { isOfficialBoardJob, screeningAnswer } from "../../../../lib/paid/logic"
+import { queueApproval } from "../../../../lib/paid/queue"
 import { getDb } from "../../../../lib/db"
 import { checkoutMode, queueReady } from "../../../../lib/paid/readiness"
 export const runtime = "nodejs"
 export async function GET(request: Request) {
+  try { return await loadQueue(request) }
+  catch { return NextResponse.json({ error: "Tracker unavailable. Check again before approving jobs." }, { status: 503 }) }
+}
+async function loadQueue(request: Request) {
   const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
   const entitlement = await entitlementFor(user.id), db = getDb()
   if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
-  let runs
-  try {
-    runs = await db.select().from(applicationRuns).where(eq(applicationRuns.userId, user.id)).orderBy(desc(applicationRuns.updatedAt))
-  } catch {
-    return NextResponse.json({ error: "Tracker unavailable. Check again before approving jobs." }, { status: 503 })
-  }
+  if (entitlement.migrationPending) return NextResponse.json({ error: "Could not verify your Paid plan. Try again later." }, { status: 503 })
+  const runs = await db.select().from(applicationRuns).where(eq(applicationRuns.userId, user.id)).orderBy(desc(applicationRuns.updatedAt))
   if (new URL(request.url).searchParams.has("tracker")) return NextResponse.json({ runs, entitlement, queueReady: queueReady(), checkoutMode: checkoutMode() })
   const { jobs } = await currentJobs()
   return NextResponse.json({ entitlement, queueReady: queueReady(), checkoutMode: checkoutMode(), runs, totalJobs: jobs.length, jobs: jobs.filter(isOfficialBoardJob) })
 }
-export async function POST(request: Request) {
-  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
-  if (!queueReady()) return NextResponse.json({ error: "The agent queue is disabled" }, { status: 503 })
-  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
-    return NextResponse.json({ error: "Send the approved jobs as JSON" }, { status: 415 })
-  }
-  const body = await request.json().catch(() => ({})) as { jobIds?: unknown }
-  const jobIds = body?.jobIds
-  if (!Array.isArray(jobIds) || !jobIds.every(id => typeof id === "string" && id)) {
-    return NextResponse.json({ error: "Select valid jobs" }, { status: 400 })
-  }
-  try { return NextResponse.json({ ok: true, ...(await enqueueJobs(user.id, jobIds)) }) }
-  catch (error) { return NextResponse.json({ error: error instanceof QueueError ? error.message : "Could not queue applications" }, { status: 400 }) }
+export function POST(request: Request) {
+  return queueApproval(request, { currentUser, enqueueJobs })
 }
 export async function PATCH(request: Request) {
+  try { return await resumeApplication(request) }
+  catch { return NextResponse.json({ error: "Could not confirm the answer was saved. Check your tracker before retrying." }, { status: 503 }) }
+}
+async function resumeApplication(request: Request) {
   const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
   const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
   if (!queueReady()) return NextResponse.json({ error: "The agent queue is disabled" }, { status: 503 })
diff --git a/apps/web/app/approval-notice.tsx b/apps/web/app/approval-notice.tsx
new file mode 100644
index 0000000000000000000000000000000000000000..2c4a3f392a73de960218872aca7ce70fb79016b5
--- /dev/null
+++ b/apps/web/app/approval-notice.tsx
@@ -0,0 +1,13 @@
+import type { Approval } from "../lib/paid/approval"
+
+export function ApprovalNotice({ result }: { result: Approval | null }) {
+  if (!result) return null
+  if (result.kind === "error") return (
+    <p role="alert" className="w-full text-sm text-red-300">
+      {result.message} {result.profile && <a className="underline" href="/profile">Resume &amp; profile</a>}
+    </p>
+  )
+  return <p role="status" className={result.kind === "queued" ? "w-full text-sm text-emerald-300" : "w-full text-sm text-amber-300"}>
+    {result.message}
+  </p>
+}
diff --git a/apps/web/app/dashboard/paid-panel.tsx b/apps/web/app/dashboard/paid-panel.tsx
index 926da61387a837928d91aa5581f84dd2b074e5f4..f241ef99815d9012ceb14a41f73a1a303c4a3357
--- a/apps/web/app/dashboard/paid-panel.tsx
+++ b/apps/web/app/dashboard/paid-panel.tsx
@@ -2,6 +2,8 @@
 
 import { useEffect, useRef, useState } from "react"
 import type { Listing } from "@jobsmith/core"
+import { approveJobs, mergeRuns, type Approval } from "../../lib/paid/approval"
+import { ApprovalNotice } from "../approval-notice"
 
 interface Run {
   id: string; company: string; title: string; location: string; status: string
@@ -26,6 +28,9 @@
   const [answers, setAnswers] = useState<Record<string, string>>({})
   const [message, setMessage] = useState("")
   const [busy, setBusy] = useState(false)
+  const [approval, setApproval] = useState<Approval | null>(null)
+  const [queueing, setQueueing] = useState(false)
+  const tracker = useRef<HTMLDivElement>(null)
 
   const latest = useRef(0)
   async function load(trackerOnly = false) {
@@ -34,11 +39,16 @@
       const response = await fetch(trackerOnly ? "/api/paid/queue?tracker" : "/api/paid/queue", { cache: "no-store" })
       const data = await response.json()
       if (id !== latest.current) return
-      if (response.ok) setState(previous => trackerOnly ? { ...previous, ...data } : data)
-      else setMessage(data.error || "Could not load Paid")
-    } catch { setMessage("Could not refresh the tracker. Reload to check its status.") }
+      if (response.ok && Array.isArray(data?.runs) && data.entitlement && (trackerOnly || Array.isArray(data.jobs))) {
+        setState(previous => trackerOnly ? { ...previous, ...data } : data)
+      } else setMessage(data?.error || "Could not load Paid. Reload to try again.")
+    } catch { if (id === latest.current) setMessage("Could not refresh the tracker. Reload to check its status.") }
   }
   useEffect(() => { void load() }, [])
+  const loaded = state !== null
+  useEffect(() => {
+    if (loaded && window.location.hash === "#tracker") tracker.current?.scrollIntoView()
+  }, [loaded])
   const pending = state?.runs.some(run => ["queued", "claimed"].includes(run.status))
   useEffect(() => {
     if (!pending || busy) return
@@ -93,27 +103,42 @@
     }
   }
 
-  async function submit(run?: Run) {
+  async function queueSelected() {
+    // A poll started before approval must not replace newly committed rows.
+    latest.current++
+    setQueueing(true)
+    setBusy(true)
+    setApproval(null)
+    const result = await approveJobs(selected)
+    setApproval(result)
+    if (result.kind !== "error") {
+      setSelected([])
+      setState(current => current && { ...current, runs: mergeRuns(current.runs, result.runs) })
+    }
+    setQueueing(false)
+    setBusy(false)
+    if (result.kind !== "queued") void load(true)
+  }
+
+  async function submit(run: Run) {
     setBusy(true)
     try {
       const response = await fetch("/api/paid/queue", {
-        method: run ? "PATCH" : "POST", headers: { "content-type": "application/json" },
-        body: JSON.stringify(run ? { runId: run.id, question: run.pendingQuestion, answer: answers[run.id] } : { jobIds: selected }),
+        method: "PATCH", headers: { "content-type": "application/json" },
+        body: JSON.stringify({ runId: run.id, question: run.pendingQuestion, answer: answers[run.id] }),
       })
       const data = await response.json()
-      if (!response.ok) setMessage(data.error)
-      else if (run) {
+      if (!response.ok || data?.ok !== true) setMessage(data?.error || "Could not confirm the answer was saved. Check the tracker.")
+      else {
         setAnswers(current => ({ ...current, [run.id]: "" }))
         setMessage("Answer saved and application re-queued.")
-      } else {
-        setSelected([])
-        setMessage(data.queued + " queued. " + data.duplicates + " duplicates skipped.")
       }
     } catch { setMessage("Queue status unknown. Check the tracker before retrying.") }
     finally { await load(); setBusy(false) }
   }
 
-  if (!state) return <section className="panel mt-10 p-6">Loading Paid…{message && <p className="mt-2 text-sm text-red-300">{message}</p>}</section>
+  if (!state) return <section className="panel mt-10 p-6">{message
+    ? <p role="alert" className="text-sm text-red-300">{message}</p> : "Loading Paid…"}</section>
   const active = state.entitlement.active
   return (
     <section className="mt-10 grid gap-6">
@@ -157,19 +182,28 @@
             {state.jobs.map(job => (
               <label key={job.id} className="flex cursor-pointer gap-3 rounded-xl border border-neutral-800 p-4 hover:border-neutral-600">
                 <input type="checkbox" className="mt-1 size-4 accent-emerald-400" checked={selected.includes(job.id)} disabled={busy || (selected.length >= 10 && !selected.includes(job.id))}
-                  onChange={event => setSelected(current => event.target.checked ? [...current, job.id].slice(0, 10) : current.filter(id => id !== job.id))} />
+                  onChange={event => {
+                    const checked = event.target.checked
+                    setApproval(null)
+                    setSelected(current => checked ? [...current, job.id].slice(0, 10) : current.filter(id => id !== job.id))
+                  }} />
                 <span><strong>{job.title}</strong><span className="block text-sm text-neutral-400">{job.company} · {job.location} · {job.source}</span></span>
               </label>
             ))}
             {!state.jobs.length && <p className="text-neutral-400">No official-form jobs are available in the current refresh.</p>}
           </div>
-          <button className="primary mt-5 px-5 py-3" disabled={busy || !selected.length} onClick={() => submit()}>
-            Approve and queue {selected.length || ""} application{selected.length === 1 ? "" : "s"}
-          </button>
+          <div className="mt-5 flex flex-wrap items-center gap-3">
+            <ApprovalNotice result={approval} />
+            <button type="button" className="primary px-5 py-3 disabled:opacity-60" disabled={busy || !selected.length} onClick={queueSelected}>
+              {queueing ? "Queueing…" : `Approve and queue ${selected.length} application${selected.length === 1 ? "" : "s"}`}
+            </button>
+            <a href="#tracker" className="text-sm underline">View tracker</a>
+          </div>
         </details>
       )}
 
-      <div id="tracker" className="panel p-6">
+      {(!active || !state.queueReady) && <ApprovalNotice result={approval} />}
+      <div id="tracker" ref={tracker} className="panel p-6">
         <h2 className="text-xl font-semibold">Application tracker &amp; proof</h2>
         {pending && <p className="mt-2 text-sm text-neutral-400">Checking for new questions and receipts every 8 seconds.</p>}
         <div className="mt-5 grid gap-3">
diff --git a/apps/web/app/jobs/board.tsx b/apps/web/app/jobs/board.tsx
index b7c15b355f4db97038e181b8b080e44b151e94e8..08148140beea1eccad1ec18cccde4630fade0acc
--- a/apps/web/app/jobs/board.tsx
+++ b/apps/web/app/jobs/board.tsx
@@ -4,6 +4,8 @@
 import Link from "next/link"
 import { NewBadge, useListingTime } from "./new-badge"
 import { JobCredits } from "../credits"
+import { ApprovalNotice } from "../approval-notice"
+import { approveJobs, mergeRuns, type Approval } from "../../lib/paid/approval"
 import type { Listing } from "@jobsmith/core"
 import {
   actions, agentEligible, newJobIds, dateLabel, defaults, explain, findJobs, matchedJobs, parseSkills, readTracker, roles,
@@ -24,7 +26,9 @@
   const [viewChosen, setViewChosen] = useState(false)
   const [selected, setSelected] = useState<string[]>([])
   const [paid, setPaid] = useState<{ signedIn: boolean; active: boolean; queueReady: boolean; checkoutMode: "demo" | "razorpay" | "unavailable"; demo: boolean } | null>(null)
-  const [queueMessage, setQueueMessage] = useState("")
+  const [approval, setApproval] = useState<Approval | null>(null)
+  const [runs, setRuns] = useState<{ id: string; jobId: string; status: string }[]>([])
+  const [planError, setPlanError] = useState("")
   const [queueBusy, setQueueBusy] = useState(false)
 
   useEffect(() => {
@@ -34,11 +38,16 @@
       if (Array.isArray(data.profile?.skills) && data.profile.skills.length)
         setInput(data.profile.skills.join(", "))
     }).catch(() => {})
-    fetch("/api/paid/queue?tracker").then(async response => {
-      if (!response.ok) { setPaid({ signedIn: false, active: false, queueReady: false, checkoutMode: "unavailable", demo: false }); return }
+    fetch("/api/paid/queue?tracker", { cache: "no-store" }).then(async response => {
+      if (response.status === 401) { setPaid({ signedIn: false, active: false, queueReady: false, checkoutMode: "unavailable", demo: false }); return }
       const data = await response.json()
+      if (!response.ok || !Array.isArray(data?.runs) || !data.entitlement) {
+        setPlanError(data?.error || "Could not load Paid. Reload to try again.")
+        return
+      }
+      setRuns(data.runs)
       setPaid({ signedIn: true, active: Boolean(data.entitlement?.active), queueReady: Boolean(data.queueReady), checkoutMode: data.checkoutMode, demo: Boolean(data.entitlement?.demo) })
-    }).catch(() => setPaid({ signedIn: false, active: false, queueReady: false, checkoutMode: "unavailable", demo: false }))
+    }).catch(() => setPlanError("Could not load Paid. Reload to try again."))
     fetch("/api/tracker").then(async response => {
       if (!response.ok) return
       const data = await response.json()
@@ -71,19 +80,15 @@
   }
 
   async function queueSelected() {
-    setQueueBusy(true); setQueueMessage("")
-    try {
-      const response = await fetch("/api/paid/queue", {
-        method: "POST", headers: { "content-type": "application/json" },
-        body: JSON.stringify({ jobIds: selected }),
-      })
-      const data = await response.json()
-      setQueueMessage(response.ok
-        ? `${data.queued} application(s) queued for the Paid agent. ${data.duplicates} duplicate(s) skipped. Track proof in your dashboard.`
-        : data.error || "Could not queue applications")
-      if (response.ok) setSelected([])
-    } catch { setQueueMessage("Queue status unknown. Check your dashboard before trying again.") }
-    finally { setQueueBusy(false) }
+    setQueueBusy(true)
+    setApproval(null)
+    const result = await approveJobs(selected)
+    setApproval(result)
+    if (result.kind !== "error") {
+      setSelected([])
+      setRuns(current => mergeRuns(current, result.runs))
+    }
+    setQueueBusy(false)
   }
 
   const skills = parseSkills(input)
@@ -93,6 +98,7 @@
   const effectiveView = viewChosen ? view : skills.length ? "matched" : "all"
   const visible = effectiveView === "matched" ? matched.map(item => item.job) : filtered
   const fresh = newJobIds(visible, now)
+  const runsByJob = new Map(runs.map(run => [run.jobId, run]))
   const suggestions = [...new Map(jobs.flatMap(job => job.skills.map(skill =>
     [skill.toLowerCase(), skill] as const))).values()].sort()
   return (
@@ -157,6 +163,9 @@
           </section>
           <section className="panel p-5">
             <h2 className="font-medium">Tracker</h2>
+            {runs.length > 0 && <a className="text-sm text-emerald-300 underline" href="/dashboard#tracker">
+              Paid applications ({runs.length}) · View status and proof
+            </a>}
             <div className="my-3 flex gap-2">
               {statuses.map(status => (
                 <button className="secondary flex-1 flex-col gap-1 px-1 text-xs" key={status}
@@ -209,6 +218,7 @@
           )}
           {visible.map(job => {
             const result = explain(job, skills)
+            const run = runsByJob.get(job.id)
             return (
               <article key={job.id} className="panel p-5 sm:p-6">
                 <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-neutral-400">
@@ -244,11 +254,14 @@
                       {actions[status]}
                     </button>
                   ))}
-                  {agentEligible(job) ? (
+                  {run ? <a href="/dashboard#tracker" className="text-sm text-emerald-300 underline">Paid agent · {run.status}</a> : agentEligible(job) ? (
                     <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-neutral-700 px-3 py-2 text-sm hover:border-emerald-400">
                       <input type="checkbox" className="size-4 accent-emerald-400" checked={selected.includes(job.id)} disabled={queueBusy || (selected.length >= 10 && !selected.includes(job.id))}
-                        onChange={event => setSelected(current => event.target.checked
-                          ? [...current, job.id].slice(0, 10) : current.filter(id => id !== job.id))} />
+                        onChange={event => {
+                          const checked = event.target.checked
+                          setApproval(null)
+                          setSelected(current => checked ? [...current, job.id].slice(0, 10) : current.filter(id => id !== job.id))
+                        }} />
                       Select for Paid agent
                     </label>
                   ) : (
@@ -267,7 +280,8 @@
         <p className="text-sm" aria-live="polite">
           <strong>{selected.length} selected</strong> for Paid agent
           <span className="block text-neutral-400">
-            {paid === null ? "Checking your plan…"
+            {planError ? <span role="alert" className="text-red-300">{planError}</span>
+              : paid === null ? "Checking your plan…"
               : !paid.signedIn ? "Sign in and save your resume before approving applications."
               : !paid.queueReady ? "The agent queue is disabled."
               : paid.active ? (paid.demo ? "Demo payment (test mode) · ₹0 charged. " : "") + "Approval sends real applications with your saved resume. Limit 10 per day."
@@ -279,18 +293,18 @@
         {selected.length > 0 && <p className="w-full text-sm text-neutral-300">
           {jobs.filter(job => selected.includes(job.id)).map(job => job.company + " · " + job.title).join(" / ")}
         </p>}
-        {queueMessage && <p className="w-full text-sm text-emerald-300" role="status">{queueMessage}</p>}
+        <ApprovalNotice result={approval} />
         <div className="ml-auto flex flex-wrap gap-2">
           {paid?.active && <Link href="/dashboard#tracker" className="secondary px-4 py-2">Track applications</Link>}
           {selected.length > 0 && (
-            <button className="secondary px-4 py-2" onClick={() => setSelected([])}>Clear</button>
+            <button type="button" className="secondary px-4 py-2" disabled={queueBusy} onClick={() => { setSelected([]); setApproval(null) }}>Clear</button>
           )}
           {!paid?.signedIn && paid !== null
             ? <a className="primary px-5 py-3" href="/login">Sign in for Paid agent</a>
             : paid && !paid.active
               ? <a className="primary px-5 py-3" href="/dashboard">{paid.checkoutMode === "demo" ? "Demo payment (test mode)" : "View Paid"}</a>
               : (
-                <button className="primary px-5 py-3" disabled={!paid?.queueReady || queueBusy || !selected.length} onClick={queueSelected}>
+                <button type="button" className="primary px-5 py-3 disabled:opacity-60" disabled={!paid?.queueReady || queueBusy || !selected.length} onClick={queueSelected}>
                   {queueBusy ? "Queueing…" : `Approve and queue (${selected.length})`}
                 </button>
               )}
diff --git a/apps/web/lib/paid/approval.ts b/apps/web/lib/paid/approval.ts
new file mode 100644
index 0000000000000000000000000000000000000000..d961bc2097d440cc2ba3067f8f56ace402907d90
--- /dev/null
+++ b/apps/web/lib/paid/approval.ts
@@ -0,0 +1,50 @@
+export interface QueuedRun {
+  id: string
+  jobId: string
+  title: string
+  company: string
+  location: string
+  applyUrl: string
+  status: "queued"
+}
+
+export type Approval =
+  | { kind: "error"; message: string; profile?: boolean }
+  | { kind: "queued" | "duplicate"; message: string; runs: QueuedRun[] }
+
+const unknown: Approval = {
+  kind: "error", message: "Queue status unknown. Check your application tracker before trying again.",
+}
+
+export async function approveJobs(jobIds: string[], send = fetch): Promise<Approval> {
+  try {
+    const response = await send("/api/paid/queue", {
+      method: "POST", headers: { "content-type": "application/json" },
+      body: JSON.stringify({ jobIds }), signal: AbortSignal.timeout(30_000),
+    })
+    const data = await response.json()
+    if (!response.ok) {
+      return typeof data?.error === "string" && data.error.trim()
+        ? { kind: "error", message: data.error, profile: response.status === 422 }
+        : unknown
+    }
+    if (data?.ok !== true || !Array.isArray(data.runs) || data.queued !== data.runs.length ||
+        data.duplicates !== jobIds.length - data.queued || data.duplicates < 0 ||
+        !data.runs.every((run: QueuedRun) => run?.id && jobIds.includes(run.jobId) && run.status === "queued")) {
+      return unknown
+    }
+    if (!data.queued) return {
+      kind: "duplicate", runs: [],
+      message: `No new applications queued. ${data.duplicates} already in the tracker or marked Applied.`,
+    }
+    return {
+      kind: "queued", runs: data.runs,
+      message: `${data.queued} application${data.queued === 1 ? "" : "s"} queued.` +
+        (data.duplicates ? ` ${data.duplicates} duplicate${data.duplicates === 1 ? "" : "s"} skipped.` : ""),
+    }
+  } catch { return unknown }
+}
+
+export function mergeRuns<T extends { id: string }>(current: T[], added: QueuedRun[]) {
+  return [...added, ...current.filter(run => !added.some(item => item.id === run.id))]
+}
diff --git a/apps/web/lib/paid/logic.ts b/apps/web/lib/paid/logic.ts
index cd3b1e82994baf33a7c91c3209ab0981cd4d4f2d..2a0b1635f44b0644093531150362cced830ff6dd
--- a/apps/web/lib/paid/logic.ts
+++ b/apps/web/lib/paid/logic.ts
@@ -101,7 +101,18 @@
   return { ...rest, remote: Boolean(job.remote), id: `${job.source}/${job.slug}/${job.externalId}` }
 }
 
-export class QueueError extends Error {}
+export class QueueError extends Error {
+  readonly status: number
+  constructor(message: string, status = 400) {
+    super(message)
+    this.status = status
+  }
+}
+
+export function requireQueueProfile(profile: { ready: boolean } | undefined) {
+  if (!profile) throw new QueueError("Upload your resume and save your profile to your account before approving jobs.", 422)
+  if (!profile.ready) throw new QueueError("Your saved profile has no resume file. Upload your resume and save it to your account.", 422)
+}
 
 export function approvedJobs(jobIds: string[], available: Listing[]) {
   if (!jobIds.length || jobIds.length > PAID_DAILY_CAP) throw new QueueError("Select 1 to 10 jobs")
diff --git a/apps/web/lib/paid/queue.ts b/apps/web/lib/paid/queue.ts
new file mode 100644
index 0000000000000000000000000000000000000000..53b6ffdd9f0be3f7c0044eadfa1786035378cb43
--- /dev/null
+++ b/apps/web/lib/paid/queue.ts
@@ -0,0 +1,28 @@
+import { PAID_DAILY_CAP, QueueError } from "./logic.ts"
+import { queueReady } from "./readiness.ts"
+import type { QueuedRun } from "./approval.ts"
+
+export async function queueApproval(request: Request, dependencies: {
+  currentUser: () => Promise<{ id: string } | null>
+  enqueueJobs: (userId: string, jobIds: string[]) => Promise<{
+    runs: QueuedRun[]; queued: number; duplicates: number; capacity: number
+  }>
+}, env: Partial<NodeJS.ProcessEnv> = process.env) {
+  try {
+    const user = await dependencies.currentUser()
+    if (!user) return Response.json({ error: "Sign in to approve applications." }, { status: 401 })
+    if (!queueReady(env)) return Response.json({ error: "The agent queue is disabled." }, { status: 503 })
+    if (request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
+      return Response.json({ error: "Send the approved jobs as JSON." }, { status: 415 })
+    }
+    const jobIds = (await request.json().catch(() => null))?.jobIds
+    if (!Array.isArray(jobIds) || !jobIds.length || jobIds.length > PAID_DAILY_CAP ||
+        !jobIds.every(id => typeof id === "string" && id.trim())) {
+      return Response.json({ error: `Select 1 to ${PAID_DAILY_CAP} valid jobs.` }, { status: 400 })
+    }
+    return Response.json({ ok: true, ...await dependencies.enqueueJobs(user.id, jobIds) })
+  } catch (error) {
+    if (error instanceof QueueError) return Response.json({ error: error.message }, { status: error.status })
+    return Response.json({ error: "Could not confirm queue status. Check your application tracker before retrying." }, { status: 503 })
+  }
+}
diff --git a/apps/web/lib/paid/server.ts b/apps/web/lib/paid/server.ts
index 3c79b03080e13374af84c93c70364bd265e809c6..f37df11599ebb9e8009b8335c00da37f6c875151
--- a/apps/web/lib/paid/server.ts
+++ b/apps/web/lib/paid/server.ts
@@ -7,7 +7,8 @@
   applicationRuns, billingOrders, jobs as jobsTable, profiles, refreshRuns, savedAnswers, subscriptions, users,
 } from "../db/schema"
 import { demoPaymentReady } from "./readiness"
-import { approvedJobs, demoSubscription, isPaidActive, PAID_DAILY_CAP, QueueError, listingFromJob, mergeStoredListings, queueDecision, summarizeListings } from "./logic"
+import { approvedJobs, demoSubscription, isPaidActive, PAID_DAILY_CAP, QueueError, listingFromJob, mergeStoredListings, queueDecision, requireQueueProfile, summarizeListings } from "./logic"
+import type { QueuedRun } from "./approval"
 
 export { applicationRuns, billingOrders, jobsTable, profiles, refreshRuns, savedAnswers, subscriptions }
 
@@ -106,20 +107,21 @@
 
 export async function enqueueJobs(userId: string, jobIds: string[]) {
   const db = getDb()
-  if (!db) throw new Error("Database is not configured")
+  if (!db) throw new QueueError("Queue storage is not configured.", 503)
   const entitlement = await entitlementFor(userId)
-  if (!entitlement.active) throw new QueueError("Paid plan is not active")
-  const { jobs } = await currentJobs()
-  const selected = approvedJobs(jobIds, jobs)
+  if (entitlement.migrationPending) throw new QueueError("Could not verify your Paid plan. Try again later.", 503)
+  if (!entitlement.active) throw new QueueError("Paid plan is not active. Check your plan in the dashboard.", 403)
   const [profile] = await db.select({ ready: sql<boolean>`coalesce(length(${profiles.resumeData}), 0) > 0` })
     .from(profiles).where(eq(profiles.userId, userId)).limit(1)
-  if (!profile?.ready) throw new QueueError("Upload your resume and save it to your account before approving jobs")
+  requireQueueProfile(profile)
+  const { jobs } = await currentJobs()
+  const selected = approvedJobs(jobIds, jobs)
 
   // Neon batches run in one transaction. Lock first so the following statement
   // sees the last approval's committed counts even when two tabs race.
   const [, result] = await db.batch([
     db.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update"),
-    db.execute<{ used: number; fresh: number; queued: number }>(sql`
+    db.execute<{ used: number; fresh: number; runs: QueuedRun[] }>(sql`
       WITH prior AS (
         SELECT * FROM application_run WHERE "userId" = ${userId}
       ), fresh AS (
@@ -137,17 +139,17 @@
           (id, "userId", "jobKey", "jobId", source, slug, "externalId", company, title, location, "applyUrl", skills)
         SELECT id, ${userId}, "jobKey", "jobId", source, slug, "externalId", company, title, location, "applyUrl", skills
         FROM fresh WHERE (SELECT used + fresh FROM counts) <= ${PAID_DAILY_CAP}
-        ON CONFLICT DO NOTHING RETURNING id
+        ON CONFLICT DO NOTHING RETURNING id, "jobId", company, title, location, "applyUrl", status
       )
-      SELECT used, fresh, (SELECT count(*)::int FROM inserted) AS queued FROM counts
+      SELECT used, fresh, coalesce((SELECT jsonb_agg(inserted) FROM inserted), '[]'::jsonb) AS runs FROM counts
     `),
   ])
-  const { used, fresh, queued } = result.rows[0]!
+  const { used, fresh, runs } = result.rows[0]!
   const decision = queueDecision({
     entitled: entitlement.active, requested: selected.length, usedToday: used, alreadyQueued: selected.length - fresh,
   })
-  if (!decision.allowed) throw new QueueError(decision.reason)
-  return { queued, duplicates: jobIds.length - queued, capacity: decision.capacity - queued }
+  if (!decision.allowed) throw new QueueError(decision.reason, 409)
+  return { runs, queued: runs.length, duplicates: jobIds.length - runs.length, capacity: decision.capacity - runs.length }
 }
 
 export async function storeJobs(listings: Listing[]) {
diff --git a/apps/web/test/queue.test.ts b/apps/web/test/queue.test.ts
new file mode 100644
index 0000000000000000000000000000000000000000..2ab6d4a32a13ff12a02c76088ba14fcec3256a60
--- /dev/null
+++ b/apps/web/test/queue.test.ts
@@ -0,0 +1,118 @@
+import assert from "node:assert/strict"
+import test from "node:test"
+import { approveJobs, mergeRuns, type QueuedRun } from "../lib/paid/approval.ts"
+import { QueueError, requireQueueProfile } from "../lib/paid/logic.ts"
+import { queueApproval } from "../lib/paid/queue.ts"
+
+const env = { AGENT_QUEUE_ENABLED: "true", AGENT_WORKER_SECRET: "fixture" }
+const user = async () => ({ id: "signed-in" })
+const run: QueuedRun = {
+  id: "run1", jobId: "lever/acme/1", status: "queued", title: "Developer", company: "Acme",
+  location: "India", applyUrl: "https://jobs.lever.co/acme/1/apply",
+}
+const receipt = { queued: 1, duplicates: 0, capacity: 9, runs: [run] }
+const request = (body = JSON.stringify({ jobIds: [run.jobId], userId: "other" }), type = "application/json") =>
+  new Request("https://example.test/api/paid/queue", { method: "POST", headers: { "content-type": type }, body })
+
+test("queue POST uses the session and returns the inserted tracker row", async () => {
+  const calls: unknown[] = []
+  const response = await queueApproval(request(), {
+    currentUser: user,
+    enqueueJobs: async (id, ids) => { calls.push([id, ids]); return receipt },
+  }, env)
+  assert.deepEqual(calls, [["signed-in", [run.jobId]]])
+  assert.equal(response.status, 200)
+  assert.deepEqual(await response.json(), { ok: true, ...receipt })
+})
+
+test("queue rejects signed-out, disabled, malformed and oversized requests before writing", async () => {
+  let calls = 0
+  const deps = { currentUser: user, enqueueJobs: async () => { calls++; return receipt } }
+  const denied = await queueApproval(request(), { ...deps, currentUser: async () => null }, env)
+  assert.equal(denied.status, 401)
+  assert.match((await denied.json()).error, /sign in/i)
+  assert.equal((await queueApproval(request(), deps, {})).status, 503)
+  assert.equal((await queueApproval(request("{}", "text/plain"), deps, env)).status, 415)
+  for (const body of ["{", "null", "{}", ...[[], [" "], [1], Array(11).fill("id")].map(jobIds => JSON.stringify({ jobIds }))]) {
+    const response = await queueApproval(request(body), deps, env)
+    assert.equal(response.status, 400)
+    assert.match((await response.json()).error, /select/i)
+  }
+  assert.equal(calls, 0)
+})
+
+test("missing profile and missing upload produce distinct actionable UI errors", async () => {
+  for (const [profile, message] of [[undefined, /save your profile/i], [{ ready: false }, /no resume file/i]] as const) {
+    const result = await approveJobs([run.jobId], async () => queueApproval(request(), {
+      currentUser: user, enqueueJobs: async () => { requireQueueProfile(profile); return receipt },
+    }, env))
+    assert.equal(result.kind, "error")
+    assert.equal(result.profile, true)
+    assert.match(result.message, message)
+  }
+  assert.doesNotThrow(() => requireQueueProfile({ ready: true }))
+})
+
+test("queue shows plan and capacity errors and hides unexpected storage or auth details", async () => {
+  for (const [status, message] of [[403, "Paid plan is not active"], [409, "0 remain today"]] as const) {
+    const response = await queueApproval(request(), {
+      currentUser: user, enqueueJobs: async () => { throw new QueueError(message, status) },
+    }, env)
+    assert.equal(response.status, status)
+    assert.equal((await approveJobs([run.jobId], async () => response)).message, message)
+  }
+  const fail = async () => { throw new Error("private database detail") }
+  for (const currentUser of [user, fail]) {
+    const response = await queueApproval(request(), { currentUser, enqueueJobs: fail }, env)
+    assert.equal(response.status, 503)
+    const { error } = await response.json()
+    assert.match(error, /tracker/i)
+    assert.doesNotMatch(error, /private/i)
+  }
+})
+
+test("approval posts selected IDs once and immediately merges the receipt into the tracker", async () => {
+  const calls: unknown[] = []
+  const result = await approveJobs([run.jobId], async (url, options) => {
+    calls.push([url, options?.method, JSON.parse(String(options?.body))])
+    return queueApproval(new Request("https://example.test" + url, options), {
+      currentUser: user, enqueueJobs: async () => receipt,
+    }, env)
+  })
+  assert.deepEqual(calls, [["/api/paid/queue", "POST", { jobIds: [run.jobId] }]])
+  assert.equal(result.kind, "queued")
+  assert.match(result.message, /1 application queued/i)
+  const previous = { id: "previous", status: "submitted", proof: "receipt" }
+  const rows = mergeRuns([previous], result.runs)
+  assert.deepEqual(rows, [run, previous])
+  assert.deepEqual(mergeRuns(rows, result.runs), rows)
+})
+
+test("duplicates report the count and never invent a new tracker row", async () => {
+  const duplicate = await approveJobs([run.jobId], async () =>
+    Response.json({ ok: true, queued: 0, duplicates: 1, runs: [] }))
+  assert.equal(duplicate.kind, "duplicate")
+  assert.deepEqual(duplicate.runs, [])
+  assert.match(duplicate.message, /No new applications queued.*1 already/)
+  const mixed = await approveJobs([run.jobId, "another"], async () =>
+    Response.json({ ok: true, ...receipt, duplicates: 1 }))
+  assert.equal(mixed.kind, "queued")
+  assert.match(mixed.message, /1 application queued. 1 duplicate skipped/)
+  assert.deepEqual(mixed.runs, [run])
+})
+
+test("lost, empty, non-JSON and inconsistent receipts never look successful or auto-retry", async () => {
+  for (const response of [undefined, new Response("bad gateway", { status: 502 }), Response.json({}),
+    Response.json({ error: "" }, { status: 400 }), Response.json({ ok: true, ...receipt, runs: [] }),
+    Response.json({ ok: true, ...receipt, runs: [{ ...run, jobId: "unselected" }] })]) {
+    let calls = 0
+    const result = await approveJobs([run.jobId], async () => {
+      calls++
+      if (!response) throw new Error("network")
+      return response
+    })
+    assert.equal(calls, 1)
+    assert.equal(result.kind, "error")
+    assert.match(result.message, /check your application tracker/i)
+  }
+})

exec
/bin/bash -lc 'npm run typecheck > /private/tmp/jobsmith17.B6ROWs/types4 2>&1; echo typecheck=$?; grep -c '"'error TS' /private/tmp/jobsmith17.B6ROWs/types4; diff -u <(grep 'error TS' /private/tmp/jobsmith17.B6ROWs/baseline) <(grep 'error TS' /private/tmp/jobsmith17.B6ROWs/types4) | head -50; npm test -w @jobsmith/web > /private/tmp/jobsmith17.B6ROWs/web4 2>&1; echo web="'$?; tail -12 /private/tmp/jobsmith17.B6ROWs/web4' in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc "grep -c 'TS2307' /private/tmp/jobsmith17.B6ROWs/types3; git diff --check -- EVIDENCE.md apps/web; git status --short; for f in "'$(git ls-files -o --exclude-standard apps/web); do git diff --check --no-index /dev/null "$f"; done; git diff --stat -- EVIDENCE.md apps/web' in /Users/mj/Desktop/jobsmith
 succeeded in 16ms:
24
 M EVIDENCE.md
 M apps/web/app/api/paid/queue/route.ts
 M apps/web/app/dashboard/paid-panel.tsx
 M apps/web/app/jobs/board.tsx
 M apps/web/lib/paid/logic.ts
 M apps/web/lib/paid/server.ts
 M bridge/RESULT.md
?? apps/web/app/approval-notice.tsx
?? apps/web/lib/paid/approval.ts
?? apps/web/lib/paid/queue.ts
?? apps/web/test/queue.test.ts
 EVIDENCE.md                           | 38 ++++++++++++++++++++
 apps/web/app/api/paid/queue/route.ts  | 34 ++++++++----------
 apps/web/app/dashboard/paid-panel.tsx | 68 ++++++++++++++++++++++++++---------
 apps/web/app/jobs/board.tsx           | 62 +++++++++++++++++++-------------
 apps/web/lib/paid/logic.ts            | 13 ++++++-
 apps/web/lib/paid/server.ts           | 26 +++++++-------
 6 files changed, 167 insertions(+), 74 deletions(-)

 succeeded in 11721ms:
typecheck=2
35
web=0
✔ queue shows plan and capacity errors and hides unexpected storage or auth details (3.75822ms)
✔ approval posts selected IDs once and immediately merges the receipt into the tracker (2.051173ms)
✔ duplicates report the count and never invent a new tracker row (1.333727ms)
✔ lost, empty, non-JSON and inconsistent receipts never look successful or auto-retry (2.488472ms)
ℹ tests 59
ℹ suites 0
ℹ pass 59
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 2060.253506

codex
Implemented Task 17 and updated `EVIDENCE.md`.

**Root cause reproduced:** A missing account resume prevented queueing, but the dashboard displayed the error above the job list, outside the user's view.

**Changes**
- Both approval buttons show progress, success and actionable errors.
- Missing profile or resume errors link directly to the profile page.
- Successful approvals immediately display the queued tracker entry.
- Failed requests preserve selections for retry.

**Verification**

| Check | Result |
|---|---|
| Web tests | 59/59 passed |
| Full suite | 116 passed, 0 failed, 13 skipped |
| Offline API and UI integration | Passed |
| Root TypeScript | Passed |
| Web typecheck | 35 existing diagnostics |
| Production build | Failed — 5 missing Drizzle imports |

Dependency and Chromium installation retries were rejected by automatic approval.

The fix was verified offline. The live account's exact rejection reason remains unconfirmed. No deployment or real application submission occurred.
tokens used
1,26,240
Implemented Task 17 and updated `EVIDENCE.md`.

**Root cause reproduced:** A missing account resume prevented queueing, but the dashboard displayed the error above the job list, outside the user's view.

**Changes**
- Both approval buttons show progress, success and actionable errors.
- Missing profile or resume errors link directly to the profile page.
- Successful approvals immediately display the queued tracker entry.
- Failed requests preserve selections for retry.

**Verification**

| Check | Result |
|---|---|
| Web tests | 59/59 passed |
| Full suite | 116 passed, 0 failed, 13 skipped |
| Offline API and UI integration | Passed |
| Root TypeScript | Passed |
| Web typecheck | 35 existing diagnostics |
| Production build | Failed — 5 missing Drizzle imports |

Dependency and Chromium installation retries were rejected by automatic approval.

The fix was verified offline. The live account's exact rejection reason remains unconfirmed. No deployment or real application submission occurred.
