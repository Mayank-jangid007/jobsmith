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
session id: 01a29e0a-6feb-7d51-964d-0a249c4ecbb5
--------
user
# Task 10 — Headcount source and database-ready worker
Reasoning-Effort: high

Read AGENTS.md, docs/PLAN.md and EVIDENCE.md first. Follow AGENTS.md.
Stage: Build. One large task, one big change.

Context: Headcount Labs free account is ready (100,000 records/month,
no card, paid usage OFF). The API key exists but is NOT in the repo
and must never be committed. Neon Postgres signup is pending the
user's password, so build the interface now, wire the real connection
later.

1. Headcount connector in packages/sources: reads HEADCOUNT_API_KEY
   from environment only. Fetches India junior/fresher developer jobs,
   new-only where the API allows, counts records used, hard-stops
   before exceeding a configurable monthly cap (default well under
   100,000), never enables paid usage. Apply links classified:
   direct ATS vs company site vs login wall. Extract ATS slugs from
   apply links to grow the board list. Fixture tests; live test only
   if the key is present in env, otherwise state that plainly.
2. Worker merge: ATS snapshot + Headcount jobs merged, deduped by
   company+title+city, every step counted, snapshot JSON written for
   the web app as before.
3. Database-ready layer: packages/core storage interface with an
   in-memory/file implementation now and a Neon/Postgres
   implementation behind DATABASE_URL env (no connection string in
   repo). Tables: jobs, users, profiles, applications, tracker.
   Migration SQL file included, not run against any real database.
4. Tests for connector parsing, cap stop, dedupe merge and storage
   interface. Typecheck, full tests, web build, exact numbers.
   Update EVIDENCE.md. Do not push; bridge pushes.
2026-12-22T13:56:58.827676Z ERROR codex_models_manager::manager: failed to refresh available models: request timed out
codex
I’ll read the project instructions, plan, and evidence log first, then check the existing worker and Headcount’s API contract before making changes.
exec
/bin/bash -lc 'cat AGENTS.md docs/PLAN.md EVIDENCE.md' in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
# AGENTS.md — Jobsmith

Rules for the coding agent working in this repo. Read this before every task.

## Project

Jobsmith: resume-matched jobs for India fresher/junior developers.
Free plan shows matched jobs. Paid plan auto-applies on official company
boards. Advance (later) tailors the resume per job.

## Layout

- `apps/web` — Next.js + TypeScript + Tailwind website and dashboard
- `apps/worker` — job fetching, filtering, dedupe, matching (TypeScript)
- `apps/agent` — Playwright apply engine, one browser context per user
- `packages/core` — profile, plan gate, tracker, guardrails
- `packages/sources` — one connector per job source
  (greenhouse / lever / ashby / workable / smartrecruiters / recruitee /
  headcount / remote feeds)
- `packages/resume` — ResumeProvider (Basic: uploaded resume;
  Advance: tailored PDF). The apply engine must not know which.
- `packages/answers` — AnswerProvider (profile + saved answers;
  Advance adds retrieval for cover letters)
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
11. Keep Basic and Advance separate behind ResumeProvider /
    AnswerProvider / SourceConnector / PlanGate. Adding Advance must not
    rewrite Basic.
12. Commit messages say what changed and why. No "update" / "fix" alone.
13. Log every stage in EVIDENCE.md: date, prompt, model, reasoning level,
    result, and what was wrong and how it was fixed. Truthful entries only.
# Jobsmith implementation plan

## Scope and validation

The README and AGENTS.md agree on the audience, free matching, paid
auto-apply, official forms and user control. No direct conflicts found.
AGENTS.md governs the following details where the README leaves room for
interpretation.

- Gemini or OpenRouter may help explain a question to the user. An unknown
  answer always pauses that application until the user supplies an answer.
  Form inspection uses DOM and page text only. No screenshot or vision AI.
- The six official ATS sources are Greenhouse, Lever, Ashby, Workable,
  SmartRecruiters and Recruitee. Stage 1 also identifies Headcount Labs
  and remote feeds. Enable each API or feed only after checking its terms
  and approval. Remote feeds supplement Free. Apply only on official forms.
- Free shows matches for manual application. Paid Basic uses the uploaded
  resume. Future Advance can tailor a PDF and add cover-letter retrieval
  through providers. Every match shows matched and missing skills. Report
  input and output counts whenever a filter narrows a list.

## Lifecycle

| Stage | Work |
| --- | --- |
| Understand | Use the Stage 1 research to define India eligibility and junior experience criteria. Check descriptions because titles often omit seniority. |
| Plan | Reconcile the repository rules, define module boundaries and records, and document failure handling. |
| Build | Implement the worker, website and apply agent in that order, starting with the shared contracts each needs. |
| Test | Exercise connectors, filter counts, match explanations, plan gates and application states with fixtures. Load test the integrated flow before deployment. |
| Debug | Reproduce failures with redacted page text or synthetic fixtures, isolate the failing step and add a regression test. |
| Refactor | Remove duplicated logic behind the contracts and rerun the same tests for Basic and future Advance providers. |
| Deploy | Validate migrations, storage access and quotas in staging. Smoke test with submissions disabled and verify rollback before enabling paid runs. |
| Automate | Schedule refreshes and eligible applications with rate limits, bounded retries and alerts for stalled runs or exhausted quotas. |

## Build order

1. **Worker** — Fetch permitted listings, normalize and deduplicate them,
   read experience from descriptions, filter for India junior developer
   roles and return counts plus per-profile match reasons.
2. **Website** — Build resume upload, profile review, explained matches,
   manual apply links, paid controls, pending questions and the tracker.
3. **Agent** — Connect Playwright to the providers and tracker. Use one
   isolated browser context per user. Exercise stops and confirmation on
   controlled forms before enabling submissions.
4. **Load test** — Replay synthetic board and form traffic. Measure queue
   depth, latency, quota use and duplicate prevention under concurrency.
   Keep load off live boards and never submit real applications in tests.
5. **Deploy** — Roll out the worker and web first, then enable the agent
   within the tested concurrency and spending limits.

## Module contracts

The composition layer selects providers from the plan decision. The engine
receives the same interfaces for Basic and Advance.

| Contract | Inputs | Outputs | Must never do |
| --- | --- | --- | --- |
| ResumeProvider | User ID, job and authorized resume reference | Uploadable file with name and media type, or a blocking error | Invent qualifications, expose another user's file or require the engine to choose a plan-specific file |
| AnswerProvider | User profile, saved answers, job and form question with allowed options | A supported answer with its source, or a request for user input | Guess, treat generated text as a verified fact or reuse another user's answers |
| SourceConnector | Approved source, company slug if applicable and optional cursor | Normalized jobs with source IDs and official links, next cursor, or an explicit error with retry information when available | Scrape prohibited portals, bypass access controls, submit applications or silently discard listings |
| PlanGate | Current user entitlement and requested action | Allow or deny with a reason and allowed capabilities | Trust a client-supplied tier, allow Free auto-apply or grant access on an unknown entitlement |
| ApplyEngine | Authorized application ID, user context, official job URL, providers and tracker | Recorded state, confirmation evidence when present and any required user action | Branch on resume tier, guess answers, bypass challenges, collect portal passwords or claim success without confirmation |

## Data model

Proposed Postgres records use stable IDs and timestamps. Store resume files
privately in R2 and keep only object references in Postgres.

| Record | Fields and constraints |
| --- | --- |
| Company slugs | ID, source, slug, company name, board URL, enabled flag and last successful fetch. Unique per source and slug. |
| Jobs | Canonical job ID, official URL, company, title, location, description, skills, experience range, status and last seen time. Each job can have several source references. Each reference uniquely maps a source, board scope (company slug ID for board-local IDs, otherwise source-wide) and external job ID to one job. |
| Users | ID, unique authentication subject, plan and entitlement status. No portal credentials. |
| Profiles | User ID as primary key and foreign key to users, resume object reference, reviewed skills, experience, preferences and user-approved saved answers. |
| Applications | ID, user ID, canonical job ID, tracker state, pending question or stop reason, confirmation state, evidence reference and attempt timestamps. Unique per user and canonical job. |

## Risks and handling

- **Unknown screening question** — Save the pending question, mark the
  tracker entry as awaiting input and ask the user. Resume only with a
  verified answer and a fresh entitlement check.
- **CAPTCHA, OTP or login wall** — Pause that application and ask the
  user to complete the step directly. Never collect passwords or OTPs.
  Continue only after verifying the obstacle has cleared.
- **Duplicate applications** — When an API listing and a company board
  point to the same official posting, link both references to one job
  before matching. A shared title and company alone cannot establish that
  two openings are identical. Flag uncertain duplicates for review before
  auto-apply. Atomically claim the unique user and job tracker entry
  before filling. Only one worker may transition it to submitting.
  Record confirmation from page text or a receipt. If submission may have
  succeeded but confirmation is missing, mark it unconfirmed for review
  and block automatic resubmission. Keep paused and failed attempts visible.
- **Source terms** — Check access and form automation permissions separately.
  Disable unapproved sources or actions, honor rate limits and back off on
  throttling. Never scrape Naukri, LinkedIn or Internshala.
- **Free-tier limits** — Cache results, fetch incrementally where supported,
  cap concurrency and monitor database, storage and model usage. Defer work
  visibly when quotas run out. Document any paid service or heavy dependency
  in `docs/decisions.md` before adding it.

## Scaffold and verification

The private root manifest declares `apps/*` and `packages/*`. The seven
folders contain READMEs only. npm will discover individual workspaces as
their package manifests are added during implementation.

Omit `typecheck`, `test` and `lint` for this stage. There are no TypeScript
inputs, test suites or lint configuration yet. Add each script with its
real tool, configuration and inputs starting with the worker. Until then,
npm reports missing scripts. Verify the manifest, directory layout and
documentation directly. Add `dev` and `build` when runnable targets exist.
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
  for user input and how to keep Basic separate from future Advance.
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

- Prompt summary — Build Basic resume and answer providers plus a paid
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

exec
/bin/bash -lc "git status --short; ls -a; cat package.json tsconfig.json .gitignore; rg --files apps/worker packages/core packages/sources; rg -in 'headcount|DATABASE_URL' --glob '"'!bridge/**'"' --glob '"'!EVIDENCE.md'"'; node -p \"JSON.stringify([process.version,"'!!process.env.HEADCOUNT_API_KEY?.trim(),!!process.env.DATABASE_URL])"' in /Users/mj/Desktop/jobsmith
 succeeded in 406ms:
 M bridge/RESULT.md
.
..
.git
.github
.gitignore
AGENTS.md
EVIDENCE.md
README.md
apps
bridge
docs
node_modules
package-lock.json
package.json
packages
tsconfig.json
{
  "name": "jobsmith",
  "private": true,
  "engines": {
    "node": ">=24"
  },
  "scripts": {
    "typecheck": "tsc --noEmit && npm run typecheck -w @jobsmith/web",
    "test": "node --test \"packages/*/test/*.test.ts\" \"apps/*/test/*.test.ts\"",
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
packages/core/src/index.ts
apps/worker/src/jobs.ts
packages/core/src/tracker.ts
packages/core/package.json
packages/core/README.md
packages/sources/src/workable.ts
packages/sources/src/smartrecruiters.ts
packages/sources/src/index.ts
packages/sources/src/lever.ts
packages/sources/src/greenhouse.ts
packages/sources/src/ashby.ts
packages/sources/src/connector.ts
packages/sources/src/recruitee.ts
apps/worker/src/cli.ts
apps/worker/src/pipeline.ts
apps/worker/src/boards.ts
packages/sources/package.json
apps/worker/src/snapshot.ts
packages/sources/README.md
apps/worker/package.json
apps/worker/README.md
packages/sources/test/connectors.test.ts
packages/core/test/core.test.ts
packages/core/test/tracker.test.ts
apps/worker/test/worker.test.ts
apps/worker/test/snapshot.test.ts
apps/worker/test/fixtures.ts
docs/PLAN.md:14:  SmartRecruiters and Recruitee. Stage 1 also identifies Headcount Labs
README.md:75:A separate Headcount Labs sample contained **55 clean India junior developer
README.md:76:jobs** with direct company or ATS links and **0 login walls**. Headcount
packages/sources/README.md:5:Recruitee, Headcount Labs and approved remote feeds. Normalize listings
AGENTS.md:19:  headcount / remote feeds)
["v24.11.0",false,false]

web search: 
web search: Headcount Labs jobs API docs job search API India headcount labs new jobs free 100000
web search: 
web search: Headcount Labs jobs API docs job search API India headcount labs new jobs free 100000
exec
/bin/bash -lc 'cat packages/core/src/index.ts packages/core/src/tracker.ts packages/sources/src/{index,connector}.ts apps/worker/src/*.ts' in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
export type Source = "greenhouse" | "lever" | "ashby" | "workable" | "smartrecruiters" | "recruitee"

export interface CompanySlug {
  source: Source
  slug: string
  company: string
}

export interface Job extends CompanySlug {
  externalId: string
  title: string
  location: string
  countries?: readonly string[]
  remote?: boolean
  postedAt?: string
  description: string
  applyUrl: string
  skills: readonly string[]
}

export interface Listing extends Omit<Job, "description" | "countries"> {
  remote: boolean
  id: string
}

export interface JobsSnapshot {
  origin: "live" | "fixture"
  generatedAt: string
  counts: {
    boardsAttempted: number
    boardsFetched: number
    sourcesFetched: number
    returned: number
    fetched: number
    india: number
    developers: number
    afterFilter: number
    afterDedupe: number
  }
  failedBoards: string[]
  jobs: Listing[]
}

export interface JobList {
  jobs: Job[]
  before: number
  after: number
}

export type FetchResult =
  | ({ ok: true } & JobList)
  | { ok: false; error: string; status?: number; retryAfter?: string }

export interface SourceConnector {
  readonly source: Source
  fetchJobs(board: CompanySlug): Promise<FetchResult>
}

export interface Profile {
  userId: string
  skills: readonly string[]
  yearsExperience?: number
}

export interface MatchResult {
  matchedSkills: string[]
  missingSkills: string[]
  score: number
}

// Score the share of distinct requested skills covered, retaining the job's spelling.
export function match(profile: Profile, job: Pick<Job, "skills">): MatchResult {
  const known = new Set(profile.skills.map(skill => skill.trim().toLowerCase()))
  const seen = new Set<string>()
  const matchedSkills: string[] = []
  const missingSkills: string[] = []
  for (const skill of job.skills) {
    const key = skill.trim().toLowerCase()
    if (!key || seen.has(key)) continue
    seen.add(key)
    const reasons = known.has(key) ? matchedSkills : missingSkills
    reasons.push(skill.trim())
  }
  const score = seen.size ? Math.round(100 * matchedSkills.length / seen.size) : 0
  return { matchedSkills, missingSkills, score }
}

type Action = "match" | "autoApply" | "tailorResume"
type Entitlement = { plan: "free" | "basic" | "advance"; active: boolean }

// Supply only entitlements resolved by the server for the authenticated user.
export type PlanGate = (entitlement: Entitlement | null, action: Action) => {
  allowed: boolean
  reason: string
  capabilities: readonly Action[]
}

const capabilitiesByPlan: Record<Entitlement["plan"], readonly Action[]> = {
  free: ["match"],
  basic: ["match", "autoApply"],
  advance: ["match", "autoApply", "tailorResume"],
}

export const planGate: PlanGate = (entitlement, action) => {
  if (entitlement?.active !== true || !Object.hasOwn(capabilitiesByPlan, entitlement.plan)) {
    return { allowed: false, reason: "Unknown or inactive entitlement", capabilities: [] }
  }
  const capabilities = [...capabilitiesByPlan[entitlement.plan]]
  const allowed = capabilities.includes(action)
  const reason = allowed ? "Included in plan" : "Unavailable on this plan"
  return { allowed, reason, capabilities }
}
import { randomUUID } from "node:crypto"
import type { DatabaseSync } from "node:sqlite"

export type Pending =
  | { kind: "question"; text: string; options?: readonly string[] }
  | { kind: "captcha" | "login" | "otp" | "resume" | "review"; text: string }

export type Outcome =
  | { state: "submitted"; confirmation: string }
  | { state: "unconfirmed"; reason: string }
  | { state: "paused"; pending: Pending }
  | { state: "failed"; reason: string }

export interface ApplicationKey {
  userId: string
  jobId: string // Canonical ID shared by all source references.
}

export type Proof = ApplicationKey & { runId: string } & Outcome

export class ApplicationTracker {
  private readonly db: DatabaseSync

  constructor(db: DatabaseSync) {
    this.db = db
    db.exec(`
      CREATE TABLE IF NOT EXISTS application_runs (
        runId TEXT PRIMARY KEY, userId TEXT NOT NULL, jobId TEXT NOT NULL,
        startedAt TEXT DEFAULT CURRENT_TIMESTAMP, finishedAt TEXT,
        state TEXT NOT NULL, outcome TEXT
      );
      CREATE UNIQUE INDEX IF NOT EXISTS one_submission
        ON application_runs(userId, jobId)
        WHERE state IN ('submitting', 'submitted', 'unconfirmed');
    `)
  }

  // A single insert arbitrates between workers, including after a restart.
  claim(key: ApplicationKey): string | null {
    const id = randomUUID()
    const result = this.db.prepare(`
      INSERT INTO application_runs(runId, userId, jobId, state)
      VALUES (?, ?, ?, 'submitting') ON CONFLICT DO NOTHING
    `).run(id, key.userId, key.jobId)
    return result.changes ? id : null
  }

  reject(key: ApplicationKey, reason: string): Proof {
    const runId = randomUUID()
    const outcome = { state: "failed", reason } as const
    this.db.prepare(`
      INSERT INTO application_runs(runId, userId, jobId, state, outcome, finishedAt)
      VALUES (?, ?, ?, 'failed', ?, CURRENT_TIMESTAMP)
    `).run(runId, key.userId, key.jobId, JSON.stringify(outcome))
    return { ...key, runId, ...outcome }
  }

  finish(runId: string, outcome: Outcome): Proof {
    if (outcome.state === "submitted" && !outcome.confirmation.trim()) {
      throw new Error("Missing confirmation")
    }
    const row = this.db.prepare(`
      UPDATE application_runs SET state = ?, outcome = ?, finishedAt = CURRENT_TIMESTAMP
      WHERE runId = ? AND state = 'submitting' RETURNING userId, jobId
    `).get(outcome.state, JSON.stringify(outcome), runId)
    if (!row) throw new Error("No active claim")
    return { runId, userId: String(row.userId), jobId: String(row.jobId), ...outcome }
  }

  history(key: ApplicationKey): (Proof | (ApplicationKey & { runId: string; state: "submitting" }))[] {
    return this.db.prepare(`
      SELECT runId, outcome FROM application_runs WHERE userId = ? AND jobId = ? ORDER BY rowid
    `).all(key.userId, key.jobId).map(row => ({
      ...key, runId: String(row.runId),
      ...(row.outcome ? JSON.parse(String(row.outcome)) : { state: "submitting" }),
    }))
  }
}
export { greenhouse } from "./greenhouse.ts"
export { lever } from "./lever.ts"
export { ashby } from "./ashby.ts"
export { workable } from "./workable.ts"
export { smartrecruiters } from "./smartrecruiters.ts"
export { recruitee } from "./recruitee.ts"
import type { CompanySlug, FetchResult, Job, Source, SourceConnector } from "@jobsmith/core"
import { decodeHTML } from "entities"

type Row = Record<string, unknown>
type Posting = Omit<Job, keyof CompanySlug | "skills">

interface BoardApi {
  source: Source
  url(slug: string, offset: number): string
  rows(body: unknown): unknown
  total?(body: unknown, offset: number): number
  normalize(row: Row, slug: string): Posting | null
}

export function record(value: unknown): Row {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Expected a JSON object")
  }
  return value as Row
}

export function optionalText(value: unknown): string {
  if (value == null) return ""
  if (typeof value !== "string") throw new Error("Expected text")
  return value.trim()
}

export function required(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim()) throw new Error("Invalid " + field)
  return value.trim()
}

export function plainText(html: unknown): string {
  return decodeHTML(optionalText(html)).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()
}

function distinctText(values: unknown[]) {
  const valuesSet = new Set(values.map(optionalText))
  valuesSet.delete("")
  return [...valuesSet]
}

// Keep structured country hints separate so they don't change the location dedupe key.
export function locations(names: unknown[], codes: unknown[]) {
  const countries = distinctText(codes)
  const location = distinctText(names).join(" / ") || countries.join(" / ")
  return countries.length ? { location, countries } : { location }
}

// Only use dates from the posting itself, never an edit or refresh time.
export function postingInfo(date: unknown, mode: unknown) {
  const time = typeof date === "number" ? date : typeof date === "string" ? Date.parse(date) : NaN
  const posted = new Date(time)
  const workplace = typeof mode === "string" ? mode.trim().toLowerCase() : mode
  return {
    ...(Number.isFinite(posted.getTime()) ? { postedAt: posted.toISOString() } : {}),
    ...(typeof workplace === "boolean" ? { remote: workplace }
      : workplace === "remote" ? { remote: true }
      : ["hybrid", "onsite", "on-site"].includes(String(workplace)) ? { remote: false } : {}),
  }
}

// Match whole skill names only. Keep punctuation in C++, C# and Node.js.
const skillPattern = /(?<![\w+#])(?:TypeScript|JavaScript|Java|Python|C\+\+|C#|HTML|CSS|React|Angular|Vue|Node\.js|Spring Boot|Django|SQL|PostgreSQL|MongoDB|Kotlin|Swift|Rust|Golang|Docker|AWS|Git)(?![\w+#])/gi

function normalizeJob(board: CompanySlug, posting: Posting): Job {
  const url = new URL(posting.applyUrl)
  if (url.protocol !== "https:" || url.username || url.password) {
    throw new Error("Invalid application URL")
  }
  const text = posting.title + " " + posting.description
  const skills = new Map<string, string>()
  for (const skill of text.match(skillPattern) ?? []) skills.set(skill.toLowerCase(), skill)
  return { ...board, ...posting, skills: [...skills.values()] }
}

function connectorFailure(failure: { response: Response } | { cause: unknown }): Extract<FetchResult, { ok: false }> {
  if ("response" in failure) {
    const { status, headers } = failure.response
    return { ok: false, error: "HTTP " + status, status, retryAfter: headers.get("retry-after") ?? undefined }
  }
  const { cause } = failure
  if (!(cause instanceof Error)) return { ok: false, error: String(cause) }
  const detail = cause.cause instanceof Error ? " (" + cause.cause.message + ")" : ""
  return { ok: false, error: cause.message + detail }
}

export function connector(api: BoardApi, request: typeof fetch): SourceConnector {
  return {
    source: api.source,
    async fetchJobs(board) {
      if (board.source !== api.source || !/^[\w.-]+$/.test(board.slug) || /^\.+$/.test(board.slug)) {
        return connectorFailure({ cause: "Invalid board source or slug" })
      }
      try {
        const rows: unknown[] = []
        const signal = AbortSignal.timeout(15_000)
        while (true) {
          const response = await request(api.url(board.slug, rows.length), { signal, redirect: "error" })
          if (!response.ok) return connectorFailure({ response })
          const body = await response.json()
          const page = api.rows(body)
          if (!Array.isArray(page)) throw new Error("Expected a jobs array")
          const total = api.total?.(body, rows.length)
          for (const row of page) rows.push(row)
          if (total === undefined || rows.length >= total) break
          if (!page.length) throw new Error("Incomplete board: empty page before advertised total")
        }
        const jobs: Job[] = []
        for (const [index, row] of rows.entries()) {
          try {
            const posting = api.normalize(record(row), board.slug)
            if (posting) jobs.push(normalizeJob(board, posting))
          } catch (cause) {
            return connectorFailure({ cause: "Posting " + (index + 1) + ": " + String(cause) })
          }
        }
        return { ok: true, before: rows.length, after: jobs.length, jobs }
      } catch (cause) {
        return connectorFailure({ cause })
      }
    },
  }
}
import type { CompanySlug } from "@jobsmith/core"

// Curated subset using the 646-board research method. Add an entry only
// after finding an India opening on the company's public board.
export const boards: readonly CompanySlug[] = [
  { source: "greenhouse", slug: "razorpaysoftwareprivatelimited", company: "Razorpay" },
  { source: "lever", slug: "meesho", company: "Meesho" },
  { source: "ashby", slug: "aiprise", company: "AiPrise" },
  { source: "workable", slug: "fioneer", company: "SAP Fioneer" },
  { source: "smartrecruiters", slug: "Freshworks", company: "Freshworks" },
  { source: "recruitee", slug: "transperfect", company: "TransPerfect" },
  { source: "greenhouse", slug: "doordashindia", company: "DoorDash India" },
  { source: "greenhouse", slug: "nice", company: "NICE" },
  { source: "lever", slug: "hevodata", company: "Hevo Data" },
  { source: "lever", slug: "zimperium", company: "Zimperium" },
  { source: "smartrecruiters", slug: "blueoptima", company: "BlueOptima" },
]
import { runPipeline } from "./pipeline.ts"
import { publish, snapshot } from "./snapshot.ts"

// Local builds and CI read the checked-in file without contacting any boards.
const prebuild = process.argv.includes("--prebuild")
if (!prebuild || process.env.VERCEL === "1") {
  const result = await runPipeline()
  const written = await publish(snapshot(result, "live"))
  console.log(written ? "Wrote apps/web/data/jobs.json" : "Refresh unavailable. Kept the previous snapshot.")
  if (result.errors.length && !prebuild) process.exitCode = 1
}
import type { Job, JobList } from "@jobsmith/core"

const india = /\b(?:india|bengaluru|bangalore|hyderabad|pune|chennai|mumbai|delhi|noida|gurugram|gurgaon|kolkata|ahmedabad|kochi|cochin|trivandrum|thiruvananthapuram|jaipur|chandigarh|indore|coimbatore|bhubaneswar|mysuru|mysore|nagpur|lucknow|surat|mohali|vadodara|visakhapatnam|karnataka|maharashtra|tamil nadu|telangana|kerala|uttar pradesh|haryana|gujarat)\b/i
const developer = /\b(?:developers?|programmer|sde|swe|software (?:development )?(?:engineer|engineering intern|intern))\b/i
const specialty = /\b(?:front[ -]?end|back[ -]?end|full[ -]?stack|web|mobile|android|ios|platform|application|product|java|python|react|node\.js) (?:engineer|intern)\b/i
const senior = /\b(?:sr|senior|lead|staff|principal|architect|manager|director|head|vp|distinguished|expert|mid[ -]?level)\b/i
const higherLevel = /\b(?:sde|swe|engineer|developer)[\s-]*(?:iii|iv|v|[3-9])\b/i
const unrelated = /\b(?:business develop(?:er|ment)|sales|recruiter|advocate|developer relations|technical writer|tester)\b/i

function inIndia({ location, countries }: Job) {
  // A suffix like Indianapolis, IN is ambiguous.
  return india.test(location) || /^(?:remote\s*[-/]\s*)?IN$/i.test(location.trim())
    || countries?.some(country => /^(?:in|ind|india)$/i.test(country))
}

function normalizeTitle(title: string) {
  return title.replace(/\b(sde|swe)([1-9])\b/gi, "$1 $2").replace(/\s+/g, " ")
}

function isDeveloper(title: string) {
  const role = normalizeTitle(title)
  return (developer.test(role) || specialty.test(role)) && !unrelated.test(role)
}

function nonSenior({ title, description }: Job) {
  const role = normalizeTitle(title)
  if (senior.test(role) || higherLevel.test(role)) return false
  const years = role.match(/\b(\d+)(?:\s*(?:[-–—]|to)\s*\d+)?\s*\+?\s*(?:years?|yrs?)\b/i)
  if (years && Number(years[1]) >= 3) return false
  // Require an experience context to avoid company ages and graduation dates.
  const experience = /\b(\d+)(?:\s*(?:[-–—]|to)\s*\d+)?\s*\+?\s*(?:years?|yrs?)\b['’]?\s+(?:of\s+)?(?:[\w-]+\s+){0,4}experience\b/gi
  for (const requirement of description.matchAll(experience)) {
    if (Number(requirement[1]) >= 3) return false
  }
  return true
}

export function filterStages(input: readonly Job[]) {
  const local = input.filter(inIndia)
  const developers = local.filter(job => isDeveloper(job.title))
  return { india: local.length, developers: developers.length, jobs: developers.filter(nonSenior) }
}

export function filterJobs(input: readonly Job[]): JobList {
  const { jobs } = filterStages(input)
  return { jobs, before: input.length, after: jobs.length }
}

function canonical(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ")
}

// Group for display only. Distinct postings can share a title and location.
export function dedupeJobs(input: readonly Job[]) {
  const groups = new Map<string, Job & { alternatives: Job[] }>()
  for (const job of input) {
    const key = JSON.stringify([job.company, job.title, job.location].map(canonical))
    const group = groups.get(key)
    if (group) group.alternatives.push(job)
    else groups.set(key, { ...job, alternatives: [] })
  }
  return { jobs: [...groups.values()], before: input.length, after: groups.size }
}
import type { CompanySlug, Job, JobsSnapshot, Source, SourceConnector } from "@jobsmith/core"
import { ashby, greenhouse, lever, recruitee, smartrecruiters, workable } from "@jobsmith/sources"
import { boards as curatedBoards } from "./boards.ts"
import { dedupeJobs, filterStages } from "./jobs.ts"

export async function runPipeline(
  boards: readonly CompanySlug[] = curatedBoards,
  connectors: Record<Source, SourceConnector> = {
    greenhouse: greenhouse(), lever: lever(), ashby: ashby(),
    workable: workable(), smartrecruiters: smartrecruiters(), recruitee: recruitee(),
  },
  log: (line: string) => void = console.log,
) {
  const fetched: Job[] = []
  const errors: string[] = []
  const failedBoards: string[] = []
  const sources = new Map<Source, { fetched: number, failed: number }>()
  const successful = new Set<Source>()
  let returned = 0
  for (const board of boards) {
    const source = sources.get(board.source) ?? { fetched: 0, failed: 0 }
    sources.set(board.source, source)
    const label = board.source + "/" + board.slug
    const result = await connectors[board.source].fetchJobs(board)
    if (!result.ok) {
      source.failed++
      failedBoards.push(label)
      const retry = result.retryAfter ? " (Retry-After: " + result.retryAfter + ")" : ""
      const message = label + " failed: " + result.error + retry
      errors.push(message)
      log(message)
      continue
    }
    successful.add(board.source)
    returned += result.before
    log(label + " returned " + result.before + ", listed " + result.after)
    source.fetched += result.after
    fetched.push(...result.jobs)
  }

  for (const [name, source] of sources) {
    log(name + " fetched: " + source.fetched + ", failed boards: " + source.failed)
  }
  const filtered = filterStages(fetched)
  // Keep the newest posting as the displayed representative of each group.
  filtered.jobs.sort((a, b) => (b.postedAt ?? "").localeCompare(a.postedAt ?? ""))
  const unique = dedupeJobs(filtered.jobs)
  const counts: JobsSnapshot["counts"] = {
    boardsAttempted: boards.length, boardsFetched: boards.length - errors.length,
    sourcesFetched: successful.size, returned, fetched: fetched.length,
    india: filtered.india, developers: filtered.developers,
    afterFilter: filtered.jobs.length, afterDedupe: unique.after,
  }
  log(`Boards fetched: ${counts.boardsFetched}/${counts.boardsAttempted}, sources: ${counts.sourcesFetched}/${sources.size}`)
  log(`Returned: ${returned}, listed: ${counts.fetched}, India: ${counts.india}, developer: ${counts.developers}`)
  log("After filter: " + counts.afterFilter)
  log("After dedupe: " + counts.afterDedupe)
  return { jobs: unique.jobs, counts, failedBoards, errors }
}
import { rename, writeFile } from "node:fs/promises"
import type { JobsSnapshot } from "@jobsmith/core"
import type { runPipeline } from "./pipeline.ts"

type Results = Awaited<ReturnType<typeof runPipeline>>

export function snapshot(result: Results, origin: JobsSnapshot["origin"]): JobsSnapshot {
  const { counts, failedBoards } = result
  return {
    origin, generatedAt: new Date().toISOString(), counts, failedBoards,
    jobs: result.jobs.map(job => ({
      id: [job.source, job.slug, encodeURIComponent(job.externalId)].join("/"),
      company: job.company, title: job.title, location: /^in$/i.test(job.location) ? "India" : job.location,
      remote: job.remote ?? /\bremote\b/i.test(job.location + " " + job.title),
      source: job.source, slug: job.slug, externalId: job.externalId,
      applyUrl: job.applyUrl, skills: job.skills, postedAt: job.postedAt,
    })),
  }
}

export const destination = new URL("../../web/data/jobs.json", import.meta.url)

export async function publish(data: JobsSnapshot, target = destination) {
  // Do not replace a good snapshot on total failure, or a partial outage
  // that yields no usable listings. A complete, empty refresh is meaningful.
  if (!data.counts.boardsFetched || (data.failedBoards.length && !data.jobs.length)) return false
  const temporary = new URL(target.href + "." + process.pid + ".tmp")
  await writeFile(temporary, JSON.stringify(data, null, 2) + "\n")
  await rename(temporary, target)
  return true
}

exec
/bin/bash -lc "cat apps/worker/test/*.ts packages/{core,sources}/package.json apps/worker/package.json; rg -n 'Source\\b|\\.source\\b|sourcesFetched|\\.counts\\b' apps/{agent,web} --glob '"'!*.json'"'; cat packages/sources/src/{workable,smartrecruiters,lever,ashby,greenhouse,recruitee}.ts; ls docs; npm cache ls | grep -E 'neon|/pg-|postgres' | head -60" in /Users/mj/Desktop/jobsmith
 succeeded in 6159ms:
import type { CompanySlug, Source, SourceConnector } from "@jobsmith/core"
import { ashby, greenhouse, lever, recruitee, smartrecruiters, workable } from "@jobsmith/sources"
import { runPipeline } from "../src/pipeline.ts"
import { publish, snapshot } from "../src/snapshot.ts"

const responses: Record<Source, SourceConnector> = {
  greenhouse: greenhouse(async () => Response.json({ jobs: [
    { id: 1, title: "Frontend Developer", location: { name: "Bengaluru, India" }, content: "React, TypeScript",
      first_published: "2026-01-02", absolute_url: "https://example.invalid/jobs/1" },
    { id: 2, title: "Frontend Developer", location: { name: "Bengaluru, India" },
      first_published: "2025-12-10", absolute_url: "https://example.invalid/jobs/2" },
    { id: 3, title: "Developer", location: { name: "London" }, absolute_url: "https://example.invalid/jobs/3" },
    { id: 4, title: "Analyst", location: { name: "India" }, absolute_url: "https://example.invalid/jobs/4" },
    { id: 5, title: "Developer", location: { name: "India" }, content: "5+ years of experience",
      absolute_url: "https://example.invalid/jobs/5" },
  ] })),
  lever: lever(async () => Response.json([{
    id: "1", text: "SDE", categories: { location: "Remote" }, country: "IN", workplaceType: "remote",
    createdAt: Date.UTC(2026, 0, 4), descriptionPlain: "Java and SQL", applyUrl: "https://example.invalid/lever",
  }])),
  ashby: ashby(async () => Response.json({ jobs: [{ isListed: false }, {
    id: "1", title: "Backend Engineer", location: "Pune", workplaceType: "Hybrid", isRemote: true,
    publishedAt: "2026-01-01", descriptionPlain: "Python and Django", applyUrl: "https://example.invalid/ashby",
  }] })),
  workable: workable(async () => Response.json({ jobs: [{
    shortcode: "1", title: "Full Stack Developer", location: { city: "Chennai" }, requirements: "Node.js, React",
    published_on: "2026-01-03", url: "https://example.invalid/workable",
  }] })),
  smartrecruiters: smartrecruiters(async () => Response.json({
    totalFound: 1, content: [{ id: "1", name: "Android Developer Intern", location: { country: "in", remote: true },
      description: "Kotlin", releasedDate: "2026-01-05", postingUrl: "https://example.invalid/smartrecruiters" }],
  })),
  recruitee: recruitee(async () => Response.json({ offers: [{
    id: 1, title: "Software Engineer I", city: "Pune", country: "India", published_at: "invalid",
    careers_url: "https://example.invalid/recruitee",
  }] })),
}

export function fixtureRun(log: (line: string) => void) {
  const boards: CompanySlug[] = Object.values(responses).map(({ source }) =>
    ({ source, slug: "fixture", company: "Test " + source }))
  return runPipeline(boards, responses, log)
}

if (import.meta.main) {
  const result = await fixtureRun(console.log)
  if (result.errors.length) throw new Error(result.errors.join("\n"))
  await publish(snapshot(result, "fixture"))
  console.log("Wrote fixture data only. Run npm run worker for real jobs.")
}
import assert from "node:assert/strict"
import { mkdtemp, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { pathToFileURL } from "node:url"
import { boards } from "../src/boards.ts"
import { publish, snapshot } from "../src/snapshot.ts"
import { fixtureRun } from "./fixtures.ts"

test("the curated list covers all sources with unique board keys", () => {
  assert.equal(new Set(boards.map(b => b.source)).size, 6)
  assert.equal(new Set(boards.map(b => b.source + "/" + b.slug.toLowerCase())).size, boards.length)
})

test("all six fixture boards count every stage and produce compact, newest-first listings", async () => {
  const lines: string[] = []
  const result = await fixtureRun(line => lines.push(line))
  assert.deepEqual(result.errors, [])
  assert.deepEqual(result.counts, {
    boardsAttempted: 6, boardsFetched: 6, sourcesFetched: 6, returned: 11,
    fetched: 10, india: 9, developers: 8, afterFilter: 7, afterDedupe: 6,
  })
  const data = snapshot(result, "fixture")
  assert.equal(data.origin, "fixture")
  assert.ok(Date.parse(data.generatedAt))
  assert.equal(new Set(data.jobs.map(job => job.id)).size, 6)
  assert.deepEqual(data.jobs.map(job => job.source),
    ["smartrecruiters", "lever", "workable", "greenhouse", "ashby", "recruitee"])
  assert.deepEqual(data.jobs.map(job => job.remote), [true, true, false, false, false, false])
  assert.equal(data.jobs.at(-1)?.postedAt, undefined)
  for (const job of data.jobs) {
    assert.ok(lines.includes(job.source + " fetched: " + (job.source === "greenhouse" ? 5 : 1) + ", failed boards: 0"))
    assert.ok(job.company && job.location && job.title && Array.isArray(job.skills))
    assert.equal(new URL(job.applyUrl).protocol, "https:")
    assert.ok(!("description" in job) && !("alternatives" in job))
  }
  assert.deepEqual(data.jobs[3], {
    id: "greenhouse/fixture/1", source: "greenhouse", externalId: "1", slug: "fixture",
    company: "Test greenhouse", title: "Frontend Developer", location: "Bengaluru, India",
    postedAt: "2026-01-02T00:00:00.000Z", remote: false, skills: ["React", "TypeScript"],
    applyUrl: "https://example.invalid/jobs/1",
  })
})

test("failed refreshes preserve the last file and a complete empty result clears it", async t => {
  const dir = await mkdtemp(join(tmpdir(), "jobsmith-"))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const target = pathToFileURL(join(dir, "jobs.json"))
  const data = snapshot(await fixtureRun(() => {}), "fixture")
  assert.equal(await publish(data, target), true)
  const prior = await readFile(target, "utf8")
  assert.deepEqual(JSON.parse(prior), JSON.parse(JSON.stringify(data)))
  data.jobs = []
  data.counts.afterDedupe = 0
  data.counts.boardsFetched = 0
  assert.equal(await publish(data, target), false)
  assert.equal(await readFile(target, "utf8"), prior)
  data.counts.boardsFetched = 6
  assert.equal(await publish(data, target), true)
  assert.deepEqual(JSON.parse(await readFile(target, "utf8")).jobs, [])
})
import assert from "node:assert/strict"
import test from "node:test"
import type { CompanySlug, Job } from "@jobsmith/core"
import { match } from "@jobsmith/core"
import { ashby, greenhouse, lever, recruitee, smartrecruiters, workable } from "@jobsmith/sources"
import { dedupeJobs, filterJobs } from "../src/jobs.ts"
import { runPipeline } from "../src/pipeline.ts"

const job: Job = {
  company: "Example", source: "greenhouse", slug: "example", externalId: "1",
  title: "Software Engineer", location: "Pune", description: "", skills: [],
  applyUrl: "https://boards.greenhouse.io/example/jobs/1",
}

test("filter counts junior and unlevelled developer roles with positive India signals", () => {
  const eligible = [
    job,
    { ...job, title: "SDE-1", location: "Remote - India" },
    { ...job, title: "Junior Frontend Engineer", location: "Bengaluru" },
    { ...job, title: "Software Development Engineer I", location: "Hyderabad" },
    { ...job, title: "Full Stack Developer Intern", location: "Gurgaon" },
    { ...job, title: "SDE1", location: "IN" },
    { ...job, title: "Associate Backend Engineer", location: "London / Mumbai" },
    { ...job, title: "Software Engineering Intern", location: "Remote", countries: ["IN"] },
    { ...job, title: "Java Engineer (1-3 years)" },
  ]
  const rejected = [
    ...["Remote", "Indianapolis, IN", "Indiana", "Singapore", ""].map(location => ({ ...job, location })),
    ...[
      "Senior Software Engineer", "Sr. Developer", "Engineering Manager", "Staff SWE",
      "Tech Lead - Java Developer", "Principal Programmer", "SDE III", "Software Engineer 3",
      "Software Architect", "Sales Engineer", "Business Developer", "Developer Advocate", "Recruiter",
      "Software Engineer (5+ years)", "Web Developer - 3–5 yrs",
    ].map(title => ({ ...job, title })),
  ]
  const all = [...eligible, ...rejected]
  assert.deepEqual(filterJobs(all), { before: all.length, after: eligible.length, jobs: eligible })
})

test("experience ranges use the lower bound, without treating company age as a requirement", () => {
  const eligible = ["1 to 4 years of professional experience", "Founded 12 years ago", "2+ years' experience"]
  const rejected = ["3–5 years of relevant experience", "5+ years of software development experience", "4 years’ experience"]
  const input = [...eligible, ...rejected].map(description => ({ ...job, description }))
  assert.deepEqual(filterJobs(input).jobs.map(row => row.description), eligible)
})

test("dedupe uses all three normalized fields and retains original source links", () => {
  const alternate = {
    ...job, company: " EXAMPLE ", title: "software  engineer", location: "pune ",
    externalId: "2", applyUrl: "https://boards.greenhouse.io/example/jobs/2",
  }
  const result = dedupeJobs([
    job, alternate, { ...job, company: "Other" }, { ...job, location: "Delhi" },
    { ...job, title: "Backend Engineer" },
  ])
  assert.equal(result.before, 5)
  assert.equal(result.after, 4)
  assert.deepEqual(result.jobs[0], { ...job, alternatives: [alternate] })
  assert.equal(result.jobs.length, 4)
})

test("empty input reports zero counts", () => {
  assert.deepEqual(filterJobs([]), { before: 0, after: 0, jobs: [] })
  assert.deepEqual(dedupeJobs([]), { before: 0, after: 0, jobs: [] })
})

const boards: CompanySlug[] = [
  { source: "greenhouse", slug: "example", company: "Example" },
  { source: "lever", slug: "example-inc", company: "Example" },
  { source: "ashby", slug: "other", company: "Other" },
]

test("the pipeline prints every count and returns usable jobs across a partial outage", async () => {
  const lines: string[] = []
  const result = await runPipeline(boards, {
    greenhouse: greenhouse(async () => Response.json({ jobs: [
      { id: 1, title: job.title, location: { name: "Pune" }, absolute_url: job.applyUrl, content: "Java and SQL" },
      { id: 2, title: "Senior Developer", location: { name: "Delhi" }, absolute_url: job.applyUrl },
    ] })),
    lever: lever(async () => Response.json([{
      id: "b", text: job.title, categories: { location: "Pune" }, country: "IN",
      applyUrl: "https://jobs.lever.co/example-inc/b/apply",
    }])),
    ashby: ashby(async () => new Response(null, { status: 503 })),
    workable: workable(unused), smartrecruiters: smartrecruiters(unused), recruitee: recruitee(unused),
  }, line => lines.push(line))
  assert.deepEqual(result.counts, {
    boardsAttempted: 3, boardsFetched: 2, sourcesFetched: 2, returned: 3, fetched: 3,
    india: 3, developers: 3, afterFilter: 2, afterDedupe: 1,
  })
  assert.deepEqual(result.errors, ["ashby/other failed: HTTP 503"])
  assert.deepEqual(lines, [
    "greenhouse/example returned 2, listed 2", "lever/example-inc returned 1, listed 1",
    "ashby/other failed: HTTP 503",
    "greenhouse fetched: 2, failed boards: 0", "lever fetched: 1, failed boards: 0",
    "ashby fetched: 0, failed boards: 1",
    "Boards fetched: 2/3, sources: 2/3", "Returned: 3, listed: 3, India: 3, developer: 3", "After filter: 2", "After dedupe: 1",
  ])
  const [first] = result.jobs
  assert.ok(first)
  assert.equal(first.alternatives[0]?.source, "lever")
  assert.deepEqual(match({ userId: "test", skills: ["java"] }, first), {
    matchedSkills: ["Java"], missingSkills: ["SQL"], score: 50,
  })
})

async function unused(): Promise<Response> {
  assert.fail("Unexpected board request")
}
{
  "name": "@jobsmith/core",
  "private": true,
  "type": "module",
  "exports": {
    ".": "./src/index.ts",
    "./tracker": "./src/tracker.ts"
  }
}
{
  "name": "@jobsmith/sources",
  "private": true,
  "type": "module",
  "exports": "./src/index.ts",
  "dependencies": {
    "@jobsmith/core": "*",
    "entities": "6.0.1"
  }
}
{
  "name": "@jobsmith/worker",
  "private": true,
  "type": "module",
  "dependencies": {
    "@jobsmith/core": "*",
    "@jobsmith/sources": "*"
  }
}
apps/agent/src/index.ts:38:  return Object.hasOwn(hosts, job.source) && hosts[job.source].includes(url.hostname) &&
apps/agent/src/index.ts:39:    (job.source === "recruitee" || url.pathname.startsWith("/" + job.slug + "/")) ? url : null
apps/web/app/page.tsx:50:              {[[snapshot.jobs.length, "Jobs listed"], [snapshot.counts.boardsFetched, "Boards read"],
apps/web/app/page.tsx:51:                [snapshot.counts.sourcesFetched, "Sources reached"]].map(([count, label]) => (
apps/web/app/page.tsx:57:            <p className="mt-4">Refreshed {dateLabel(snapshot.generatedAt)} · {snapshot.failedBoards.length} of {snapshot.counts.boardsAttempted} boards unavailable</p>
apps/web/test/jobs.test.ts:23:  assert.equal(snapshot.jobs.length, snapshot.counts.afterDedupe)
apps/web/test/jobs.test.ts:24:  assert.equal(snapshot.failedBoards.length + snapshot.counts.boardsFetched, snapshot.counts.boardsAttempted)
apps/web/test/jobs.test.ts:27:    assert.ok(job.company && job.title && job.location && job.source && job.id)
apps/web/app/jobs/page.tsx:8:  const counts = snapshot?.counts
apps/web/app/jobs/page.tsx:17:            {" · "}{counts.sourcesFetched} sources · How we filtered
apps/web/app/jobs/board.tsx:118:                  <span>{sourceNames[job.source]} · {job.postedAt ? dateLabel(job.postedAt) : "Date unavailable"}</span>
apps/web/app/jobs/data.ts:83:    const text = normalize([job.title, job.company, job.location, job.source, ...job.skills].join(" "))
import { connector, postingInfo, locations, plainText, record, required } from "./connector.ts"

export function workable(request: typeof fetch = fetch) {
  return connector({
    source: "workable",
    // The www accounts route redirects here. Keep automatic redirects disabled.
    url: slug => "https://apply.workable.com/api/v1/widget/accounts/" + slug + "?details=true",
    rows: body => record(body).jobs,
    normalize(row) {
      const place = typeof row.location === "string" ? { city: row.location } : record(row.location ?? {})
      const other = row.locations ?? []
      if (!Array.isArray(other)) throw new Error("Invalid job locations")
      const places = [place, row, ...other.map(record)]
      return {
        ...postingInfo(row.published_on ?? row.published_at,
          row.workplace_type ?? row.telecommuting ?? row.remote ?? place.remote),
        externalId: required(row.shortcode, "shortcode"),
        title: required(row.title, "title"),
        ...locations(places.flatMap(p => [p.city, p.region ?? p.state]),
          places.flatMap(p => [p.countryCode ?? p.country_code, p.country])),
        description: [row.description, row.requirements, row.benefits].map(plainText).filter(Boolean).join("\n"),
        applyUrl: required(row.application_url ?? row.url ?? row.shortlink, "application URL"),
      }
    },
  }, request)
}
import { connector, postingInfo, locations, plainText, record, required } from "./connector.ts"

export function smartrecruiters(request: typeof fetch = fetch) {
  return connector({
    source: "smartrecruiters",
    url: (slug, offset) =>
      "https://api.smartrecruiters.com/v1/companies/" + slug + "/postings?limit=100&offset=" + offset,
    rows: body => record(body).content,
    total(body, offset) {
      const page = record(body)
      const total = page.totalFound
      if (typeof total !== "number" || !Number.isSafeInteger(total) || total < 0 ||
          (page.offset !== undefined && page.offset !== offset)) {
        throw new Error("Invalid SmartRecruiters pagination")
      }
      return total
    },
    normalize(row, slug) {
      const id = required(row.id, "id")
      const place = record(row.location ?? {})
      // The list API's ref points to JSON, not the public posting.
      const posting = "https://jobs.smartrecruiters.com/" + slug + "/" + encodeURIComponent(id)
      return {
        ...postingInfo(row.releasedDate, place.type ?? place.remote),
        externalId: id,
        title: required(row.name, "name"),
        ...locations([place.city ?? place.fullLocation], [place.country]),
        description: plainText(row.description),
        applyUrl: required(row.applyUrl ?? row.postingUrl ?? posting, "posting URL"),
      }
    },
  }, request)
}
import { connector, postingInfo, locations, optionalText, plainText, record, required } from "./connector.ts"

export function lever(request: typeof fetch = fetch) {
  return connector({
    source: "lever",
    url: slug => "https://api.lever.co/v0/postings/" + slug + "?mode=json",
    rows: body => body,
    normalize(row) {
      const categories = record(row.categories ?? {})
      const others = categories.allLocations ?? []
      const lists = row.lists ?? []
      if (!Array.isArray(others) || !Array.isArray(lists)) {
        throw new Error("Invalid allLocations or lists")
      }
      const sections = [
        optionalText(row.descriptionPlain) || plainText(row.description),
        ...lists.map(list => plainText(record(list).content)),
        optionalText(row.additionalPlain),
      ]
      return {
        ...postingInfo(row.createdAt, row.workplaceType),
        externalId: required(row.id, "id"),
        title: required(row.text, "text"),
        ...locations([categories.location, ...others], [row.country]),
        description: sections.join("\n").trim(),
        applyUrl: required(row.applyUrl, "applyUrl"),
      }
    },
  }, request)
}
import { connector, postingInfo, locations, optionalText, plainText, record, required } from "./connector.ts"

function countryOf(address: unknown) {
  const value = record(address ?? {})
  return record(value.postalAddress ?? value).addressCountry
}

export function ashby(request: typeof fetch = fetch) {
  return connector({
    source: "ashby",
    url: slug => "https://api.ashbyhq.com/posting-api/job-board/" + slug,
    rows: body => record(body).jobs,
    normalize(row) {
      // Direct-link-only postings must not appear in public results.
      if (row.isListed === false) return null
      const secondary = row.secondaryLocations ?? []
      if (!Array.isArray(secondary)) throw new Error("Invalid secondaryLocations")
      const places = [row, ...secondary.map(record)]
      const names = places.map(place => place.location)
      const countries = places.map(place => countryOf(place.address))
      return {
        ...postingInfo(row.publishedAt, row.workplaceType ?? row.isRemote),
        externalId: required(row.id ?? row.jobUrl, "id or jobUrl"),
        title: required(row.title, "title"),
        ...locations(names, countries),
        description: optionalText(row.descriptionPlain) || plainText(row.descriptionHtml),
        applyUrl: required(row.applyUrl, "applyUrl"),
      }
    },
  }, request)
}
import { connector, postingInfo, optionalText, plainText, record, required } from "./connector.ts"

export function greenhouse(request: typeof fetch = fetch) {
  return connector({
    source: "greenhouse",
    url: slug => "https://boards-api.greenhouse.io/v1/boards/" + slug + "/jobs?content=true",
    rows: body => record(body).jobs,
    normalize(row) {
      return {
        ...postingInfo(row.first_published, row.workplace_type),
        externalId: Number.isSafeInteger(row.id) ? String(row.id) : required(row.id, "id"),
        title: required(row.title, "title"),
        location: optionalText(record(row.location ?? {}).name),
        description: plainText(row.content),
        applyUrl: required(row.absolute_url, "absolute_url"),
      }
    },
  }, request)
}
import { connector, postingInfo, locations, plainText, record, required } from "./connector.ts"

export function recruitee(request: typeof fetch = fetch) {
  return connector({
    source: "recruitee",
    url(slug) {
      if (!/^[a-z0-9-]+$/i.test(slug)) throw new Error("Invalid Recruitee subdomain")
      return "https://" + slug + ".recruitee.com/api/offers"
    },
    rows: body => record(body).offers,
    normalize(row) {
      const other = row.locations ?? []
      if (!Array.isArray(other)) throw new Error("Invalid offer locations")
      const places = [row, ...other.map(record)]
      return {
        ...postingInfo(row.published_at ?? row.published_on, row.workplace_type ?? (row.hybrid ? "hybrid" : row.remote)),
        externalId: Number.isSafeInteger(row.id) ? String(row.id) : required(row.id, "id"),
        title: required(row.title, "title"),
        ...locations(places.map(place => place.city ?? place.location),
          places.map(place => place.country_code ?? place.country)),
        description: [row.description, row.requirements].map(plainText).filter(Boolean).join("\n"),
        applyUrl: required(row.careers_apply_url ?? row.careers_url, "careers URL"),
      }
    },
  }, request)
}
PLAN.md
decisions.md
make-fetch-happen:request-cache:https://registry.npmjs.org/@types/pg-pool/-/pg-pool-2.0.7.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/@types/pg/-/pg-8.15.6.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/@types/pg/-/pg-8.16.0.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/@types/pg/-/pg-8.21.0.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/pg-cloudflare
make-fetch-happen:request-cache:https://registry.npmjs.org/pg-cloudflare/-/pg-cloudflare-1.3.0.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/pg-cloudflare/-/pg-cloudflare-1.4.0.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/pg-connection-string
make-fetch-happen:request-cache:https://registry.npmjs.org/pg-connection-string/-/pg-connection-string-2.10.1.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/pg-connection-string/-/pg-connection-string-2.14.0.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/pg-int8
make-fetch-happen:request-cache:https://registry.npmjs.org/pg-int8/-/pg-int8-1.0.1.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/pg-native
make-fetch-happen:request-cache:https://registry.npmjs.org/pg-pool
make-fetch-happen:request-cache:https://registry.npmjs.org/pg-pool/-/pg-pool-3.11.0.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/pg-pool/-/pg-pool-3.14.0.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/pg-protocol
make-fetch-happen:request-cache:https://registry.npmjs.org/pg-protocol/-/pg-protocol-1.11.0.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/pg-protocol/-/pg-protocol-1.16.0.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/pg-types
make-fetch-happen:request-cache:https://registry.npmjs.org/pg-types/-/pg-types-2.2.0.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/pg/-/pg-8.17.2.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/pg/-/pg-8.23.0.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/postgres
make-fetch-happen:request-cache:https://registry.npmjs.org/postgres-array
make-fetch-happen:request-cache:https://registry.npmjs.org/postgres-array/-/postgres-array-2.0.0.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/postgres-array/-/postgres-array-3.0.4.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/postgres-bytea
make-fetch-happen:request-cache:https://registry.npmjs.org/postgres-bytea/-/postgres-bytea-1.0.1.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/postgres-date
make-fetch-happen:request-cache:https://registry.npmjs.org/postgres-date/-/postgres-date-1.0.7.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/postgres-interval
make-fetch-happen:request-cache:https://registry.npmjs.org/postgres-interval/-/postgres-interval-1.2.0.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/postgres/-/postgres-3.4.7.tgz

web search: 
web search: 
web search: 
web search: 
web search: 
web search: https://headcountlabs.com/docs/rate-limits/
web search: https://headcountlabs.com/docs/usage-and-limits/
exec
/bin/bash -lc 'cat apps/web/app/jobs/{page.tsx,data.ts}; head -65 apps/agent/src/index.ts; cat docs/decisions.md; cat apps/web/package.json; cat packages/sources/test/connectors.test.ts | head -80; head -85 package-lock.json; ls -l node_modules/playwright*; cat apps/web/app/jobs/board.tsx | head -140' in /Users/mj/Desktop/jobsmith
 succeeded in 102ms:
import { snapshot } from "../snapshot"
import { dateLabel } from "./data"
import { JobBoard } from "./board"

export const metadata = { title: "Developer jobs in India · Jobsmith" }

export default function Jobs() {
  const counts = snapshot?.counts
  return (
    <main className="wrap py-10">
      <p className="label">Fresher &amp; junior · India</p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight">Developer jobs</h1>
      {snapshot && counts && (
        <details className="mt-3 max-w-3xl text-sm leading-6 text-neutral-400">
          <summary className="cursor-pointer hover:text-white">
            Refreshed {dateLabel(snapshot.generatedAt)} · {counts.boardsFetched} of {counts.boardsAttempted} boards
            {" · "}{counts.sourcesFetched} sources · How we filtered
          </summary>
          <p className="mt-2">
            {counts.returned} returned → {counts.fetched} public → {counts.india} in India → {counts.developers} developer roles
            {" → "}{counts.afterFilter} without senior requirements we could identify → {counts.afterDedupe} distinct listings.
            Some boards omit experience or skills. Check the posting before applying.
          </p>
          {snapshot.failedBoards.length > 0 && <p>Unavailable boards — {snapshot.failedBoards.join(", ")}</p>}
        </details>
      )}
      <JobBoard jobs={snapshot?.jobs ?? []} available={Boolean(snapshot)} />
    </main>
  )
}
import { match, type JobsSnapshot, type Listing } from "@jobsmith/core"

export const sourceNames = {
  greenhouse: "Greenhouse", lever: "Lever", ashby: "Ashby", smartrecruiters: "SmartRecruiters",
  workable: "Workable", recruitee: "Recruitee",
}

export function publicSnapshot(data: JobsSnapshot) {
  return data.origin === "live" ? data : null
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

export interface Filters {
  query: string
  role: keyof typeof roles | ""
  city: string
  remote: boolean
  status: Status | ""
}

export const defaults: Filters = { query: "", role: "", city: "", remote: false, status: "" }

function normalize(value: string) {
  return value.toLowerCase().trim().replace(/\bbangalore\b/g, "bengaluru").replace(/\bgurgaon\b/g, "gurugram")
}

export function findJobs(jobs: readonly Listing[], filters: Filters, tracker: Tracker) {
  const terms = normalize(filters.query).split(/\s+/)
  const city = normalize(filters.city)
  return jobs.filter(job => {
    if (filters.status && tracker[job.id] !== filters.status) return false
    if (filters.remote && !job.remote) return false
    if (filters.role && !roles[filters.role].test(job.title)) return false
    if (city && !normalize(job.location).includes(city)) return false
    const text = normalize([job.title, job.company, job.location, job.source, ...job.skills].join(" "))
    return terms.every(term => text.includes(term))
  }).sort((a, b) => (b.postedAt ?? "").localeCompare(a.postedAt ?? ""))
}
import { readFile } from "node:fs/promises"
import { chromium, type Browser, type BrowserContext, type Page, type Route } from "playwright"
import { planGate, type Job, type PlanGate } from "@jobsmith/core"
import type { ApplicationTracker, Outcome, Proof } from "@jobsmith/core/tracker"
import type { AnswerProvider, ApplicationProfile, SavedAnswer } from "@jobsmith/answers"
import type { ResumeProvider } from "@jobsmith/resume"
import { inspect, receipt } from "./form.ts"

export interface Application {
  jobId: string
  job: Job
  profile: ApplicationProfile
  saved: readonly SavedAnswer[]
}

export interface Dependencies {
  tracker: ApplicationTracker
  entitlement: (userId: string) => Promise<Parameters<PlanGate>[0]>
  resume: ResumeProvider
  answer: AnswerProvider
  // Workers may share a browser. Each run owns and closes its own context.
  getBrowser?: () => Promise<Browser>
  serveOffline?: (route: Route) => Promise<void>
}

function officialUrl(job: Job) {
  const url = URL.parse(job.applyUrl)
  if (!url || url.protocol !== "https:" || url.username || url.password || url.port ||
      !/^[\w.-]+$/.test(job.slug)) return null
  const hosts: Record<Job["source"], string[]> = {
    greenhouse: ["boards.greenhouse.io", "job-boards.greenhouse.io"],
    lever: ["jobs.lever.co", "jobs.eu.lever.co"],
    ashby: ["jobs.ashbyhq.com"],
    workable: ["apply.workable.com"],
    smartrecruiters: ["jobs.smartrecruiters.com"],
    recruitee: [job.slug.toLowerCase() + ".recruitee.com"],
  }
  return Object.hasOwn(hosts, job.source) && hosts[job.source].includes(url.hostname) &&
    (job.source === "recruitee" || url.pathname.startsWith("/" + job.slug + "/")) ? url : null
}

async function prepare(page: Page, url: URL, request: Application, deps: Dependencies) {
  const response = await page.goto(url.href, { waitUntil: "domcontentloaded" })
  const initial = await page.evaluate(inspect, { url: url.href })
  if (initial.kind === "paused") return { state: "paused", pending: initial.pending } as const
  if (!response?.ok() || initial.kind !== "ready" || await page.evaluate(receipt, url.origin)) {
    return { state: "failed", reason: "Application page unavailable or already contains a receipt." } as const
  }

  const { profile, saved, job } = request
  const personal = saved.filter(item => item.userId === profile.userId)
  const values: string[] = []
  let upload: { name: string; mimeType: string; buffer: Buffer } | undefined
  for (const field of initial.form.fields) {
    const question = { text: field.text, ...(field.options && { options: field.options }) }
    if (field.type === "file") {
      if (upload || !/^(?:upload (?:your )?)?(?:résumé|resume|cv)\s*\*?$/i.test(field.text)) {
        return { state: "paused", pending: { kind: "review", text: "Provide the requested file: " + field.text } } as const
      }
      const result = await deps.resume(profile.userId, job)
      if (!result.ok) return { state: "paused", pending: { kind: "resume", text: result.reason } } as const
      const { file } = result
      upload = { name: file.name, mimeType: file.mediaType,
        buffer: "path" in file ? await readFile(file.path) : Buffer.from(file.bytes) }
      if (!upload.buffer.length) return { state: "failed", reason: "Resume is empty." } as const
# Web dependencies

2026-12-20 — Use Next.js with React for the requested App Router website
and Tailwind with PostCSS for styling. Both routes can be prerendered.
Only the demo needs client state. The existing Node test runner covers
the demo data and tracker without a browser testing dependency.

# Apply agent

2026-12-21 — Add Playwright 1.57.0 only to apps/agent. Its isolated
contexts, DOM controls, file upload and request interception support
real form behavior and offline fixtures. After npm install, run
`npx playwright install chromium` once on a machine with download access
unless the matching Chromium is already cached. Tests serve fixture HTML
through offline browser routes and never require live board access.

Use Node's built-in SQLite for the local tracker. All workers must use the
same private database file. A partial unique index reserves each user and
canonical job before browser launch and retains the reservation on uncertain
outcomes or a crash. Review those records manually before any retry.
{"dependencies":{"@jobsmith/core":"*","next":"16.3.0","react":"19.3.1","react-dom":"19.3.1"},"devDependencies":{"@tailwindcss/postcss":"4.3.3","@types/node":"24.13.2","@types/react":"19.3.3","@types/react-dom":"19.3.0","postcss":"8.5.34","tailwindcss":"4.3.3","typescript":"5.9.3"},"name":"@jobsmith/web","private":true,"scripts":{"build":"next build --webpack","dev":"next dev","test":"node --test \"test/*.test.ts\"","typecheck":"tsc --noEmit"},"type":"module"}import assert from "node:assert/strict"
import test from "node:test"
import type { SourceConnector } from "@jobsmith/core"
import { ashby, greenhouse, lever, recruitee, smartrecruiters, workable } from "../src/index.ts"

const board = { company: "Example", slug: "example" }

function fixture(url: string, body: unknown): typeof fetch {
  return async (input, init) => {
    assert.equal(input, url)
    assert.equal(init?.method ?? "GET", "GET")
    return Response.json(body)
  }
}

async function success(connector: SourceConnector) {
  const result = await connector.fetchJobs({ ...board, source: connector.source })
  if (!result.ok) assert.fail(result.error)
  return result
}

test("Greenhouse keeps the post ID, official company URL and decoded description", async () => {
  const applyUrl = "https://careers.example.com/jobs?gh_jid=123"
  const body = { jobs: [{
    id: 123, internal_job_id: 456, title: " Java Developer ", location: { name: "Delhi" },
    content: "&lt;p&gt;Java &amp; SQL&lt;/p&gt;", absolute_url: applyUrl,
  }] }
  const result = await success(greenhouse(fixture(
    "https://boards-api.greenhouse.io/v1/boards/example/jobs?content=true", body,
  )))
  assert.deepEqual(result, {
    ok: true, before: 1, after: 1,
    jobs: [{
      ...board, source: "greenhouse", externalId: "123", title: "Java Developer",
      location: "Delhi", description: "Java & SQL", skills: ["Java", "SQL"], applyUrl,
    }],
  })
})

test("Lever uses the application form, extra locations and requirements list", async () => {
  const applyUrl = "https://jobs.lever.co/example/abc/apply"
  const body = [{
    id: "abc", text: "Web Developer", hostedUrl: "https://jobs.lever.co/example/abc", applyUrl,
    categories: { location: "London", allLocations: ["London", "Pune"] },
    descriptionPlain: "JavaScript", lists: [{ content: "<li>Node.js</li>" }],
  }]
  const result = await success(lever(fixture("https://api.lever.co/v0/postings/example?mode=json", body)))
  assert.deepEqual(result.jobs, [{
    ...board, source: "lever", externalId: "abc", title: "Web Developer", location: "London / Pune",
    description: "JavaScript\nNode.js", skills: ["JavaScript", "Node.js"], applyUrl,
  }])
})

test("Ashby counts unlisted exclusions and preserves India eligibility and official form", async () => {
  const applyUrl = "https://jobs.ashbyhq.com/example/def/application"
  const body = { jobs: [{ isListed: false }, {
    id: "def", title: "SDE I", isListed: true, location: "Remote",
    secondaryLocations: [{ location: "Hybrid", address: { addressCountry: "IN" } }],
    descriptionPlain: "C++ or C#", applyUrl,
  }] }
  const result = await success(ashby(fixture("https://api.ashbyhq.com/posting-api/job-board/example", body)))
  assert.deepEqual(result, {
    ok: true, before: 2, after: 1,
    jobs: [{
      ...board, source: "ashby", externalId: "def", title: "SDE I", location: "Remote / Hybrid", countries: ["IN"],
      description: "C++ or C#", skills: ["C++", "C#"], applyUrl,
    }],
  })
})

test("Workable uses the shortcode, details and direct application URL", async () => {
  const applyUrl = "https://apply.workable.com/example/j/ABC/apply/"
  const result = await success(workable(fixture("https://apply.workable.com/api/v1/widget/accounts/example?details=true", {
    jobs: [{
      shortcode: "ABC", title: "Developer", location: { city: "Pune", countryCode: "IN" },
      description: "<p>React</p>", requirements: "SQL", application_url: applyUrl,
    }],
  })))
  assert.deepEqual(result.jobs, [{
    ...board, source: "workable", externalId: "ABC", title: "Developer", location: "Pune",
{
  "name": "jobsmith",
  "lockfileVersion": 3,
  "requires": true,
  "packages": {
    "": {
      "name": "jobsmith",
      "workspaces": [
        "apps/*",
        "packages/*"
      ],
      "devDependencies": {
        "@types/node": "24.13.2",
        "typescript": "5.9.3"
      },
      "engines": {
        "node": ">=24"
      }
    },
    "apps/agent": {
      "name": "@jobsmith/agent",
      "dependencies": {
        "@jobsmith/answers": "*",
        "@jobsmith/core": "*",
        "@jobsmith/resume": "*",
        "playwright": "1.57.0"
      }
    },
    "apps/web": {
      "name": "@jobsmith/web",
      "dependencies": {
        "@jobsmith/core": "*",
        "next": "16.3.0",
        "react": "19.3.1",
        "react-dom": "19.3.1"
      },
      "devDependencies": {
        "@tailwindcss/postcss": "4.3.3",
        "@types/node": "24.13.2",
        "@types/react": "19.3.3",
        "@types/react-dom": "19.3.0",
        "postcss": "8.5.34",
        "tailwindcss": "4.3.3",
        "typescript": "5.9.3"
      }
    },
    "apps/worker": {
      "name": "@jobsmith/worker",
      "dependencies": {
        "@jobsmith/core": "*",
        "@jobsmith/sources": "*"
      }
    },
    "node_modules/@alloc/quick-lru": {
      "version": "5.2.0",
      "resolved": "https://registry.npmjs.org/@alloc/quick-lru/-/quick-lru-5.2.0.tgz",
      "integrity": "sha512-UrcABB+4bUrFABwbluTIBErXwvbsU/V7TZWfmbgJfbkwiBuziS9gxdODUyuiecfdGQ85jglMW6juS3+z5TsKLw==",
      "dev": true,
      "license": "MIT",
      "engines": {
        "node": ">=10"
      },
      "funding": {
        "url": "https://github.com/sponsors/sindresorhus"
      }
    },
    "node_modules/@emnapi/runtime": {
      "version": "1.11.3",
      "resolved": "https://registry.npmjs.org/@emnapi/runtime/-/runtime-1.11.3.tgz",
      "integrity": "sha512-Xz4Tpyki7XyrpbUK1jR1AhdAdaXyhhY4lZ3neLodmhpuWfy2PAQN5B46sAiU4liOXGLkHypn/qU+jvfWSCYYLA==",
      "license": "MIT",
      "optional": true,
      "dependencies": {
        "tslib": "^2.4.0"
      }
    },
    "node_modules/@img/colour": {
      "version": "1.1.0",
      "resolved": "https://registry.npmjs.org/@img/colour/-/colour-1.1.0.tgz",
      "integrity": "sha512-Td76q7j57o/tLVdgS746cYARfSyxk8iEfRxewL9h4OMzYhbW4TAcppl0mT4eyqXddh6L/jwoM75mo7ixa/pCeQ==",
      "license": "MIT",
      "optional": true,
      "engines": {
        "node": ">=18"
      }
lrwxr-xr-x  1 mj  staff  56 Dec 21 11:09 node_modules/playwright -> /Users/mj/Library/Caches/ms-playwright-go/1.57.0/package
"use client"

import { useEffect, useState } from "react"
import type { Listing } from "@jobsmith/core"
import {
  actions, dateLabel, defaults, explain, findJobs, parseSkills, readTracker, roles,
  sourceNames, statuses, track, type Filters, type Status, type Tracker,
} from "./data.ts"

const storageKey = "jobsmith.tracker.v1"

export function JobBoard({ jobs, available }: { jobs: Listing[], available: boolean }) {
  const [filters, setFilters] = useState(defaults)
  const [input, setInput] = useState("")
  const [tracker, setTracker] = useState<Tracker>({})
  const [storageError, setStorageError] = useState(false)

  useEffect(() => {
    try { setTracker(readTracker(localStorage.getItem(storageKey))) }
    catch { setStorageError(true) }
  }, [])

  function mark(id: string, status: Status) {
    const next = track(tracker, id, status)
    setTracker(next)
    try { localStorage.setItem(storageKey, JSON.stringify(next)) }
    catch { setStorageError(true) }
  }

  function filter(change: Partial<Filters>) {
    setFilters(current => ({ ...current, ...change }))
  }

  const skills = parseSkills(input)
  const visible = findJobs(jobs, filters, tracker)
  const suggestions = [...new Map(jobs.flatMap(job => job.skills.map(skill =>
    [skill.toLowerCase(), skill] as const))).values()].sort()
  return (
    <>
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
              {storageError ? "Storage unavailable. Changes last until you reload." : "Saved in this browser for listed jobs."}
              {" "}Marking a job as applied never submits a form.
            </p>
          </section>
        </aside>
        <section className="grid gap-4" aria-label="Job listings">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <p aria-live="polite">Showing {visible.length} of {jobs.length} jobs <span className="text-neutral-400">· Newest first</span></p>
            <button className="text-neutral-300 underline underline-offset-4" onClick={() => setFilters(defaults)}>Clear filters</button>
          </div>
          {!visible.length && (
            <p className="panel p-6 leading-7 text-neutral-300" role="status">
              {!available ? "We couldn’t load verified listings from company boards. Please check back after the next refresh."
                : !jobs.length ? "No India developer openings met the junior criteria in the latest refresh."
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
                <h2 className="mt-3 text-xl font-semibold tracking-tight">{job.title}</h2>
                <p className="mt-1 text-sm text-neutral-400">
                  {job.location}
                  {job.remote && !/\bremote\b/i.test(job.location) && " · Remote"}
                </p>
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

web search: https://headcountlabs.com/docs/pagination-and-cursors/
web search: https://headcountlabs.com/docs/job-filters/
web search: https://headcountlabs.com/docs/getting-started/
web search: 
web search: 
codex
`HEADCOUNT_API_KEY` is absent, so I’ll skip the live Headcount test. The API reports usage across all keys on the account. I’ll check that total before fetching jobs and limit each page to the remaining budget. I’ll also keep Headcount listings out of auto-apply.
exec
/bin/bash -lc 'cat README.md | head -106; cat apps/web/app/snapshot.ts; cat apps/web/next.config.*; cat packages/core/README.md; ls -d /private/tmp/*npm* 2>/dev/null | head; npm config get cache; cat .github/workflows/ci.yml; git status --short' in /Users/mj/Desktop/jobsmith
 succeeded in 1868ms:
# Jobsmith

[Jobsmith](https://jobsmith-roan.vercel.app) · [Browse developer jobs](https://jobsmith-roan.vercel.app/jobs)

Jobsmith helps freshers and junior developers in India find jobs that match
their resume. Each match shows which skills overlap and which are missing.

Search by company, title or skill and filter by role, city and remote work.
Enter comma-separated skills or pick them from the listings. Save, Skip and
Applied are personal notes stored in this browser. Select the same action
again to undo it. Only the official posting link takes you to an application.

## Plans

| Plan | How it works |
| --- | --- |
| Free | Review explained matches and apply yourself on the company board. |
| Basic (paid) | The agent uses your uploaded resume and saved answers to apply on official forms. It records the confirmation state and a tracker entry for each attempt. |
| Advance (planned) | Adds a resume tailored to each job. |

The Basic agent runs separately from the dashboard. It pauses for an unknown
question, CAPTCHA, OTP or login wall. It never guesses or asks for portal
passwords.

## Run locally

Use Node.js 24 or newer. Run these commands from the repository root.

```sh
npm install
npm run typecheck
npm test
npm run worker
npm run dev
```

Open [localhost:3000](http://localhost:3000) or the address printed by Next.js.
Run `npm run worker` whenever you want to refresh [the snapshot](apps/web/data/jobs.json)
from [the curated boards](apps/worker/src/boards.ts). The worker needs network
access. It prints filter counts and exits 1 if any board fails. A partial run
can still publish listings. See [refresh behavior](apps/worker/README.md).

The website reads the snapshot at build time. Run `npm run build` again after
a refresh for a new production build. Vercel builds attempt a refresh
automatically. If only the offline fixture file is present, the website
reports that listings are unavailable and hides test jobs and counts.

The last local run skipped 11 browser tests because Chromium was unavailable.
[Push CI](.github/workflows/ci.yml) installs the Chromium headless shell and
system dependencies before running the tests and building the web app.

## Architecture

| Workspace | Responsibility |
| --- | --- |
| `apps/web` | Next.js, TypeScript and Tailwind landing page and searchable job board |
| `apps/worker` | Fetch, filter, deduplicate and match jobs |
| `apps/agent` | Playwright form filling in isolated browser contexts, with duplicate protection and SQLite tracking |
| `packages/core` | Shared job and profile types, skill matching and plan checks |
| `packages/sources` | Public connectors for Greenhouse, Lever, Ashby, Workable, SmartRecruiters and Recruitee |
| `packages/resume` | ResumeProvider supplies the uploaded resume for Basic |
| `packages/answers` | AnswerProvider resolves profile fields and saved answers |

The provider interfaces let Advance add tailoring without changing the
apply engine. The `bridge/` scripts run development tasks on the laptop.

## Job-source research

On 19 December 2026, the developer tested 6,198 company board identifiers.
Of 5,455 live boards, **646 had jobs in India**. The cleaned boards yielded
11,980 India jobs, including **437 non-senior developer roles**. Only 21
had junior or intern in the title, so a title-only search for those words
would miss many potential matches.

A separate Headcount Labs sample contained **55 clean India junior developer
jobs** with direct company or ATS links and **0 login walls**. Headcount
was part of the research. The current worker uses the six connectors above.

See the [eight-stage evidence pack](EVIDENCE.md), [project plan](docs/PLAN.md)
and [coding rules](AGENTS.md) for the GeeksforGeeks x OpenAI Build with Codex challenge.
import type { JobsSnapshot } from "@jobsmith/core"
import data from "../data/jobs.json"
import { publicSnapshot } from "./jobs/data"

// Import on the server so fixtures never enter the browser's job list.
export const snapshot = publicSnapshot(data as JobsSnapshot)
import type { NextConfig } from "next"

export default {
  transpilePackages: ["@jobsmith/core"],
  devIndicators: false,
} satisfies NextConfig
# Jobsmith core

Shared TypeScript profile types, PlanGate, application tracker and safety
rules belong here. Enforce entitlements, prevent duplicate submissions and
distinguish confirmed applications from attempts that need review.
/private/tmp/jobsmith-npm.SVmKJ85T
/Users/mj/.npm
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
 M bridge/RESULT.md

2026-12-22T14:01:33.836385Z ERROR codex_models_manager::manager: failed to refresh available models: request timed out
web search: 
web search: 
web search: 
web search: 
web search: https://headcountlabs.com/docs/query-language/
web search: https://headcountlabs.com/terms/
web search: https://headcountlabs.com/docs/fields/
exec
/bin/bash -lc "cat apps/worker/README.md; head -95 apps/web/app/page.tsx; cat apps/web/test/jobs.test.ts | head -55; ls -al /private/tmp/jobsmith-npm.SVmKJ85T | head; node -p \"require.resolve('npm',{paths:['/usr/local/lib/node_modules']})\"" in /Users/mj/Desktop/jobsmith
 exited 1 in 232ms:
# Jobsmith worker

From the repository root, use Node.js 24 or newer and run `npm ci`, then
`npm run worker`. The worker reads the public APIs in [boards.ts](src/boards.ts)
without credentials. The file starts with 11 companies across six sources.
The 646-board figure is the historical research total. Add verified India
boards with their source, slug and company name. Each source and slug pair
must be unique. Run `npm run typecheck` and `npm test` for offline checks.

`runPipeline(boards)` accepts a list of source, slug and company records.
It reports each board's raw and listed totals, fetched jobs and failed
boards per source, then totals for public, India, developer, non-senior
and deduplicated listings. A failed board
produces an error. The CLI finishes the other boards and exits 1 if any
failed. Ashby direct-link-only postings stay out of public results.

The filter looks for India in the location or country fields, including
common Indian cities. Remote alone is insufficient. It accepts junior and
unlevelled developer titles and excludes senior titles, level III or higher
and explicit experience minimums of three or more years in titles or
available descriptions. Company, title and location are compared ignoring case
and repeated whitespace. Each group keeps its other postings in
`alternatives` in memory. The website shows the newest representative.

The worker replaces `apps/web/data/jobs.json` atomically. Jobs with no
posting date come last. Board and source counts include successful reads,
even when a board has no matches. A partial refresh with jobs identifies
failed boards. A total failure or partial run without matches preserves the
previous file. A complete run without matches publishes an empty list.
The Vercel prebuild logs board failures and continues with the available file.

For offline testing only, `node apps/worker/test/fixtures.ts` overwrites
the snapshot with synthetic responses marked `fixture`. Public pages
exclude them. Run `npm run worker` with network access for real listings.

Connectors recognize a limited set of skills in titles and descriptions.
Call `match(profile, job)` from `@jobsmith/core` for matched and missing
skills. The score is the rounded percentage of distinct job skills covered
by the profile, or zero when the job has no recognized skills.
import Link from "next/link"
import { Stack } from "./stack"
import { snapshot } from "./snapshot"
import { dateLabel } from "./jobs/data"

const plans = [
  ["Free", "See which skills match each role and which are missing. Apply yourself on the official board."],
  ["Basic", "The agent uses your uploaded resume to fill out official forms and tracks each application with proof."],
  ["Advance", "Get a tailored version of your resume for each role, along with everything in Basic."],
]

export default function Home() {
  return (
    <main className="wrap">
      <section className="grid items-center gap-4 py-10 sm:py-14 lg:grid-cols-[1.15fr_1fr]">
        <div>
          <p className="label mb-6 flex items-center gap-3"><span className="h-px w-7 bg-neutral-500"/>For junior developers in India</p>
          <h1 className="text-[clamp(2.5rem,5.5vw,4.65rem)] leading-[1.04] font-semibold tracking-[-0.065em]">
            Developer jobs,<br/>matched to you.
          </h1>
          <p className="mt-6 max-w-md text-lg leading-7 text-neutral-400">
            Find fresher and junior roles on official company boards. Add your skills to see what matches and what’s missing before you apply.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-5">
            <Link href="/jobs" className="primary gap-4 px-5 py-3 text-base">
              Browse jobs
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M2 9h14m-6-6 6 6-6 6"/></svg>
            </Link>
            <span className="text-sm text-neutral-400">No login required</span>
          </div>
        </div>
        {snapshot?.jobs.length ? (
          <section className="panel px-6 py-5">
            <h2 className="label mb-4">Latest openings</h2>
            {snapshot.jobs.slice(0, 3).map(job => (
              <a key={job.id} className="group block border-t border-neutral-800 py-4"
                href={job.applyUrl} target="_blank" rel="noopener noreferrer">
                <p className="text-sm text-neutral-400">{job.company} · {job.location}</p>
                <p className="mt-1 font-medium group-hover:underline">{job.title} ↗</p>
              </a>
            ))}
            <Link className="text-sm text-neutral-300 hover:underline" href="/jobs">See all {snapshot.jobs.length} jobs →</Link>
          </section>
        ) : <Stack/>}
      </section>
      <section className="border-y border-neutral-800 py-7 text-sm text-neutral-400">
        {snapshot ? (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              {[[snapshot.jobs.length, "Jobs listed"], [snapshot.counts.boardsFetched, "Boards read"],
                [snapshot.counts.sourcesFetched, "Sources reached"]].map(([count, label]) => (
                <p key={label} className="flex items-center gap-4">
                  <strong className="text-4xl font-medium tracking-tighter text-white">{count}</strong>{label}
                </p>
              ))}
            </div>
            <p className="mt-4">Refreshed {dateLabel(snapshot.generatedAt)} · {snapshot.failedBoards.length} of {snapshot.counts.boardsAttempted} boards unavailable</p>
          </>
        ) : <p>Job listings are unavailable until we can refresh the company boards.</p>}
      </section>
      <section id="plans" className="py-16">
        <h2 className="text-3xl font-semibold tracking-tight">Compare plans</h2>
        <div className="mt-7 grid gap-4 md:grid-cols-3">
          {plans.map(([name, detail]) => (
            <article key={name} className="panel p-6">
              <h3 className="flex flex-wrap items-center gap-3 text-xl font-semibold tracking-tight">{name}
                {name !== "Free" && <span className="rounded-full border border-neutral-700 px-2 py-0.5 text-xs font-normal tracking-normal text-neutral-300">{name === "Basic" ? "Paid" : "Coming Soon"}</span>}
              </h3>
              <p className="mt-4 leading-6 text-neutral-400">{detail}</p>
            </article>
          ))}
        </div>
      </section>
      <section id="how" className="border-t border-neutral-800 py-14">
        <h2 className="text-3xl font-semibold tracking-tight">How it works</h2>
        <p className="mt-5 max-w-2xl leading-7 text-neutral-400">
          Enter the skills on your resume, check the match breakdown and choose where to apply.
          Applications go only to official company boards. Jobsmith never asks for portal passwords.
          If the agent encounters an unknown question, CAPTCHA, OTP or login screen, it stops and asks you for help.
        </p>
      </section>
    </main>
  )
}
import assert from "node:assert/strict"
import test from "node:test"
import type { JobsSnapshot, Listing } from "@jobsmith/core"
import { defaults, explain, findJobs, parseSkills, publicSnapshot, readTracker, track } from "../app/jobs/data.ts"
import data from "../data/jobs.json" with { type: "json" }

const first: Listing = {
  id: "greenhouse/example/1", company: "Test A", title: "Front-end Developer", source: "greenhouse",
  externalId: "1", slug: "example", location: "Bengaluru / Pune", skills: ["React", "C++", "SQL"],
  remote: false, applyUrl: "https://example.invalid/1", postedAt: "2026-01-02T00:00:00.000Z",
}
const second = {
  ...first, company: "Test B", title: "Backend Developer Intern", id: "lever/example/1", source: "lever",
  skills: ["Java", "Spring Boot"], location: "Remote, Gurgaon", remote: true, postedAt: "2026-01-04T00:00:00.000Z",
} satisfies Listing
const third = { ...first, id: "third", title: "Software Engineer", skills: [], postedAt: undefined }
const jobs = [first, third, second]

test("the web snapshot has consistent counts, safe links, unique IDs and explicit provenance", () => {
  const snapshot = data as JobsSnapshot
  assert.ok(["live", "fixture"].includes(snapshot.origin))
  assert.ok(Date.parse(snapshot.generatedAt))
  assert.equal(snapshot.jobs.length, snapshot.counts.afterDedupe)
  assert.equal(snapshot.failedBoards.length + snapshot.counts.boardsFetched, snapshot.counts.boardsAttempted)
  assert.equal(new Set(snapshot.jobs.map(job => job.id)).size, snapshot.jobs.length)
  for (const job of snapshot.jobs) {
    assert.ok(job.company && job.title && job.location && job.source && job.id)
    assert.equal(typeof job.remote, "boolean")
    assert.ok(job.skills.every(skill => typeof skill === "string"))
    assert.equal(new URL(job.applyUrl).protocol, "https:")
    if (job.postedAt) assert.equal(new Date(job.postedAt).toISOString(), job.postedAt)
  }
  assert.equal(publicSnapshot({ ...snapshot, origin: "fixture" }), null)
  assert.deepEqual(publicSnapshot({ ...snapshot, origin: "live", jobs: [] })?.jobs, [])
})

test("newest first, undated last, with case-insensitive search over multiple fields", () => {
  assert.deepEqual(findJobs(jobs, defaults, {}), [second, first, third])
  assert.deepEqual(findJobs(jobs, { ...defaults, query: " TEST c++   greenHOUSE " }, {}), [first])
  assert.deepEqual(findJobs(jobs, { ...defaults, query: "spring intern" }, {}), [second])
  assert.deepEqual(findJobs(jobs, { ...defaults, query: "React Java" }, {}), [])
  assert.deepEqual(findJobs([], defaults, {}), [])
})

test("city aliases, role, remote and tracker filters combine without hiding other jobs by default", () => {
  const tracker = track({}, second.id, "Saved")
  assert.deepEqual(findJobs(jobs, { ...defaults, role: "Frontend", city: "Bangalore" }, tracker), [first])
  assert.deepEqual(findJobs(jobs, { ...defaults, city: "Pune", remote: true }, tracker), [])
  assert.deepEqual(findJobs(jobs, { ...defaults, city: "gurugram", role: "Internship", remote: true, status: "Saved" }, tracker), [second])
  assert.deepEqual(findJobs(jobs, { ...defaults, role: "Backend", status: "Applied" }, tracker), [])
  assert.equal(findJobs(jobs, defaults, tracker).length, 3)
})

test("typed skills explain coverage without assigning a score to unknown requirements", () => {
  const skills = parseSkills(" REACT, c++, react, , Spring Boot")
total 0
drwx------   6 mj    wheel   192 Dec 20 16:15 .
drwxrwxrwt  36 root  wheel  1152 Dec 22 15:11 ..
drwxr-xr-x   5 mj    wheel   160 Dec 20 16:15 _cacache
drwxr-xr-x   8 mj    wheel   256 Dec 21 18:58 _logs
-rw-r--r--   1 mj    wheel     0 Dec 20 16:15 _update-notifier-last-checked
drwxr-xr-x   8 mj    wheel   256 Dec 20 16:15 node_modules
node:internal/modules/cjs/loader:1423
  throw err;
  ^

Error: Cannot find module 'npm'
Require stack:
- /Users/mj/Desktop/jobsmith/[eval]
    at Module._resolveFilename (node:internal/modules/cjs/loader:1420:15)
    at require.resolve (node:internal/modules/helpers:163:19)
    at [eval]:1:9
    at runScriptInThisContext (node:internal/vm:219:10)
    at node:internal/process/execution:451:12
    at [eval]-wrapper:6:24
    at runScriptInContext (node:internal/process/execution:449:60)
    at evalFunction (node:internal/process/execution:283:30)
    at evalTypeScript (node:internal/process/execution:295:3)
    at node:internal/main/eval_string:71:3 {
  code: 'MODULE_NOT_FOUND',
  requireStack: [ '/Users/mj/Desktop/jobsmith/[eval]' ]
}

Node.js v24.11.0

web search: https://github.com/porsager/postgres
exec
/bin/bash -lc "which npm; npm root -g; npm cache ls postgres; cat apps/web/scripts/*; ls -l apps/web; head -40 apps/web/next.config.ts; rg 'cli.ts|--prebuild'" in /Users/mj/Desktop/jobsmith
 succeeded in 3408ms:
/Users/mj/.nvm/versions/node/v24.11.0/bin/npm
/Users/mj/.nvm/versions/node/v24.11.0/lib/node_modules
make-fetch-happen:request-cache:https://registry.npmjs.org/postgres
make-fetch-happen:request-cache:https://registry.npmjs.org/postgres/-/postgres-3.4.7.tgz
cat: apps/web/scripts/*: No such file or directory
total 40
-rw-r--r--  1 mj  staff  235 Dec 20 16:07 README.md
drwxr-xr-x  9 mj  staff  288 Dec 22 15:06 app
drwxr-xr-x  3 mj  staff   96 Dec 22 18:03 data
-rw-r--r--  1 mj  staff  288 Dec 20 16:57 next-env.d.ts
-rw-r--r--  1 mj  staff  145 Dec 20 16:57 next.config.ts
-rw-r--r--  1 mj  staff  463 Dec 22 18:03 package.json
drwxr-xr-x  3 mj  staff   96 Dec 22 15:07 test
-rw-r--r--  1 mj  staff  528 Dec 20 16:57 tsconfig.json
import type { NextConfig } from "next"

export default {
  transpilePackages: ["@jobsmith/core"],
  devIndicators: false,
} satisfies NextConfig
EVIDENCE.md:  `worker` script already ran `node apps/worker/src/cli.ts`. Documented
apps/worker/src/cli.ts:const prebuild = process.argv.includes("--prebuild")
package.json:    "worker": "node apps/worker/src/cli.ts",
bridge/RESULT.md:  `worker` script already ran `node apps/worker/src/cli.ts`. Documented
bridge/RESULT.md:    "worker": "node apps/worker/src/cli.ts",
bridge/RESULT.md:apps/worker/src/cli.ts
bridge/RESULT.md:const prebuild = process.argv.includes("--prebuild")
bridge/RESULT.md:/bin/bash -lc "which npm; npm root -g; npm cache ls postgres; cat apps/web/scripts/*; ls -l apps/web; head -40 apps/web/next.config.ts; rg 'cli.ts|--prebuild'" in /Users/mj/Desktop/jobsmith

web search: 
web search: https://headcountlabs.com/license/
exec
/bin/bash -lc 'set -e
work=$(mktemp -d /private/tmp/jobsmith-postgres.XXXXXXXX)
echo "$work"
node --input-type=commonjs - "$work" <<'"'NODE'
const cache=require(process.execPath.replace('/bin/node','/lib/node_modules/npm/node_modules/cacache'))
async function copy() {
for(const url of ['postgres','postgres/-/postgres-3.4.7.tgz']) {
 const key='make-fetch-happen:request-cache:https://registry.npmjs.org/'+url
 const {data,metadata}=await cache.get(process.env.HOME+'/.npm/_cacache',key)
 await cache.put(process.argv[2]+'/_cacache',key,data,{metadata})
}}
copy()
NODE
npm install --prefix \""'$work" --cache "$work" --offline --no-audit --no-fund --ignore-scripts postgres@3.4.7
cat "$work/package-lock.json"' in /Users/mj/Desktop/jobsmith
 succeeded in 1678ms:
/private/tmp/jobsmith-postgres.fR23Fdsj

added 1 package in 1s
{
  "name": "jobsmith-postgres.fR23Fdsj",
  "lockfileVersion": 3,
  "requires": true,
  "packages": {
    "": {
      "dependencies": {
        "postgres": "^3.4.7"
      }
    },
    "node_modules/postgres": {
      "version": "3.4.7",
      "resolved": "https://registry.npmjs.org/postgres/-/postgres-3.4.7.tgz",
      "integrity": "sha512-Jtc2612XINuBjIl/QTWsV5UvE8UHuNblcO3vVADSrKsrc6RqGX6lOW1cEo3CM2v0XG4Nat8nI+YM7/f26VxXLw==",
      "license": "Unlicense",
      "engines": {
        "node": ">=12"
      },
      "funding": {
        "type": "individual",
        "url": "https://github.com/sponsors/porsager"
      }
    }
  }
}

exec
/bin/bash -lc "rg -n '\\bSource\\b|Job\\[\"source\"\\]' packages apps --glob '*.ts'; cat /private/tmp/jobsmith-postgres.fR23Fdsj/node_modules/postgres/types/index.d.ts | grep -E 'unsafe|end\\(' | head; cat apps/worker/src/cli.ts; cat packages/core/package.json" in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
apps/worker/src/pipeline.ts:1:import type { CompanySlug, Job, JobsSnapshot, Source, SourceConnector } from "@jobsmith/core"
apps/worker/src/pipeline.ts:8:  connectors: Record<Source, SourceConnector> = {
apps/worker/src/pipeline.ts:17:  const sources = new Map<Source, { fetched: number, failed: number }>()
apps/worker/src/pipeline.ts:18:  const successful = new Set<Source>()
apps/agent/src/index.ts:30:  const hosts: Record<Job["source"], string[]> = {
packages/sources/src/connector.ts:1:import type { CompanySlug, FetchResult, Job, Source, SourceConnector } from "@jobsmith/core"
packages/sources/src/connector.ts:8:  source: Source
apps/worker/test/fixtures.ts:1:import type { CompanySlug, Source, SourceConnector } from "@jobsmith/core"
apps/worker/test/fixtures.ts:6:const responses: Record<Source, SourceConnector> = {
packages/core/src/index.ts:1:export type Source = "greenhouse" | "lever" | "ashby" | "workable" | "smartrecruiters" | "recruitee"
packages/core/src/index.ts:4:  source: Source
packages/core/src/index.ts:55:  readonly source: Source
    unsafe<T extends any[] = (Row & Iterable<Row>)[]>(query: string, parameters?: (ParameterOrJSON<TTypes[keyof TTypes]>)[] | undefined, queryOptions?: UnsafeQueryOptions | undefined): PendingQuery<T>;
    end(options?: { timeout?: number | undefined } | undefined): Promise<void>;
import { runPipeline } from "./pipeline.ts"
import { publish, snapshot } from "./snapshot.ts"

// Local builds and CI read the checked-in file without contacting any boards.
const prebuild = process.argv.includes("--prebuild")
if (!prebuild || process.env.VERCEL === "1") {
  const result = await runPipeline()
  const written = await publish(snapshot(result, "live"))
  console.log(written ? "Wrote apps/web/data/jobs.json" : "Refresh unavailable. Kept the previous snapshot.")
  if (result.errors.length && !prebuild) process.exitCode = 1
}
{
  "name": "@jobsmith/core",
  "private": true,
  "type": "module",
  "exports": {
    ".": "./src/index.ts",
    "./tracker": "./src/tracker.ts"
  }
}

codex
Headcount supports a first-seen timestamp, and its pagination cursors require a fixed page size. I’ll save progress between runs, stop before a page would exceed the cap, and retain recent Headcount matches so an empty incremental refresh won’t remove them. The storage adapters will share the same queries so local tests exercise the SQL used for Postgres.
exec
/bin/bash -lc 'set -eo pipefail
work=/private/tmp/jobsmith-postgres.fR23Fdsj
cp -R "$work/node_modules/postgres" node_modules/
npm install --save-exact --package-lock-only --ignore-scripts --offline --cache "$work" --no-fund --no-audit -w @jobsmith/core postgres@3.4.7
git diff --stat -- package-lock.json packages/core/package.json
cat packages/core/package.json
npm run typecheck && npm test | tail -12' in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc 'git diff -- package-lock.json; cat apps/web/tsconfig.json' in /Users/mj/Desktop/jobsmith
 succeeded in 15ms:
diff --git a/package-lock.json b/package-lock.json
index 258d42c..bbf059f 100644
--- a/package-lock.json
+++ b/package-lock.json
@@ -1083,6 +1083,7 @@
       "integrity": "sha512-K8uWpJc4teiuOPdiP1umjeA9rGMgVPiXuoL66fcS1QlwBT1WMqY8PORmub9FadopIs+RCW6siYEs7Lpq+vDlog==",
       "dev": true,
       "license": "MIT",
+      "peer": true,
       "dependencies": {
         "csstype": "^3.2.2"
       }
@@ -1644,11 +1645,25 @@
         "node": "^10 || ^12 || >=14"
       }
     },
+    "node_modules/postgres": {
+      "version": "3.4.7",
+      "resolved": "https://registry.npmjs.org/postgres/-/postgres-3.4.7.tgz",
+      "integrity": "sha512-Jtc2612XINuBjIl/QTWsV5UvE8UHuNblcO3vVADSrKsrc6RqGX6lOW1cEo3CM2v0XG4Nat8nI+YM7/f26VxXLw==",
+      "license": "Unlicense",
+      "engines": {
+        "node": ">=12"
+      },
+      "funding": {
+        "type": "individual",
+        "url": "https://github.com/sponsors/porsager"
+      }
+    },
     "node_modules/react": {
       "version": "19.3.1",
       "resolved": "https://registry.npmjs.org/react/-/react-19.3.1.tgz",
       "integrity": "sha512-QNhWdt7nrgVWWQG58QuGsAR3jv3Hbe4mb4vz7w2csnHavciZJgda1CPNaldF6eVxv90ud3jUXpKlHL69gO38yw==",
       "license": "MIT",
+      "peer": true,
       "engines": {
         "node": ">=0.10.0"
       }
@@ -1658,6 +1673,7 @@
       "resolved": "https://registry.npmjs.org/react-dom/-/react-dom-19.3.1.tgz",
       "integrity": "sha512-Y0bARz53lhEC1NMCASs0/j+faB/zqt3R8hpvg1e8+61ZVJ4UL0UdC4cBbXfZMcIuhrfgeILTLe+ZeBCavQPtKQ==",
       "license": "MIT",
+      "peer": true,
       "dependencies": {
         "scheduler": "^0.28.0"
       },
@@ -1821,7 +1837,10 @@
       }
     },
     "packages/core": {
-      "name": "@jobsmith/core"
+      "name": "@jobsmith/core",
+      "dependencies": {
+        "postgres": "3.4.7"
+      }
     },
     "packages/resume": {
       "name": "@jobsmith/resume",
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

 succeeded in 29895ms:

up to date in 2s
 package-lock.json          | 21 ++++++++++++++++++++-
 packages/core/package.json |  3 +++
 2 files changed, 23 insertions(+), 1 deletion(-)
{
  "name": "@jobsmith/core",
  "private": true,
  "type": "module",
  "exports": {
    ".": "./src/index.ts",
    "./tracker": "./src/tracker.ts"
  },
  "dependencies": {
    "postgres": "3.4.7"
  }
}

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web


> typecheck
> tsc --noEmit

✔ a nested transport error identifies the failed lookup (0.5283ms)
✔ all connectors surface HTTP errors and Retry-After (2.040297ms)
✔ invalid boards fail before fetching and malformed postings keep their row number (1.879202ms)
✔ network, JSON, shape and unsafe URL errors cannot look like empty boards (15.035023ms)
ℹ tests 51
ℹ suites 0
ℹ pass 40
ℹ fail 0
ℹ cancelled 0
ℹ skipped 11
ℹ todo 0
ℹ duration_ms 3732.266826

exec
/bin/bash -lc "set -o pipefail
mkdir -p packages/core/migrations
cat > .env.example <<'EOF'
HEADCOUNT_API_KEY=
HEADCOUNT_MONTHLY_CAP=
DATABASE_URL=
EOF
printf '\\n.jobsmith/\\n' >> .gitignore
node --input-type=commonjs <<'NODE'
const fs=require('fs'), p='packages/core/package.json', c=require('./'+p)
c.exports['./storage']='./src/storage.ts'
fs.writeFileSync(p,JSON.stringify(c,null,2)+'\\n')
const l=JSON.parse(fs.readFileSync('package-lock.json'))
for(const name of ['@types/react','react','react-dom'])delete l.packages['node_modules/'+name].peer
fs.writeFileSync('package-lock.json',JSON.stringify(l,null,2)+'\\n')
NODE
cat > packages/core/migrations/001_initial.sql <<'SQL'
-- Apply manually on Postgres. The local SQLite adapter uses the same schema.
CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY NOT NULL,
  data TEXT NOT NULL,
  last_seen_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY NOT NULL,
  auth_subject TEXT NOT NULL UNIQUE,
  plan TEXT NOT NULL CHECK (plan IN ('free', 'basic', 'advance')),
  active BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS profiles (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id),
  data TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS applications (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id),
  job_id TEXT NOT NULL REFERENCES jobs(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, job_id)
);

CREATE TABLE IF NOT EXISTS tracker (
  run_id TEXT PRIMARY KEY NOT NULL,
  application_id TEXT NOT NULL REFERENCES applications(id),
  state TEXT NOT NULL CHECK (state IN ('submitted', 'unconfirmed', 'failed', 'paused')),
  outcome TEXT NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS tracker_history ON tracker(application_id, recorded_at);
SQL
cat > packages/core/src/storage.ts <<'TS'
import { readFileSync } from \"node:fs\"
import { DatabaseSync } from \"node:sqlite\"
import postgres from \"postgres\"
import type { Job, PlanGate, Profile } from \"./index.ts\"
import type { ApplicationKey, Outcome } from \"./tracker.ts\"

export type StoredJob = Job & { id: string; alternatives: readonly Job[] }
export type User = { id: string; authSubject: string } & NonNullable<Parameters<PlanGate>[0]>
export type StoredProfile = Profile & { resumeRef?: string }
export type StoredApplication = ApplicationKey & { id: string }
export type TrackerEntry = { runId: string; outcome: Outcome }

export interface Storage {
  saveJob(job: StoredJob, lastSeenAt: string): Promise<void>
  getJob(id: string): Promise<StoredJob | null>
  saveUser(user: User): Promise<void>
  getUser(id: string): Promise<User | null>
  saveProfile(profile: StoredProfile): Promise<void>
  getProfile(userId: string): Promise<StoredProfile | null>
  createApplication(application: StoredApplication): Promise<void>
  getApplication(key: ApplicationKey): Promise<StoredApplication | null>
  appendTracker(applicationId: string, entry: TrackerEntry): Promise<void>
  history(applicationId: string): Promise<TrackerEntry[]>
  close(): Promise<void>
}

type Query = (statement: string, values: string[]) => Promise<readonly Record<string, unknown>[]>

// Statements are fixed here. All caller values, including serialized objects, are bound separately.
function repository(query: Query, close: Storage[\"close\"]): Storage {
  return {
    async saveJob(job, lastSeenAt) {
      await query("'`INSERT INTO jobs (id, data, last_seen_at) VALUES ($1, $2, $3)
        ON CONFLICT (id) DO UPDATE SET data = excluded.data, last_seen_at = excluded.last_seen_at`,
        [job.id, JSON.stringify(job), lastSeenAt])
    },
    async getJob(id) {
      const [row] = await query("SELECT data FROM jobs WHERE id = $1", [id])
      return row ? JSON.parse(String(row.data)) : null
    },
    async saveUser(user) {
      await query(`INSERT INTO users (id, auth_subject, plan, active) VALUES ($1, $2, $3, $4)
        ON CONFLICT (id) DO UPDATE SET plan = excluded.plan, active = excluded.active`,
        [user.id, user.authSubject, user.plan, user.active ? "1" : "0"])
    },
    async getUser(id) {
      const [row] = await query("SELECT auth_subject, plan, active FROM users WHERE id = $1", [id])
      return row ? { id, authSubject: String(row.auth_subject), plan: row.plan as User["plan"],
        active: row.active === true || row.active === 1 } : null
    },
    async saveProfile(profile) {
      await query(`INSERT INTO profiles (user_id, data) VALUES ($1, $2)
        ON CONFLICT (user_id) DO UPDATE SET data = excluded.data, updated_at = CURRENT_TIMESTAMP`,
        [profile.userId, JSON.stringify(profile)])
    },
    async getProfile(userId) {
      const [row] = await query("SELECT data FROM profiles WHERE user_id = $1", [userId])
      return row ? JSON.parse(String(row.data)) : null
    },
    async createApplication({ id, userId, jobId }) {
      await query("INSERT INTO applications (id, user_id, job_id) VALUES ($1, $2, $3)", [id, userId, jobId])
    },
    async getApplication({ userId, jobId }) {
      const [row] = await query("SELECT id FROM applications WHERE user_id = $1 AND job_id = $2", [userId, jobId])
      return row ? { id: String(row.id), userId, jobId } : null
    },
    async appendTracker(applicationId, { runId, outcome }) {
      if (outcome.state === "submitted" && !outcome.confirmation.trim()) throw new Error("Missing confirmation")
      await query("INSERT INTO tracker (run_id, application_id, state, outcome) VALUES ($1, $2, $3, $4)",
        [runId, applicationId, outcome.state, JSON.stringify(outcome)])
    },
    async history(applicationId) {
      const rows = await query(`SELECT run_id, outcome FROM tracker
        WHERE application_id = $1 ORDER BY recorded_at, run_id`, [applicationId])
      return rows.map(row => ({ runId: String(row.run_id), outcome: JSON.parse(String(row.outcome)) }))
    },
    close,
  }
}

export function localStorage(path = ":memory:"): Storage {
  const db = new DatabaseSync(path, { enableForeignKeyConstraints: true })
  db.exec(readFileSync(new URL("../migrations/001_initial.sql", import.meta.url), "utf8"))
  return repository(async (sql, args) => db.prepare(sql.replace(/'"\\"'$'"\\d+/g, \"?\")).all(...args),
    async () => db.close())
}

export function openStorage(localPath?: string): Storage {
  const url = process.env.DATABASE_URL?.trim()
  if ("'!url) return localStorage(localPath)
  // Postgres.js connects lazily. Never migrate an external database from a worker.
  const sql = postgres(url, { max: 2, connect_timeout: 10, prepare: false })
  return repository(async (statement, values) => sql.unsafe(statement, values), () => sql.end())
}
TS
cat > packages/core/test/storage.test.ts <<'"'TS'
import assert from \"node:assert/strict\"
import { mkdtempSync, rmSync } from \"node:fs\"
import { tmpdir } from \"node:os\"
import { join } from \"node:path\"
import test from \"node:test\"
import { localStorage, type StoredJob } from \"@jobsmith/core/storage\"

const job: StoredJob = {
  id: \"lever/test/1\", company: \"O'Brien\", source: \"lever\", slug: \"test\", externalId: \"1\",
  title: \"Developer\", location: \"Pune\", description: \"Java\", skills: [\"Java\"],
  applyUrl: \"https://jobs.lever.co/test/1\", alternatives: [],
}

test(\"storage round-trips jobs, profiles and entitlements and enforces unique application proof\", async t => {
  const store = localStorage()
  t.after(() => store.close())
  const user = { id: \"u\", authSubject: \"sub\", plan: \"basic\", active: true } as const
  const profile = { userId: user.id, skills: [\"SQL\"], resumeRef: \"private/resume\" }
  const app = { userId: user.id, jobId: job.id, id: \"a\" }
  assert.equal(await store.getJob(job.id), null)
  await assert.rejects(store.saveProfile(profile))
  await store.saveUser(user)
  assert.deepEqual(await store.getUser(user.id), user)
  await store.saveUser({ ...user, active: false })
  assert.equal((await store.getUser(user.id))?.active, false)
  await store.saveProfile(profile)
  assert.deepEqual(await store.getProfile(user.id), profile)
  await assert.rejects(store.createApplication(app))
  await store.saveJob(job, new Date().toISOString())
  await store.createApplication(app)
  assert.deepEqual(await store.getApplication(app), app)
  await assert.rejects(store.createApplication({ ...app, id: \"duplicate\" }))
  const entry = { runId: \"r\", outcome: { state: \"submitted\", confirmation: \"received\" } } as const
  await assert.rejects(store.appendTracker(app.id, { ...entry, outcome: { state: \"submitted\", confirmation: \" \" } }))
  await store.appendTracker(app.id, entry)
  await assert.rejects(store.appendTracker(app.id, entry))
  assert.deepEqual(await store.history(app.id), [entry])
  assert.deepEqual(await store.history(\"other\"), [])
})

test(\"file storage persists job replacements across a restart\", async t => {
  const dir = mkdtempSync(join(tmpdir(), \"storage-\"))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, \"jobs.sqlite\")
  const first = localStorage(path)
  await first.saveJob(job, new Date().toISOString())
  const changed = { ...job, title: \"Developer I\" }
  await first.saveJob(changed, new Date().toISOString())
  await first.close()
  const second = localStorage(path)
  t.after(() => second.close())
  assert.deepEqual(await second.getJob(job.id), changed)
})
TS
npm run typecheck & checker="'$!
npm test | grep -E '"'"'^✖|''^ℹ|''^  (Error|Assertion|TypeError)|actual:|expected:|''^not ok'"' ; wait \""'$checker"' in /Users/mj/Desktop/jobsmith
 succeeded in 10487ms:

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web

ℹ tests 53
ℹ suites 0
ℹ pass 42
ℹ fail 0
ℹ cancelled 0
ℹ skipped 11
ℹ todo 0
ℹ duration_ms 2351.173188

> typecheck
> tsc --noEmit


codex
The storage tests passed for all five tables, including duplicate application rejection, confirmation checks, and reopening a local file. I’ll now add Headcount parsing and link classification, with fixtures for missing fields, login walls, and quota stops.
exec
/bin/bash -lc 'cat packages/core/package.json; cat apps/worker/src/jobs.ts; git status --short' in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
{
  "name": "@jobsmith/core",
  "private": true,
  "type": "module",
  "exports": {
    ".": "./src/index.ts",
    "./tracker": "./src/tracker.ts",
    "./storage": "./src/storage.ts"
  },
  "dependencies": {
    "postgres": "3.4.7"
  }
}
import type { Job, JobList } from "@jobsmith/core"

const india = /\b(?:india|bengaluru|bangalore|hyderabad|pune|chennai|mumbai|delhi|noida|gurugram|gurgaon|kolkata|ahmedabad|kochi|cochin|trivandrum|thiruvananthapuram|jaipur|chandigarh|indore|coimbatore|bhubaneswar|mysuru|mysore|nagpur|lucknow|surat|mohali|vadodara|visakhapatnam|karnataka|maharashtra|tamil nadu|telangana|kerala|uttar pradesh|haryana|gujarat)\b/i
const developer = /\b(?:developers?|programmer|sde|swe|software (?:development )?(?:engineer|engineering intern|intern))\b/i
const specialty = /\b(?:front[ -]?end|back[ -]?end|full[ -]?stack|web|mobile|android|ios|platform|application|product|java|python|react|node\.js) (?:engineer|intern)\b/i
const senior = /\b(?:sr|senior|lead|staff|principal|architect|manager|director|head|vp|distinguished|expert|mid[ -]?level)\b/i
const higherLevel = /\b(?:sde|swe|engineer|developer)[\s-]*(?:iii|iv|v|[3-9])\b/i
const unrelated = /\b(?:business develop(?:er|ment)|sales|recruiter|advocate|developer relations|technical writer|tester)\b/i

function inIndia({ location, countries }: Job) {
  // A suffix like Indianapolis, IN is ambiguous.
  return india.test(location) || /^(?:remote\s*[-/]\s*)?IN$/i.test(location.trim())
    || countries?.some(country => /^(?:in|ind|india)$/i.test(country))
}

function normalizeTitle(title: string) {
  return title.replace(/\b(sde|swe)([1-9])\b/gi, "$1 $2").replace(/\s+/g, " ")
}

function isDeveloper(title: string) {
  const role = normalizeTitle(title)
  return (developer.test(role) || specialty.test(role)) && !unrelated.test(role)
}

function nonSenior({ title, description }: Job) {
  const role = normalizeTitle(title)
  if (senior.test(role) || higherLevel.test(role)) return false
  const years = role.match(/\b(\d+)(?:\s*(?:[-–—]|to)\s*\d+)?\s*\+?\s*(?:years?|yrs?)\b/i)
  if (years && Number(years[1]) >= 3) return false
  // Require an experience context to avoid company ages and graduation dates.
  const experience = /\b(\d+)(?:\s*(?:[-–—]|to)\s*\d+)?\s*\+?\s*(?:years?|yrs?)\b['’]?\s+(?:of\s+)?(?:[\w-]+\s+){0,4}experience\b/gi
  for (const requirement of description.matchAll(experience)) {
    if (Number(requirement[1]) >= 3) return false
  }
  return true
}

export function filterStages(input: readonly Job[]) {
  const local = input.filter(inIndia)
  const developers = local.filter(job => isDeveloper(job.title))
  return { india: local.length, developers: developers.length, jobs: developers.filter(nonSenior) }
}

export function filterJobs(input: readonly Job[]): JobList {
  const { jobs } = filterStages(input)
  return { jobs, before: input.length, after: jobs.length }
}

function canonical(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ")
}

// Group for display only. Distinct postings can share a title and location.
export function dedupeJobs(input: readonly Job[]) {
  const groups = new Map<string, Job & { alternatives: Job[] }>()
  for (const job of input) {
    const key = JSON.stringify([job.company, job.title, job.location].map(canonical))
    const group = groups.get(key)
    if (group) group.alternatives.push(job)
    else groups.set(key, { ...job, alternatives: [] })
  }
  return { jobs: [...groups.values()], before: input.length, after: groups.size }
}
 M .gitignore
 M bridge/RESULT.md
 M package-lock.json
 M packages/core/package.json
?? .env.example
?? packages/core/migrations/
?? packages/core/src/storage.ts
?? packages/core/test/storage.test.ts

2026-12-22T14:06:08.844027Z ERROR codex_models_manager::manager: failed to refresh available models: request timed out
exec
/bin/bash -lc "set -o pipefail
node --input-type=commonjs <<'NODE'
const fs = require('fs')
function change(file, fn){fs.writeFileSync(file,fn(fs.readFileSync(file,'utf8')))}
change('packages/core/src/index.ts',s=>s.replace('type Source =','type BoardSource =').replace('export interface CompanySlug {\\n  source: Source','export type Source = BoardSource | \"headcount\"\\n\\nexport interface CompanySlug {\\n  source: BoardSource').replace('extends CompanySlug {','extends Omit<CompanySlug, \"source\"> {\\n  source: Source\\n  linkType?: \"direct-ats\" | \"company-site\" | \"login-wall\"\\n  attribution?: { text: string; link: string }').replace('interface SourceConnector {\\n  readonly source: Source\\n  fetchJobs(board: CompanySlug): Promise<FetchResult>','interface SourceConnector<Input = CompanySlug, Result extends FetchResult = FetchResult> {\\n  readonly source: Input extends CompanySlug ? BoardSource : Source\\n  fetchJobs(input: Input): Promise<Result>'))
change('packages/sources/src/connector.ts',s=>s.replace('Job, Source,','Job, BoardSource,').replace('source: Source','source: BoardSource').replace('function normalizeJob(board: CompanySlug','export function normalizeJob(board: Pick<Job, \"source\" | \"company\" | \"slug\">'))
for (const f of ['apps/worker/src/pipeline.ts','apps/worker/test/fixtures.ts'])change(f,s=>s.replace(/\\bSource\\b/g,'BoardSource'))
change('apps/agent/src/index.ts',s=>s.replace('    greenhouse: [','    headcount: [], // Aggregated links are for manual review only.\\n    greenhouse: ['))
change('apps/web/app/jobs/data.ts',s=>s.replace('workable: \"Workable\",','headcount: \"Headcount Labs\", workable: \"Workable\",'))
change('apps/worker/src/jobs.ts',s=>{
const cut=s.indexOf('export function filterJobs')
fs.writeFileSync('packages/core/src/eligibility.ts',s.slice(0,cut).trimEnd().replace('Job, JobList','Job').replace('@jobsmith/core','./index.ts')+'\\n')
return 'import type { Job, JobList } from \"@jobsmith/core\"\\nimport { filterStages } from \"@jobsmith/core/eligibility\"\\nexport { filterStages }\\n\\n'+s.slice(cut)
})
change('packages/core/package.json',s=>s.replace('\"./storage\":','\"./eligibility\": \"./src/eligibility.ts\",\\n    \"./storage\":'))
NODE
cat > packages/sources/src/headcount-links.ts <<'TS'
import type { BoardSource, Job } from \"@jobsmith/core\"

type Link = {
  type: NonNullable<Job[\"linkType\"]>
  board?: { source: BoardSource; slug: string }
}

// Classify supplied links only. Never visit a page to see if it asks for a login.
export function classifyLink(href: string): Link | null {
  const url = URL.parse(href)
  if ("'!url || url.protocol !== "https:" || url.username || url.password || url.port) return null
  const host = url.hostname
  if (/(''^|'"\\.)(linkedin\\.com|naukri\\.com|internshala\\.com|indeed\\.com|glassdoor\\.com)"'$/.test(host)
    || /''^(login|auth|accounts|signin|sso)'"\\./.test(host)
    || /(?:"'^|['"\\/?.#=&_-])(?:log-?in|sign-?in|auth|sso|register)(?:"'$|['"\\/?.#=&_-])/i.test(
      decodeURIComponent(url.pathname + url.search + url.hash))) return { type: \"login-wall\" }

  const [, first, second, third] = url.pathname.split(\"/\")
  const tenant = host.match(/"'^([a-z0-9-]+)'"\\.recruitee\\.com"'$/)?.[1]
  let source: BoardSource | undefined
  if (/''^(?:boards|job-boards)(?:'"\\.eu)?\\.greenhouse\\.io"'$/.test(host) && second === "jobs" && third) source = "greenhouse"
  if (/''^jobs(?:'"\\.eu)?\\.lever\\.co"'$/.test(host) && second) source = "lever"
  if (host === "jobs.ashbyhq.com" && second) source = "ashby"
  if (host === "apply.workable.com" && second === "j" && third) source = "workable"
  if (host === "jobs.smartrecruiters.com" && second) source = "smartrecruiters"
  if (tenant && first === "o" && second) source = "recruitee"
  const slug = tenant ?? first
  if (source && slug && /''^['"\\w-][\\w.-]*"'$/.test(slug)) {
    return { type: "direct-ats", board: { source, slug } }
  }
  return { type: "company-site" }
}
TS
cat > packages/sources/src/headcount.ts <<'"'TS'
import { setTimeout as sleep } from \"node:timers/promises\"
import type { CompanySlug, FetchResult, Job, SourceConnector } from \"@jobsmith/core\"
import { filterStages } from \"@jobsmith/core/eligibility\"
import { locations, normalizeJob, optionalText, postingInfo, record, required } from \"./connector.ts\"
import { classifyLink } from \"./headcount-links.ts\"

export interface Window {
  since: string
  until: string
  cursor?: string
  limit?: number
}

function counters() {
  return {
    records: 0, monthlyUsed: 0, cap: 0, invalid: 0, loginWalls: 0, directAts: 0, companySites: 0,
    india: 0, developers: 0, discovered: 0,
  }
}

export type HeadcountResult = FetchResult & {
  usage: ReturnType<typeof counters>
  boards: CompanySlug[]
  stopped: boolean
  resume?: Window
}

function value(field: unknown) {
  const wrapped = record(field ?? {})
  return wrapped.state === \"known\" || wrapped.state === \"derived\" ? wrapped.value : undefined
}

function parse(raw: unknown, boards: Map<string, CompanySlug>): Job | null {
  const row = record(raw)
  if (row.currentness "'!== "current" || row.stale || !Array.isArray(row.locations) || !Array.isArray(row.postings)) return null
  const places = row.locations.map(value).filter(Boolean).map(record)
  const local = places.filter(place => place.country === "IN")
  const location = locations((local.length ? local : places).map(place => place.city), places.map(place => place.country))
  const company = required(value(row.employer_name), "employer")
  const title = required(value(row.title), "title")
  const externalId = required(row.job_id, "job ID")
  let best: Job | undefined
  for (const item of row.postings) {
    const post = record(item)
    const check = record(post.latest_application_check ?? {})
    if (post.posting_status !== "listed" || check.result === "closed" || check.result === "broken") continue
    const applyUrl = optionalText(value(post.application_url)) || optionalText(value(post.posting_url))
    const link = classifyLink(applyUrl)
    if (!link) continue
    const credit = record(post.attribution ?? {})
    let attribution: Job["attribution"]
    if (credit.required === true) {
      const url = URL.parse(optionalText(credit.link))
      if (url?.protocol !== "https:" || !optionalText(credit.text)) continue
      attribution = { text: required(credit.text, "credit"), link: url.href }
    }
    if (link.board) boards.set(link.board.source + "/" + link.board.slug.toLowerCase(), { ...link.board, company })
    if (best?.linkType === "direct-ats" || (best?.linkType === "company-site" && link.type !== "direct-ats")) continue
    best = normalizeJob({ source: "headcount", slug: "india", company }, {
      externalId, title, ...location, description: optionalText(value(row.description)),
      ...postingInfo(post.source_posted_at, value(row.work_arrangement)),
      applyUrl, linkType: link.type, attribution,
    })
  }
  return best ?? null
}

function readNumber(response: Response, name: string) {
  const text = response.headers.get("X-Data-Records-" + name)
  if (!text || !/''^'"\\d+"'$/.test(text) || !Number.isSafeInteger(Number(text))) throw new Error("Missing usage")
  return Number(text)
}

export function headcount(request: typeof fetch = fetch, pause = () => sleep(1000)):
    SourceConnector<Window, HeadcountResult> {
  return {
    source: "headcount",
    async fetchJobs(window) {
      const key = process.env.HEADCOUNT_API_KEY?.trim()
      const usage = counters()
      const boards = new Map<string, CompanySlug>()
      const fail = (error: string, response?: Response): HeadcountResult => ({
        ok: false, error, status: response?.status, retryAfter: response?.headers.get("retry-after") ?? undefined,
        usage, boards: [], stopped: false,
      })
      if (!key) return fail("HEADCOUNT_API_KEY is absent")
      const cap = process.env.HEADCOUNT_MONTHLY_CAP?.trim() || "50000"
      if (!/''^'"\\d+"'$/.test(cap) || Number(cap) > 100_000) return fail("Invalid HEADCOUNT_MONTHLY_CAP")
      usage.cap = Number(cap)
      const params = new URLSearchParams({
        country: "IN", currentness: "current", stale: "false", posting_status: "listed",
        title_advanced: '"'developer OR programmer OR \"software engineer\" OR \"software development\" OR SDE OR SWE OR frontend OR backend OR \"full stack\" OR \"software intern\" OR \"software engineering\" OR \"mobile engineer\"',
        first_seen_since: window.since, first_seen_until: window.until,
      })
      const get = (path: string) => request(\"https://api.headcountlabs.com/v1/jobs\" + path + \"?\" + params, {
        headers: { Authorization: \"Bearer \" + key }, redirect: \"error\", signal: AbortSignal.timeout(30_000),
      })
      const jobs: Job[] = []
      let cursor = window.cursor
      let limit = window.limit
      try {
        // Counts are free. Account usage covers previous runs and other keys, even on a fresh worker.
        const count = await get(\"/count\")
        if ("'!count.ok) return fail("Headcount count HTTP " + count.status, count)
        usage.monthlyUsed = readNumber(count, "Used")
        let remaining = Math.min(usage.cap - usage.monthlyUsed, readNumber(count, "Remaining"))
        limit ??= Math.min(250, remaining)
        const seen = new Set<string>()
        while (limit > 0 && limit <= remaining) {
          params.set("limit", String(limit))
          if (cursor) {
            if (seen.has(cursor)) return fail("Repeated Headcount cursor")
            seen.add(cursor)
            params.set("cursor", cursor)
          }
          await pause()
          const response = await get("")
          if (!response.ok) return fail("Headcount HTTP " + response.status, response)
          const body = record(await response.json())
          if (!Array.isArray(body.data)) return fail("Invalid Headcount page")
          usage.records += body.data.length
          if (body.data.length > limit || readNumber(response, "Charged") !== body.data.length) {
            return fail("Unexpected Headcount record count")
          }
          usage.monthlyUsed = Math.max(usage.monthlyUsed + body.data.length, readNumber(response, "Used"))
          remaining = Math.min(usage.cap - usage.monthlyUsed, readNumber(response, "Remaining"))
          for (const row of body.data) {
            let job: Job | null
            try { job = parse(row, boards) } catch { job = null }
            if (!job) usage.invalid++
            else if (job.linkType === "login-wall") usage.loginWalls++
            else {
              if (job.linkType === "direct-ats") usage.directAts++
              else usage.companySites++
              jobs.push(job)
            }
          }
          if (body.next_cursor === null) {
            cursor = undefined
            break
          }
          if (!body.data.length) return fail("Empty Headcount page with cursor")
          cursor = required(body.next_cursor, "cursor")
        }
        const filtered = filterStages(jobs)
        usage.india = filtered.india
        usage.developers = filtered.developers
        usage.discovered = boards.size
        const stopped = !!cursor || limit <= 0
        return {
          ok: true, jobs: filtered.jobs, before: usage.records, after: filtered.jobs.length,
          boards: [...boards.values()], usage, stopped,
          resume: cursor ? { ...window, cursor, limit } : undefined,
        }
      } catch {
        // Do not expose request headers, token-bearing errors or response bodies in worker logs.
        return fail("Headcount request, response or usage headers invalid")
      }
    },
  }
}
TS
cat >> packages/sources/src/index.ts <<'"'TS'
export { headcount, type HeadcountResult, type Window as HeadcountWindow } from \"./headcount.ts\"
export { classifyLink } from \"./headcount-links.ts\"
TS
npm run typecheck & checker="'$!
npm test | grep -E '"'"'^✖|''^ℹ|''^  (Error|Assertion|TypeError)|actual:|expected:|''^not ok'"' ; wait \""'$checker"' in /Users/mj/Desktop/jobsmith
 succeeded in 13858ms:

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web

ℹ tests 53
ℹ suites 0
ℹ pass 42
ℹ fail 0
ℹ cancelled 0
ℹ skipped 11
ℹ todo 0
ℹ duration_ms 3327.187594

> typecheck
> tsc --noEmit


exec
/bin/bash -lc "git diff --stat -- ':"'!bridge'"'; cat packages/core/src/index.ts | head -72; node -p \"require('fs').readFileSync('packages/sources/src/headcount.ts','utf8').match(/title_advanced: '(.*)'/)[1].length\"" in /Users/mj/Desktop/jobsmith
 succeeded in 28ms:
 .gitignore                        |  2 ++
 apps/agent/src/index.ts           |  1 +
 apps/web/app/jobs/data.ts         |  2 +-
 apps/worker/src/jobs.ts           | 43 ++-------------------------------------
 apps/worker/src/pipeline.ts       |  8 ++++----
 apps/worker/test/fixtures.ts      |  4 ++--
 package-lock.json                 | 18 +++++++++++++++-
 packages/core/package.json        |  7 ++++++-
 packages/core/src/index.ts        | 17 ++++++++++------
 packages/sources/src/connector.ts |  6 +++---
 packages/sources/src/index.ts     |  2 ++
 11 files changed, 51 insertions(+), 59 deletions(-)
export type BoardSource = "greenhouse" | "lever" | "ashby" | "workable" | "smartrecruiters" | "recruitee"

export type Source = BoardSource | "headcount"

export interface CompanySlug {
  source: BoardSource
  slug: string
  company: string
}

export interface Job extends Omit<CompanySlug, "source"> {
  source: Source
  linkType?: "direct-ats" | "company-site" | "login-wall"
  attribution?: { text: string; link: string }
  externalId: string
  title: string
  location: string
  countries?: readonly string[]
  remote?: boolean
  postedAt?: string
  description: string
  applyUrl: string
  skills: readonly string[]
}

export interface Listing extends Omit<Job, "description" | "countries"> {
  remote: boolean
  id: string
}

export interface JobsSnapshot {
  origin: "live" | "fixture"
  generatedAt: string
  counts: {
    boardsAttempted: number
    boardsFetched: number
    sourcesFetched: number
    returned: number
    fetched: number
    india: number
    developers: number
    afterFilter: number
    afterDedupe: number
  }
  failedBoards: string[]
  jobs: Listing[]
}

export interface JobList {
  jobs: Job[]
  before: number
  after: number
}

export type FetchResult =
  | ({ ok: true } & JobList)
  | { ok: false; error: string; status?: number; retryAfter?: string }

export interface SourceConnector<Input = CompanySlug, Result extends FetchResult = FetchResult> {
  readonly source: Input extends CompanySlug ? BoardSource : Source
  fetchJobs(input: Input): Promise<Result>
}

export interface Profile {
  userId: string
  skills: readonly string[]
  yearsExperience?: number
}

export interface MatchResult {
  matchedSkills: string[]
  missingSkills: string[]
193

exec
/bin/bash -lc "cat apps/worker/src/pipeline.ts; cat apps/worker/src/snapshot.ts; rg -n 'sslmode|channel_binding|ssl\\b|parseOptions' node_modules/postgres/src/index.js; cat apps/web/app/layout.tsx; git status --short" in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
import type { CompanySlug, Job, JobsSnapshot, BoardSource, SourceConnector } from "@jobsmith/core"
import { ashby, greenhouse, lever, recruitee, smartrecruiters, workable } from "@jobsmith/sources"
import { boards as curatedBoards } from "./boards.ts"
import { dedupeJobs, filterStages } from "./jobs.ts"

export async function runPipeline(
  boards: readonly CompanySlug[] = curatedBoards,
  connectors: Record<BoardSource, SourceConnector> = {
    greenhouse: greenhouse(), lever: lever(), ashby: ashby(),
    workable: workable(), smartrecruiters: smartrecruiters(), recruitee: recruitee(),
  },
  log: (line: string) => void = console.log,
) {
  const fetched: Job[] = []
  const errors: string[] = []
  const failedBoards: string[] = []
  const sources = new Map<BoardSource, { fetched: number, failed: number }>()
  const successful = new Set<BoardSource>()
  let returned = 0
  for (const board of boards) {
    const source = sources.get(board.source) ?? { fetched: 0, failed: 0 }
    sources.set(board.source, source)
    const label = board.source + "/" + board.slug
    const result = await connectors[board.source].fetchJobs(board)
    if (!result.ok) {
      source.failed++
      failedBoards.push(label)
      const retry = result.retryAfter ? " (Retry-After: " + result.retryAfter + ")" : ""
      const message = label + " failed: " + result.error + retry
      errors.push(message)
      log(message)
      continue
    }
    successful.add(board.source)
    returned += result.before
    log(label + " returned " + result.before + ", listed " + result.after)
    source.fetched += result.after
    fetched.push(...result.jobs)
  }

  for (const [name, source] of sources) {
    log(name + " fetched: " + source.fetched + ", failed boards: " + source.failed)
  }
  const filtered = filterStages(fetched)
  // Keep the newest posting as the displayed representative of each group.
  filtered.jobs.sort((a, b) => (b.postedAt ?? "").localeCompare(a.postedAt ?? ""))
  const unique = dedupeJobs(filtered.jobs)
  const counts: JobsSnapshot["counts"] = {
    boardsAttempted: boards.length, boardsFetched: boards.length - errors.length,
    sourcesFetched: successful.size, returned, fetched: fetched.length,
    india: filtered.india, developers: filtered.developers,
    afterFilter: filtered.jobs.length, afterDedupe: unique.after,
  }
  log(`Boards fetched: ${counts.boardsFetched}/${counts.boardsAttempted}, sources: ${counts.sourcesFetched}/${sources.size}`)
  log(`Returned: ${returned}, listed: ${counts.fetched}, India: ${counts.india}, developer: ${counts.developers}`)
  log("After filter: " + counts.afterFilter)
  log("After dedupe: " + counts.afterDedupe)
  return { jobs: unique.jobs, counts, failedBoards, errors }
}
import { rename, writeFile } from "node:fs/promises"
import type { JobsSnapshot } from "@jobsmith/core"
import type { runPipeline } from "./pipeline.ts"

type Results = Awaited<ReturnType<typeof runPipeline>>

export function snapshot(result: Results, origin: JobsSnapshot["origin"]): JobsSnapshot {
  const { counts, failedBoards } = result
  return {
    origin, generatedAt: new Date().toISOString(), counts, failedBoards,
    jobs: result.jobs.map(job => ({
      id: [job.source, job.slug, encodeURIComponent(job.externalId)].join("/"),
      company: job.company, title: job.title, location: /^in$/i.test(job.location) ? "India" : job.location,
      remote: job.remote ?? /\bremote\b/i.test(job.location + " " + job.title),
      source: job.source, slug: job.slug, externalId: job.externalId,
      applyUrl: job.applyUrl, skills: job.skills, postedAt: job.postedAt,
    })),
  }
}

export const destination = new URL("../../web/data/jobs.json", import.meta.url)

export async function publish(data: JobsSnapshot, target = destination) {
  // Do not replace a good snapshot on total failure, or a partial outage
  // that yields no usable listings. A complete, empty refresh is meaningful.
  if (!data.counts.boardsFetched || (data.failedBoards.length && !data.jobs.length)) return false
  const temporary = new URL(target.href + "." + process.pid + ".tmp")
  await writeFile(temporary, JSON.stringify(data, null, 2) + "\n")
  await rename(temporary, target)
  return true
}
50:  const options = parseOptions(a, b)
430:function parseOptions(a, b) {
443:  query.sslmode && (query.ssl = query.sslmode, delete query.sslmode)
445:  query.sslrootcert === 'system' && (query.ssl = 'verify-full')
450:    ssl             : false,
import Link from "next/link"
import "./globals.css"

export const metadata = {
  title: "Jobsmith — Developer jobs in India",
  description: "Explore skill matches for fresher and junior developers on official company boards.",
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="border-b border-neutral-800">
          <nav className="wrap flex h-18 items-center gap-5 sm:gap-8 text-sm">
            <Link href="/" className="mr-auto flex items-center gap-2 text-xl font-semibold tracking-tight">
              <svg width="29" height="29" viewBox="0 0 30 30" fill="currentColor" aria-hidden="true">
                <path d="M1 9 15 2l14 7-14 7zM1 15l3.5-1.75L15 18.5l10.5-5.25L29 15l-14 7zM1 21l3.5-1.75L15 24.5l10.5-5.25L29 21l-14 7z"/>
              </svg>
              Jobsmith
            </Link>
            <Link href="/#how" className="hidden text-neutral-400 hover:text-white sm:block">How it works</Link>
            <Link href="/#plans" className="text-neutral-400 hover:text-white">Plans</Link>
            <Link href="/jobs" className="secondary px-3 py-2">Jobs <span aria-hidden="true">↗</span></Link>
          </nav>
        </header>
        {children}
      </body>
    </html>
  )
}
 M .gitignore
 M apps/agent/src/index.ts
 M apps/web/app/jobs/data.ts
 M apps/worker/src/jobs.ts
 M apps/worker/src/pipeline.ts
 M apps/worker/test/fixtures.ts
 M bridge/RESULT.md
 M package-lock.json
 M packages/core/package.json
 M packages/core/src/index.ts
 M packages/sources/src/connector.ts
 M packages/sources/src/index.ts
?? .env.example
?? packages/core/migrations/
?? packages/core/src/eligibility.ts
?? packages/core/src/storage.ts
?? packages/core/test/storage.test.ts
?? packages/sources/src/headcount-links.ts
?? packages/sources/src/headcount.ts

codex
The connector now reads Headcount’s wrapped fields, counts rejected records against usage, and recognizes the six supported ATS link formats. I’ll wire it into the worker next, including a local lock to prevent overlapping refreshes and separate counts for newly fetched and cached jobs.
exec
/bin/bash -lc "set -o pipefail
cat > apps/worker/src/headcount.ts <<'TS'
import { DatabaseSync } from \"node:sqlite\"
import type { CompanySlug, Job } from \"@jobsmith/core\"
import { headcount, type HeadcountWindow } from \"@jobsmith/sources\"
import { boards } from \"./boards.ts\"

interface State {
  since: string
  resume?: HeadcountWindow
  boards: CompanySlug[]
  cache: { job: Job; received: number }[]
}

const month = 30 * 86_400_000
const boardKey = (b: CompanySlug) => b.source + \"/\" + b.slug.toLowerCase()

// Keep the cursor, the corresponding page of jobs and discovered boards together.
// BEGIN IMMEDIATE serializes the account check and fetch across local processes.
export async function refreshHeadcount(path: string, connector = headcount(), now = Date.now()) {
  const db = new DatabaseSync(path)
  try {
    db.exec(\"BEGIN IMMEDIATE; CREATE TABLE IF NOT EXISTS sync (id INTEGER PRIMARY KEY, data TEXT NOT NULL)\")
    const row = db.prepare(\"SELECT data FROM sync WHERE id = 1\").get()
    const state: State = row ? JSON.parse(String(row.data)) : {
      since: new Date(now - month).toISOString(), boards: [], cache: [],
    }
    const all = new Map([...boards, ...state.boards].map(board => [boardKey(board), board]))
    const currentBoards = [...all.values()]
    if ("'!process.env.HEADCOUNT_API_KEY?.trim()) return { boards: currentBoards }

    const window = state.resume ?? { since: state.since, until: new Date(now).toISOString() }
    const result = await connector.fetchJobs(window)
    const cache = new Map(state.cache.filter(item => item.received > now - month)
      .map(item => [item.job.externalId, item]))
    const expired = state.cache.length - cache.size
    if (result.ok) {
      for (const board of result.boards) {
        if (!all.has(boardKey(board))) all.set(boardKey(board), board)
      }
      for (const job of result.jobs) cache.set(job.externalId, { job, received: now })
      state.cache = [...cache.values()]
      state.boards = [...all.values()].slice(boards.length)
      state.resume = result.resume
      if (!result.stopped) state.since = window.until
      db.prepare("INSERT OR REPLACE INTO sync VALUES (1, ?)").run(JSON.stringify(state))
    }
    db.exec("COMMIT")
    return {
      boards: currentBoards,
      feed: { result, expired, addedBoards: all.size - currentBoards.length,
        jobs: [...cache.values()].map(item => item.job) },
    }
  } finally {
    db.close()
  }
}

export type Feed = Awaited<ReturnType<typeof refreshHeadcount>>["feed"]
TS
node --input-type=commonjs <<'"'NODE'
const fs=require(\"fs\")
function change(file, fn){fs.writeFileSync(file,fn(fs.readFileSync(file,'utf8')))}
change('packages/core/src/index.ts',s=>s.replace('    afterDedupe: number','    afterDedupe: number\\n    headcount?: {\\n      status: \"complete\" | \"capped\" | \"failed\"\\n      returned: number; invalid: number; loginWalls: number; directAts: number; companySites: number\\n      eligible: number; cached: number; expired: number; addedBoards: number; merged: number\\n    }'))
change('apps/worker/src/jobs.ts',s=>s.replace('// Group for display',"'`// Compare cities independently of state/country suffixes and common spelling variants.
function cityKey(location: string) {
  const parts = canonical(location).replace(/'"\\\\bbangalore\\\\b/g, \"bengaluru\").replace(/\\\\bgurgaon\\\\b/g, \"gurugram\")
    .replace(/\\\\b(?:remote|hybrid|on[- ]?site)\\\\b/g, \"\").split(/[,/|()]+|\\\\s+-\\\\s+/)
    .map(part => part.trim()).filter(Boolean)
  const cities = parts.filter(part => "'!/''^(?:india|in|karnataka|maharashtra|tamil nadu|telangana|kerala|uttar pradesh|haryana|gujarat|west bengal|rajasthan|punjab|andhra pradesh|madhya pradesh|odisha|IN-[a-z]{2})$/i.test(part))
  return cities.length ? [...new Set(cities)].sort().join("/") : parts[0] ?? "remote"
}

// Group for display`).replace('"'[job.company, job.title, job.location].map(canonical)','[canonical(job.company), canonical(job.title), cityKey(job.location)]'))
change('apps/worker/src/pipeline.ts',s=>s.replace('import { boards','import type { Feed } from \"./headcount.ts\"\\nimport { boards').replace(' = console.log,',' = console.log,\\n  feed?: Feed,').replace('  // Keep the newest',"'`  const combined = [...filtered.jobs, ...(feed?.jobs ?? [])]
  // Keep the newest`).replace('"'  filtered.jobs.sort','  combined.sort').replace('dedupeJobs(filtered.jobs)','dedupeJobs(combined)').replace('  log(\\u0060Boards fetched:',"'`  let sourceCount = sources.size
  if (feed) {
    sourceCount++
    const { result, addedBoards, expired } = feed
    const { usage } = result
    const { records, invalid, loginWalls, directAts, companySites } = usage
    const eligible = result.ok ? result.after : 0
    const cached = feed.jobs.length - eligible
    const status = !result.ok ? "failed" : result.stopped ? "capped" : "complete"
    counts.headcount = { status, returned: records, invalid, loginWalls, directAts, companySites,
      eligible, cached, expired, addedBoards, merged: combined.length }
    log('"\\u0060Headcount \\u0024{status}: \\u0024{records} records, monthly used \\u0024{usage.monthlyUsed}, cap \\u0024{usage.cap}\\u0060)
    log(\\u0060Headcount links: \\u0024{directAts} direct ATS, \\u0024{companySites} company, \\u0024{loginWalls} login walls, \\u0024{invalid} unavailable\\u0060)
    log(\\u0060Headcount India: \\u0024{usage.india}, developer: \\u0024{usage.developers}, eligible: \\u0024{eligible}, cached: \\u0024{cached}, expired: \\u0024{expired}\\u0060)
    log(\\u0060Headcount boards: \\u0024{usage.discovered} discovered, \\u0024{addedBoards} added for next refresh\\u0060)
    if (result.ok) {
      counts.sourcesFetched++
      counts.returned += records
      counts.fetched += directAts + companySites
      counts.india += usage.india
      counts.developers += usage.developers
      counts.afterFilter += eligible
    } else {
      const message = result.error + (result.retryAfter ? \" (Retry-After: \" + result.retryAfter + \")\" : \"\")
      errors.push(message)
      log(message)
    }
    log(\\u0060Merge: \\u0024{filtered.jobs.length} ATS + \\u0024{feed.jobs.length} Headcount = \\u0024{combined.length}, duplicates: \\u0024{combined.length - unique.after}\\u0060)
  }
  log(\\u0060Boards fetched:"'`).replace('"'/"'${sources.size}'"', '/"'${sourceCount}'"').replace('Returned: "'${returned}'"', 'Returned: "'${counts.returned}'"'))
change('apps/worker/src/snapshot.ts',s=>s.replace('import type { runPipeline','import type { Storage } from \"@jobsmith/core/storage\"\\nimport type { runPipeline').replace('      applyUrl: job.applyUrl,','      ...(job.linkType && { linkType: job.linkType }),\\n      ...(job.attribution && { attribution: job.attribution }),\\n      applyUrl: job.applyUrl,').replace('  if ("'!data.counts.boardsFetched || (data.failedBoards.length && !data.jobs.length)) return false'"',"'`  const hc = data.counts.headcount
  if (!data.counts.boardsFetched && !(hc?.eligible && data.jobs.length)) return false
  if (!data.jobs.length && (data.failedBoards.length || (hc && hc.status !== "complete"))) return false`)+`
export async function saveResults(result: Results, storage: Storage, target = destination) {
  const data = snapshot(result, "live")
  for (const [index, job] of result.jobs.entries()) {
    await storage.saveJob({ ...job, id: data.jobs[index]!.id }, data.generatedAt)
  }
  return publish(data, target)
}
`)
NODE
cat > apps/worker/src/cli.ts <<'"'TS'
import { mkdir } from \"node:fs/promises\"
import { fileURLToPath } from \"node:url\"
import { openStorage } from \"@jobsmith/core/storage\"
import { refreshHeadcount } from \"./headcount.ts\"
import { runPipeline } from \"./pipeline.ts\"
import { saveResults } from \"./snapshot.ts\"

// Local builds and CI read the checked-in file without contacting any boards.
const prebuild = process.argv.includes(\"--prebuild\")
if ("'!prebuild || process.env.VERCEL === "1") {
  const dir = new URL("../../../.jobsmith/", import.meta.url)
  await mkdir(dir, { recursive: true, mode: 0o700 })
  const { boards, feed } = await refreshHeadcount(fileURLToPath(new URL("headcount.sqlite", dir)))
  if (!feed) console.log("Headcount skipped. HEADCOUNT_API_KEY is absent.")
  const result = await runPipeline(boards, undefined, console.log, feed)
  try {
    const storage = openStorage(fileURLToPath(new URL("jobsmith.sqlite", dir)))
    try {
      const written = await saveResults(result, storage)
      console.log(written ? "Wrote apps/web/data/jobs.json" : "Refresh unavailable. Kept the previous snapshot.")
    } finally {
      await storage.close()
    }
  } catch {
    console.error("Storage or snapshot write failed. Check local permissions or database configuration and migration.")
    process.exitCode = 1
  }
  if (result.errors.length && !prebuild) process.exitCode = 1
}
TS
npm run typecheck & checker=$!
npm test | grep -E '"'"'^✖|''^ℹ|''^  (Error|Assertion|TypeError)|actual:|expected:|''^not ok'"' ; wait \""'$checker"' in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc "cat apps/worker/src/{pipeline,jobs}.ts; git diff --stat -- ':"'!bridge'"'" in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
import type { CompanySlug, Job, JobsSnapshot, BoardSource, SourceConnector } from "@jobsmith/core"
import { ashby, greenhouse, lever, recruitee, smartrecruiters, workable } from "@jobsmith/sources"
import type { Feed } from "./headcount.ts"
import { boards as curatedBoards } from "./boards.ts"
import { dedupeJobs, filterStages } from "./jobs.ts"

export async function runPipeline(
  boards: readonly CompanySlug[] = curatedBoards,
  connectors: Record<BoardSource, SourceConnector> = {
    greenhouse: greenhouse(), lever: lever(), ashby: ashby(),
    workable: workable(), smartrecruiters: smartrecruiters(), recruitee: recruitee(),
  },
  log: (line: string) => void = console.log,
  feed?: Feed,
) {
  const fetched: Job[] = []
  const errors: string[] = []
  const failedBoards: string[] = []
  const sources = new Map<BoardSource, { fetched: number, failed: number }>()
  const successful = new Set<BoardSource>()
  let returned = 0
  for (const board of boards) {
    const source = sources.get(board.source) ?? { fetched: 0, failed: 0 }
    sources.set(board.source, source)
    const label = board.source + "/" + board.slug
    const result = await connectors[board.source].fetchJobs(board)
    if (!result.ok) {
      source.failed++
      failedBoards.push(label)
      const retry = result.retryAfter ? " (Retry-After: " + result.retryAfter + ")" : ""
      const message = label + " failed: " + result.error + retry
      errors.push(message)
      log(message)
      continue
    }
    successful.add(board.source)
    returned += result.before
    log(label + " returned " + result.before + ", listed " + result.after)
    source.fetched += result.after
    fetched.push(...result.jobs)
  }

  for (const [name, source] of sources) {
    log(name + " fetched: " + source.fetched + ", failed boards: " + source.failed)
  }
  const filtered = filterStages(fetched)
  const combined = [...filtered.jobs, ...(feed?.jobs ?? [])]
  // Keep the newest posting as the displayed representative of each group.
  combined.sort((a, b) => (b.postedAt ?? "").localeCompare(a.postedAt ?? ""))
  const unique = dedupeJobs(combined)
  const counts: JobsSnapshot["counts"] = {
    boardsAttempted: boards.length, boardsFetched: boards.length - errors.length,
    sourcesFetched: successful.size, returned, fetched: fetched.length,
    india: filtered.india, developers: filtered.developers,
    afterFilter: filtered.jobs.length, afterDedupe: unique.after,
  }
  let sourceCount = sources.size
  if (feed) {
    sourceCount++
    const { result, addedBoards, expired } = feed
    const { usage } = result
    const { records, invalid, loginWalls, directAts, companySites } = usage
    const eligible = result.ok ? result.after : 0
    const cached = feed.jobs.length - eligible
    const status = !result.ok ? "failed" : result.stopped ? "capped" : "complete"
    counts.headcount = { status, returned: records, invalid, loginWalls, directAts, companySites,
      eligible, cached, expired, addedBoards, merged: combined.length }
    log(`Headcount ${status}: ${records} records, monthly used ${usage.monthlyUsed}, cap ${usage.cap}`)
    log(`Headcount links: ${directAts} direct ATS, ${companySites} company, ${loginWalls} login walls, ${invalid} unavailable`)
    log(`Headcount India: ${usage.india}, developer: ${usage.developers}, eligible: ${eligible}, cached: ${cached}, expired: ${expired}`)
    log(`Headcount boards: ${usage.discovered} discovered, ${addedBoards} added for next refresh`)
    if (result.ok) {
      counts.sourcesFetched++
      counts.returned += records
      counts.fetched += directAts + companySites
      counts.india += usage.india
      counts.developers += usage.developers
      counts.afterFilter += eligible
    } else {
      const message = result.error + (result.retryAfter ? " (Retry-After: " + result.retryAfter + ")" : "")
      errors.push(message)
      log(message)
    }
    log(`Merge: ${filtered.jobs.length} ATS + ${feed.jobs.length} Headcount = ${combined.length}, duplicates: ${combined.length - unique.after}`)
  }
  log(`Boards fetched: ${counts.boardsFetched}/${counts.boardsAttempted}, sources: ${counts.sourcesFetched}/${sourceCount}`)
  log(`Returned: ${counts.returned}, listed: ${counts.fetched}, India: ${counts.india}, developer: ${counts.developers}`)
  log("After filter: " + counts.afterFilter)
  log("After dedupe: " + counts.afterDedupe)
  return { jobs: unique.jobs, counts, failedBoards, errors }
}
import type { Job, JobList } from "@jobsmith/core"
import { filterStages } from "@jobsmith/core/eligibility"
export { filterStages }

export function filterJobs(input: readonly Job[]): JobList {
  const { jobs } = filterStages(input)
  return { jobs, before: input.length, after: jobs.length }
}

function canonical(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ")
}

// Compare cities independently of state/country suffixes and common spelling variants.
function cityKey(location: string) {
  const parts = canonical(location).replace(/\bbangalore\b/g, "bengaluru").replace(/\bgurgaon\b/g, "gurugram")
    .replace(/\b(?:remote|hybrid|on[- ]?site)\b/g, "").split(/[,/|()]+|\s+-\s+/)
    .map(part => part.trim()).filter(Boolean)
  const cities = parts.filter(part => !/^(?:india|in|karnataka|maharashtra|tamil nadu|telangana|kerala|uttar pradesh|haryana|gujarat|west bengal|rajasthan|punjab|andhra pradesh|madhya pradesh|odisha|IN-[a-z]{2})$/i.test(part))
  return cities.length ? [...new Set(cities)].sort().join("/") : parts[0] ?? "remote"
}

// Group for display only. Distinct postings can share a title and location.
export function dedupeJobs(input: readonly Job[]) {
  const groups = new Map<string, Job & { alternatives: Job[] }>()
  for (const job of input) {
    const key = JSON.stringify([canonical(job.company), canonical(job.title), cityKey(job.location)])
    const group = groups.get(key)
    if (group) group.alternatives.push(job)
    else groups.set(key, { ...job, alternatives: [] })
  }
  return { jobs: [...groups.values()], before: input.length, after: groups.size }
}
 .gitignore                        |  2 ++
 apps/agent/src/index.ts           |  1 +
 apps/web/app/jobs/data.ts         |  2 +-
 apps/worker/src/cli.ts            | 26 ++++++++++++++++---
 apps/worker/src/jobs.ts           | 54 +++++++++------------------------------
 apps/worker/src/pipeline.ts       | 48 ++++++++++++++++++++++++++++------
 apps/worker/src/snapshot.ts       | 15 ++++++++++-
 apps/worker/test/fixtures.ts      |  4 +--
 package-lock.json                 | 18 ++++++++++++-
 packages/core/package.json        |  7 ++++-
 packages/core/src/index.ts        | 22 +++++++++++-----
 packages/sources/src/connector.ts |  6 ++---
 packages/sources/src/index.ts     |  2 ++
 13 files changed, 138 insertions(+), 69 deletions(-)

 succeeded in 11246ms:

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web

ℹ tests 53
ℹ suites 0
ℹ pass 42
ℹ fail 0
ℹ cancelled 0
ℹ skipped 11
ℹ todo 0
ℹ duration_ms 2595.229479

> typecheck
> tsc --noEmit


exec
/bin/bash -lc "sed -n '430,502p' node_modules/postgres/src/index.js; rg -n 'ssl|rejectUnauthorized' node_modules/postgres/src/connection.js | head -18; cat packages/sources/src/headcount.ts" in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
function parseOptions(a, b) {
  if (a && a.shared)
    return a

  const env = process.env // eslint-disable-line
      , o = (!a || typeof a === 'string' ? b : a) || {}
      , { url, multihost } = parseUrl(a)
      , query = [...url.searchParams].reduce((a, [b, c]) => (a[b] = c, a), {})
      , host = o.hostname || o.host || multihost || url.hostname || env.PGHOST || 'localhost'
      , port = o.port || url.port || env.PGPORT || 5432
      , user = o.user || o.username || url.username || env.PGUSERNAME || env.PGUSER || osUsername()

  o.no_prepare && (o.prepare = false)
  query.sslmode && (query.ssl = query.sslmode, delete query.sslmode)
  'timeout' in o && (console.log('The timeout option is deprecated, use idle_timeout instead'), o.idle_timeout = o.timeout) // eslint-disable-line
  query.sslrootcert === 'system' && (query.ssl = 'verify-full')

  const ints = ['idle_timeout', 'connect_timeout', 'max_lifetime', 'max_pipeline', 'backoff', 'keep_alive']
  const defaults = {
    max             : 10,
    ssl             : false,
    idle_timeout    : null,
    connect_timeout : 30,
    max_lifetime    : max_lifetime,
    max_pipeline    : 100,
    backoff         : backoff,
    keep_alive      : 60,
    prepare         : true,
    debug           : false,
    fetch_types     : true,
    publications    : 'alltables',
    target_session_attrs: null
  }

  return {
    host            : Array.isArray(host) ? host : host.split(',').map(x => x.split(':')[0]),
    port            : Array.isArray(port) ? port : host.split(',').map(x => parseInt(x.split(':')[1] || port)),
    path            : o.path || host.indexOf('/') > -1 && host + '/.s.PGSQL.' + port,
    database        : o.database || o.db || (url.pathname || '').slice(1) || env.PGDATABASE || user,
    user            : user,
    pass            : o.pass || o.password || url.password || env.PGPASSWORD || '',
    ...Object.entries(defaults).reduce(
      (acc, [k, d]) => {
        const value = k in o ? o[k] : k in query
          ? (query[k] === 'disable' || query[k] === 'false' ? false : query[k])
          : env['PG' + k.toUpperCase()] || d
        acc[k] = typeof value === 'string' && ints.includes(k)
          ? +value
          : value
        return acc
      },
      {}
    ),
    connection      : {
      application_name: env.PGAPPNAME || 'postgres.js',
      ...o.connection,
      ...Object.entries(query).reduce((acc, [k, v]) => (k in defaults || (acc[k] = v), acc), {})
    },
    types           : o.types || {},
    target_session_attrs: tsa(o, url, env),
    onnotice        : o.onnotice,
    onnotify        : o.onnotify,
    onclose         : o.onclose,
    onparameter     : o.onparameter,
    socket          : o.socket,
    transform       : parseTransform(o.transform || { undefined: undefined }),
    parameters      : {},
    shared          : { retries: 0, typeArrayMap: {} },
    ...mergeUserTypes(o.types)
  }
}

function tsa(o, url, env) {
54:    ssl,
265:    if (!canSSL && ssl === 'prefer')
272:      ...(ssl === 'require' || ssl === 'allow' || ssl === 'prefer'
273:        ? { rejectUnauthorized: false }
274:        : ssl === 'verify-full'
276:          : typeof ssl === 'object'
277:            ? ssl
337:      return ssl ? secure() : connected()
339:    socket.on('connect', ssl ? secure : connected)
344:    socket.ssl = ssl
import { setTimeout as sleep } from "node:timers/promises"
import type { CompanySlug, FetchResult, Job, SourceConnector } from "@jobsmith/core"
import { filterStages } from "@jobsmith/core/eligibility"
import { locations, normalizeJob, optionalText, postingInfo, record, required } from "./connector.ts"
import { classifyLink } from "./headcount-links.ts"

export interface Window {
  since: string
  until: string
  cursor?: string
  limit?: number
}

function counters() {
  return {
    records: 0, monthlyUsed: 0, cap: 0, invalid: 0, loginWalls: 0, directAts: 0, companySites: 0,
    india: 0, developers: 0, discovered: 0,
  }
}

export type HeadcountResult = FetchResult & {
  usage: ReturnType<typeof counters>
  boards: CompanySlug[]
  stopped: boolean
  resume?: Window
}

function value(field: unknown) {
  const wrapped = record(field ?? {})
  return wrapped.state === "known" || wrapped.state === "derived" ? wrapped.value : undefined
}

function parse(raw: unknown, boards: Map<string, CompanySlug>): Job | null {
  const row = record(raw)
  if (row.currentness !== "current" || row.stale || !Array.isArray(row.locations) || !Array.isArray(row.postings)) return null
  const places = row.locations.map(value).filter(Boolean).map(record)
  const local = places.filter(place => place.country === "IN")
  const location = locations((local.length ? local : places).map(place => place.city), places.map(place => place.country))
  const company = required(value(row.employer_name), "employer")
  const title = required(value(row.title), "title")
  const externalId = required(row.job_id, "job ID")
  let best: Job | undefined
  for (const item of row.postings) {
    const post = record(item)
    const check = record(post.latest_application_check ?? {})
    if (post.posting_status !== "listed" || check.result === "closed" || check.result === "broken") continue
    const applyUrl = optionalText(value(post.application_url)) || optionalText(value(post.posting_url))
    const link = classifyLink(applyUrl)
    if (!link) continue
    const credit = record(post.attribution ?? {})
    let attribution: Job["attribution"]
    if (credit.required === true) {
      const url = URL.parse(optionalText(credit.link))
      if (url?.protocol !== "https:" || !optionalText(credit.text)) continue
      attribution = { text: required(credit.text, "credit"), link: url.href }
    }
    if (link.board) boards.set(link.board.source + "/" + link.board.slug.toLowerCase(), { ...link.board, company })
    if (best?.linkType === "direct-ats" || (best?.linkType === "company-site" && link.type !== "direct-ats")) continue
    best = normalizeJob({ source: "headcount", slug: "india", company }, {
      externalId, title, ...location, description: optionalText(value(row.description)),
      ...postingInfo(post.source_posted_at, value(row.work_arrangement)),
      applyUrl, linkType: link.type, attribution,
    })
  }
  return best ?? null
}

function readNumber(response: Response, name: string) {
  const text = response.headers.get("X-Data-Records-" + name)
  if (!text || !/^\d+$/.test(text) || !Number.isSafeInteger(Number(text))) throw new Error("Missing usage")
  return Number(text)
}

export function headcount(request: typeof fetch = fetch, pause = () => sleep(1000)):
    SourceConnector<Window, HeadcountResult> {
  return {
    source: "headcount",
    async fetchJobs(window) {
      const key = process.env.HEADCOUNT_API_KEY?.trim()
      const usage = counters()
      const boards = new Map<string, CompanySlug>()
      const fail = (error: string, response?: Response): HeadcountResult => ({
        ok: false, error, status: response?.status, retryAfter: response?.headers.get("retry-after") ?? undefined,
        usage, boards: [], stopped: false,
      })
      if (!key) return fail("HEADCOUNT_API_KEY is absent")
      const cap = process.env.HEADCOUNT_MONTHLY_CAP?.trim() || "50000"
      if (!/^\d+$/.test(cap) || Number(cap) > 100_000) return fail("Invalid HEADCOUNT_MONTHLY_CAP")
      usage.cap = Number(cap)
      const params = new URLSearchParams({
        country: "IN", currentness: "current", stale: "false", posting_status: "listed",
        title_advanced: 'developer OR programmer OR "software engineer" OR "software development" OR SDE OR SWE OR frontend OR backend OR "full stack" OR "software intern" OR "software engineering" OR "mobile engineer"',
        first_seen_since: window.since, first_seen_until: window.until,
      })
      const get = (path: string) => request("https://api.headcountlabs.com/v1/jobs" + path + "?" + params, {
        headers: { Authorization: "Bearer " + key }, redirect: "error", signal: AbortSignal.timeout(30_000),
      })
      const jobs: Job[] = []
      let cursor = window.cursor
      let limit = window.limit
      try {
        // Counts are free. Account usage covers previous runs and other keys, even on a fresh worker.
        const count = await get("/count")
        if (!count.ok) return fail("Headcount count HTTP " + count.status, count)
        usage.monthlyUsed = readNumber(count, "Used")
        let remaining = Math.min(usage.cap - usage.monthlyUsed, readNumber(count, "Remaining"))
        limit ??= Math.min(250, remaining)
        const seen = new Set<string>()
        while (limit > 0 && limit <= remaining) {
          params.set("limit", String(limit))
          if (cursor) {
            if (seen.has(cursor)) return fail("Repeated Headcount cursor")
            seen.add(cursor)
            params.set("cursor", cursor)
          }
          await pause()
          const response = await get("")
          if (!response.ok) return fail("Headcount HTTP " + response.status, response)
          const body = record(await response.json())
          if (!Array.isArray(body.data)) return fail("Invalid Headcount page")
          usage.records += body.data.length
          if (body.data.length > limit || readNumber(response, "Charged") !== body.data.length) {
            return fail("Unexpected Headcount record count")
          }
          usage.monthlyUsed = Math.max(usage.monthlyUsed + body.data.length, readNumber(response, "Used"))
          remaining = Math.min(usage.cap - usage.monthlyUsed, readNumber(response, "Remaining"))
          for (const row of body.data) {
            let job: Job | null
            try { job = parse(row, boards) } catch { job = null }
            if (!job) usage.invalid++
            else if (job.linkType === "login-wall") usage.loginWalls++
            else {
              if (job.linkType === "direct-ats") usage.directAts++
              else usage.companySites++
              jobs.push(job)
            }
          }
          if (body.next_cursor === null) {
            cursor = undefined
            break
          }
          if (!body.data.length) return fail("Empty Headcount page with cursor")
          cursor = required(body.next_cursor, "cursor")
        }
        const filtered = filterStages(jobs)
        usage.india = filtered.india
        usage.developers = filtered.developers
        usage.discovered = boards.size
        const stopped = !!cursor || limit <= 0
        return {
          ok: true, jobs: filtered.jobs, before: usage.records, after: filtered.jobs.length,
          boards: [...boards.values()], usage, stopped,
          resume: cursor ? { ...window, cursor, limit } : undefined,
        }
      } catch {
        // Do not expose request headers, token-bearing errors or response bodies in worker logs.
        return fail("Headcount request, response or usage headers invalid")
      }
    },
  }
}

2026-12-22T14:15:17.214264Z ERROR codex_models_manager::manager: failed to refresh available models: request timed out
exec
/bin/bash -lc "set -o pipefail
cat > packages/sources/test/headcount.test.ts <<'TS'
import assert from \"node:assert/strict\"
import test from \"node:test\"
import { classifyLink, headcount } from \"../src/index.ts\"

const window = { since: \"2026-11-01T00:00:00Z\", until: \"2026-11-02T00:00:00Z\" }
const known = (value: unknown) => ({ state: \"known\", value })
const posting = (url: string) => ({
  posting_status: \"listed\", application_url: known(url), source_posted_at: \"2026-10-30\",
})
const job = {
  job_id: \"1\", currentness: \"current\", employer_name: known(\"Example\"), title: known(\"Software Engineer I\"),
  description: known(\"React and TypeScript\"), work_arrangement: { state: \"derived\", value: \"remote\" },
  locations: [known({ city: \"Bengaluru\", country: \"IN\" })],
  postings: [posting(\"https://careers.example.org/1\")],
}
function page(used: number, data: unknown[] = [], next_cursor: string | null = null) {
  return Response.json({ data, next_cursor }, { headers: {
    \"X-Data-Records-Used\": String(used), \"X-Data-Records-Remaining\": String(100000 - used),
    \"X-Data-Records-Charged\": String(data.length),
  } })
}

function fixture(...pages: Response[]) {
  const calls: { url: URL; init?: RequestInit }[] = []
  const connector = headcount(async (url, init) => {
    calls.push({ url: new URL(String(url)), init })
    return pages.shift() ?? new Response(null, { status: 500 })
  }, async () => {})
  return { calls, run: () => connector.fetchJobs(window) }
}

// Test files run in isolated processes. Never use an inherited API key for fixtures.
test.beforeEach(() => {
  process.env.HEADCOUNT_API_KEY = \"fixture\"
  delete process.env.HEADCOUNT_MONTHLY_CAP
})

test(\"wrapped fields, public posting selection, seniority, country and rejected records are counted\", async () => {
  const credit = { required: true, text: \"Source\", link: \"https://example.org/\" }
  const data = [
    { ...job, postings: [...job.postings, { ...posting(\"https://jobs.lever.co/example/1\"), attribution: credit }] },
    { ...job, job_id: \"2\", description: { state: \"source_omitted\" } },
    { ...job, postings: [posting(\"https://example.org/login\")] },
    { ...job, postings: [posting(\"javascript:void(0)\")] },
    { ...job, employer_name: { state: \"source_omitted\", value: \"ignored\" } },
    { ...job, description: known(\"Requires 5 years of experience\") },
    { ...job, title: known(\"Senior Developer\") },
    { ...job, title: known(\"Analyst\") },
    { ...job, locations: [known({ country: \"GB\", city: \"London\" })] },
    { ...job, stale: true },
    { ...job, postings: [{ ...job.postings[0], latest_application_check: { result: \"closed\" } }] },
  ]
  const { calls, run } = fixture(page(20), page(31, data))
  const result = await run()
  assert.ok(result.ok)
  assert.deepEqual(result.usage, { records: 11, monthlyUsed: 31, cap: 50000, invalid: 4, loginWalls: 1,
    directAts: 1, companySites: 5, india: 5, developers: 4, discovered: 1 })
  assert.deepEqual([result.before, result.after], [11, 2])
  assert.deepEqual(result.boards, [{ source: \"lever\", company: \"Example\", slug: \"example\" }])
  assert.deepEqual(result.jobs[0], {
    source: \"headcount\", slug: \"india\", company: \"Example\", externalId: \"1\", title: \"Software Engineer I\",
    location: \"Bengaluru\", countries: [\"IN\"], skills: [\"React\", \"TypeScript\"], remote: true,
    description: \"React and TypeScript\", postedAt: \"2026-10-30T00:00:00.000Z\",
    linkType: \"direct-ats\", applyUrl: \"https://jobs.lever.co/example/1\", attribution: { text: credit.text, link: credit.link },
  })
  assert.equal(result.jobs[1]?.linkType, \"company-site\")
  assert.equal(result.jobs[1]?.description, \"\")
  assert.deepEqual(calls.map(call => call.url.pathname), [\"/v1/jobs/count\", \"/v1/jobs\"])
  for (const { url, init } of calls) {
    assert.equal(url.origin, \"https://api.headcountlabs.com\")
    assert.equal(url.searchParams.get(\"country\"), \"IN\")
    assert.equal(url.searchParams.get(\"first_seen_since\"), window.since)
    assert.equal(url.searchParams.get(\"first_seen_until\"), window.until)
    assert.ok(url.searchParams.get(\"title_advanced\")?.includes(\"developer\"))
    assert.equal(new Headers(init?.headers).get(\"Authorization\"), \"Bearer fixture\")
    assert.equal(init?.redirect, \"error\")
    assert.ok("'!url.href.includes("fixture"))
  }
})

test("only supported ATS hosts and posting paths yield board slugs", () => {
  for (const [source, path] of Object.entries({
    greenhouse: "job-boards.greenhouse.io/acme/jobs/1", lever: "jobs.lever.co/acme/2/apply",
    ashby: "jobs.ashbyhq.com/acme/3", workable: "apply.workable.com/acme/j/4/",
    smartrecruiters: "jobs.smartrecruiters.com/acme/5", recruitee: "acme.recruitee.com/o/6",
  })) {
    assert.deepEqual(classifyLink("https://" + path), { type: "direct-ats", board: { source, slug: "acme" } })
  }
  for (const path of ["www.linkedin.com/jobs/1", "naukri.com/1", "internshala.com/1", "jobs.lever.co/acme/login",
    "auth.example.org/1", "example.org/sign-in?next=1"]) {
    assert.equal(classifyLink("https://" + path)?.type, "login-wall")
  }
  assert.equal(classifyLink("https://jobs.lever.co.evil.invalid/acme/1")?.board, undefined)
  assert.equal(classifyLink("https://user@example.org"), null)
  assert.equal(classifyLink("http://example.org"), null)
})

test("absent key and invalid cap make no requests, absent usage fails closed", async () => {
  const f = fixture(Response.json({ count: 1 }))
  delete process.env.HEADCOUNT_API_KEY
  assert.equal((await f.run()).ok, false)
  process.env.HEADCOUNT_API_KEY = "fixture"
  for (const cap of ["100001", "-1", "five", "1.5"]) {
    process.env.HEADCOUNT_MONTHLY_CAP = cap
    assert.equal((await f.run()).ok, false)
  }
  assert.equal(f.calls.length, 0)
  process.env.HEADCOUNT_MONTHLY_CAP = "100"
  assert.equal((await f.run()).ok, false)
  assert.equal(f.calls.length, 1)
})

test("usage at cap stops after a free count and a short budget bounds the very first page", async () => {
  process.env.HEADCOUNT_MONTHLY_CAP = "10"
  const full = fixture(page(10))
  assert.equal((await full.run()).stopped, true)
  assert.equal(full.calls.length, 1)
  const near = fixture(page(8), page(10, [job, null], "next"))
  const result = await near.run()
  assert.ok(result.ok && result.stopped)
  assert.equal(near.calls.length, 2)
  assert.equal(near.calls[1]?.url.searchParams.get("limit"), "2")
  assert.deepEqual(result.resume, { ...window, cursor: "next", limit: 2 })
  assert.equal(result.usage.records, 2)
  assert.equal(result.usage.invalid, 1)
})

test("opaque cursors retain page size and account usage can halt a walk before its next page", async () => {
  const f = fixture(page(0), page(1, [job], "a+b/c"), page(49990, [{ ...job, job_id: "2" }], "more"))
  const result = await f.run()
  assert.ok(result.ok && result.stopped)
  assert.equal(result.usage.records, 2)
  assert.equal(f.calls.length, 3)
  assert.equal(f.calls[2]?.url.searchParams.get("cursor"), "a+b/c")
  assert.deepEqual(f.calls.slice(1).map(c => c.url.searchParams.get("limit")), ["250", "250"])
})

test("HTTP errors expose retry guidance without echoing secrets or retrying", async () => {
  const f = fixture(page(5), new Response("fixture", { status: 429, headers: { "retry-after": "30" } }))
  const result = await f.run()
  assert.ok(!result.ok)
  assert.equal(result.retryAfter, "30")
  assert.equal(f.calls.length, 2)
  assert.ok(!JSON.stringify(result).includes("fixture"))
})
TS
cat > apps/worker/test/headcount.test.ts <<'"'TS'
import assert from \"node:assert/strict\"
import { mkdtempSync, readFileSync, rmSync } from \"node:fs\"
import { tmpdir } from \"node:os\"
import { join } from \"node:path\"
import { pathToFileURL } from \"node:url\"
import test from \"node:test\"
import { localStorage } from \"@jobsmith/core/storage\"
import { headcount } from \"@jobsmith/sources\"
import { refreshHeadcount } from \"../src/headcount.ts\"
import { saveResults } from \"../src/snapshot.ts\"
import { fixtureRun } from \"./fixtures.ts\"

const wrap = (value: unknown) => ({ state: \"known\", value })
const row = {
  job_id: \"one\", currentness: \"current\", employer_name: wrap(\" TEST Greenhouse \"), title: wrap(\"Frontend Developer\"),
  locations: [wrap({ country: \"IN\", city: \"Bangalore\" })],
  postings: [{ posting_status: \"listed\", application_url: wrap(\"https://jobs.ashbyhq.com/new-board/one\") }],
}
function source(data: unknown[], cursor: string | null = null, used = 0) {
  const calls: URL[] = []
  const connector = headcount(async input => {
    const url = new URL(String(input))
    calls.push(url)
    const count = url.pathname.endsWith(\"/count\")
    const charged = count ? 0 : data.length
    return Response.json(count ? { count: data.length } : { data, next_cursor: cursor }, { headers: {
      \"X-Data-Records-Used\": String(used + charged), \"X-Data-Records-Remaining\": String(100000 - used - charged),
      \"X-Data-Records-Charged\": String(charged),
    } })
  }, async () => {})
  return { calls, connector }
}

test.beforeEach(() => {
  process.env.HEADCOUNT_API_KEY = \"fixture\"
  delete process.env.HEADCOUNT_MONTHLY_CAP
})

const start = Date.UTC(2026, 11, 1)
test(\"ATS plus Headcount dedupes by company, title and city and persists the other references\", async t => {
  const dir = mkdtempSync(join(tmpdir(), \"merge-\"))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, \"state.sqlite\")
  const { feed } = await refreshHeadcount(path, source([row, {
    ...row, job_id: \"two\", locations: [wrap({ city: \"Pune\", country: \"IN\" })],
  }]).connector, start)
  assert.ok(feed)
  const result = await fixtureRun(() => {}, feed)
  assert.deepEqual(result.counts, {
    boardsAttempted: 6, boardsFetched: 6, sourcesFetched: 7, returned: 13, fetched: 12,
    india: 11, developers: 10, afterFilter: 9, afterDedupe: 7,
    headcount: { returned: 2, status: \"complete\", invalid: 0, loginWalls: 0, directAts: 2, companySites: 0,
      eligible: 2, cached: 0, expired: 0, addedBoards: 1, merged: 9 },
  })
  const store = localStorage()
  t.after(() => store.close())
  const url = pathToFileURL(join(dir, \"jobs.json\"))
  assert.ok(await saveResults(result, store, url))
  const data = JSON.parse(readFileSync(url, \"utf8\"))
  assert.equal(data.jobs.length, 7)
  assert.equal(data.jobs.at(-1).linkType, \"direct-ats\")
  assert.equal(data.jobs.at(-1).location, \"Pune\")
  assert.ok("'!JSON.stringify(data).includes("monthlyUsed"))
  const stored = await store.getJob("greenhouse/fixture/1")
  assert.deepEqual(stored?.alternatives.map(j => j.source), ["greenhouse", "headcount"])
  const second = source([])
  const next = await refreshHeadcount(path, second.connector, start + 1000)
  assert.equal(second.calls[0]?.searchParams.get("first_seen_since"), new Date(start).toISOString())
  assert.equal(next.boards.filter(b => b.slug === "new-board").length, 1)
  const cached = await fixtureRun(() => {}, next.feed)
  assert.equal(cached.counts.headcount?.cached, 2)
  assert.equal(cached.jobs.length, 7)
  const expired = await refreshHeadcount(path, source([]).connector, start + 31 * 86_400_000)
  assert.equal(expired.feed?.expired, 2)
  assert.equal(expired.feed?.jobs.length, 0)
})

test("a capped walk resumes the same window after rollover and a failed read keeps the checkpoint", async t => {
  const dir = mkdtempSync(join(tmpdir(), "resume-"))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, "state.sqlite")
  process.env.HEADCOUNT_MONTHLY_CAP = "1"
  const first = await refreshHeadcount(path, source([row], "resume").connector, start)
  assert.ok(first.feed?.result.stopped)
  const failed = await refreshHeadcount(path, headcount(async () => new Response(null, { status: 503 })), start + 1)
  assert.equal(failed.feed?.result.ok, false)
  assert.equal(failed.feed?.jobs.length, 1)
  const second = source([])
  const resumed = await refreshHeadcount(path, second.connector, start + 2)
  assert.equal(second.calls[1]?.searchParams.get("cursor"), "resume")
  assert.equal(second.calls[1]?.searchParams.get("first_seen_until"), new Date(start).toISOString())
  assert.equal(second.calls[1]?.searchParams.get("limit"), "1")
  assert.equal(resumed.feed?.result.stopped, false)
})
TS
node --input-type=commonjs <<'"'NODE'
const fs=require(\"fs\"), p='apps/worker/test/fixtures.ts'
fs.writeFileSync(p,fs.readFileSync(p,'utf8').replace('import { runPipeline','import type { Feed } from \"../src/headcount.ts\"\\nimport { runPipeline').replace('log: (line: string) => void)', 'log: (line: string) => void, feed?: Feed)').replace('boards, responses, log)','boards, responses, log, feed)'))
NODE
npm run typecheck & checker="'$!
npm test | grep -E '"'"'^✖|''^ℹ|''^  (Error|Assertion|TypeError)|actual:|expected:|''^not ok'"' ; wait \""'$checker"' in /Users/mj/Desktop/jobsmith
 succeeded in 10457ms:

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web

ℹ tests 61
ℹ suites 0
ℹ pass 50
ℹ fail 0
ℹ cancelled 0
ℹ skipped 11
ℹ todo 0
ℹ duration_ms 2402.467677

> typecheck
> tsc --noEmit


codex
The merge fixture produced 7 distinct listings from 9 eligible postings. It grouped Bangalore and Bengaluru together, kept Pune separate, and saved the other source links in storage. The quota fixtures also passed, including resuming a capped page after a failed refresh. I’ll finish the web counts and attribution, then run the full checks.
exec
/bin/bash -lc "git status --short; cat packages/core/src/storage.ts; cat apps/worker/src/headcount.ts; rg \"skip|chromium|PLAYWRIGHT\" apps/agent/test/agent.test.ts; ls -l ~/Library/Caches/ms-playwright/; ls /private/tmp | grep -E 'chrom|playwright'" in /Users/mj/Desktop/jobsmith
 exited 1 in 0ms:
 M .gitignore
 M apps/agent/src/index.ts
 M apps/web/app/jobs/data.ts
 M apps/worker/src/cli.ts
 M apps/worker/src/jobs.ts
 M apps/worker/src/pipeline.ts
 M apps/worker/src/snapshot.ts
 M apps/worker/test/fixtures.ts
 M bridge/RESULT.md
 M package-lock.json
 M packages/core/package.json
 M packages/core/src/index.ts
 M packages/sources/src/connector.ts
 M packages/sources/src/index.ts
?? .env.example
?? apps/worker/src/headcount.ts
?? apps/worker/test/headcount.test.ts
?? packages/core/migrations/
?? packages/core/src/eligibility.ts
?? packages/core/src/storage.ts
?? packages/core/test/storage.test.ts
?? packages/sources/src/headcount-links.ts
?? packages/sources/src/headcount.ts
?? packages/sources/test/headcount.test.ts
import { readFileSync } from "node:fs"
import { DatabaseSync } from "node:sqlite"
import postgres from "postgres"
import type { Job, PlanGate, Profile } from "./index.ts"
import type { ApplicationKey, Outcome } from "./tracker.ts"

export type StoredJob = Job & { id: string; alternatives: readonly Job[] }
export type User = { id: string; authSubject: string } & NonNullable<Parameters<PlanGate>[0]>
export type StoredProfile = Profile & { resumeRef?: string }
export type StoredApplication = ApplicationKey & { id: string }
export type TrackerEntry = { runId: string; outcome: Outcome }

export interface Storage {
  saveJob(job: StoredJob, lastSeenAt: string): Promise<void>
  getJob(id: string): Promise<StoredJob | null>
  saveUser(user: User): Promise<void>
  getUser(id: string): Promise<User | null>
  saveProfile(profile: StoredProfile): Promise<void>
  getProfile(userId: string): Promise<StoredProfile | null>
  createApplication(application: StoredApplication): Promise<void>
  getApplication(key: ApplicationKey): Promise<StoredApplication | null>
  appendTracker(applicationId: string, entry: TrackerEntry): Promise<void>
  history(applicationId: string): Promise<TrackerEntry[]>
  close(): Promise<void>
}

type Query = (statement: string, values: string[]) => Promise<readonly Record<string, unknown>[]>

// Statements are fixed here. All caller values, including serialized objects, are bound separately.
function repository(query: Query, close: Storage["close"]): Storage {
  return {
    async saveJob(job, lastSeenAt) {
      await query(`INSERT INTO jobs (id, data, last_seen_at) VALUES ($1, $2, $3)
        ON CONFLICT (id) DO UPDATE SET data = excluded.data, last_seen_at = excluded.last_seen_at`,
        [job.id, JSON.stringify(job), lastSeenAt])
    },
    async getJob(id) {
      const [row] = await query("SELECT data FROM jobs WHERE id = $1", [id])
      return row ? JSON.parse(String(row.data)) : null
    },
    async saveUser(user) {
      await query(`INSERT INTO users (id, auth_subject, plan, active) VALUES ($1, $2, $3, $4)
        ON CONFLICT (id) DO UPDATE SET plan = excluded.plan, active = excluded.active`,
        [user.id, user.authSubject, user.plan, user.active ? "1" : "0"])
    },
    async getUser(id) {
      const [row] = await query("SELECT auth_subject, plan, active FROM users WHERE id = $1", [id])
      return row ? { id, authSubject: String(row.auth_subject), plan: row.plan as User["plan"],
        active: row.active === true || row.active === 1 } : null
    },
    async saveProfile(profile) {
      await query(`INSERT INTO profiles (user_id, data) VALUES ($1, $2)
        ON CONFLICT (user_id) DO UPDATE SET data = excluded.data, updated_at = CURRENT_TIMESTAMP`,
        [profile.userId, JSON.stringify(profile)])
    },
    async getProfile(userId) {
      const [row] = await query("SELECT data FROM profiles WHERE user_id = $1", [userId])
      return row ? JSON.parse(String(row.data)) : null
    },
    async createApplication({ id, userId, jobId }) {
      await query("INSERT INTO applications (id, user_id, job_id) VALUES ($1, $2, $3)", [id, userId, jobId])
    },
    async getApplication({ userId, jobId }) {
      const [row] = await query("SELECT id FROM applications WHERE user_id = $1 AND job_id = $2", [userId, jobId])
      return row ? { id: String(row.id), userId, jobId } : null
    },
    async appendTracker(applicationId, { runId, outcome }) {
      if (outcome.state === "submitted" && !outcome.confirmation.trim()) throw new Error("Missing confirmation")
      await query("INSERT INTO tracker (run_id, application_id, state, outcome) VALUES ($1, $2, $3, $4)",
        [runId, applicationId, outcome.state, JSON.stringify(outcome)])
    },
    async history(applicationId) {
      const rows = await query(`SELECT run_id, outcome FROM tracker
        WHERE application_id = $1 ORDER BY recorded_at, run_id`, [applicationId])
      return rows.map(row => ({ runId: String(row.run_id), outcome: JSON.parse(String(row.outcome)) }))
    },
    close,
  }
}

export function localStorage(path = ":memory:"): Storage {
  const db = new DatabaseSync(path, { enableForeignKeyConstraints: true })
  db.exec(readFileSync(new URL("../migrations/001_initial.sql", import.meta.url), "utf8"))
  return repository(async (sql, args) => db.prepare(sql.replace(/\$\d+/g, "?")).all(...args),
    async () => db.close())
}

export function openStorage(localPath?: string): Storage {
  const url = process.env.DATABASE_URL?.trim()
  if (!url) return localStorage(localPath)
  // Postgres.js connects lazily. Never migrate an external database from a worker.
  const sql = postgres(url, { max: 2, connect_timeout: 10, prepare: false })
  return repository(async (statement, values) => sql.unsafe(statement, values), () => sql.end())
}
import { DatabaseSync } from "node:sqlite"
import type { CompanySlug, Job } from "@jobsmith/core"
import { headcount, type HeadcountWindow } from "@jobsmith/sources"
import { boards } from "./boards.ts"

interface State {
  since: string
  resume?: HeadcountWindow
  boards: CompanySlug[]
  cache: { job: Job; received: number }[]
}

const month = 30 * 86_400_000
const boardKey = (b: CompanySlug) => b.source + "/" + b.slug.toLowerCase()

// Keep the cursor, the corresponding page of jobs and discovered boards together.
// BEGIN IMMEDIATE serializes the account check and fetch across local processes.
export async function refreshHeadcount(path: string, connector = headcount(), now = Date.now()) {
  const db = new DatabaseSync(path)
  try {
    db.exec("BEGIN IMMEDIATE; CREATE TABLE IF NOT EXISTS sync (id INTEGER PRIMARY KEY, data TEXT NOT NULL)")
    const row = db.prepare("SELECT data FROM sync WHERE id = 1").get()
    const state: State = row ? JSON.parse(String(row.data)) : {
      since: new Date(now - month).toISOString(), boards: [], cache: [],
    }
    const all = new Map([...boards, ...state.boards].map(board => [boardKey(board), board]))
    const currentBoards = [...all.values()]
    if (!process.env.HEADCOUNT_API_KEY?.trim()) return { boards: currentBoards }

    const window = state.resume ?? { since: state.since, until: new Date(now).toISOString() }
    const result = await connector.fetchJobs(window)
    const cache = new Map(state.cache.filter(item => item.received > now - month)
      .map(item => [item.job.externalId, item]))
    const expired = state.cache.length - cache.size
    if (result.ok) {
      for (const board of result.boards) {
        if (!all.has(boardKey(board))) all.set(boardKey(board), board)
      }
      for (const job of result.jobs) cache.set(job.externalId, { job, received: now })
      state.cache = [...cache.values()]
      state.boards = [...all.values()].slice(boards.length)
      state.resume = result.resume
      if (!result.stopped) state.since = window.until
      db.prepare("INSERT OR REPLACE INTO sync VALUES (1, ?)").run(JSON.stringify(state))
    }
    db.exec("COMMIT")
    return {
      boards: currentBoards,
      feed: { result, expired, addedBoards: all.size - currentBoards.length,
        jobs: [...cache.values()].map(item => item.job) },
    }
  } finally {
    db.close()
  }
}

export type Feed = Awaited<ReturnType<typeof refreshHeadcount>>["feed"]
import { chromium, type Browser } from "playwright"
      browser = await chromium.launch()
      unavailable = "Chromium is missing. Run npx playwright install chromium."
  if (unavailable) t.skip(unavailable)
ls: /Users/mj/Library/Caches/ms-playwright/: No such file or directory

exec
/bin/bash -lc 'ls -l node_modules/.bin/playwright* node_modules/playwright/cli.js; PLAYWRIGHT_BROWSERS_PATH=/private/tmp/jobsmith-postgres.fR23Fdsj/browsers node node_modules/playwright/cli.js install --only-shell chromium' in /Users/mj/Desktop/jobsmith
 exited 1 in 1356ms:
ls: node_modules/.bin/playwright*: No such file or directory
-rwxr--r--  1 mj  staff  713 May 22  2026 node_modules/playwright/cli.js
Downloading Chromium Headless Shell 143.0.7499.4 (playwright build v1200)[2m from https://cdn.playwright.dev/dbazure/download/playwright/builds/chromium/1200/chromium-headless-shell-mac.zip[22m
(node:10215) [DEP0169] DeprecationWarning: `url.parse()` behavior is not standardized and prone to errors that have security implications. Use the WHATWG URL API instead. CVEs are not issued for `url.parse()` vulnerabilities.
(Use `node --trace-deprecation ...` to show where the warning was created)
Error: getaddrinfo ENOTFOUND cdn.playwright.dev
    at GetAddrInfoReqWrap.onlookupall [as oncomplete] (node:internal/dns/promises:101:17) {
  errno: -3008,
  code: 'ENOTFOUND',
  syscall: 'getaddrinfo',
  hostname: 'cdn.playwright.dev'
}
Downloading Chromium Headless Shell 143.0.7499.4 (playwright build v1200)[2m from https://playwright.download.prss.microsoft.com/dbazure/download/playwright/builds/chromium/1200/chromium-headless-shell-mac.zip[22m
(node:10217) [DEP0169] DeprecationWarning: `url.parse()` behavior is not standardized and prone to errors that have security implications. Use the WHATWG URL API instead. CVEs are not issued for `url.parse()` vulnerabilities.
(Use `node --trace-deprecation ...` to show where the warning was created)
Error: getaddrinfo ENOTFOUND playwright.download.prss.microsoft.com
    at GetAddrInfoReqWrap.onlookupall [as oncomplete] (node:internal/dns/promises:101:17) {
  errno: -3008,
  code: 'ENOTFOUND',
  syscall: 'getaddrinfo',
  hostname: 'playwright.download.prss.microsoft.com'
}
Downloading Chromium Headless Shell 143.0.7499.4 (playwright build v1200)[2m from https://cdn.playwright.dev/builds/chromium/1200/chromium-headless-shell-mac.zip[22m
(node:10218) [DEP0169] DeprecationWarning: `url.parse()` behavior is not standardized and prone to errors that have security implications. Use the WHATWG URL API instead. CVEs are not issued for `url.parse()` vulnerabilities.
(Use `node --trace-deprecation ...` to show where the warning was created)
Error: getaddrinfo ENOTFOUND cdn.playwright.dev
    at GetAddrInfoReqWrap.onlookupall [as oncomplete] (node:internal/dns/promises:101:17) {
  errno: -3008,
  code: 'ENOTFOUND',
  syscall: 'getaddrinfo',
  hostname: 'cdn.playwright.dev'
}
Downloading Chromium Headless Shell 143.0.7499.4 (playwright build v1200)[2m from https://cdn.playwright.dev/dbazure/download/playwright/builds/chromium/1200/chromium-headless-shell-mac.zip[22m
(node:10219) [DEP0169] DeprecationWarning: `url.parse()` behavior is not standardized and prone to errors that have security implications. Use the WHATWG URL API instead. CVEs are not issued for `url.parse()` vulnerabilities.
(Use `node --trace-deprecation ...` to show where the warning was created)
Error: getaddrinfo ENOTFOUND cdn.playwright.dev
    at GetAddrInfoReqWrap.onlookupall [as oncomplete] (node:internal/dns/promises:101:17) {
  errno: -3008,
  code: 'ENOTFOUND',
  syscall: 'getaddrinfo',
  hostname: 'cdn.playwright.dev'
}
Downloading Chromium Headless Shell 143.0.7499.4 (playwright build v1200)[2m from https://playwright.download.prss.microsoft.com/dbazure/download/playwright/builds/chromium/1200/chromium-headless-shell-mac.zip[22m
(node:10220) [DEP0169] DeprecationWarning: `url.parse()` behavior is not standardized and prone to errors that have security implications. Use the WHATWG URL API instead. CVEs are not issued for `url.parse()` vulnerabilities.
(Use `node --trace-deprecation ...` to show where the warning was created)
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
    at ChildProcess.<anonymous> (/Users/mj/Library/Caches/ms-playwright-go/1.57.0/package/lib/server/registry/browserFetcher.js:94:32)
    at ChildProcess.emit (node:events:508:28)
    at ChildProcess._handle.onexit (node:internal/child_process:294:12)

exec
/bin/bash -lc 'PLAYWRIGHT_BROWSERS_PATH=/private/tmp/jobsmith-postgres.fR23Fdsj/browsers node node_modules/playwright/cli.js install --only-shell chromium' in /Users/mj/Desktop/jobsmith
2026-12-22T14:16:27.800612Z ERROR codex_app_server::bespoke_event_handling: client approval request failed
 exited 1:
2026-12-22T14:16:27.805675Z ERROR codex_core::tools::router: error=exec_command failed: CreateProcess { message: "Rejected(\"approval request failed\")" }
exec
/bin/bash -lc 'cat apps/web/app/jobs/page.tsx; cat apps/worker/src/snapshot.ts; git diff --check -- ":!bridge"; git diff -- packages/core/src/index.ts' in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
import { snapshot } from "../snapshot"
import { dateLabel } from "./data"
import { JobBoard } from "./board"

export const metadata = { title: "Developer jobs in India · Jobsmith" }

export default function Jobs() {
  const counts = snapshot?.counts
  return (
    <main className="wrap py-10">
      <p className="label">Fresher &amp; junior · India</p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight">Developer jobs</h1>
      {snapshot && counts && (
        <details className="mt-3 max-w-3xl text-sm leading-6 text-neutral-400">
          <summary className="cursor-pointer hover:text-white">
            Refreshed {dateLabel(snapshot.generatedAt)} · {counts.boardsFetched} of {counts.boardsAttempted} boards
            {" · "}{counts.sourcesFetched} sources · How we filtered
          </summary>
          <p className="mt-2">
            {counts.returned} returned → {counts.fetched} public → {counts.india} in India → {counts.developers} developer roles
            {" → "}{counts.afterFilter} without senior requirements we could identify → {counts.afterDedupe} distinct listings.
            Some boards omit experience or skills. Check the posting before applying.
          </p>
          {snapshot.failedBoards.length > 0 && <p>Unavailable boards — {snapshot.failedBoards.join(", ")}</p>}
        </details>
      )}
      <JobBoard jobs={snapshot?.jobs ?? []} available={Boolean(snapshot)} />
    </main>
  )
}
import { rename, writeFile } from "node:fs/promises"
import type { JobsSnapshot } from "@jobsmith/core"
import type { Storage } from "@jobsmith/core/storage"
import type { runPipeline } from "./pipeline.ts"

type Results = Awaited<ReturnType<typeof runPipeline>>

export function snapshot(result: Results, origin: JobsSnapshot["origin"]): JobsSnapshot {
  const { counts, failedBoards } = result
  return {
    origin, generatedAt: new Date().toISOString(), counts, failedBoards,
    jobs: result.jobs.map(job => ({
      id: [job.source, job.slug, encodeURIComponent(job.externalId)].join("/"),
      company: job.company, title: job.title, location: /^in$/i.test(job.location) ? "India" : job.location,
      remote: job.remote ?? /\bremote\b/i.test(job.location + " " + job.title),
      source: job.source, slug: job.slug, externalId: job.externalId,
      ...(job.linkType && { linkType: job.linkType }),
      ...(job.attribution && { attribution: job.attribution }),
      applyUrl: job.applyUrl, skills: job.skills, postedAt: job.postedAt,
    })),
  }
}

export const destination = new URL("../../web/data/jobs.json", import.meta.url)

export async function publish(data: JobsSnapshot, target = destination) {
  // Do not replace a good snapshot on total failure, or a partial outage
  // that yields no usable listings. A complete, empty refresh is meaningful.
  const hc = data.counts.headcount
  if (!data.counts.boardsFetched && !(hc?.eligible && data.jobs.length)) return false
  if (!data.jobs.length && (data.failedBoards.length || (hc && hc.status !== "complete"))) return false
  const temporary = new URL(target.href + "." + process.pid + ".tmp")
  await writeFile(temporary, JSON.stringify(data, null, 2) + "\n")
  await rename(temporary, target)
  return true
}

export async function saveResults(result: Results, storage: Storage, target = destination) {
  const data = snapshot(result, "live")
  for (const [index, job] of result.jobs.entries()) {
    await storage.saveJob({ ...job, id: data.jobs[index]!.id }, data.generatedAt)
  }
  return publish(data, target)
}
diff --git a/packages/core/src/index.ts b/packages/core/src/index.ts
index cb5ecf5..df4fa8c 100644
--- a/packages/core/src/index.ts
+++ b/packages/core/src/index.ts
@@ -1,12 +1,17 @@
-export type Source = "greenhouse" | "lever" | "ashby" | "workable" | "smartrecruiters" | "recruitee"
+export type BoardSource = "greenhouse" | "lever" | "ashby" | "workable" | "smartrecruiters" | "recruitee"
+
+export type Source = BoardSource | "headcount"
 
 export interface CompanySlug {
-  source: Source
+  source: BoardSource
   slug: string
   company: string
 }
 
-export interface Job extends CompanySlug {
+export interface Job extends Omit<CompanySlug, "source"> {
+  source: Source
+  linkType?: "direct-ats" | "company-site" | "login-wall"
+  attribution?: { text: string; link: string }
   externalId: string
   title: string
   location: string
@@ -36,6 +41,11 @@ export interface JobsSnapshot {
     developers: number
     afterFilter: number
     afterDedupe: number
+    headcount?: {
+      status: "complete" | "capped" | "failed"
+      returned: number; invalid: number; loginWalls: number; directAts: number; companySites: number
+      eligible: number; cached: number; expired: number; addedBoards: number; merged: number
+    }
   }
   failedBoards: string[]
   jobs: Listing[]
@@ -51,9 +61,9 @@ export type FetchResult =
   | ({ ok: true } & JobList)
   | { ok: false; error: string; status?: number; retryAfter?: string }
 
-export interface SourceConnector {
-  readonly source: Source
-  fetchJobs(board: CompanySlug): Promise<FetchResult>
+export interface SourceConnector<Input = CompanySlug, Result extends FetchResult = FetchResult> {
+  readonly source: Input extends CompanySlug ? BoardSource : Source
+  fetchJobs(input: Input): Promise<Result>
 }
 
 export interface Profile {

web search: 
web search: site:headcountlabs.com/docs "title_advanced" "OR" Boolean search title limit example
web search: 
web search: site:headcountlabs.com/docs "Boolean search with title_advanced" "phrase" quotes operators
exec
/bin/bash -lc "set -o pipefail
cat > apps/web/app/credits.tsx <<'TS'
import type { Listing } from \"@jobsmith/core\"

export function JobCredits({ job }: { job: Listing }) {
  if ("'!job.attribution) return null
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
TS
node --input-type=commonjs <<'"'NODE'
const fs=require('fs')
function change(file, fn){fs.writeFileSync(file,fn(fs.readFileSync(file,'utf8')))}
change('apps/web/app/layout.tsx',s=>s.replace('import \"./globals.css\"','import { snapshot } from \"./snapshot\"\\nimport { HeadcountCredit } from \"./credits\"\\nimport \"./globals.css\"').replace('        {children}', '        {children}\\n        {snapshot?.counts.headcount && <HeadcountCredit />}'))
change('apps/web/app/page.tsx',s=>s.replace('import { Stack }', 'import { JobCredits } from \"./credits\"\\nimport { Stack }').replace('<a key={job.id} className=\"group block border-t border-neutral-800 py-4\"\\n                href={job.applyUrl} target=\"_blank\" rel=\"noopener noreferrer\">\\n                <p className=\"text-sm text-neutral-400\">{job.company} · {job.location}</p>\\n                <p className=\"mt-1 font-medium group-hover:underline\">{job.title} ↗</p>\\n              </a>',"'`<div key={job.id} className="border-t border-neutral-800 py-4">
                <a className="group block" href={job.applyUrl} target="_blank" rel="noopener noreferrer">
                  <p className="text-sm text-neutral-400">{job.company} · {job.location}</p>
                  <p className="mt-1 font-medium group-hover:underline">{job.title} ↗</p>
                </a>
                <JobCredits job={job} />
              </div>`))
change('"'apps/web/app/jobs/board.tsx',s=>s.replace('import type { Listing }','import { JobCredits } from \"../credits\"\\nimport type { Listing }').replace('                <div className=\"my-5', '                <JobCredits job={job} />\\n                <div className=\"my-5'))
change('apps/web/app/jobs/page.tsx',s=>s.replace('  return (','  const feed = counts?.headcount\\n  return (').replace('identify → {counts.afterDedupe} distinct listings.',"'`identify
            {feed && <> + {feed.cached} cached matches → {feed.merged} combined</>}
            {" → "}{counts.afterDedupe} distinct listings.`).replace('"'          {snapshot.failedBoards',"'`          {feed && (
            <p className="mt-2">
              Headcount Labs refresh {feed.status} · {feed.returned} returned, {feed.directAts} direct ATS links,
              {" "}{feed.companySites} company links, {feed.loginWalls} login walls and {feed.invalid} unavailable.
              {" "}{feed.eligible} qualified. {feed.expired} cached listings expired.
            </p>
          )}
          {snapshot.failedBoards`))
change('"'packages/sources/src/headcount-links.ts',s=>s.replace('  const host = url.hostname',"'`  const host = url.hostname
  let path: string
  try { path = decodeURIComponent(url.pathname + url.search + url.hash) } catch { return null }`).replace('"'test(\\n      decodeURIComponent(url.pathname + url.search + url.hash))','test(path)').replace('  return { type: \"company-site\" }',"'`  if (/(''^|'"\\\\.)(?:myworkdayjobs\\\\.com|myworkdaysite\\\\.com|icims\\\\.com|taleo\\\\.net|successfactors\\\\.(?:com|eu)|oraclecloud\\\\.com)"'$/.test(host)
    || host === "apply.workable.com" || host === "jobs.smartrecruiters.com") return { type: "direct-ats" }
  return { type: "company-site" }`))
change('"'packages/core/src/storage.ts',s=>s.replace('  const sql = postgres(url, { max: 2, connect_timeout: 10, prepare: false })',"'`  const target = URL.parse(url)
  if (!target || !["postgres:", "postgresql:"].includes(target.protocol) || !target.hostname) {
    throw new Error("Invalid DATABASE_URL")
  }
  const sql = postgres(url, {
    max: 2, connect_timeout: 10, prepare: false,
    ...(target.hostname.endsWith(".neon.tech") && { ssl: "verify-full" as const }),
  })`))
change('"'packages/core/test/storage.test.ts',s=>s.replace('import { localStorage,','import { localStorage, openStorage,')+"'`
test("a malformed DATABASE_URL fails without printing its contents or falling back to local storage", () => {
  const previous = process.env.DATABASE_URL
  try {
    process.env.DATABASE_URL = "invalid-value"
    assert.throws(() => openStorage(), { message: "Invalid DATABASE_URL" })
  } finally {
    if (previous === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = previous
  }
})
`)
change('"'packages/sources/src/headcount.ts',s=>s.replace('  const local = places.filter(place => place.country === \"IN\")','  const local = places.filter(place => place.country === \"IN\")').replace('    const link = classifyLink(applyUrl)','    const link = classifyLink(applyUrl)').replace('        title_advanced: \\'developer OR programmer OR \"software engineer\" OR \"software development\" OR SDE OR SWE OR frontend OR backend OR \"full stack\" OR \"software intern\" OR \"software engineering\" OR \"mobile engineer\"\\',',"'`        title_advanced: "(developer OR programmer OR software OR SDE OR SWE OR frontend OR backend OR fullstack " +
          '"'OR \"full stack\" OR \"mobile engineer\" OR \"web engineer\") AND NOT (senior OR lead OR principal OR staff)',"'`).replace('"'        usage.monthlyUsed = readNumber(count, \"Used\")',"'`        await count.body?.cancel()
        usage.monthlyUsed = readNumber(count, "Used")`).replace('"'          const body = record(await response.json())',"'`          const charged = readNumber(response, "Charged")
          usage.records += charged
          usage.monthlyUsed = Math.max(usage.monthlyUsed + charged, readNumber(response, "Used"))
          const body = record(await response.json())`).replace('"'          usage.records += body.data.length\\n','').replace('readNumber(response, \"Charged\") "'!== body.data.length'"','charged "'!== body.data.length'"').replace('          usage.monthlyUsed = Math.max(usage.monthlyUsed + body.data.length, readNumber(response, \"Used\"))\\n',''))
NODE
npm run typecheck & checker="'$!
npm test | grep -E '"'"'^✖|''^ℹ|''^  (Error|Assertion|TypeError)|actual:|expected:|''^not ok'"' ; wait \""'$checker"' in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc "cat packages/sources/src/headcount-links.ts; cat apps/web/app/jobs/page.tsx; cat packages/core/package.json; git diff --stat -- ':"'!bridge'"'; git diff --check -- ':"'!bridge'"'; node -p \"require('fs').readFileSync('packages/sources/src/headcount.ts','utf8').match(/title_advanced: (.*)\\n(.*)/).slice(1).join('').length\"" in /Users/mj/Desktop/jobsmith
 succeeded in 96ms:
import type { BoardSource, Job } from "@jobsmith/core"

type Link = {
  type: NonNullable<Job["linkType"]>
  board?: { source: BoardSource; slug: string }
}

// Classify supplied links only. Never visit a page to see if it asks for a login.
export function classifyLink(href: string): Link | null {
  const url = URL.parse(href)
  if (!url || url.protocol !== "https:" || url.username || url.password || url.port) return null
  const host = url.hostname
  let path: string
  try { path = decodeURIComponent(url.pathname + url.search + url.hash) } catch { return null }
  if (/(^|\.)(linkedin\.com|naukri\.com|internshala\.com|indeed\.com|glassdoor\.com)$/.test(host)
    || /^(login|auth|accounts|signin|sso)\./.test(host)
    || /(?:^|[\/?.#=&_-])(?:log-?in|sign-?in|auth|sso|register)(?:$|[\/?.#=&_-])/i.test(path)) return { type: "login-wall" }

  const [, first, second, third] = url.pathname.split("/")
  const tenant = host.match(/^([a-z0-9-]+)\.recruitee\.com$/)?.[1]
  let source: BoardSource | undefined
  if (/^(?:boards|job-boards)(?:\.eu)?\.greenhouse\.io$/.test(host) && second === "jobs" && third) source = "greenhouse"
  if (/^jobs(?:\.eu)?\.lever\.co$/.test(host) && second) source = "lever"
  if (host === "jobs.ashbyhq.com" && second) source = "ashby"
  if (host === "apply.workable.com" && second === "j" && third) source = "workable"
  if (host === "jobs.smartrecruiters.com" && second) source = "smartrecruiters"
  if (tenant && first === "o" && second) source = "recruitee"
  const slug = tenant ?? first
  if (source && slug && /^[\w-][\w.-]*$/.test(slug)) {
    return { type: "direct-ats", board: { source, slug } }
  }
  if (/(^|\.)(?:myworkdayjobs\.com|myworkdaysite\.com|icims\.com|taleo\.net|successfactors\.(?:com|eu)|oraclecloud\.com)$/.test(host)
    || host === "apply.workable.com" || host === "jobs.smartrecruiters.com") return { type: "direct-ats" }
  return { type: "company-site" }
}
import { snapshot } from "../snapshot"
import { dateLabel } from "./data"
import { JobBoard } from "./board"

export const metadata = { title: "Developer jobs in India · Jobsmith" }

export default function Jobs() {
  const counts = snapshot?.counts
  const feed = counts?.headcount
  return (
    <main className="wrap py-10">
      <p className="label">Fresher &amp; junior · India</p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight">Developer jobs</h1>
      {snapshot && counts && (
        <details className="mt-3 max-w-3xl text-sm leading-6 text-neutral-400">
          <summary className="cursor-pointer hover:text-white">
            Refreshed {dateLabel(snapshot.generatedAt)} · {counts.boardsFetched} of {counts.boardsAttempted} boards
            {" · "}{counts.sourcesFetched} sources · How we filtered
          </summary>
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
          {snapshot.failedBoards.length > 0 && <p>Unavailable boards — {snapshot.failedBoards.join(", ")}</p>}
        </details>
      )}
      <JobBoard jobs={snapshot?.jobs ?? []} available={Boolean(snapshot)} />
    </main>
  )
}
{
  "name": "@jobsmith/core",
  "private": true,
  "type": "module",
  "exports": {
    ".": "./src/index.ts",
    "./tracker": "./src/tracker.ts",
    "./eligibility": "./src/eligibility.ts",
    "./storage": "./src/storage.ts"
  },
  "dependencies": {
    "postgres": "3.4.7"
  }
}
 .gitignore                        |  2 ++
 apps/agent/src/index.ts           |  1 +
 apps/web/app/jobs/board.tsx       |  2 ++
 apps/web/app/jobs/data.ts         |  2 +-
 apps/web/app/jobs/page.tsx        | 12 ++++++++-
 apps/web/app/layout.tsx           |  3 +++
 apps/web/app/page.tsx             | 13 ++++++----
 apps/worker/src/cli.ts            | 26 ++++++++++++++++---
 apps/worker/src/jobs.ts           | 54 +++++++++------------------------------
 apps/worker/src/pipeline.ts       | 48 ++++++++++++++++++++++++++++------
 apps/worker/src/snapshot.ts       | 15 ++++++++++-
 apps/worker/test/fixtures.ts      |  9 ++++---
 package-lock.json                 | 18 ++++++++++++-
 packages/core/package.json        |  7 ++++-
 packages/core/src/index.ts        | 22 +++++++++++-----
 packages/sources/src/connector.ts |  6 ++---
 packages/sources/src/index.ts     |  2 ++
 17 files changed, 165 insertions(+), 77 deletions(-)
206

 succeeded in 10456ms:

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web

ℹ tests 62
ℹ suites 0
ℹ pass 51
ℹ fail 0
ℹ cancelled 0
ℹ skipped 11
ℹ todo 0
ℹ duration_ms 2700.021089

> typecheck
> tsc --noEmit


codex
Typecheck passed. The full suite reported 51 passes, 0 failures, and 11 skips because Chromium is missing. DNS blocked the browser download, and the approval request for a retry was rejected. I’ll verify the production build and check that the public snapshot excludes quota details and credentials.
exec
/bin/bash -lc 'npm run build' in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc "git status --short; cat packages/sources/src/headcount.ts | tail -96; git diff -- package-lock.json; cat apps/web/data/jobs.json | head -22; node -e 'console.log("'!!process.env.HEADCOUNT_API_KEY?.trim())'"'; git check-ignore .env .jobsmith/headcount.sqlite .jobsmith/jobsmith.sqlite; npm ci --dry-run --ignore-scripts --no-audit --no-fund --offline --cache /private/tmp/jobsmith-postgres.fR23Fdsj | tail -8" in /Users/mj/Desktop/jobsmith
 succeeded in 1243ms:
 M .gitignore
 M apps/agent/src/index.ts
 M apps/web/app/jobs/board.tsx
 M apps/web/app/jobs/data.ts
 M apps/web/app/jobs/page.tsx
 M apps/web/app/layout.tsx
 M apps/web/app/page.tsx
 M apps/worker/src/cli.ts
 M apps/worker/src/jobs.ts
 M apps/worker/src/pipeline.ts
 M apps/worker/src/snapshot.ts
 M apps/worker/test/fixtures.ts
 M bridge/RESULT.md
 M package-lock.json
 M packages/core/package.json
 M packages/core/src/index.ts
 M packages/sources/src/connector.ts
 M packages/sources/src/index.ts
?? .env.example
?? apps/web/app/credits.tsx
?? apps/worker/src/headcount.ts
?? apps/worker/test/headcount.test.ts
?? packages/core/migrations/
?? packages/core/src/eligibility.ts
?? packages/core/src/storage.ts
?? packages/core/test/storage.test.ts
?? packages/sources/src/headcount-links.ts
?? packages/sources/src/headcount.ts
?? packages/sources/test/headcount.test.ts
  const text = response.headers.get("X-Data-Records-" + name)
  if (!text || !/^\d+$/.test(text) || !Number.isSafeInteger(Number(text))) throw new Error("Missing usage")
  return Number(text)
}

export function headcount(request: typeof fetch = fetch, pause = () => sleep(1000)):
    SourceConnector<Window, HeadcountResult> {
  return {
    source: "headcount",
    async fetchJobs(window) {
      const key = process.env.HEADCOUNT_API_KEY?.trim()
      const usage = counters()
      const boards = new Map<string, CompanySlug>()
      const fail = (error: string, response?: Response): HeadcountResult => ({
        ok: false, error, status: response?.status, retryAfter: response?.headers.get("retry-after") ?? undefined,
        usage, boards: [], stopped: false,
      })
      if (!key) return fail("HEADCOUNT_API_KEY is absent")
      const cap = process.env.HEADCOUNT_MONTHLY_CAP?.trim() || "50000"
      if (!/^\d+$/.test(cap) || Number(cap) > 100_000) return fail("Invalid HEADCOUNT_MONTHLY_CAP")
      usage.cap = Number(cap)
      const params = new URLSearchParams({
        country: "IN", currentness: "current", stale: "false", posting_status: "listed",
        title_advanced: "(developer OR programmer OR software OR SDE OR SWE OR frontend OR backend OR fullstack " +
          'OR "full stack" OR "mobile engineer" OR "web engineer") AND NOT (senior OR lead OR principal OR staff)',
        first_seen_since: window.since, first_seen_until: window.until,
      })
      const get = (path: string) => request("https://api.headcountlabs.com/v1/jobs" + path + "?" + params, {
        headers: { Authorization: "Bearer " + key }, redirect: "error", signal: AbortSignal.timeout(30_000),
      })
      const jobs: Job[] = []
      let cursor = window.cursor
      let limit = window.limit
      try {
        // Counts are free. Account usage covers previous runs and other keys, even on a fresh worker.
        const count = await get("/count")
        if (!count.ok) return fail("Headcount count HTTP " + count.status, count)
        await count.body?.cancel()
        usage.monthlyUsed = readNumber(count, "Used")
        let remaining = Math.min(usage.cap - usage.monthlyUsed, readNumber(count, "Remaining"))
        limit ??= Math.min(250, remaining)
        const seen = new Set<string>()
        while (limit > 0 && limit <= remaining) {
          params.set("limit", String(limit))
          if (cursor) {
            if (seen.has(cursor)) return fail("Repeated Headcount cursor")
            seen.add(cursor)
            params.set("cursor", cursor)
          }
          await pause()
          const response = await get("")
          if (!response.ok) return fail("Headcount HTTP " + response.status, response)
          const charged = readNumber(response, "Charged")
          usage.records += charged
          usage.monthlyUsed = Math.max(usage.monthlyUsed + charged, readNumber(response, "Used"))
          const body = record(await response.json())
          if (!Array.isArray(body.data)) return fail("Invalid Headcount page")
          if (body.data.length > limit || charged !== body.data.length) {
            return fail("Unexpected Headcount record count")
          }
          remaining = Math.min(usage.cap - usage.monthlyUsed, readNumber(response, "Remaining"))
          for (const row of body.data) {
            let job: Job | null
            try { job = parse(row, boards) } catch { job = null }
            if (!job) usage.invalid++
            else if (job.linkType === "login-wall") usage.loginWalls++
            else {
              if (job.linkType === "direct-ats") usage.directAts++
              else usage.companySites++
              jobs.push(job)
            }
          }
          if (body.next_cursor === null) {
            cursor = undefined
            break
          }
          if (!body.data.length) return fail("Empty Headcount page with cursor")
          cursor = required(body.next_cursor, "cursor")
        }
        const filtered = filterStages(jobs)
        usage.india = filtered.india
        usage.developers = filtered.developers
        usage.discovered = boards.size
        const stopped = !!cursor || limit <= 0
        return {
          ok: true, jobs: filtered.jobs, before: usage.records, after: filtered.jobs.length,
          boards: [...boards.values()], usage, stopped,
          resume: cursor ? { ...window, cursor, limit } : undefined,
        }
      } catch {
        // Do not expose request headers, token-bearing errors or response bodies in worker logs.
        return fail("Headcount request, response or usage headers invalid")
      }
    },
  }
}
diff --git a/package-lock.json b/package-lock.json
index 258d42c..3c4497f 100644
--- a/package-lock.json
+++ b/package-lock.json
@@ -1644,6 +1644,19 @@
         "node": "^10 || ^12 || >=14"
       }
     },
+    "node_modules/postgres": {
+      "version": "3.4.7",
+      "resolved": "https://registry.npmjs.org/postgres/-/postgres-3.4.7.tgz",
+      "integrity": "sha512-Jtc2612XINuBjIl/QTWsV5UvE8UHuNblcO3vVADSrKsrc6RqGX6lOW1cEo3CM2v0XG4Nat8nI+YM7/f26VxXLw==",
+      "license": "Unlicense",
+      "engines": {
+        "node": ">=12"
+      },
+      "funding": {
+        "type": "individual",
+        "url": "https://github.com/sponsors/porsager"
+      }
+    },
     "node_modules/react": {
       "version": "19.3.1",
       "resolved": "https://registry.npmjs.org/react/-/react-19.3.1.tgz",
@@ -1821,7 +1834,10 @@
       }
     },
     "packages/core": {
-      "name": "@jobsmith/core"
+      "name": "@jobsmith/core",
+      "dependencies": {
+        "postgres": "3.4.7"
+      }
     },
     "packages/resume": {
       "name": "@jobsmith/resume",
{
  "origin": "live",
  "generatedAt": "2026-12-22T11:45:42.448Z",
  "counts": {
    "boardsAttempted": 11,
    "boardsFetched": 11,
    "sourcesFetched": 6,
    "returned": 1361,
    "fetched": 1361,
    "india": 327,
    "developers": 54,
    "afterFilter": 18,
    "afterDedupe": 16
  },
  "failedBoards": [],
  "jobs": [
    {
      "id": "greenhouse/nice/5078898101",
      "company": "NICE",
      "title": "Software Engineer, CX",
      "location": "India - Pune",
      "remote": false,
false
.env
.jobsmith/headcount.sqlite
.jobsmith/jobsmith.sqlite
add @img/sharp-libvips-linux-arm64 1.3.2
add @img/sharp-libvips-linux-arm 1.3.2
add @img/sharp-libvips-darwin-arm64 1.3.2
add @img/sharp-freebsd-wasm32 0.35.3
add @img/sharp-darwin-arm64 0.35.3
change playwright 1.57.0 => 1.57.0

added 53 packages, and changed 1 package in 904ms

exec
/bin/bash -lc "node -p \"require('./apps/web/data/jobs.json').jobs.map(x=>x.location)\"; cat packages/core/src/eligibility.ts | head -20; git log -3 --oneline" in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
[
  'India - Pune',
  'Bangalore, India',
  'Bengaluru',
  'India - Pune',
  'Bengaluru',
  'Bangalore',
  'Bangalore',
  'Bengaluru',
  'Bengaluru',
  'Bangalore, India',
  'Bangalore, India',
  'India (Remote) / Bangalore, India',
  'Pune',
  'Bangalore, India',
  'Bangalore',
  'Bangalore'
]
import type { Job } from "./index.ts"

const india = /\b(?:india|bengaluru|bangalore|hyderabad|pune|chennai|mumbai|delhi|noida|gurugram|gurgaon|kolkata|ahmedabad|kochi|cochin|trivandrum|thiruvananthapuram|jaipur|chandigarh|indore|coimbatore|bhubaneswar|mysuru|mysore|nagpur|lucknow|surat|mohali|vadodara|visakhapatnam|karnataka|maharashtra|tamil nadu|telangana|kerala|uttar pradesh|haryana|gujarat)\b/i
const developer = /\b(?:developers?|programmer|sde|swe|software (?:development )?(?:engineer|engineering intern|intern))\b/i
const specialty = /\b(?:front[ -]?end|back[ -]?end|full[ -]?stack|web|mobile|android|ios|platform|application|product|java|python|react|node\.js) (?:engineer|intern)\b/i
const senior = /\b(?:sr|senior|lead|staff|principal|architect|manager|director|head|vp|distinguished|expert|mid[ -]?level)\b/i
const higherLevel = /\b(?:sde|swe|engineer|developer)[\s-]*(?:iii|iv|v|[3-9])\b/i
const unrelated = /\b(?:business develop(?:er|ment)|sales|recruiter|advocate|developer relations|technical writer|tester)\b/i

function inIndia({ location, countries }: Job) {
  // A suffix like Indianapolis, IN is ambiguous.
  return india.test(location) || /^(?:remote\s*[-/]\s*)?IN$/i.test(location.trim())
    || countries?.some(country => /^(?:in|ind|india)$/i.test(country))
}

function normalizeTitle(title: string) {
  return title.replace(/\b(sde|swe)([1-9])\b/gi, "$1 $2").replace(/\s+/g, " ")
}

function isDeveloper(title: string) {
c59e233 sources: headcount connector and database-ready worker
693dd65 Serve real jobs from bundled data so production deploys succeed
f36c032 data: real India junior developer jobs snapshot

 succeeded in 26594ms:

> build
> npm run build -w @jobsmith/web


> build
> next build --webpack

▲ Next.js 16.3.0 (webpack)
✓ Running next.config.ts took 175ms

  Creating an optimized production build ...
✓ Compiled successfully in 4.2s
  Running TypeScript ...
  Finished TypeScript in 3.5s ...
  Collecting page data using 3 workers ...
  Generating static pages using 3 workers (0/5) ...
  Generating static pages using 3 workers (1/5) 
  Generating static pages using 3 workers (2/5) 
  Generating static pages using 3 workers (3/5) 
✓ Generating static pages using 3 workers (5/5) in 852ms
  Finalizing page optimization ...
  Collecting build traces ...

Route (app)
┌ ○ /
├ ○ /_not-found
├ ○ /demo
└ ○ /jobs


○  (Static)  prerendered as static content


exec
/bin/bash -lc "git show --stat --oneline HEAD | head -12; git show --stat 693dd65 | head -25; git diff --numstat -- ':"'!bridge'"'; head -6 bridge/RESULT.md" in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
c59e233 sources: headcount connector and database-ready worker
 bridge/TASK.md | 57 +++++++++++++++++++++++++++------------------------------
 1 file changed, 27 insertions(+), 30 deletions(-)
commit 693dd657736e8533111a5640e69419b59b7cfa0c
Author: Mayank Jangid <150515271+Mayank-jangid007@users.noreply.github.com>
Date:   Tue Dec 22 18:02:51 2026 +0530

    Serve real jobs from bundled data so production deploys succeed

 apps/web/data/jobs.json | 8 ++++----
 apps/web/package.json   | 2 +-
 package-lock.json       | 3 ---
 3 files changed, 5 insertions(+), 8 deletions(-)
2	0	.gitignore
1	0	apps/agent/src/index.ts
2	0	apps/web/app/jobs/board.tsx
1	1	apps/web/app/jobs/data.ts
11	1	apps/web/app/jobs/page.tsx
3	0	apps/web/app/layout.tsx
8	5	apps/web/app/page.tsx
22	4	apps/worker/src/cli.ts
12	42	apps/worker/src/jobs.ts
40	8	apps/worker/src/pipeline.ts
14	1	apps/worker/src/snapshot.ts
5	4	apps/worker/test/fixtures.ts
17	1	package-lock.json
6	1	packages/core/package.json
16	6	packages/core/src/index.ts
3	3	packages/sources/src/connector.ts
2	0	packages/sources/src/index.ts
WARNING: This thread is configured to ask a human for approval. `codex exec` runs non-interactively and immediately rejects approval requests it receives.
- To review requests yourself, run this turn from the TUI.
- To change the thread's saved reviewer, pass `--config 'approvals_reviewer="auto_review"'` to `codex exec resume`.
- To disable approval prompts for this and future turns, pass `--config 'approval_policy="never"'` to `codex exec resume`.
OpenAI Codex v0.175.0
--------

exec
/bin/bash -lc "cat packages/sources/src/{greenhouse,ashby,lever}.ts | grep -E 'url:|rows:'; rg -n 'saveJob|\\.history|StoredJob' packages/core/test/storage.test.ts; cat apps/worker/src/cli.ts; cat packages/sources/README.md" in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
    url: slug => "https://boards-api.greenhouse.io/v1/boards/" + slug + "/jobs?content=true",
    rows: body => record(body).jobs,
    url: slug => "https://api.ashbyhq.com/posting-api/job-board/" + slug,
    rows: body => record(body).jobs,
    url: slug => "https://api.lever.co/v0/postings/" + slug + "?mode=json",
    rows: body => body,
6:import { localStorage, openStorage, type StoredJob } from "@jobsmith/core/storage"
8:const job: StoredJob = {
29:  await store.saveJob(job, new Date().toISOString())
37:  assert.deepEqual(await store.history(app.id), [entry])
38:  assert.deepEqual(await store.history("other"), [])
46:  await first.saveJob(job, new Date().toISOString())
48:  await first.saveJob(changed, new Date().toISOString())
import { mkdir } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { openStorage } from "@jobsmith/core/storage"
import { refreshHeadcount } from "./headcount.ts"
import { runPipeline } from "./pipeline.ts"
import { saveResults } from "./snapshot.ts"

// Local builds and CI read the checked-in file without contacting any boards.
const prebuild = process.argv.includes("--prebuild")
if (!prebuild || process.env.VERCEL === "1") {
  const dir = new URL("../../../.jobsmith/", import.meta.url)
  await mkdir(dir, { recursive: true, mode: 0o700 })
  const { boards, feed } = await refreshHeadcount(fileURLToPath(new URL("headcount.sqlite", dir)))
  if (!feed) console.log("Headcount skipped. HEADCOUNT_API_KEY is absent.")
  const result = await runPipeline(boards, undefined, console.log, feed)
  try {
    const storage = openStorage(fileURLToPath(new URL("jobsmith.sqlite", dir)))
    try {
      const written = await saveResults(result, storage)
      console.log(written ? "Wrote apps/web/data/jobs.json" : "Refresh unavailable. Kept the previous snapshot.")
    } finally {
      await storage.close()
    }
  } catch {
    console.error("Storage or snapshot write failed. Check local permissions or database configuration and migration.")
    process.exitCode = 1
  }
  if (result.errors.length && !prebuild) process.exitCode = 1
}
# Jobsmith sources

Provide one TypeScript SourceConnector per permitted source. Planned
sources include Greenhouse, Lever, Ashby, Workable, SmartRecruiters,
Recruitee, Headcount Labs and approved remote feeds. Normalize listings
and preserve source IDs and official apply links.

exec
/bin/bash -lc "set -o pipefail
node --input-type=commonjs <<'NODE'
const fs=require('fs')
function change(file,fn){fs.writeFileSync(file,fn(fs.readFileSync(file,'utf8')))}
change('packages/sources/src/headcount-links.ts',s=>s.replace('  const slug = tenant ?? first',"'`  let slug = tenant ?? first
  if (/''^(?:boards|job-boards)(?:'"\\\\.eu)?\\\\.greenhouse\\\\.io"'$/.test(host)
    && first === "embed" && second === "job_app" && url.searchParams.has("token")) {
    source = "greenhouse"
    slug = url.searchParams.get("for") ?? undefined
  }`))
change('"'packages/sources/src/headcount.ts',s=>s.replace('export interface Window {','export interface HeadcountWindow {').replace('resume?: Window','resume?: HeadcountWindow').replace('SourceConnector<Window,','SourceConnector<HeadcountWindow,').replace('      const params = new URLSearchParams({',"'`      if (window.limit !== undefined && (!Number.isInteger(window.limit) || window.limit < 1 || window.limit > 250)) {
        return fail("Invalid Headcount page size")
      }
      const params = new URLSearchParams({`).replace('"'          if (body.data.length > limit', '          if (body.data.length > limit').replace('        let remaining = Math.min(usage.cap - usage.monthlyUsed, readNumber(count, \"Remaining\"))','        let remaining = Math.min(usage.cap - usage.monthlyUsed, readNumber(count, \"Remaining\"))'))
change('packages/sources/src/index.ts',s=>s.replace('type Window as HeadcountWindow','type HeadcountWindow'))
change('apps/worker/src/headcount.ts',s=>s.replace('    if ("'!process.env.HEADCOUNT_API_KEY?.trim()) return { boards: currentBoards }'"',"'`    if (!process.env.HEADCOUNT_API_KEY?.trim()) {
      db.exec("COMMIT")
      return { boards: currentBoards }
    }`).replace('"'    if (result.ok) {',"'`    const fresh = new Set(result.ok ? result.jobs.map(job => job.externalId) : [])
    const retained = [...cache.keys()].filter(id => !fresh.has(id)).length
    if (result.ok) {`).replace('"'feed: { result, expired, addedBoards:', 'feed: { result, expired, retained, addedBoards:'))
change('apps/worker/src/pipeline.ts',s=>s.replace('    const cached = feed.jobs.length - eligible','    const cached = feed.retained').replace('    log("'`Merge:'"', '    log("'`Headcount repeated IDs: ${eligible + cached - feed.jobs.length}`)'"\\n    log("'`Merge:'"'))
change('packages/sources/test/headcount.test.ts',s=>s.replace('    assert.equal(url.searchParams.get(\"country\"), \"IN\")','    assert.equal(url.searchParams.get(\"country\"), \"IN\")\\n    assert.ok((url.searchParams.get(\"title_advanced\")?.length ?? Infinity) <= 200)').replace('  assert.equal(classifyLink(\"https://jobs.lever.co.evil.invalid/acme/1\")',"'`  assert.deepEqual(classifyLink("https://boards.greenhouse.io/embed/job_app?for=example&token=123")?.board,
    { source: "greenhouse", slug: "example" })
  assert.equal(classifyLink("https://jobs.lever.co.evil.invalid/acme/1")`)+`
test("a bad response after a charge counts the records and never follows another page", async () => {
  const f = fixture(page(8), new Response("invalid", { headers: {
    "X-Data-Records-Used": "10", "X-Data-Records-Charged": "2", "X-Data-Records-Remaining": "99990",
  } }))
  const result = await f.run()
  assert.ok(!result.ok)
  assert.equal(result.usage.records, 2)
  assert.equal(result.usage.monthlyUsed, 10)
  assert.equal(f.calls.length, 2)
})
`)
change('"'apps/worker/test/headcount.test.ts',s=>s+"'`
test("a worker without a key skips all Headcount HTTP calls", async t => {
  const dir = mkdtempSync(join(tmpdir(), "disabled-"))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  delete process.env.HEADCOUNT_API_KEY
  const stub = source([])
  const result = await refreshHeadcount(join(dir, "state.sqlite"), stub.connector, start)
  assert.equal(result.feed, undefined)
  assert.equal(stub.calls.length, 0)
})

test("a competing worker cannot request records during a local quota check", async t => {
  const dir = mkdtempSync(join(tmpdir(), "lock-"))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, "state.sqlite")
  const stub = source([])
  const only = refreshHeadcount(path, stub.connector, start)
  await assert.rejects(refreshHeadcount(path, stub.connector, start), /locked/)
  assert.ok((await only).feed?.result.ok)
  assert.equal(stub.calls.length, 2)
})
`)
NODE
npm run typecheck & checker=$!
npm test | grep -E '"'"'^✖|''^ℹ|''^  (Error|Assertion|TypeError)|actual:|expected:|''^not ok'"' ; wait \""'$checker"' in /Users/mj/Desktop/jobsmith
 succeeded in 10025ms:

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web

ℹ tests 65
ℹ suites 0
ℹ pass 54
ℹ fail 0
ℹ cancelled 0
ℹ skipped 11
ℹ todo 0
ℹ duration_ms 2596.380033

> typecheck
> tsc --noEmit


exec
/bin/bash -lc 'set -e
work=/private/tmp/jobsmith-postgres.fR23Fdsj/smoke
mkdir -p "$work/apps/web/data"
cp -R apps/worker "$work/apps/"
ln -s "$PWD/node_modules" "$work/node_modules"
cd "$work"
cat > offline.mjs <<'"'JS'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
delete process.env.DATABASE_URL
delete process.env.HEADCOUNT_MONTHLY_CAP
let requests=0
const fake=process.argv.includes('--fixture')
if (fake) process.env.HEADCOUNT_API_KEY=\"offline-sentinel\"
else delete process.env.HEADCOUNT_API_KEY
const known=value=>({state:\"known\",value})
const sample={
  job_id:'001', currentness:'current', employer_name:known('Example'), title:known('Junior Developer'),
  locations:[known({country:'IN',city:'Pune'})],postings:[{posting_status:'listed',application_url:known('https://jobs.lever.co/example/post')}]
}
globalThis.fetch=async input=>{
  const url=new URL(input)
  requests++
  if(url.hostname==='api.headcountlabs.com'){
    const count=url.pathname.endsWith('/count')
    const records=count?0:1
    return Response.json(count?{count:1}:{data:[sample],next_cursor:null},{headers:{'X-Data-Records-Used':String(records),'X-Data-Records-Remaining':String(100000-records),'X-Data-Records-Charged':String(records)}})
  }
  if(url.hostname==='api.lever.co')return Response.json([])
  if(url.hostname==='api.smartrecruiters.com')return Response.json({content:[],totalFound:0})
  if(url.hostname.endsWith('.recruitee.com'))return Response.json({offers:[]})
  return Response.json({jobs:[]})
}
await import('./apps/worker/src/cli.ts')
const snapshot=readFileSync('apps/web/data/jobs.json','utf8')
const db=new DatabaseSync('.jobsmith/jobsmith.sqlite',{readOnly:true})
assert.equal(requests,fake?13:11)
assert.equal(JSON.parse(snapshot).jobs.length,fake?1:0)
assert.equal(db.prepare('SELECT count(*) AS n FROM jobs').get().n,fake?1:0)
assert.ok("'!/offline-sentinel|HEADCOUNT_API_KEY|monthlyUsed|DATABASE_URL/.test(snapshot))
db.close()
console.log('"'Offline CLI assertions passed',requests)
JS
node offline.mjs | tail -9
node offline.mjs --fixture | tail -14" in /Users/mj/Desktop/jobsmith
 succeeded in 1422ms:
(node:10595) ExperimentalWarning: SQLite is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
workable fetched: 0, failed boards: 0
smartrecruiters fetched: 0, failed boards: 0
recruitee fetched: 0, failed boards: 0
Boards fetched: 11/11, sources: 6/6
Returned: 0, listed: 0, India: 0, developer: 0
After filter: 0
After dedupe: 0
Wrote apps/web/data/jobs.json
Offline CLI assertions passed 11
(node:10597) ExperimentalWarning: SQLite is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
smartrecruiters fetched: 0, failed boards: 0
recruitee fetched: 0, failed boards: 0
Headcount complete: 1 records, monthly used 1, cap 50000
Headcount links: 1 direct ATS, 0 company, 0 login walls, 0 unavailable
Headcount India: 1, developer: 1, eligible: 1, cached: 0, expired: 0
Headcount boards: 1 discovered, 1 added for next refresh
Headcount repeated IDs: 0
Merge: 0 ATS + 1 Headcount = 1, duplicates: 0
Boards fetched: 11/11, sources: 7/7
Returned: 1, listed: 1, India: 1, developer: 1
After filter: 1
After dedupe: 1
Wrote apps/web/data/jobs.json
Offline CLI assertions passed 13

exec
/bin/bash -lc 'cat apps/worker/src/headcount.ts; git status --short; cat apps/worker/README.md' in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
import { DatabaseSync } from "node:sqlite"
import type { CompanySlug, Job } from "@jobsmith/core"
import { headcount, type HeadcountWindow } from "@jobsmith/sources"
import { boards } from "./boards.ts"

interface State {
  since: string
  resume?: HeadcountWindow
  boards: CompanySlug[]
  cache: { job: Job; received: number }[]
}

const month = 30 * 86_400_000
const boardKey = (b: CompanySlug) => b.source + "/" + b.slug.toLowerCase()

// Keep the cursor, the corresponding page of jobs and discovered boards together.
// BEGIN IMMEDIATE serializes the account check and fetch across local processes.
export async function refreshHeadcount(path: string, connector = headcount(), now = Date.now()) {
  const db = new DatabaseSync(path)
  try {
    db.exec("BEGIN IMMEDIATE; CREATE TABLE IF NOT EXISTS sync (id INTEGER PRIMARY KEY, data TEXT NOT NULL)")
    const row = db.prepare("SELECT data FROM sync WHERE id = 1").get()
    const state: State = row ? JSON.parse(String(row.data)) : {
      since: new Date(now - month).toISOString(), boards: [], cache: [],
    }
    const all = new Map([...boards, ...state.boards].map(board => [boardKey(board), board]))
    const currentBoards = [...all.values()]
    if (!process.env.HEADCOUNT_API_KEY?.trim()) {
      db.exec("COMMIT")
      return { boards: currentBoards }
    }

    const window = state.resume ?? { since: state.since, until: new Date(now).toISOString() }
    const result = await connector.fetchJobs(window)
    const cache = new Map(state.cache.filter(item => item.received > now - month)
      .map(item => [item.job.externalId, item]))
    const expired = state.cache.length - cache.size
    const fresh = new Set(result.ok ? result.jobs.map(job => job.externalId) : [])
    const retained = [...cache.keys()].filter(id => !fresh.has(id)).length
    if (result.ok) {
      for (const board of result.boards) {
        if (!all.has(boardKey(board))) all.set(boardKey(board), board)
      }
      for (const job of result.jobs) cache.set(job.externalId, { job, received: now })
      state.cache = [...cache.values()]
      state.boards = [...all.values()].slice(boards.length)
      state.resume = result.resume
      if (!result.stopped) state.since = window.until
      db.prepare("INSERT OR REPLACE INTO sync VALUES (1, ?)").run(JSON.stringify(state))
    }
    db.exec("COMMIT")
    return {
      boards: currentBoards,
      feed: { result, expired, retained, addedBoards: all.size - currentBoards.length,
        jobs: [...cache.values()].map(item => item.job) },
    }
  } finally {
    db.close()
  }
}

export type Feed = Awaited<ReturnType<typeof refreshHeadcount>>["feed"]
 M .gitignore
 M apps/agent/src/index.ts
 M apps/web/app/jobs/board.tsx
 M apps/web/app/jobs/data.ts
 M apps/web/app/jobs/page.tsx
 M apps/web/app/layout.tsx
 M apps/web/app/page.tsx
 M apps/worker/src/cli.ts
 M apps/worker/src/jobs.ts
 M apps/worker/src/pipeline.ts
 M apps/worker/src/snapshot.ts
 M apps/worker/test/fixtures.ts
 M bridge/RESULT.md
 M package-lock.json
 M packages/core/package.json
 M packages/core/src/index.ts
 M packages/sources/src/connector.ts
 M packages/sources/src/index.ts
?? .env.example
?? apps/web/app/credits.tsx
?? apps/worker/src/headcount.ts
?? apps/worker/test/headcount.test.ts
?? packages/core/migrations/
?? packages/core/src/eligibility.ts
?? packages/core/src/storage.ts
?? packages/core/test/storage.test.ts
?? packages/sources/src/headcount-links.ts
?? packages/sources/src/headcount.ts
?? packages/sources/test/headcount.test.ts
# Jobsmith worker

From the repository root, use Node.js 24 or newer and run `npm ci`, then
`npm run worker`. The worker reads the public APIs in [boards.ts](src/boards.ts)
without credentials. The file starts with 11 companies across six sources.
The 646-board figure is the historical research total. Add verified India
boards with their source, slug and company name. Each source and slug pair
must be unique. Run `npm run typecheck` and `npm test` for offline checks.

`runPipeline(boards)` accepts a list of source, slug and company records.
It reports each board's raw and listed totals, fetched jobs and failed
boards per source, then totals for public, India, developer, non-senior
and deduplicated listings. A failed board
produces an error. The CLI finishes the other boards and exits 1 if any
failed. Ashby direct-link-only postings stay out of public results.

The filter looks for India in the location or country fields, including
common Indian cities. Remote alone is insufficient. It accepts junior and
unlevelled developer titles and excludes senior titles, level III or higher
and explicit experience minimums of three or more years in titles or
available descriptions. Company, title and location are compared ignoring case
and repeated whitespace. Each group keeps its other postings in
`alternatives` in memory. The website shows the newest representative.

The worker replaces `apps/web/data/jobs.json` atomically. Jobs with no
posting date come last. Board and source counts include successful reads,
even when a board has no matches. A partial refresh with jobs identifies
failed boards. A total failure or partial run without matches preserves the
previous file. A complete run without matches publishes an empty list.
The Vercel prebuild logs board failures and continues with the available file.

For offline testing only, `node apps/worker/test/fixtures.ts` overwrites
the snapshot with synthetic responses marked `fixture`. Public pages
exclude them. Run `npm run worker` with network access for real listings.

Connectors recognize a limited set of skills in titles and descriptions.
Call `match(profile, job)` from `@jobsmith/core` for matched and missing
skills. The score is the rounded percentage of distinct job skills covered
by the profile, or zero when the job has no recognized skills.

codex
The web build generated all 5 static pages. I also ran the CLI twice in a temporary workspace with mocked HTTP responses. With no key, it made zero Headcount requests. With a fixture key, it wrote one job to SQLite and JSON, and the JSON contained neither the key nor account usage. The checked-in 16-job snapshot is unchanged.
exec
/bin/bash -lc 'cat apps/worker/src/pipeline.ts; cat packages/sources/src/headcount.ts | head -113; git diff -- apps/web/app/jobs/data.ts; git status --short -- apps/web/data/jobs.json; cat .env.example' in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
import type { CompanySlug, Job, JobsSnapshot, BoardSource, SourceConnector } from "@jobsmith/core"
import { ashby, greenhouse, lever, recruitee, smartrecruiters, workable } from "@jobsmith/sources"
import type { Feed } from "./headcount.ts"
import { boards as curatedBoards } from "./boards.ts"
import { dedupeJobs, filterStages } from "./jobs.ts"

export async function runPipeline(
  boards: readonly CompanySlug[] = curatedBoards,
  connectors: Record<BoardSource, SourceConnector> = {
    greenhouse: greenhouse(), lever: lever(), ashby: ashby(),
    workable: workable(), smartrecruiters: smartrecruiters(), recruitee: recruitee(),
  },
  log: (line: string) => void = console.log,
  feed?: Feed,
) {
  const fetched: Job[] = []
  const errors: string[] = []
  const failedBoards: string[] = []
  const sources = new Map<BoardSource, { fetched: number, failed: number }>()
  const successful = new Set<BoardSource>()
  let returned = 0
  for (const board of boards) {
    const source = sources.get(board.source) ?? { fetched: 0, failed: 0 }
    sources.set(board.source, source)
    const label = board.source + "/" + board.slug
    const result = await connectors[board.source].fetchJobs(board)
    if (!result.ok) {
      source.failed++
      failedBoards.push(label)
      const retry = result.retryAfter ? " (Retry-After: " + result.retryAfter + ")" : ""
      const message = label + " failed: " + result.error + retry
      errors.push(message)
      log(message)
      continue
    }
    successful.add(board.source)
    returned += result.before
    log(label + " returned " + result.before + ", listed " + result.after)
    source.fetched += result.after
    fetched.push(...result.jobs)
  }

  for (const [name, source] of sources) {
    log(name + " fetched: " + source.fetched + ", failed boards: " + source.failed)
  }
  const filtered = filterStages(fetched)
  const combined = [...filtered.jobs, ...(feed?.jobs ?? [])]
  // Keep the newest posting as the displayed representative of each group.
  combined.sort((a, b) => (b.postedAt ?? "").localeCompare(a.postedAt ?? ""))
  const unique = dedupeJobs(combined)
  const counts: JobsSnapshot["counts"] = {
    boardsAttempted: boards.length, boardsFetched: boards.length - errors.length,
    sourcesFetched: successful.size, returned, fetched: fetched.length,
    india: filtered.india, developers: filtered.developers,
    afterFilter: filtered.jobs.length, afterDedupe: unique.after,
  }
  let sourceCount = sources.size
  if (feed) {
    sourceCount++
    const { result, addedBoards, expired } = feed
    const { usage } = result
    const { records, invalid, loginWalls, directAts, companySites } = usage
    const eligible = result.ok ? result.after : 0
    const cached = feed.retained
    const status = !result.ok ? "failed" : result.stopped ? "capped" : "complete"
    counts.headcount = { status, returned: records, invalid, loginWalls, directAts, companySites,
      eligible, cached, expired, addedBoards, merged: combined.length }
    log(`Headcount ${status}: ${records} records, monthly used ${usage.monthlyUsed}, cap ${usage.cap}`)
    log(`Headcount links: ${directAts} direct ATS, ${companySites} company, ${loginWalls} login walls, ${invalid} unavailable`)
    log(`Headcount India: ${usage.india}, developer: ${usage.developers}, eligible: ${eligible}, cached: ${cached}, expired: ${expired}`)
    log(`Headcount boards: ${usage.discovered} discovered, ${addedBoards} added for next refresh`)
    if (result.ok) {
      counts.sourcesFetched++
      counts.returned += records
      counts.fetched += directAts + companySites
      counts.india += usage.india
      counts.developers += usage.developers
      counts.afterFilter += eligible
    } else {
      const message = result.error + (result.retryAfter ? " (Retry-After: " + result.retryAfter + ")" : "")
      errors.push(message)
      log(message)
    }
    log(`Headcount repeated IDs: ${eligible + cached - feed.jobs.length}`)
    log(`Merge: ${filtered.jobs.length} ATS + ${feed.jobs.length} Headcount = ${combined.length}, duplicates: ${combined.length - unique.after}`)
  }
  log(`Boards fetched: ${counts.boardsFetched}/${counts.boardsAttempted}, sources: ${counts.sourcesFetched}/${sourceCount}`)
  log(`Returned: ${counts.returned}, listed: ${counts.fetched}, India: ${counts.india}, developer: ${counts.developers}`)
  log("After filter: " + counts.afterFilter)
  log("After dedupe: " + counts.afterDedupe)
  return { jobs: unique.jobs, counts, failedBoards, errors }
}
import { setTimeout as sleep } from "node:timers/promises"
import type { CompanySlug, FetchResult, Job, SourceConnector } from "@jobsmith/core"
import { filterStages } from "@jobsmith/core/eligibility"
import { locations, normalizeJob, optionalText, postingInfo, record, required } from "./connector.ts"
import { classifyLink } from "./headcount-links.ts"

export interface HeadcountWindow {
  since: string
  until: string
  cursor?: string
  limit?: number
}

function counters() {
  return {
    records: 0, monthlyUsed: 0, cap: 0, invalid: 0, loginWalls: 0, directAts: 0, companySites: 0,
    india: 0, developers: 0, discovered: 0,
  }
}

export type HeadcountResult = FetchResult & {
  usage: ReturnType<typeof counters>
  boards: CompanySlug[]
  stopped: boolean
  resume?: HeadcountWindow
}

function value(field: unknown) {
  const wrapped = record(field ?? {})
  return wrapped.state === "known" || wrapped.state === "derived" ? wrapped.value : undefined
}

function parse(raw: unknown, boards: Map<string, CompanySlug>): Job | null {
  const row = record(raw)
  if (row.currentness !== "current" || row.stale || !Array.isArray(row.locations) || !Array.isArray(row.postings)) return null
  const places = row.locations.map(value).filter(Boolean).map(record)
  const local = places.filter(place => place.country === "IN")
  const location = locations((local.length ? local : places).map(place => place.city), places.map(place => place.country))
  const company = required(value(row.employer_name), "employer")
  const title = required(value(row.title), "title")
  const externalId = required(row.job_id, "job ID")
  let best: Job | undefined
  for (const item of row.postings) {
    const post = record(item)
    const check = record(post.latest_application_check ?? {})
    if (post.posting_status !== "listed" || check.result === "closed" || check.result === "broken") continue
    const applyUrl = optionalText(value(post.application_url)) || optionalText(value(post.posting_url))
    const link = classifyLink(applyUrl)
    if (!link) continue
    const credit = record(post.attribution ?? {})
    let attribution: Job["attribution"]
    if (credit.required === true) {
      const url = URL.parse(optionalText(credit.link))
      if (url?.protocol !== "https:" || !optionalText(credit.text)) continue
      attribution = { text: required(credit.text, "credit"), link: url.href }
    }
    if (link.board) boards.set(link.board.source + "/" + link.board.slug.toLowerCase(), { ...link.board, company })
    if (best?.linkType === "direct-ats" || (best?.linkType === "company-site" && link.type !== "direct-ats")) continue
    best = normalizeJob({ source: "headcount", slug: "india", company }, {
      externalId, title, ...location, description: optionalText(value(row.description)),
      ...postingInfo(post.source_posted_at, value(row.work_arrangement)),
      applyUrl, linkType: link.type, attribution,
    })
  }
  return best ?? null
}

function readNumber(response: Response, name: string) {
  const text = response.headers.get("X-Data-Records-" + name)
  if (!text || !/^\d+$/.test(text) || !Number.isSafeInteger(Number(text))) throw new Error("Missing usage")
  return Number(text)
}

export function headcount(request: typeof fetch = fetch, pause = () => sleep(1000)):
    SourceConnector<HeadcountWindow, HeadcountResult> {
  return {
    source: "headcount",
    async fetchJobs(window) {
      const key = process.env.HEADCOUNT_API_KEY?.trim()
      const usage = counters()
      const boards = new Map<string, CompanySlug>()
      const fail = (error: string, response?: Response): HeadcountResult => ({
        ok: false, error, status: response?.status, retryAfter: response?.headers.get("retry-after") ?? undefined,
        usage, boards: [], stopped: false,
      })
      if (!key) return fail("HEADCOUNT_API_KEY is absent")
      const cap = process.env.HEADCOUNT_MONTHLY_CAP?.trim() || "50000"
      if (!/^\d+$/.test(cap) || Number(cap) > 100_000) return fail("Invalid HEADCOUNT_MONTHLY_CAP")
      usage.cap = Number(cap)
      if (window.limit !== undefined && (!Number.isInteger(window.limit) || window.limit < 1 || window.limit > 250)) {
        return fail("Invalid Headcount page size")
      }
      const params = new URLSearchParams({
        country: "IN", currentness: "current", stale: "false", posting_status: "listed",
        title_advanced: "(developer OR programmer OR software OR SDE OR SWE OR frontend OR backend OR fullstack " +
          'OR "full stack" OR "mobile engineer" OR "web engineer") AND NOT (senior OR lead OR principal OR staff)',
        first_seen_since: window.since, first_seen_until: window.until,
      })
      const get = (path: string) => request("https://api.headcountlabs.com/v1/jobs" + path + "?" + params, {
        headers: { Authorization: "Bearer " + key }, redirect: "error", signal: AbortSignal.timeout(30_000),
      })
      const jobs: Job[] = []
      let cursor = window.cursor
      let limit = window.limit
      try {
        // Counts are free. Account usage covers previous runs and other keys, even on a fresh worker.
        const count = await get("/count")
        if (!count.ok) return fail("Headcount count HTTP " + count.status, count)
        await count.body?.cancel()
        usage.monthlyUsed = readNumber(count, "Used")
        let remaining = Math.min(usage.cap - usage.monthlyUsed, readNumber(count, "Remaining"))
        limit ??= Math.min(250, remaining)
        const seen = new Set<string>()
diff --git a/apps/web/app/jobs/data.ts b/apps/web/app/jobs/data.ts
index 85a2c8c..c89dba6 100644
--- a/apps/web/app/jobs/data.ts
+++ b/apps/web/app/jobs/data.ts
@@ -2,7 +2,7 @@ import { match, type JobsSnapshot, type Listing } from "@jobsmith/core"
 
 export const sourceNames = {
   greenhouse: "Greenhouse", lever: "Lever", ashby: "Ashby", smartrecruiters: "SmartRecruiters",
-  workable: "Workable", recruitee: "Recruitee",
+  headcount: "Headcount Labs", workable: "Workable", recruitee: "Recruitee",
 }
 
 export function publicSnapshot(data: JobsSnapshot) {
HEADCOUNT_API_KEY=
HEADCOUNT_MONTHLY_CAP=
DATABASE_URL=

exec
/bin/bash -lc "set -e
node --input-type=commonjs <<'NODE'
const fs=require('fs')
function change(file,fn){fs.writeFileSync(file,fn(fs.readFileSync(file,'utf8')))}
change('README.md',s=>s.replace('from [the curated boards](apps/worker/src/boards.ts). The worker needs network\\naccess.', 'from [the curated boards](apps/worker/src/boards.ts) and optionally Headcount\\nLabs. The worker needs network access.').replace('Vercel builds attempt a refresh\\nautomatically.', 'Production builds read the bundled snapshot.').replace('Public connectors for Greenhouse, Lever, Ashby, Workable, SmartRecruiters and Recruitee','Six public ATS connectors and optional Headcount Labs').replace('Headcount\\nwas part of the research. The current worker uses the six connectors above.', 'To enable this source, provide "'`HEADCOUNT_API_KEY` in the worker environment.'"\\nSee [quota and storage settings](apps/worker/README.md#headcount-labs).'))
change('apps/worker/README.md',s=>s.replace('available descriptions. Company, title and location are compared ignoring case\\nand repeated whitespace. Each group keeps its other postings in\\n"'`alternatives` in memory.'"', 'available descriptions. The worker groups company, title and city without\\nregard to case or repeated whitespace. It accounts for state and country\\nsuffixes and Bangalore/Bengaluru and Gurgaon/Gurugram. Each stored job\\nkeeps the other postings in "'`alternatives`.'"').replace('The Vercel prebuild logs board failures and continues with the available file.', 'Web builds read the bundled file. Refresh it separately before building.'))
NODE
cat >> apps/worker/README.md <<'MD'

## Headcount Labs

Set the worker environment using the names in [the example](../../.env.example).
With a private root "'`.env` file, Node 24 can load it explicitly with
`node --env-file=.env apps/worker/src/cli.ts`. Never expose these values
to a client bundle. An absent `HEADCOUNT_API_KEY` skips the API.

- `HEADCOUNT_MONTHLY_CAP` defaults to 50,000 records per UTC calendar
  month. Use an integer from 0 to 100000. Keep paid usage off. The
  connector only makes authenticated GET requests to the jobs and count
  endpoints. A [free count and the usage headers](https://headcountlabs.com/docs/rate-limits/)
  bound the first page and each subsequent page. Missing usage fails
  closed. Filtered records still count. The API binds page size to the
  [cursor](https://headcountlabs.com/docs/pagination/), so a refresh
  can stop with fewer than one page left in the budget.
- Run one worker on persistent disk. The private `.jobsmith/headcount.sqlite`
  file locks competing local refreshes and stores the first-seen window,
  cursor, cache and additional board slugs. Other machines and independent
  API consumers can spend the shared allowance between responses. Use one
  consumer for a strict custom account cap. This file stays local even
  when Postgres is configured.
- The first request covers the last 30 days. A completed window advances
  the next [first-seen filter](https://headcountlabs.com/docs/filters/).
  Capped walks keep their cursor. Failed reads leave the checkpoint
  unchanged. Retried pages may cost records again. Cached matches expire
  30 days after receipt. A job may close sooner, so check the source.
- The CLI counts direct ATS, company, apparent login and unusable links.
  Classification uses URL patterns without visiting the destination.
  Only public links enter matching. Headcount listings are manual only.
  New supported ATS slugs join the next board refresh.
- The public snapshot excludes usage, credentials, cursors and full
  descriptions. Headcount data follows the [Headcount Labs licence](https://headcountlabs.com/license/).
  Keep attribution on public pages and share a published derivative
  database under ODbL 1.0.

## Storage

`@jobsmith/core/storage` provides an in-memory SQLite store for tests.
The worker defaults to `.jobsmith/jobsmith.sqlite`. It upserts displayed
jobs and their alternative postings before replacing the web JSON.
The jobs table retains previous records for application references.
The snapshot defines the current public list.

For a later Postgres or Neon deployment, apply the
[initial migration](../../packages/core/migrations/001_initial.sql)
separately, then provide `DATABASE_URL` to the worker. It never runs
schema changes on Postgres. The new storage contract also covers users,
profiles, applications and tracker outcomes. The existing agent claim
database and the browser'"'s personal tracker remain separate.
MD
cat >> docs/decisions.md <<'MD'

# Headcount and storage

2026-12-22 — Use the Headcount Labs free allowance with an account usage
check, a 50,000-record default cap and no billing operations. Limit the
first import and the incremental cache to 30 days. Discover boards only
from recognized posting URLs. Follow the
[API terms](https://headcountlabs.com/terms/) and retain source credit.

Use Node SQLite locally and Postgres.js 3.4.7 for the optional Neon or
Postgres connection. This driver has no runtime dependencies. A server-only
core export shares bound queries and a portable SQL schema between the two.
The SQL migration is a deployment artifact. Only local SQLite initializes
its schema automatically. No new paid service is required.
MD
cat > /private/tmp/jobsmith-postgres.fR23Fdsj/evidence.txt <<'MD'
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

MD
node --input-type=commonjs - /private/tmp/jobsmith-postgres.fR23Fdsj/evidence.txt <<'NODE'
const fs=require('fs'),p='EVIDENCE.md'
fs.writeFileSync(p,fs.readFileSync(p,'utf8').replace('## Stage 4 — Test',fs.readFileSync(process.argv[2],'utf8')+'## Stage 4 — Test'))
NODE
npm run typecheck
npm test > /private/tmp/jobsmith-postgres.fR23Fdsj/final-test.log
tail -8 /private/tmp/jobsmith-postgres.fR23Fdsj/final-test.log
npm run build" in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc "git diff --check -- ':"'!bridge'"'; git diff -- README.md; git status --short; git diff --stat -- ':"'!bridge'"'; git ls-files --others --exclude-standard | xargs wc -l; node --input-type=module <<'JS'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
const untracked=execFileSync('git',['ls-files','--others','--exclude-standard'],{encoding:'utf8'}).trim().split('\\n')
for (const path of untracked) {
 const content=readFileSync(path,'utf8')
 assert.ok("'!/[ '"\\t]+"'$/m.test(content) && content.endsWith('"'\\n'),path)
}
assert.ok(readFileSync('.env.example','utf8').trim().split('\\n').every(line=>/"'^[A-Z_]+=$/.test(line)))
const changed=[...untracked,...execFileSync('"'git',['diff','--name-only','--',':"'!bridge'"'],{encoding:'utf8'}).trim().split('\\n')]
for(const p of changed)assert.ok("'!/postgres(?:ql)?:'"\\/\\//i.test(readFileSync(p,'utf8')),p)
console.log('Whitespace and environment checks passed for',changed.length,'files.')
JS" in /Users/mj/Desktop/jobsmith
 succeeded in 244ms:
diff --git a/README.md b/README.md
index a6fb298..617f5c6 100644
--- a/README.md
+++ b/README.md
@@ -36,13 +36,12 @@ npm run dev
 
 Open [localhost:3000](http://localhost:3000) or the address printed by Next.js.
 Run `npm run worker` whenever you want to refresh [the snapshot](apps/web/data/jobs.json)
-from [the curated boards](apps/worker/src/boards.ts). The worker needs network
-access. It prints filter counts and exits 1 if any board fails. A partial run
+from [the curated boards](apps/worker/src/boards.ts) and optionally Headcount
+Labs. The worker needs network access. It prints filter counts and exits 1 if any board fails. A partial run
 can still publish listings. See [refresh behavior](apps/worker/README.md).
 
 The website reads the snapshot at build time. Run `npm run build` again after
-a refresh for a new production build. Vercel builds attempt a refresh
-automatically. If only the offline fixture file is present, the website
+a refresh for a new production build. Production builds read the bundled snapshot. If only the offline fixture file is present, the website
 reports that listings are unavailable and hides test jobs and counts.
 
 The last local run skipped 11 browser tests because Chromium was unavailable.
@@ -57,7 +56,7 @@ system dependencies before running the tests and building the web app.
 | `apps/worker` | Fetch, filter, deduplicate and match jobs |
 | `apps/agent` | Playwright form filling in isolated browser contexts, with duplicate protection and SQLite tracking |
 | `packages/core` | Shared job and profile types, skill matching and plan checks |
-| `packages/sources` | Public connectors for Greenhouse, Lever, Ashby, Workable, SmartRecruiters and Recruitee |
+| `packages/sources` | Six public ATS connectors and optional Headcount Labs |
 | `packages/resume` | ResumeProvider supplies the uploaded resume for Basic |
 | `packages/answers` | AnswerProvider resolves profile fields and saved answers |
 
@@ -73,8 +72,8 @@ had junior or intern in the title, so a title-only search for those words
 would miss many potential matches.
 
 A separate Headcount Labs sample contained **55 clean India junior developer
-jobs** with direct company or ATS links and **0 login walls**. Headcount
-was part of the research. The current worker uses the six connectors above.
+jobs** with direct company or ATS links and **0 login walls**. To enable this source, provide `HEADCOUNT_API_KEY` in the worker environment.
+See [quota and storage settings](apps/worker/README.md#headcount-labs).
 
 See the [eight-stage evidence pack](EVIDENCE.md), [project plan](docs/PLAN.md)
 and [coding rules](AGENTS.md) for the GeeksforGeeks x OpenAI Build with Codex challenge.
 M .gitignore
 M EVIDENCE.md
 M README.md
 M apps/agent/src/index.ts
 M apps/web/app/jobs/board.tsx
 M apps/web/app/jobs/data.ts
 M apps/web/app/jobs/page.tsx
 M apps/web/app/layout.tsx
 M apps/web/app/page.tsx
 M apps/worker/README.md
 M apps/worker/src/cli.ts
 M apps/worker/src/jobs.ts
 M apps/worker/src/pipeline.ts
 M apps/worker/src/snapshot.ts
 M apps/worker/test/fixtures.ts
 M bridge/RESULT.md
 M docs/decisions.md
 M package-lock.json
 M packages/core/package.json
 M packages/core/src/index.ts
 M packages/sources/src/connector.ts
 M packages/sources/src/index.ts
?? .env.example
?? apps/web/app/credits.tsx
?? apps/worker/src/headcount.ts
?? apps/worker/test/headcount.test.ts
?? packages/core/migrations/
?? packages/core/src/eligibility.ts
?? packages/core/src/storage.ts
?? packages/core/test/storage.test.ts
?? packages/sources/src/headcount-links.ts
?? packages/sources/src/headcount.ts
?? packages/sources/test/headcount.test.ts
 .gitignore                        |  2 ++
 EVIDENCE.md                       | 40 ++++++++++++++++++++++++++
 README.md                         | 13 ++++-----
 apps/agent/src/index.ts           |  1 +
 apps/web/app/jobs/board.tsx       |  2 ++
 apps/web/app/jobs/data.ts         |  2 +-
 apps/web/app/jobs/page.tsx        | 12 +++++++-
 apps/web/app/layout.tsx           |  3 ++
 apps/web/app/page.tsx             | 13 +++++----
 apps/worker/README.md             | 59 ++++++++++++++++++++++++++++++++++++---
 apps/worker/src/cli.ts            | 26 ++++++++++++++---
 apps/worker/src/jobs.ts           | 54 ++++++++---------------------------
 apps/worker/src/pipeline.ts       | 49 ++++++++++++++++++++++++++------
 apps/worker/src/snapshot.ts       | 15 +++++++++-
 apps/worker/test/fixtures.ts      |  9 +++---
 docs/decisions.md                 | 14 ++++++++++
 package-lock.json                 | 18 +++++++++++-
 packages/core/package.json        |  7 ++++-
 packages/core/src/index.ts        | 22 +++++++++++----
 packages/sources/src/connector.ts |  6 ++--
 packages/sources/src/index.ts     |  2 ++
 21 files changed, 281 insertions(+), 88 deletions(-)
       3 .env.example
      21 apps/web/app/credits.tsx
      62 apps/worker/src/headcount.ts
     115 apps/worker/test/headcount.test.ts
      37 packages/core/migrations/001_initial.sql
      42 packages/core/src/eligibility.ts
     101 packages/core/src/storage.ts
      64 packages/core/test/storage.test.ts
      40 packages/sources/src/headcount-links.ts
     167 packages/sources/src/headcount.ts
     159 packages/sources/test/headcount.test.ts
     811 total
Whitespace and environment checks passed for 32 files.

 succeeded in 32312ms:

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web


> typecheck
> tsc --noEmit

ℹ tests 65
ℹ suites 0
ℹ pass 54
ℹ fail 0
ℹ cancelled 0
ℹ skipped 11
ℹ todo 0
ℹ duration_ms 1783.011344

> build
> npm run build -w @jobsmith/web


> build
> next build --webpack

▲ Next.js 16.3.0 (webpack)
✓ Running next.config.ts took 49ms

  Creating an optimized production build ...
✓ Compiled successfully in 1941ms
  Running TypeScript ...
  Finished TypeScript in 3.0s ...
  Collecting page data using 3 workers ...
  Generating static pages using 3 workers (0/5) ...
  Generating static pages using 3 workers (1/5) 
  Generating static pages using 3 workers (2/5) 
  Generating static pages using 3 workers (3/5) 
✓ Generating static pages using 3 workers (5/5) in 858ms
  Finalizing page optimization ...
  Collecting build traces ...

Route (app)
┌ ○ /
├ ○ /_not-found
├ ○ /demo
└ ○ /jobs


○  (Static)  prerendered as static content


exec
/bin/bash -lc "grep -E 'SKIP|skip|Chromium' /private/tmp/jobsmith-postgres.fR23Fdsj/final-test.log | tail -14; cat apps/worker/README.md | head -52" in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
﹣ offline form fills, uploads, confirms, closes and blocks another run (23.583475ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for an unknown question (0.841339ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for a CAPTCHA widget (0.38359ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for a login wall (0.19722ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for an OTP input (0.190448ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for an accessible verification prompt (0.256202ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for an off-site action (0.106766ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for a CAPTCHA revealed during fill (0.080679ms) # Chromium is missing. Run npx playwright install chromium.
﹣ ambiguous response locks out a second submission (0.236566ms) # Chromium is missing. Run npx playwright install chromium.
﹣ pre-existing confirmation cannot become proof (0.157331ms) # Chromium is missing. Run npx playwright install chromium.
﹣ a new question between fields stops filling before the next control (0.149892ms) # Chromium is missing. Run npx playwright install chromium.
✔ a worker without a key skips all Headcount HTTP calls (6.045956ms)
ℹ skipped 11
# Jobsmith worker

From the repository root, use Node.js 24 or newer and run `npm ci`, then
`npm run worker`. The worker reads the public APIs in [boards.ts](src/boards.ts)
without credentials. The file starts with 11 companies across six sources.
The 646-board figure is the historical research total. Add verified India
boards with their source, slug and company name. Each source and slug pair
must be unique. Run `npm run typecheck` and `npm test` for offline checks.

`runPipeline(boards)` accepts a list of source, slug and company records.
It reports each board's raw and listed totals, fetched jobs and failed
boards per source, then totals for public, India, developer, non-senior
and deduplicated listings. A failed board
produces an error. The CLI finishes the other boards and exits 1 if any
failed. Ashby direct-link-only postings stay out of public results.

The filter looks for India in the location or country fields, including
common Indian cities. Remote alone is insufficient. It accepts junior and
unlevelled developer titles and excludes senior titles, level III or higher
and explicit experience minimums of three or more years in titles or
available descriptions. The worker groups company, title and city without
regard to case or repeated whitespace. It accounts for state and country
suffixes and Bangalore/Bengaluru and Gurgaon/Gurugram. Each stored job
keeps the other postings in `alternatives`. The website shows the newest representative.

The worker replaces `apps/web/data/jobs.json` atomically. Jobs with no
posting date come last. Board and source counts include successful reads,
even when a board has no matches. A partial refresh with jobs identifies
failed boards. A total failure or partial run without matches preserves the
previous file. A complete run without matches publishes an empty list.
Web builds read the bundled file. Refresh it separately before building.

For offline testing only, `node apps/worker/test/fixtures.ts` overwrites
the snapshot with synthetic responses marked `fixture`. Public pages
exclude them. Run `npm run worker` with network access for real listings.

Connectors recognize a limited set of skills in titles and descriptions.
Call `match(profile, job)` from `@jobsmith/core` for matched and missing
skills. The score is the rounded percentage of distinct job skills covered
by the profile, or zero when the job has no recognized skills.

## Headcount Labs

Set the worker environment using the names in [the example](../../.env.example).
With a private root `.env` file, Node 24 can load it explicitly with
`node --env-file=.env apps/worker/src/cli.ts`. Never expose these values
to a client bundle. An absent `HEADCOUNT_API_KEY` skips the API.

- `HEADCOUNT_MONTHLY_CAP` defaults to 50,000 records per UTC calendar
  month. Use an integer from 0 to 100000. Keep paid usage off. The
  connector only makes authenticated GET requests to the jobs and count
  endpoints. A [free count and the usage headers](https://headcountlabs.com/docs/rate-limits/)

codex
The final suite now has 65 tests, including new checks for concurrent workers, missing keys, and malformed responses after a charge. All 54 runnable tests passed. I’ve recorded the results and the live-test limits in `EVIDENCE.md`, and I’m checking the final diff for anything outside the task.
exec
/bin/bash -lc "set -e
node --input-type=commonjs <<'NODE'
const fs=require('fs')
const file='README.md'
const body=fs.readFileSync(file,'utf8').replace('Labs. The worker needs network access. It prints filter counts and exits 1 if any board fails. A partial run\\ncan still publish listings. See [refresh behavior](apps/worker/README.md).','Labs. The worker needs network access. It prints filter counts and exits 1\\nif any board fails. A partial run can still publish listings. See\\n[refresh behavior](apps/worker/README.md).').replace('The website reads the snapshot at build time. Run "'`npm run build` again after'"\\na refresh for a new production build. Production builds read the bundled snapshot. If only the offline fixture file is present, the website\\nreports that listings are unavailable and hides test jobs and counts.','The website reads the bundled snapshot at build time. Run "'`npm run build`'"\\nagain after a refresh. If only the offline fixture file is present, the\\nwebsite reports that listings are unavailable and hides test jobs and counts.').replace('**0 login walls**. To enable this source, provide "'`HEADCOUNT_API_KEY` in the worker environment.'"', '**0 login walls**. To enable\\nthis source, provide "'`HEADCOUNT_API_KEY` in the worker environment.'"')
fs.writeFileSync(file,body)
NODE
npm run typecheck
npm test > /private/tmp/jobsmith-postgres.fR23Fdsj/checked.log
tail -8 /private/tmp/jobsmith-postgres.fR23Fdsj/checked.log
git diff --check -- ':"'!bridge'"'
git diff --exit-code -- apps/web/data/jobs.json
node --input-type=module <<'JS'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const jobs=JSON.parse(readFileSync('apps/web/data/jobs.json','utf8'))
const html=readFileSync('apps/web/.next/server/app/jobs.html','utf8')
assert.equal(jobs.jobs.length,16)
assert.ok(html.includes(jobs.jobs[0].company))
assert.ok("'!/HEADCOUNT_API_KEY|DATABASE_URL|monthlyUsed|X-Data-Records-Used/.test(html))
console.log('"'Built jobs page matches bundled snapshot, no quota or credential fields.')
JS" in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc "git diff --name-only -- ':"'!bridge'"'; git ls-files --others --exclude-standard; git diff --cached --stat; git status --short -- apps/web/data; cat packages/core/migrations/001_initial.sql" in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
.gitignore
EVIDENCE.md
README.md
apps/agent/src/index.ts
apps/web/app/jobs/board.tsx
apps/web/app/jobs/data.ts
apps/web/app/jobs/page.tsx
apps/web/app/layout.tsx
apps/web/app/page.tsx
apps/worker/README.md
apps/worker/src/cli.ts
apps/worker/src/jobs.ts
apps/worker/src/pipeline.ts
apps/worker/src/snapshot.ts
apps/worker/test/fixtures.ts
docs/decisions.md
package-lock.json
packages/core/package.json
packages/core/src/index.ts
packages/sources/src/connector.ts
packages/sources/src/index.ts
.env.example
apps/web/app/credits.tsx
apps/worker/src/headcount.ts
apps/worker/test/headcount.test.ts
packages/core/migrations/001_initial.sql
packages/core/src/eligibility.ts
packages/core/src/storage.ts
packages/core/test/storage.test.ts
packages/sources/src/headcount-links.ts
packages/sources/src/headcount.ts
packages/sources/test/headcount.test.ts
-- Apply manually on Postgres. The local SQLite adapter uses the same schema.
CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY NOT NULL,
  data TEXT NOT NULL,
  last_seen_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY NOT NULL,
  auth_subject TEXT NOT NULL UNIQUE,
  plan TEXT NOT NULL CHECK (plan IN ('free', 'basic', 'advance')),
  active BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS profiles (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id),
  data TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS applications (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id),
  job_id TEXT NOT NULL REFERENCES jobs(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, job_id)
);

CREATE TABLE IF NOT EXISTS tracker (
  run_id TEXT PRIMARY KEY NOT NULL,
  application_id TEXT NOT NULL REFERENCES applications(id),
  state TEXT NOT NULL CHECK (state IN ('submitted', 'unconfirmed', 'failed', 'paused')),
  outcome TEXT NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS tracker_history ON tracker(application_id, recorded_at);

 succeeded in 10511ms:

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web


> typecheck
> tsc --noEmit

ℹ tests 65
ℹ suites 0
ℹ pass 54
ℹ fail 0
ℹ cancelled 0
ℹ skipped 11
ℹ todo 0
ℹ duration_ms 1660.666641
Built jobs page matches bundled snapshot, no quota or credential fields.

codex
**Task 10 implemented.** Changes are uncommitted and ready for the bridge. No push performed.

- **Headcount** — Environment-only API key, incremental fetching, configurable 50,000-record monthly cap, usage tracking, link classification and ATS slug discovery. No paid-usage operations.
- **Worker** — Merges both sources, deduplicates by company, title and city, reports filtering counts and writes the web snapshot.
- **Storage** — SQLite memory/file implementation, Neon/Postgres adapter behind `DATABASE_URL`, and a [five-table SQL migration](packages/core/migrations/001_initial.sql).
- **Documentation** — Updated [EVIDENCE.md](EVIDENCE.md), configuration instructions and decisions.

### Verification

| Check | Result |
|---|---|
| Typecheck | Passed, 0 diagnostics |
| Full tests | 65 total, 54 passed, 0 failed, 11 skipped |
| Web build | Passed, 5/5 static pages |
| Merge fixture | 13 returned → 9 eligible → 7 distinct |

**Live verification remains pending.** `HEADCOUNT_API_KEY` was absent, so no live Headcount request ran. No real database connection or migration was attempted. Chromium was unavailable, and the download retry approval was rejected, leaving 11 browser tests skipped.

The existing 16-job snapshot remains unchanged. The incremental cache retains jobs for 30 days. Strict custom quota enforcement assumes one worker on persistent storage, since independent API consumers can spend the shared allowance concurrently.
tokens used
1,37,496
**Task 10 implemented.** Changes are uncommitted and ready for the bridge. No push performed.

- **Headcount** — Environment-only API key, incremental fetching, configurable 50,000-record monthly cap, usage tracking, link classification and ATS slug discovery. No paid-usage operations.
- **Worker** — Merges both sources, deduplicates by company, title and city, reports filtering counts and writes the web snapshot.
- **Storage** — SQLite memory/file implementation, Neon/Postgres adapter behind `DATABASE_URL`, and a [five-table SQL migration](packages/core/migrations/001_initial.sql).
- **Documentation** — Updated [EVIDENCE.md](EVIDENCE.md), configuration instructions and decisions.

### Verification

| Check | Result |
|---|---|
| Typecheck | Passed, 0 diagnostics |
| Full tests | 65 total, 54 passed, 0 failed, 11 skipped |
| Web build | Passed, 5/5 static pages |
| Merge fixture | 13 returned → 9 eligible → 7 distinct |

**Live verification remains pending.** `HEADCOUNT_API_KEY` was absent, so no live Headcount request ran. No real database connection or migration was attempted. Chromium was unavailable, and the download retry approval was rejected, leaving 11 browser tests skipped.

The existing 16-job snapshot remains unchanged. The incremental cache retains jobs for 30 days. Strict custom quota enforcement assumes one worker on persistent storage, since independent API consumers can spend the shared allowance concurrently.
