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
session id: 01a2c0da-f51f-7511-9005-ea4812ec59c1
--------
user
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
codex
I’ll read the project instructions, plan, and evidence first, then trace the Paid flow from checkout through tracker proof. I’ll keep automated applications on a controlled local form.
exec
/bin/bash -lc 'cat AGENTS.md; cat docs/PLAN.md; wc -l EVIDENCE.md; cat EVIDENCE.md' in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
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
- Free (₹0) includes matches, tracker and daily digest. Paid (₹299/month)
  includes everything in Free and adds up to 10 user-approved applications
  per day on official company forms with the
  uploaded resume, proof in the tracker and a pause for any unknown question, CAPTCHA, OTP or login. Payment awaits Razorpay KYC. Queueing awaits the Oracle host. Every match shows matched and missing skills. Report
  input and output counts whenever a filter narrows a list.

## Lifecycle

| Stage | Work |
| --- | --- |
| Understand | Use the Stage 1 research to define India eligibility and junior experience criteria. Check descriptions because titles often omit seniority. |
| Plan | Reconcile the repository rules, define module boundaries and records, and document failure handling. |
| Build | Implement the worker, website and apply agent in that order, starting with the shared contracts each needs. |
| Test | Exercise connectors, filter counts, match explanations, plan gates and application states with fixtures. Load test the integrated flow before deployment. |
| Debug | Reproduce failures with redacted page text or synthetic fixtures, isolate the failing step and add a regression test. |
| Refactor | Remove duplicated logic behind the contracts and rerun the same tests for provider changes. |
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
receives the same interfaces for each provider.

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
     716 EVIDENCE.md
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

exec
/bin/bash -lc "sed -n '175,336p' EVIDENCE.md; git status --short; ls -la; cat package.json apps/{agent,web}/package.json; rg --files apps/{web,agent} | grep -v -E 'json|svg'" in /Users/mj/Desktop/jobsmith
 succeeded in 249ms:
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
 M bridge/RESULT.md
total 424
drwxr-xr-x  20 mj  staff     640 Dec 29 13:33 .
drwx------+ 45 mj  staff    1440 Dec 28 18:48 ..
-rw-r--r--   1 mj  staff      56 Dec 22 19:35 .env.example
drwxr-xr-x  15 mj  staff     480 Dec 29 13:41 .git
drwxr-xr-x   3 mj  staff      96 Dec 21 17:12 .github
-rw-r--r--   1 mj  staff     147 Dec 22 19:35 .gitignore
drwxr-xr-x   5 mj  staff     160 Dec 28 18:57 .jobsmith
-rw-r--r--   1 mj  staff    2531 Dec 28 16:16 AGENTS.md
-rw-r--r--   1 mj  staff   49608 Dec 28 18:56 EVIDENCE.md
-rw-r--r--   1 mj  staff    8405 Dec 28 17:45 README.md
-rw-r--r--   1 mj  staff    5665 Dec 28 18:56 RESULT.md
drwxr-xr-x   5 mj  staff     160 Dec 20 16:07 apps
drwxr-xr-x   6 mj  staff     192 Dec 29 13:41 bridge
drwxr-xr-x   4 mj  staff     128 Dec 28 16:09 docs
drwxr-xr-x  78 mj  staff    2496 Dec 28 18:53 node_modules
-rw-r--r--   1 mj  staff  115921 Dec 28 16:09 package-lock.json
-rw-r--r--   1 mj  staff     529 Dec 20 16:57 package.json
drwxr-xr-x   6 mj  staff     192 Dec 20 16:07 packages
-rw-r--r--   1 mj  staff     220 Dec 29 13:33 railway.json
-rw-r--r--   1 mj  staff     483 Dec 21 11:17 tsconfig.json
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
{"dependencies": {"@auth/drizzle-adapter": "^1.11.3", "@jobsmith/core": "*", "@neondatabase/serverless": "^1.2.2", "bcryptjs": "^3.0.3", "drizzle-orm": "^0.45.4", "next": "16.3.0", "next-auth": "^5.0.0-beta.32", "react": "19.3.1", "react-dom": "19.3.1", "@jobsmith/sources": "*"}, "devDependencies": {"@tailwindcss/postcss": "4.3.3", "@types/bcryptjs": "^2.4.6", "@types/node": "24.13.2", "@types/react": "19.3.3", "@types/react-dom": "19.3.0", "drizzle-kit": "^0.31.11", "postcss": "8.5.34", "tailwindcss": "4.3.3", "typescript": "5.9.3"}, "name": "@jobsmith/web", "private": true, "scripts": {"build": "next build --webpack", "dev": "next dev", "test": "node --test \"test/*.test.ts\"", "typecheck": "tsc --noEmit", "db:generate": "drizzle-kit generate", "db:migrate": "drizzle-kit migrate"}, "type": "module"}apps/agent/src/run.ts
apps/agent/src/index.ts
apps/agent/src/queue-worker.ts
apps/agent/src/form.ts
apps/agent/README.md
apps/agent/deploy/.env.example
apps/agent/deploy/jobsmith.service
apps/agent/deploy/install.sh
apps/web/drizzle/0003_free_plan.sql
apps/web/drizzle/0000_silly_nekra.sql
apps/web/drizzle/0004_paid_entitlements.sql
apps/web/.env.example
apps/agent/test/agent.test.ts
apps/agent/test/queue.test.ts
apps/web/drizzle/0002_paid_plan.sql
apps/web/next.config.ts
apps/web/auth.ts
apps/web/drizzle/0005_subscription_keys.sql
apps/web/drizzle/0001_next_may_parker.sql
apps/web/test/jobs.test.ts
apps/web/test/paid.test.ts
apps/web/test/auth.test.ts
apps/web/test/profile.test.ts
apps/web/README.md
apps/web/drizzle.config.ts
apps/web/lib/db/index.ts
apps/web/lib/db/schema.ts
apps/web/app/login/page.tsx
apps/web/app/globals.css
apps/web/app/credits.tsx
apps/web/app/page.tsx
apps/web/lib/profile/profile.ts
apps/web/lib/profile/extract.ts
apps/web/app/jobs/page.tsx
apps/web/app/jobs/new-badge.tsx
apps/web/app/jobs/board.tsx
apps/web/lib/paid/digest.ts
apps/web/lib/paid/server.ts
apps/web/lib/paid/logic.ts
apps/web/lib/paid/readiness.ts
apps/web/lib/auth/actions.ts
apps/web/app/jobs/detail/page.tsx
apps/web/lib/auth/password.ts
apps/web/lib/auth/validation.ts
apps/web/app/stack.tsx
apps/web/app/jobs/data.ts
apps/web/app/terms/page.tsx
apps/web/app/signup/page.tsx
apps/web/app/privacy/page.tsx
apps/web/app/snapshot.ts
apps/web/app/api/tracker/route.ts
apps/web/app/api/cron/refresh-jobs/route.ts
apps/web/app/api/digest/route.ts
apps/web/app/api/cron/daily-digest/route.ts
apps/web/app/api/auth/[...nextauth]/route.ts
apps/web/app/layout.tsx
apps/web/app/api/billing/verify/route.ts
apps/web/app/profile/page.tsx
apps/web/app/profile/profile-flow.tsx
apps/web/app/api/billing/order/route.ts
apps/web/app/api/billing/webhook/route.ts
apps/web/app/api/profile/route.ts
apps/web/app/dashboard/page.tsx
apps/web/app/dashboard/digest-toggle.tsx
apps/web/app/dashboard/paid-panel.tsx
apps/web/app/api/paid/queue/route.ts
apps/web/app/api/agent/claim/route.ts
apps/web/app/api/profile/parse/route.ts
apps/web/app/api/agent/complete/route.ts

exec
/bin/bash -lc 'cat apps/web/lib/paid/{readiness,logic,server}.ts; cat apps/web/app/api/{billing/*,paid/*,agent/*}/route.ts; cat apps/web/.env.example; node -v; npm -v; ls node_modules/drizzle*; ls ~/Library/Caches/ms-playwright; npm cache ls drizzle-orm; cat RESULT.md | head -25' in /Users/mj/Desktop/jobsmith
 succeeded in 8832ms:
export function queueReady(env: Partial<NodeJS.ProcessEnv> = process.env) {
  return env.AGENT_QUEUE_ENABLED === "true" && Boolean(env.AGENT_WORKER_SECRET?.trim())
}

export function checkoutReady(env: Partial<NodeJS.ProcessEnv> = process.env) {
  return queueReady(env) && env.RAZORPAY_KYC_APPROVED === "true" &&
    Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET && env.RAZORPAY_WEBHOOK_SECRET)
}
import { createHmac, timingSafeEqual } from "node:crypto"
import { planGate, type Job, type Listing } from "@jobsmith/core"

export const PAID_PRICE_PAISE = 29900
export const PAID_DAILY_CAP = 10

export interface EntitlementRow {
  plan: string
  status: string
  currentPeriodEnd?: Date | string | null
}

export function isPaidActive(row: EntitlementRow | null | undefined, now = new Date()) {
  if (!row || row.plan !== "paid") return false
  if (!planGate({ plan: row.plan, active: row.status === "active" }, "autoApply").allowed) return false
  if (!row.currentPeriodEnd) return true
  return new Date(row.currentPeriodEnd).getTime() > now.getTime()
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

const officialHosts: Record<string, (slug: string) => string[]> = {
  greenhouse: () => ["boards.greenhouse.io", "job-boards.greenhouse.io", "boards.eu.greenhouse.io", "job-boards.eu.greenhouse.io"],
  lever: () => ["jobs.lever.co", "jobs.eu.lever.co"],
  ashby: () => ["jobs.ashbyhq.com"],
  workable: () => ["apply.workable.com"],
  smartrecruiters: () => ["jobs.smartrecruiters.com"],
  recruitee: slug => [`${slug.toLowerCase()}.recruitee.com`],
}

export function isOfficialBoardJob(job: Pick<Listing, "source" | "slug" | "applyUrl" | "linkType">) {
  if (job.linkType === "login-wall" || job.linkType === "company-site") return false
  const url = URL.parse(job.applyUrl)
  if (!url || url.protocol !== "https:" || url.username || url.password || url.port) return false
  // Headcount rows carry the aggregator as source; a direct-ats link is
  // eligible when its host is a known official board. The slug check is
  // skipped there because the stored slug is Headcount's, not the board's.
  if (job.source === "headcount") {
    if (job.linkType !== "direct-ats") return false
    return Object.values(officialHosts).some(hosts => hosts(job.slug).includes(url.hostname))
      || url.hostname.endsWith(".recruitee.com")
  }
  const hosts = officialHosts[job.source]?.(job.slug)
  if (!hosts || !hosts.includes(url.hostname)) return false
  return job.source === "recruitee" || url.pathname.toLowerCase().includes(`/${job.slug.toLowerCase()}/`)
    || url.searchParams.get("for")?.toLowerCase() === job.slug.toLowerCase()
}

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
    return { allowed: false, reason: `Paid allows ${PAID_DAILY_CAP} applications per day; ${capacity} remain today`, capacity }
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
          ? { options: pending.options.filter((item): item is string => typeof item === "string").slice(0, 30) }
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
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm"
import type { Listing } from "@jobsmith/core"
import { getSessionSafe } from "../../auth"
import { snapshot } from "../../app/snapshot"
import { getDb } from "../db"
import {
  applicationRuns, billingOrders, jobs as jobsTable, profiles, refreshRuns, savedAnswers, subscriptions, users,
} from "../db/schema"
import { isPaidActive, isOfficialBoardJob, jobKey, listingFromJob, mergeStoredListings, queueDecision, summarizeListings } from "./logic"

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
    const active = isPaidActive(row)
    return {
      plan: active ? "paid" as const : "free" as const,
      active,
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
    set: { plan: "paid", status: "active", providerSubscriptionId: providerPaymentId, currentPeriodEnd: end, updatedAt: new Date() },
  })
  return end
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
  const { jobs: available } = await currentJobs()
  const selected = [...new Map(jobIds.map(id => [id, available.find(job => job.id === id)] as const)).values()]
    .filter((job): job is Listing => Boolean(job))
  if (selected.length !== new Set(jobIds).size) throw new Error("One or more selected jobs are no longer available")
  const ineligible = selected.filter(job => !isOfficialBoardJob(job))
  if (ineligible.length) throw new Error("Paid applies only on official ATS forms; remove company-site or login-wall jobs")
  const keys = selected.map(jobKey)
  const existing = keys.length
    ? await db.select().from(applicationRuns)
      .where(and(eq(applicationRuns.userId, userId), inArray(applicationRuns.jobKey, keys)))
    : []
  const start = new Date(); start.setHours(0, 0, 0, 0)
  const today = await db.select({ id: applicationRuns.id }).from(applicationRuns)
    .where(and(eq(applicationRuns.userId, userId), gte(applicationRuns.createdAt, start)))
  const decision = queueDecision({
    entitled: entitlement.active, requested: selected.length,
    usedToday: today.length, alreadyQueued: existing.length,
  })
  if (!decision.allowed) throw new Error(decision.reason)
  const existingKeys = new Set(existing.map(run => run.jobKey))
  const fresh = selected.filter(job => !existingKeys.has(jobKey(job)))
  if (fresh.length) {
    await db.insert(applicationRuns).values(fresh.map(job => ({
      userId, jobKey: jobKey(job), jobId: job.id, source: job.source, slug: job.slug,
      externalId: job.externalId, company: job.company, title: job.title, location: job.location,
      applyUrl: job.applyUrl, skills: [...job.skills], status: "queued", updatedAt: new Date(),
    }))).onConflictDoNothing()
  }
  // A paused run the user answered is re-queued by the answer endpoint; other
  // existing runs stay as proof and are never duplicated.
  return { queued: fresh.length, duplicates: existing.length, capacity: decision.capacity }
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
import { json } from "node:stream/consumers"
import { request } from "node:https"
import { NextResponse } from "next/server"
import { PAID_PRICE_PAISE } from "../../../../lib/paid/logic"
import { billingOrders, currentUser, entitlementFor } from "../../../../lib/paid/server"
import { getDb } from "../../../../lib/db"
import { checkoutReady } from "../../../../lib/paid/readiness"
export const runtime = "nodejs"
export async function POST() {
  if (!checkoutReady()) return NextResponse.json({ error: "Checkout awaits Razorpay KYC and the Oracle host" }, { status: 503 })
  const user = await currentUser()
  if (!user) return NextResponse.json({ error: "Sign in to buy Paid" }, { status: 401 })
  if ((await entitlementFor(user.id)).active) return NextResponse.json({ error: "Paid is already active" }, { status: 409 })
  const keyId = process.env.RAZORPAY_KEY_ID, keySecret = process.env.RAZORPAY_KEY_SECRET
  if (!keyId || !keySecret) return NextResponse.json({ error: "Checkout is unavailable until Razorpay keys are configured" }, { status: 503 })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  const body = JSON.stringify({
    amount: PAID_PRICE_PAISE, currency: "INR", receipt: `paid_${user.id.slice(0, 24)}_${Date.now()}`,
    notes: { userId: user.id, plan: "paid" },
  })
  // Let Node handle HTTP authentication without putting credentials in the URL.
  const order = await new Promise<{ id: string } | null>((resolve, reject) => {
    const req = request("https://api.razorpay.com/v1/orders", {
      method: "POST", auth: `${keyId}:${keySecret}`, headers: { "content-type": "application/json" },
      signal: AbortSignal.timeout(15000),
    }, response => {
      if (!response.statusCode || response.statusCode < 200 || response.statusCode >= 300) {
        response.resume()
        return resolve(null)
      }
      json(response).then(value => {
        resolve(value && typeof value === "object" && "id" in value && typeof value.id === "string"
          ? { id: value.id } : null)
      }, reject)
    })
    req.on("error", reject)
    req.end(body)
  }).catch(() => null)
  if (!order?.id) return NextResponse.json({ error: "Razorpay could not create the order" }, { status: 502 })
  await db.insert(billingOrders).values({ userId: user.id, providerOrderId: order.id, amountPaise: PAID_PRICE_PAISE, status: "created" })
  return NextResponse.json({ keyId, orderId: order.id, amount: PAID_PRICE_PAISE, currency: "INR", name: user.name, email: user.email })
}
import { NextResponse } from "next/server"
import { eq } from "drizzle-orm"
import { verifyRazorpayCheckout } from "../../../../lib/paid/logic"
import { activatePaid, billingOrders, currentUser } from "../../../../lib/paid/server"
import { getDb } from "../../../../lib/db"
import { checkoutReady } from "../../../../lib/paid/readiness"
export const runtime = "nodejs"
export async function POST(request: Request) {
  if (!checkoutReady()) return NextResponse.json({ error: "Payment activation awaits Razorpay KYC and the Oracle host" }, { status: 503 })
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  const orderId = String(body.razorpay_order_id ?? ""), paymentId = String(body.razorpay_payment_id ?? ""), signature = String(body.razorpay_signature ?? "")
  const secret = process.env.RAZORPAY_KEY_SECRET
  if (!secret || !verifyRazorpayCheckout(orderId, paymentId, signature, secret)) return NextResponse.json({ error: "Payment signature did not verify" }, { status: 400 })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  const [order] = await db.select().from(billingOrders).where(eq(billingOrders.providerOrderId, orderId)).limit(1)
  if (!order || order.userId !== user.id) return NextResponse.json({ error: "Order does not belong to this account" }, { status: 403 })
  await db.update(billingOrders).set({ providerPaymentId: paymentId, status: "paid", updatedAt: new Date() }).where(eq(billingOrders.id, order.id))
  const currentPeriodEnd = await activatePaid(user.id, paymentId)
  return NextResponse.json({ ok: true, plan: "paid", currentPeriodEnd })
}
import { NextResponse } from "next/server"
import { eq } from "drizzle-orm"
import { verifyRazorpayWebhook } from "../../../../lib/paid/logic"
import { activatePaid, billingOrders } from "../../../../lib/paid/server"
import { getDb } from "../../../../lib/db"
import { checkoutReady } from "../../../../lib/paid/readiness"
export const runtime = "nodejs"
export async function POST(request: Request) {
  if (!checkoutReady()) return NextResponse.json({ error: "Payment activation awaits Razorpay KYC and the Oracle host" }, { status: 503 })
  const raw = await request.text(), secret = process.env.RAZORPAY_WEBHOOK_SECRET
  if (!secret || !verifyRazorpayWebhook(raw, request.headers.get("x-razorpay-signature") ?? "", secret)) return NextResponse.json({ error: "Invalid signature" }, { status: 400 })
  const event = JSON.parse(raw) as { event?: string; payload?: { payment?: { entity?: { id?: string; order_id?: string; status?: string } } } }
  const payment = event.payload?.payment?.entity
  if ((event.event === "payment.captured" || event.event === "order.paid") && payment?.id && payment.order_id) {
    const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
    const [order] = await db.select().from(billingOrders).where(eq(billingOrders.providerOrderId, payment.order_id)).limit(1)
    if (order) {
      await db.update(billingOrders).set({ providerPaymentId: payment.id, status: "paid", updatedAt: new Date() }).where(eq(billingOrders.id, order.id))
      await activatePaid(order.userId, payment.id)
    }
  }
  return NextResponse.json({ ok: true })
}
import { NextResponse } from "next/server"
import { and, desc, eq } from "drizzle-orm"
import { applicationRuns, currentJobs, currentUser, enqueueJobs, entitlementFor, savedAnswers } from "../../../../lib/paid/server"
import { isOfficialBoardJob } from "../../../../lib/paid/logic"
import { getDb } from "../../../../lib/db"
import { checkoutReady, queueReady } from "../../../../lib/paid/readiness"
export const runtime = "nodejs"
export async function GET() {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  const entitlement = await entitlementFor(user.id), db = getDb()
  let runs: unknown[] = []
  if (db) { try { runs = await db.select().from(applicationRuns).where(eq(applicationRuns.userId, user.id)).orderBy(desc(applicationRuns.createdAt)).limit(50) } catch { /* migration pending */ } }
  const { jobs } = await currentJobs()
  return NextResponse.json({ entitlement, queueReady: queueReady(), checkoutConfigured: checkoutReady(), runs, jobs: jobs.filter(isOfficialBoardJob) })
}
export async function POST(request: Request) {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  if (!queueReady()) return NextResponse.json({ error: "Queueing awaits the Oracle host" }, { status: 503 })
  const body = await request.json().catch(() => ({})) as { jobIds?: unknown }
  const jobIds = Array.isArray(body.jobIds) ? body.jobIds.filter((id): id is string => typeof id === "string").slice(0, 10) : []
  try { return NextResponse.json({ ok: true, ...(await enqueueJobs(user.id, jobIds)) }) }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Could not queue applications" }, { status: 400 }) }
}
export async function PATCH(request: Request) {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  if (!queueReady()) return NextResponse.json({ error: "Queueing awaits the Oracle host" }, { status: 503 })
  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  if (!(await entitlementFor(user.id)).active) return NextResponse.json({ error: "Paid plan is not active" }, { status: 403 })
  const runId = String(body.runId ?? ""), answer = String(body.answer ?? "").trim()
  if (!runId || !answer) return NextResponse.json({ error: "Answer is required" }, { status: 400 })
  const [run] = await db.select().from(applicationRuns).where(and(eq(applicationRuns.id, runId), eq(applicationRuns.userId, user.id))).limit(1)
  if (!run || run.status !== "paused" || run.stopReason !== "question" || !run.pendingQuestion) return NextResponse.json({ error: "This run is not waiting for an answer" }, { status: 409 })
  await db.insert(savedAnswers).values({ userId: user.id, question: run.pendingQuestion, value: answer, updatedAt: new Date() })
    .onConflictDoUpdate({ target: [savedAnswers.userId, savedAnswers.question], set: { value: answer, updatedAt: new Date() } })
  await db.update(applicationRuns).set({ status: "queued", stopReason: null, pendingQuestion: null, claimedBy: null, claimedAt: null, updatedAt: new Date() }).where(eq(applicationRuns.id, run.id))
  return NextResponse.json({ ok: true })
}
import { NextResponse } from "next/server"
import { and, asc, eq, gt, isNull, lt, or, sql } from "drizzle-orm"
import { nextUserJob, secretMatches } from "../../../../lib/paid/logic"
import { applicationRuns, entitlementFor, subscriptions, profiles, savedAnswers } from "../../../../lib/paid/server"
import { getDb } from "../../../../lib/db"
import { queueReady } from "../../../../lib/paid/readiness"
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
import { NextResponse } from "next/server"
import { and, eq } from "drizzle-orm"
import { secretMatches, validateWorkerOutcome } from "../../../../lib/paid/logic"
import { applicationRuns } from "../../../../lib/paid/server"
import { getDb } from "../../../../lib/db"
export const runtime = "nodejs"
export async function POST(request: Request) {
  if (!secretMatches(request.headers.get("x-agent-secret"), process.env.AGENT_WORKER_SECRET)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  const runId = String(body.runId ?? ""), workerId = String(body.workerId ?? "")
  const outcome = validateWorkerOutcome(body.outcome)
  if (!runId || !workerId || !outcome) return NextResponse.json({ error: "Valid runId, workerId and outcome with proof are required" }, { status: 400 })
  const status = outcome.state === "submitted" ? "submitted" : outcome.state
  const [updated] = await db.update(applicationRuns).set({
    status, claimedBy: null,
    proof: outcome as unknown as Record<string, unknown>,
    stopReason: outcome.state === "paused" ? outcome.pending.kind : outcome.state === "submitted" ? null : outcome.reason,
    pendingQuestion: outcome.state === "paused" ? outcome.pending.text : null,
    submittedAt: outcome.state === "submitted" ? new Date() : null,
    updatedAt: new Date(),
  }).where(and(eq(applicationRuns.id, runId), eq(applicationRuns.claimedBy, workerId), eq(applicationRuns.status, "claimed"))).returning()
  if (!updated) return NextResponse.json({ error: "Run is not claimed by this worker" }, { status: 409 })
  return NextResponse.json({ ok: true, run: updated })
}
# Copy to .env.local for local dev; set the same names in Vercel for production.
# Generate with: npx auth secret
AUTH_SECRET=
# Google Cloud Console -> APIs & Services -> Credentials -> OAuth client ID (Web)
# Redirect URI: https://YOUR-DOMAIN/api/auth/callback/google
AUTH_GOOGLE_ID=
AUTH_GOOGLE_SECRET=
# GitHub -> Settings -> Developer settings -> OAuth Apps
# Callback URL: https://YOUR-DOMAIN/api/auth/callback/github
AUTH_GITHUB_ID=
AUTH_GITHUB_SECRET=
# Neon Postgres connection string (neon.tech -> project -> Connection string)
DATABASE_URL=

# Optional Gemini resume parsing; built-in parser is used when blank.
GEMINI_API_KEY=
GEMINI_MODEL=

# Paid plan checkout (Razorpay Dashboard -> Settings -> API Keys / Webhooks)
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
# Shared secrets for the apply-agent worker and daily job refresh cron
AGENT_WORKER_SECRET=
CRON_SECRET=
HEADCOUNT_API_KEY=
HEADCOUNT_MONTHLY_CAP=50000
BREVO_API_KEY=
DIGEST_FROM_EMAIL=
DIGEST_FROM_NAME=Jobsmith

AGENT_QUEUE_ENABLED=
RAZORPAY_KYC_APPROVED=
v24.11.0
11.6.1
node_modules/drizzle-kit:

node_modules/drizzle-orm:
ls: /Users/mj/Library/Caches/ms-playwright: No such file or directory
make-fetch-happen:request-cache:https://registry.npmjs.org/drizzle-orm
make-fetch-happen:request-cache:https://registry.npmjs.org/drizzle-orm/-/drizzle-orm-0.41.0.tgz
# Jobsmith verification · 28 December 2026

Each stage ran npm run typecheck, npm test and npm run build. The sandbox blocked staging in the original checkout. The separate local review repository contains the commits. Nothing was pushed. Oracle host verification and Razorpay KYC remain pending. No real applications were sent.

## Task 11 — Oracle agent readiness

90 tests, 78 passed, 0 failed, 12 skipped because Playwright Chromium is missing. Root TypeScript passed. Web typecheck failed with 37 diagnostics. Web build failed with 5 unresolved module errors and generated 0 routes. Missing web dependencies include drizzle-orm. Automatic approval rejected dependency and Chromium installation.

## Task 12 — Free and Paid

92 tests, 80 passed, 0 failed, 12 skipped because Playwright Chromium is missing. Root TypeScript passed. Web typecheck failed with 37 diagnostics. Web build failed with 5 unresolved module errors and generated 0 routes. Missing web dependencies include drizzle-orm. Automatic approval rejected dependency and Chromium installation.

Plan audit across 134 project files excluding bridge and RESULT history found 0 whole-word retired premium tier or former price matches. The previous subscription key appears only in the data migration. Razorpay's HTTP authorization scheme is unchanged.

## Task 13 — New today in Asia/Kolkata

96 tests, 84 passed, 0 failed, 12 skipped because Playwright Chromium is missing. Root TypeScript passed. Web typecheck failed with 37 diagnostics. Web build failed with 5 unresolved module errors and generated 0 routes. Missing web dependencies include drizzle-orm. Automatic approval rejected dependency and Chromium installation.

## Task 12 follow-up — Keep only Free and Paid and enforce launch restrictions

Root TypeScript passed. Web typecheck failed with 37 diagnostics from missing dependencies and their types. The web build failed with 5 unresolved drizzle-orm imports and generated 0 routes. Full suite ran 97 tests, 85 passed, 0 failed and 12 skipped because Chromium is absent.

The Task 11 baseline already included both plans and the subscription migration. Aligned plan copy with the 25 December decision and gated payment callbacks and re-queueing. The tracked-file audit excluding bridge/RESULT.md found 0 retired premium names or prices. The old subscription key remains only in migration SQL. Automatic approval failed for dependency installation, Chromium and Git staging. Follow-up commits use a separate local clone.

## Task 13 follow-up — Show New on jobs first seen today in Asia/Kolkata

exec
/bin/bash -lc "ls -la .jobsmith; ls /Applications | grep -i chrome; ls /private/tmp | grep -Ei 'chrom|pw|drizzle|jobsmith|npm'; cat apps/agent/{src/queue-worker.ts,test/queue.test.ts}; cat apps/web/app/dashboard/{paid-panel,page}.tsx; cat apps/web/app/jobs/page.tsx; rg -n 'Paid|queue|checkout|KYC|Oracle|payment|299' apps/web/app README.md; cat apps/web/test/paid.test.ts" in /Users/mj/Desktop/jobsmith
 succeeded in 90ms:
total 96
drwxr-xr-x   5 mj  staff    160 Dec 28 18:57 .
drwxr-xr-x  20 mj  staff    640 Dec 29 13:33 ..
-rw-r--r--   1 mj  staff  38187 Dec 28 16:21 jobsmith-11-13.bundle
-rw-r--r--   1 mj  staff   4106 Dec 28 18:57 jobsmith-task13.bundle
drwxr-xr-x  17 mj  staff    544 Dec 28 16:15 review
Google Chrome.app
Jobsmith-12-13.bundle
Jobsmith-product-1228.bundle
jobsmith-agent.RlsgikjN
jobsmith-check.p76f7axM
jobsmith-npm.SVmKJ85T
jobsmith-plans-badges-1228
jobsmith-postgres.fR23Fdsj
jobsmith-product-1228
jobsmith-save.py
jobsmith-t
jobsmith-task10.zQ6dAqB5
jobsmith-verify-1228
jobsmith-x
jobsmith.LJAHVV
jobsmith13-browser.log
jobsmith13-cache
jobsmith13.7wf1uY
import { spawn } from "node:child_process"
import { setTimeout as sleep } from "node:timers/promises"
import type { Outcome } from "@jobsmith/core/tracker"
import type { Claim } from "./run.ts"

export function config(env: NodeJS.ProcessEnv) {
  const secret = env.AGENT_WORKER_SECRET?.trim()
  if (!secret) throw new Error("AGENT_WORKER_SECRET is required")
  const url = URL.parse(env.JOBSMITH_URL ?? "")
  if (!url || url.protocol !== "https:" || url.username || url.password || url.href !== url.origin + "/")
    throw new Error("JOBSMITH_URL must be the HTTPS queue origin")
  return { secret, baseUrl: url.origin }
}

// A transient user service accounts for the entire Chromium process tree.
// Only stdin carries the claim. The queue secret stays in the supervisor.
export const limits = ["MemoryMax=1G", "MemorySwapMax=0", "RuntimeMaxSec=120", "TimeoutStopSec=5", "OOMPolicy=kill"]
export function isolated(claim: Claim): Promise<Outcome> {
  return new Promise((resolve, reject) => {
    const child = spawn("systemd-run", ["--user", "--pipe", "--quiet", "--wait", "--collect",
      ...limits.map(value => "--property=" + value), process.execPath,
      import.meta.dirname + "/run.ts"], { stdio: ["pipe", "pipe", "ignore"] })
    let output = ""
    child.stdout.on("data", chunk => { output += chunk })
    child.on("error", reject)
    child.stdin.on("error", () => {}) // early termination is handled on close
    child.stdin.end(JSON.stringify(claim))
    child.on("close", code => {
      if (code !== 0) return reject(new Error("Run stopped"))
      try { resolve(JSON.parse(output)) } catch { reject(new Error("Missing proof")) }
    })
  })
}

export async function poll(options: ReturnType<typeof config>, signal: AbortSignal,
  execute = isolated, fetchFn = fetch, log = console.log, loop = true) {
  const workerId = crypto.randomUUID()
  const active = new Map<string, Promise<void>>()
  let lastClaim: string | null = null
  let lastOutcome: string | null = null
  let lastPoll: string | null = null
  const status = (event: string) => log(JSON.stringify({ event, lastPoll, lastClaim, lastOutcome, active: active.size }))
  async function post(path: string, data: object) {
    const response = await fetchFn(options.baseUrl + "/api/agent/" + path, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(15_000),
      headers: { "content-type": "application/json", "x-agent-secret": options.secret },
      body: JSON.stringify({ workerId, ...data }),
    })
    if (!response.ok) throw new Error("Queue request failed")
    return response.json()
  }
  async function finish(claim: Claim) {
    let outcome: Outcome
    try {
      if (active.has(claim.run.userId)) throw new Error("Duplicate user")
      outcome = await execute(claim)
    } catch {
      outcome = { state: "unconfirmed", reason: "Run interrupted. Review before retrying." }
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await post("complete", { runId: claim.run.id, outcome })
        lastOutcome = outcome.state
        status("completed")
        return
      } catch { status("completion-error") }
    }
    process.exitCode = 1
  }
  const heartbeat = setInterval(() => status("heartbeat"), 15_000)
  try {
    do {
      if (signal.aborted) break
      if (active.size >= 6) { await Promise.race(active.values()); continue }
      try {
        const claim = await post("claim", { busy: [...active.keys()] }) as Claim | { run: null }
        lastPoll = new Date().toISOString()
        if (claim.run) {
          lastClaim = lastPoll
          const user = claim.run.userId
          if (active.has(user)) await finish(claim)
          else active.set(user, finish(claim).finally(() => active.delete(user)))
          status("claimed")
          continue
        }
        status("empty")
      } catch {
        status("poll-error")
        if (!loop) process.exitCode = 1
      }
      if (loop) await sleep(15_000, undefined, { signal }).catch(() => {})
    } while (loop)
  } finally {
    await Promise.all(active.values())
    clearInterval(heartbeat)
    status("drained")
  }
}

if (import.meta.main) {
  const stop = new AbortController()
  for (const name of ["SIGINT", "SIGTERM"]) process.on(name, () => stop.abort())
  await poll(config(process.env), stop.signal, isolated, fetch, console.log, process.argv.includes("--loop"))
}
import assert from "node:assert/strict"
import test from "node:test"
import { config, limits, poll } from "../src/queue-worker.ts"

test("missing queue configuration fails before polling", () => {
  assert.throws(() => config({}), /AGENT_WORKER_SECRET/)
  assert.throws(() => config({ AGENT_WORKER_SECRET: "private" }), /JOBSMITH_URL/)
})

test("six isolated runs drain on stop, with safe logs and interrupted claims held for review", async () => {
  const stop = new AbortController()
  const logs: string[] = []
  const outcomes: string[] = []
  let running = 0, peak = 0, claimed = 0
  const queue: typeof fetch = async (url, init) => {
    const body = JSON.parse(String(init?.body))
    if (String(url).endsWith("complete")) {
      outcomes.push(body.outcome.state)
      return Response.json({ ok: true })
    }
    assert.equal(body.busy.length, running)
    claimed++
    if (claimed === 7) stop.abort()
    return Response.json({ run: { id: claimed, userId: "private-" + claimed } })
  }
  await poll({ secret: "private", baseUrl: "https://queue.test" }, stop.signal, async () => {
    peak = Math.max(peak, ++running)
    await new Promise(resolve => setTimeout(resolve, 15))
    running--
    throw new Error("private")
  }, queue, line => logs.push(line))
  assert.equal(peak, 6)
  assert.equal(claimed, 7)
  assert.equal(running, 0)
  assert.deepEqual(outcomes, Array(7).fill("unconfirmed"))
  assert.doesNotMatch(logs.join(""), /private/)
  assert.ok(JSON.parse(logs.at(-1)!).lastClaim)
  assert.equal(JSON.parse(logs.at(-1)!).lastOutcome, "unconfirmed")
  assert.ok(limits.includes("MemoryMax=1G") && limits.includes("RuntimeMaxSec=120"))
})

test("a user keeps only the initial tab", async () => {
  const { restrictTabs } = await import("../src/index.ts")
  const { EventEmitter } = await import("node:events")
  const events = new EventEmitter()
  let closed = 0
  const page = { addInitScript: async () => {}, close: async () => { closed++ } }
  await restrictTabs(events as never, page as never)
  events.emit("page", page)
  events.emit("page", { ...page })
  assert.equal(closed, 1)
})
"use client"

import { useEffect, useState } from "react"
import type { Listing } from "@jobsmith/core"

interface Run {
  id: string; company: string; title: string; location: string; status: string
  stopReason?: string | null; pendingQuestion?: string | null
  proof?: { confirmation?: string; reason?: string } | null; createdAt?: string
}
interface State {
  entitlement: { plan: string; active: boolean; currentPeriodEnd?: string | null }
  queueReady: boolean
  checkoutConfigured: boolean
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

  async function load() {
    const response = await fetch("/api/paid/queue")
    const data = await response.json()
    if (response.ok) setState(data)
    else setMessage(data.error || "Could not load Paid")
  }
  useEffect(() => { void load() }, [])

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

  async function queue() {
    setBusy(true)
    const response = await fetch("/api/paid/queue", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jobIds: selected }),
    })
    const data = await response.json()
    setMessage(response.ok ? `${data.queued} application(s) queued. ${data.duplicates} duplicate(s) skipped.` : data.error)
    if (response.ok) setSelected([])
    await load(); setBusy(false)
  }

  async function answer(run: Run) {
    const response = await fetch("/api/paid/queue", {
      method: "PATCH", headers: { "content-type": "application/json" },
      body: JSON.stringify({ runId: run.id, answer: answers[run.id] }),
    })
    const data = await response.json()
    setMessage(response.ok ? "Answer saved and application re-queued." : data.error)
    await load()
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
            {!state.checkoutConfigured && <p>Payment activation is pending Razorpay KYC.</p>}
            {!state.queueReady && <p>Agent queueing awaits the Oracle host.</p>}
          </div>
          {!active && state.checkoutConfigured && (
            <button className="primary px-5 py-3" disabled={busy} onClick={upgrade}>
              Upgrade to Paid · ₹299/month
            </button>
          )}
        </div>
        {message && <p className="mt-4 text-sm text-emerald-300" role="status">{message}</p>}
      </div>

      {active && state.queueReady && (
        <div className="panel p-6">
          <h2 className="text-xl font-semibold">Approve applications</h2>
          <p className="mt-2 text-sm leading-6 text-neutral-400">Only official ATS forms are listed. Select a batch; nothing is submitted without this approval.</p>
          <div className="mt-5 grid gap-3">
            {state.jobs.map(job => (
              <label key={job.id} className="flex cursor-pointer gap-3 rounded-xl border border-neutral-800 p-4 hover:border-neutral-600">
                <input type="checkbox" className="mt-1 size-4 accent-emerald-400" checked={selected.includes(job.id)}
                  onChange={event => setSelected(current => event.target.checked ? [...current, job.id].slice(0, 10) : current.filter(id => id !== job.id))} />
                <span><strong>{job.title}</strong><span className="block text-sm text-neutral-400">{job.company} · {job.location} · {job.source}</span></span>
              </label>
            ))}
            {!state.jobs.length && <p className="text-neutral-400">No official-form jobs are available in the current refresh.</p>}
          </div>
          <button className="primary mt-5 px-5 py-3" disabled={busy || !selected.length} onClick={queue}>
            Queue {selected.length || ""} approved application{selected.length === 1 ? "" : "s"}
          </button>
        </div>
      )}

      <div className="panel p-6">
        <h2 className="text-xl font-semibold">Application queue &amp; proof</h2>
        <div className="mt-5 grid gap-3">
          {state.runs.map(run => (
            <article key={run.id} className="rounded-xl border border-neutral-800 p-4">
              <div className="flex flex-wrap justify-between gap-2">
                <strong>{run.title}</strong><span className="text-sm capitalize text-emerald-300">{run.status}</span>
              </div>
              <p className="mt-1 text-sm text-neutral-400">{run.company} · {run.location}</p>
              {run.proof?.confirmation && <p className="mt-2 text-sm">Proof: {run.proof.confirmation}</p>}
              {(run.stopReason || run.proof?.reason) && <p className="mt-2 text-sm text-amber-300">{run.pendingQuestion || run.stopReason || run.proof?.reason}</p>}
              {active && state.queueReady && run.status === "paused" && run.stopReason === "question" && run.pendingQuestion && (
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input className="field mt-0 flex-1" placeholder="Your answer" value={answers[run.id] ?? ""}
                    onChange={event => setAnswers(current => ({ ...current, [run.id]: event.target.value }))} />
                  <button className="secondary" onClick={() => answer(run)}>Save &amp; re-queue</button>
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
README.md:38:| Paid (₹299/month, payment pending Razorpay KYC) | Includes everything in Free. Once queueing is live, the agent will use your uploaded resume and saved answers to apply on official forms. It records the confirmation state and a tracker entry for each attempt. |
README.md:40:Paid costs ₹299/month for 30 days of access. Queueing awaits the Oracle host. Razorpay checkout code and signature tests are ready; payment activation is pending KYC and keys, so no live checkout or paid entitlement is offered yet. Signed-in Paid users approve up to 10 official ATS applications per day in the dashboard; the queue worker claims them, pauses for an unknown question, CAPTCHA, OTP or login wall, and records proof or the stop reason. It never guesses or asks for portal passwords. Run the worker with `JOBSMITH_URL` and `AGENT_WORKER_SECRET`: `node apps/agent/src/queue-worker.ts --loop`.
README.md:76:| `packages/resume` | ResumeProvider supplies the uploaded resume for Paid |
README.md:101:- **Payment is not live.** Razorpay checkout, signature verification and
README.md:103:  Razorpay KYC and production keys. The site labels this everywhere and
README.md:104:  grants no paid entitlement without a verified payment.
README.md:105:- **The apply agent needs a host.** The queue, claim/complete APIs and
README.md:109:  through Paid so far.
README.md:110:- Per-job resume tailoring, a LinkedIn browser extension and priority apply are coming later inside the same Paid plan.
README.md:116:## Oracle Ubuntu 24.04 ARM64 agent
README.md:144:the host with an empty queue before enabling paid traffic.
README.md:146:### Paid rollout
README.md:152:upgrades on open. After verifying Oracle polling, set `AGENT_QUEUE_ENABLED`
README.md:153:to `true` on the web host. Only after KYC and all Razorpay keys are ready
README.md:154:set `RAZORPAY_KYC_APPROVED` to `true`. Both switches default to off.
apps/web/app/profile/profile-flow.tsx:72:      setStatus(response.ok ? "Profile saved to your account. Matched jobs are re-scored — open See matched jobs and review jobs for the Paid agent. Queueing awaits the Oracle host."
apps/web/app/profile/profile-flow.tsx:97:          <p className="mt-2 leading-6 text-neutral-400">PDF, DOCX or TXT up to 5 MB. Parsing happens on the server. Saving to your account stores the file privately so Paid can upload it to forms you approve.</p>
apps/web/app/profile/profile-flow.tsx:163:        <p className="mt-2 text-sm text-neutral-400">Free (₹0) includes matches, a tracker and a daily digest. With Paid (₹299/month), you can approve up to 10 applications a day using your uploaded resume. Payment awaits Razorpay KYC and queueing awaits the Oracle host.</p>
apps/web/app/privacy/page.tsx:8:      <section><h2 className="text-xl font-semibold text-white">What we collect</h2><p className="mt-2">Account details from email, Google or GitHub sign-in; profile details you review and save, such as skills, links, location, preferences and extracted resume text; and application tracker states you create. When you save your profile to an account, your resume file is stored privately in the database so Paid can upload it to forms you approve.</p></section>
apps/web/app/privacy/page.tsx:9:      <section><h2 className="text-xl font-semibold text-white">Why we use it</h2><p className="mt-2">Both Free and Paid use your profile to match jobs, maintain your tracker and prepare your daily digest. With your approval, the Paid agent will also send your uploaded resume to official company forms and save proof in your tracker. Payment activation is pending Razorpay KYC. Agent queueing awaits the Oracle host. Jobsmith never asks for or stores Naukri, LinkedIn, Internshala or other portal passwords.</p></section>
apps/web/app/privacy/page.tsx:10:      <section><h2 className="text-xl font-semibold text-white">Service providers</h2><p className="mt-2">Jobsmith uses Vercel for hosting, Neon for the database, Razorpay for payments, Google and GitHub for optional sign-in, official ATS boards and Headcount Labs for job listings. If Gemini resume parsing is enabled, extracted resume text may be sent to Google Gemini to identify profile fields; otherwise parsing runs with the built-in parser.</p></section>
apps/web/app/terms/page.tsx:10:      <section><h2 className="text-xl font-semibold text-white">Applications</h2><p className="mt-2">The Paid agent uses your uploaded resume only on official company forms you approve and records proof in your tracker. The agent pauses and asks you for help with unknown questions, CAPTCHA, OTP or login. Jobsmith cannot guarantee interviews or employment.</p></section>
apps/web/app/terms/page.tsx:11:      <section><h2 className="text-xl font-semibold text-white">Plans</h2><p className="mt-2">Free includes matches, a tracker and a daily digest for ₹0. Paid costs ₹299/month for 30 days of access, allows up to 10 user-approved applications per day, and does not renew automatically. Payment activation is pending Razorpay KYC. Agent queueing awaits the Oracle host.</p></section>
apps/web/app/dashboard/page.tsx:4:import { PaidPanel } from "./paid-panel"
apps/web/app/dashboard/page.tsx:27:      <PaidPanel />
apps/web/app/dashboard/paid-panel.tsx:13:  queueReady: boolean
apps/web/app/dashboard/paid-panel.tsx:14:  checkoutConfigured: boolean
apps/web/app/dashboard/paid-panel.tsx:21:export function PaidPanel() {
apps/web/app/dashboard/paid-panel.tsx:29:    const response = await fetch("/api/paid/queue")
apps/web/app/dashboard/paid-panel.tsx:32:    else setMessage(data.error || "Could not load Paid")
apps/web/app/dashboard/paid-panel.tsx:45:          script.src = "https://checkout.razorpay.com/v1/checkout.js"
apps/web/app/dashboard/paid-panel.tsx:46:          script.onload = () => resolve(); script.onerror = () => reject(new Error("Could not load Razorpay checkout"))
apps/web/app/dashboard/paid-panel.tsx:52:        name: "Jobsmith Paid", description: "30 days of Paid auto-apply",
apps/web/app/dashboard/paid-panel.tsx:54:        handler: async (payment: Record<string, string>) => {
apps/web/app/dashboard/paid-panel.tsx:56:            method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payment),
apps/web/app/dashboard/paid-panel.tsx:59:          setMessage(verify.ok ? "Paid is active for 30 days." : result.error || "Payment verification failed")
apps/web/app/dashboard/paid-panel.tsx:69:  async function queue() {
apps/web/app/dashboard/paid-panel.tsx:71:    const response = await fetch("/api/paid/queue", {
apps/web/app/dashboard/paid-panel.tsx:75:    setMessage(response.ok ? `${data.queued} application(s) queued. ${data.duplicates} duplicate(s) skipped.` : data.error)
apps/web/app/dashboard/paid-panel.tsx:81:    const response = await fetch("/api/paid/queue", {
apps/web/app/dashboard/paid-panel.tsx:86:    setMessage(response.ok ? "Answer saved and application re-queued." : data.error)
apps/web/app/dashboard/paid-panel.tsx:90:  if (!state) return <section className="panel mt-10 p-6">Loading Paid…{message && <p className="mt-2 text-sm text-red-300">{message}</p>}</section>
apps/web/app/dashboard/paid-panel.tsx:97:            <p className="label">Paid auto-apply</p>
apps/web/app/dashboard/paid-panel.tsx:98:            <h2 className="mt-2 text-2xl font-semibold">{active ? "Paid is active" : "Free plan"}</h2>
apps/web/app/dashboard/paid-panel.tsx:102:                : "Free (₹0) includes matches, your tracker and a daily digest. Paid (₹299/month) adds up to 10 applications a day on official company forms with your approval and uploaded resume. The agent pauses for unknown questions, CAPTCHA, OTP or login and saves proof in your tracker."}
apps/web/app/dashboard/paid-panel.tsx:104:            {!state.checkoutConfigured && <p>Payment activation is pending Razorpay KYC.</p>}
apps/web/app/dashboard/paid-panel.tsx:105:            {!state.queueReady && <p>Agent queueing awaits the Oracle host.</p>}
apps/web/app/dashboard/paid-panel.tsx:107:          {!active && state.checkoutConfigured && (
apps/web/app/dashboard/paid-panel.tsx:109:              Upgrade to Paid · ₹299/month
apps/web/app/dashboard/paid-panel.tsx:116:      {active && state.queueReady && (
apps/web/app/dashboard/paid-panel.tsx:130:          <button className="primary mt-5 px-5 py-3" disabled={busy || !selected.length} onClick={queue}>
apps/web/app/dashboard/paid-panel.tsx:137:        <h2 className="text-xl font-semibold">Application queue &amp; proof</h2>
apps/web/app/dashboard/paid-panel.tsx:147:              {active && state.queueReady && run.status === "paused" && run.stopReason === "question" && run.pendingQuestion && (
apps/web/app/dashboard/paid-panel.tsx:151:                  <button className="secondary" onClick={() => answer(run)}>Save &amp; re-queue</button>
apps/web/app/dashboard/paid-panel.tsx:156:          {!state.runs.length && <p className="text-neutral-400">No Paid applications yet.</p>}
apps/web/app/page.tsx:9:  { name: "Paid", price: "₹299", note: "/month · payment pending Razorpay KYC", cta: "View Paid in dashboard", href: "/dashboard",
apps/web/app/page.tsx:10:    features: ["Everything in Free", "Queueing awaits the Oracle host", "Up to 10 approved applications a day", "Auto-apply with your uploaded resume", "Official company forms only", "Pauses for unknown questions, CAPTCHA, OTP or login", "Proof in your tracker"] },
apps/web/app/page.tsx:14:  ["Do I need to log in to browse jobs?", "No. Search, filters, job details and official apply links are open. Login is needed only to save your profile to an account or use the Paid agent."],
apps/web/app/page.tsx:16:  ["Will Jobsmith ask for my Naukri or LinkedIn password?", "Never. Paid applies only on official company forms. If a form needs login, OTP, CAPTCHA or an answer we do not have, the agent pauses and asks you."],
apps/web/app/page.tsx:18:  ["What happens to my resume?", "The uploaded file is read to extract text. When you save your profile to an account, the file is stored privately so Paid can upload it to approved forms. See the privacy policy for details."],
apps/web/app/page.tsx:20:  ["How does Paid work?", "Paid costs ₹299/month. Payment activation awaits Razorpay KYC and queueing awaits the Oracle host. Once live, approve up to 10 applications per day. The agent uses your uploaded resume on official company forms, pauses for missing answers, CAPTCHA, OTP or login, and records proof in your tracker."],
apps/web/app/page.tsx:97:            ["03", "Apply with control", "Apply yourself free. The Paid agent will ask before applying and pause when it needs your help."],
apps/web/app/page.tsx:131:              <article key={plan.name} className={`feature-card ${plan.name === "Paid" ? "border-emerald-400/60 bg-emerald-400/[0.04]" : ""}`}>
apps/web/app/page.tsx:140:                <Link href={plan.href} className={`${plan.name === "Paid" ? "primary" : "secondary"} mt-8 w-full py-3`}>{plan.cta}</Link>
apps/web/app/jobs/board.tsx:26:  const [paid, setPaid] = useState<{ signedIn: boolean; active: boolean; queueReady: boolean; checkoutConfigured: boolean } | null>(null)
apps/web/app/jobs/board.tsx:27:  const [queueMessage, setQueueMessage] = useState("")
apps/web/app/jobs/board.tsx:28:  const [queueBusy, setQueueBusy] = useState(false)
apps/web/app/jobs/board.tsx:37:    fetch("/api/paid/queue").then(async response => {
apps/web/app/jobs/board.tsx:38:      if (!response.ok) { setPaid({ signedIn: false, active: false, queueReady: false, checkoutConfigured: false }); return }
apps/web/app/jobs/board.tsx:40:      setPaid({ signedIn: true, active: Boolean(data.entitlement?.active), queueReady: Boolean(data.queueReady), checkoutConfigured: Boolean(data.checkoutConfigured) })
apps/web/app/jobs/board.tsx:41:    }).catch(() => setPaid({ signedIn: false, active: false, queueReady: false, checkoutConfigured: false }))
apps/web/app/jobs/board.tsx:73:  async function queueSelected() {
apps/web/app/jobs/board.tsx:76:      const response = await fetch("/api/paid/queue", {
apps/web/app/jobs/board.tsx:82:        ? `${data.queued} application(s) queued for the Paid agent. ${data.duplicates} duplicate(s) skipped. Track proof in your dashboard.`
apps/web/app/jobs/board.tsx:83:        : data.error || "Could not queue applications")
apps/web/app/jobs/board.tsx:85:    } catch { setQueueMessage("Could not reach the queue. Nothing was submitted.") }
apps/web/app/jobs/board.tsx:252:                      Select for Paid agent
apps/web/app/jobs/board.tsx:255:                    <span className="text-xs text-neutral-500">Paid agent: official-form jobs only</span>
apps/web/app/jobs/board.tsx:268:          <strong>{selected.length} selected</strong> for Paid agent
apps/web/app/jobs/board.tsx:271:              : !paid.queueReady ? "Paid · ₹299/month · Up to 10 approved applications a day. Queueing awaits the Oracle host. Payment activation is pending Razorpay KYC."
apps/web/app/jobs/board.tsx:272:              : !paid.signedIn ? "Sign in, save your profile, then queue agent applications."
apps/web/app/jobs/board.tsx:274:              : paid.checkoutConfigured ? "Paid is ₹299/month. Activate it in your dashboard to queue agent applications."
apps/web/app/jobs/board.tsx:275:              : "Payment activation is pending Razorpay KYC."}
apps/web/app/jobs/board.tsx:278:        {queueMessage && <p className="w-full text-sm text-emerald-300" role="status">{queueMessage}</p>}
apps/web/app/jobs/board.tsx:284:            ? <a className="primary px-5 py-3" href="/login">Sign in for Paid agent</a>
apps/web/app/jobs/board.tsx:286:              ? <a className="primary px-5 py-3" href="/dashboard">{paid.checkoutConfigured ? "Activate Paid" : "Paid · payment pending KYC"}</a>
apps/web/app/jobs/board.tsx:288:                <button className="primary px-5 py-3" disabled={!paid?.queueReady || queueBusy || !selected.length} onClick={queueSelected}>
apps/web/app/jobs/board.tsx:289:                  {queueBusy ? "Queueing…" : `Approve and queue (${selected.length})`}
apps/web/app/api/billing/verify/route.ts:4:import { activatePaid, billingOrders, currentUser } from "../../../../lib/paid/server"
apps/web/app/api/billing/verify/route.ts:6:import { checkoutReady } from "../../../../lib/paid/readiness"
apps/web/app/api/billing/verify/route.ts:9:  if (!checkoutReady()) return NextResponse.json({ error: "Payment activation awaits Razorpay KYC and the Oracle host" }, { status: 503 })
apps/web/app/api/billing/verify/route.ts:12:  const orderId = String(body.razorpay_order_id ?? ""), paymentId = String(body.razorpay_payment_id ?? ""), signature = String(body.razorpay_signature ?? "")
apps/web/app/api/billing/verify/route.ts:14:  if (!secret || !verifyRazorpayCheckout(orderId, paymentId, signature, secret)) return NextResponse.json({ error: "Payment signature did not verify" }, { status: 400 })
apps/web/app/api/billing/verify/route.ts:18:  await db.update(billingOrders).set({ providerPaymentId: paymentId, status: "paid", updatedAt: new Date() }).where(eq(billingOrders.id, order.id))
apps/web/app/api/billing/verify/route.ts:19:  const currentPeriodEnd = await activatePaid(user.id, paymentId)
apps/web/app/api/billing/order/route.ts:7:import { checkoutReady } from "../../../../lib/paid/readiness"
apps/web/app/api/billing/order/route.ts:10:  if (!checkoutReady()) return NextResponse.json({ error: "Checkout awaits Razorpay KYC and the Oracle host" }, { status: 503 })
apps/web/app/api/billing/order/route.ts:12:  if (!user) return NextResponse.json({ error: "Sign in to buy Paid" }, { status: 401 })
apps/web/app/api/billing/order/route.ts:13:  if ((await entitlementFor(user.id)).active) return NextResponse.json({ error: "Paid is already active" }, { status: 409 })
apps/web/app/api/billing/webhook/route.ts:4:import { activatePaid, billingOrders } from "../../../../lib/paid/server"
apps/web/app/api/billing/webhook/route.ts:6:import { checkoutReady } from "../../../../lib/paid/readiness"
apps/web/app/api/billing/webhook/route.ts:9:  if (!checkoutReady()) return NextResponse.json({ error: "Payment activation awaits Razorpay KYC and the Oracle host" }, { status: 503 })
apps/web/app/api/billing/webhook/route.ts:12:  const event = JSON.parse(raw) as { event?: string; payload?: { payment?: { entity?: { id?: string; order_id?: string; status?: string } } } }
apps/web/app/api/billing/webhook/route.ts:13:  const payment = event.payload?.payment?.entity
apps/web/app/api/billing/webhook/route.ts:14:  if ((event.event === "payment.captured" || event.event === "order.paid") && payment?.id && payment.order_id) {
apps/web/app/api/billing/webhook/route.ts:16:    const [order] = await db.select().from(billingOrders).where(eq(billingOrders.providerOrderId, payment.order_id)).limit(1)
apps/web/app/api/billing/webhook/route.ts:18:      await db.update(billingOrders).set({ providerPaymentId: payment.id, status: "paid", updatedAt: new Date() }).where(eq(billingOrders.id, order.id))
apps/web/app/api/billing/webhook/route.ts:19:      await activatePaid(order.userId, payment.id)
apps/web/app/jobs/data.ts:122:// Mirror of the server rule: the Paid agent only fills official ATS
apps/web/app/api/paid/queue/route.ts:3:import { applicationRuns, currentJobs, currentUser, enqueueJobs, entitlementFor, savedAnswers } from "../../../../lib/paid/server"
apps/web/app/api/paid/queue/route.ts:6:import { checkoutReady, queueReady } from "../../../../lib/paid/readiness"
apps/web/app/api/paid/queue/route.ts:14:  return NextResponse.json({ entitlement, queueReady: queueReady(), checkoutConfigured: checkoutReady(), runs, jobs: jobs.filter(isOfficialBoardJob) })
apps/web/app/api/paid/queue/route.ts:18:  if (!queueReady()) return NextResponse.json({ error: "Queueing awaits the Oracle host" }, { status: 503 })
apps/web/app/api/paid/queue/route.ts:21:  try { return NextResponse.json({ ok: true, ...(await enqueueJobs(user.id, jobIds)) }) }
apps/web/app/api/paid/queue/route.ts:22:  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Could not queue applications" }, { status: 400 }) }
apps/web/app/api/paid/queue/route.ts:27:  if (!queueReady()) return NextResponse.json({ error: "Queueing awaits the Oracle host" }, { status: 503 })
apps/web/app/api/paid/queue/route.ts:29:  if (!(await entitlementFor(user.id)).active) return NextResponse.json({ error: "Paid plan is not active" }, { status: 403 })
apps/web/app/api/paid/queue/route.ts:36:  await db.update(applicationRuns).set({ status: "queued", stopReason: null, pendingQuestion: null, claimedBy: null, claimedAt: null, updatedAt: new Date() }).where(eq(applicationRuns.id, run.id))
apps/web/app/api/agent/claim/route.ts:6:import { queueReady } from "../../../../lib/paid/readiness"
apps/web/app/api/agent/claim/route.ts:10:  if (!queueReady()) return NextResponse.json({ run: null })
apps/web/app/api/agent/claim/route.ts:23:  const queued: { id: string; userId: string; last: Date | null }[] = await db.select({ id: runs.id, userId: runs.userId, last: history.last }).from(runs)
apps/web/app/api/agent/claim/route.ts:26:    .where(and(eq(runs.status, "queued"), eq(subscriptions.plan, "paid"), eq(subscriptions.status, "active"),
apps/web/app/api/agent/claim/route.ts:29:  const run = nextUserJob(queued, [...busy.map((row: { userId: string }) => row.userId), ...(body.busy ?? [])])
apps/web/app/api/agent/claim/route.ts:34:      .where(and(eq(runs.id, run.id), eq(runs.status, "queued"))).returning()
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

exec
/bin/bash -lc 'cat railway.json apps/agent/{src/run.ts,src/index.ts,src/form.ts} apps/agent/test/agent.test.ts; cat apps/web/lib/db/index.ts; cat apps/web/app/api/profile/route.ts; cat apps/web/auth.ts; ls -la apps/agent; find /private/tmp "$HOME/Desktop" -name drizzle-orm -type d -maxdepth 8 2>/dev/null | head -40; cat .gitignore' in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc "node -p 'JSON.stringify(require(\"./package-lock.json\").packages[\"node_modules/drizzle-orm\"]).slice(0,280)'; ls -la node_modules/@neondatabase/serverless node_modules/next-auth | head -24; cat .gitignore; npm install --ignore-scripts --no-audit --no-fund --fetch-retries=0 --cache /private/tmp/jobsmith14-npm" in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc 'PLAYWRIGHT_BROWSERS_PATH=/private/tmp/jobsmith14-browser node node_modules/playwright/cli.js install chromium --only-shell' in /Users/mj/Desktop/jobsmith
 exited 190 in 5115ms:
{"version":"0.45.4","resolved":"https://registry.npmjs.org/drizzle-orm/-/drizzle-orm-0.45.4.tgz","integrity":"sha512-NiM1YZpJ2UxyeE67DpDDZ+Tsw4YLX3trSlkNT7Tm9eKoUNb1LvaAaQzXgYQsWs+AQ9TUmmwMmBOCXuqqxUWKKQ==","license":"Apache-2.0","peerDependencies":{"@aws-sdk/client-rds-data":">=
node_modules/@neondatabase/serverless:
total 0
drwxr-xr-x  2 mj  staff  64 Dec 28 16:12 .
drwxr-xr-x  3 mj  staff  96 Dec 28 18:53 ..

node_modules/next-auth:
total 0
drwxr-xr-x   2 mj  staff    64 Dec 28 16:12 .
drwxr-xr-x  78 mj  staff  2496 Dec 28 18:53 ..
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
npm error code ENOTEMPTY
npm error syscall rename
npm error path /Users/mj/Desktop/jobsmith/node_modules/bcryptjs
npm error dest /Users/mj/Desktop/jobsmith/node_modules/.bcryptjs-vdUWNz8r
npm error errno -66
npm error ENOTEMPTY: directory not empty, rename '/Users/mj/Desktop/jobsmith/node_modules/bcryptjs' -> '/Users/mj/Desktop/jobsmith/node_modules/.bcryptjs-vdUWNz8r'
npm error A complete log of this run can be found in: /private/tmp/jobsmith14-npm/_logs/2026-12-29T08_13_12_891Z-debug-0.log

 exited 1 in 4036ms:
Downloading Chromium Headless Shell 143.0.7499.4 (playwright build v1200)[2m from https://cdn.playwright.dev/dbazure/download/playwright/builds/chromium/1200/chromium-headless-shell-mac.zip[22m
Error: getaddrinfo ENOTFOUND cdn.playwright.dev
    at GetAddrInfoReqWrap.onlookupall [as oncomplete] (node:internal/dns/promises:101:17) {
  errno: -3008,
  code: 'ENOTFOUND',
  syscall: 'getaddrinfo',
  hostname: 'cdn.playwright.dev'
}
Downloading Chromium Headless Shell 143.0.7499.4 (playwright build v1200)[2m from https://playwright.download.prss.microsoft.com/dbazure/download/playwright/builds/chromium/1200/chromium-headless-shell-mac.zip[22m
Error: getaddrinfo ENOTFOUND playwright.download.prss.microsoft.com
    at GetAddrInfoReqWrap.onlookupall [as oncomplete] (node:internal/dns/promises:101:17) {
  errno: -3008,
  code: 'ENOTFOUND',
  syscall: 'getaddrinfo',
  hostname: 'playwright.download.prss.microsoft.com'
}
Downloading Chromium Headless Shell 143.0.7499.4 (playwright build v1200)[2m from https://cdn.playwright.dev/builds/chromium/1200/chromium-headless-shell-mac.zip[22m
Error: getaddrinfo ENOTFOUND cdn.playwright.dev
    at GetAddrInfoReqWrap.onlookupall [as oncomplete] (node:internal/dns/promises:101:17) {
  errno: -3008,
  code: 'ENOTFOUND',
  syscall: 'getaddrinfo',
  hostname: 'cdn.playwright.dev'
}
Downloading Chromium Headless Shell 143.0.7499.4 (playwright build v1200)[2m from https://cdn.playwright.dev/dbazure/download/playwright/builds/chromium/1200/chromium-headless-shell-mac.zip[22m
Error: getaddrinfo ENOTFOUND cdn.playwright.dev
    at GetAddrInfoReqWrap.onlookupall [as oncomplete] (node:internal/dns/promises:101:17) {
  errno: -3008,
  code: 'ENOTFOUND',
  syscall: 'getaddrinfo',
  hostname: 'cdn.playwright.dev'
}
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

 succeeded in 38267ms:
{"$schema":"https://railway.com/railway.schema.json","build":{"builder":"RAILPACK","buildCommand":"npm install && npx playwright install chromium"},"deploy":{"startCommand":"node apps/agent/src/queue-worker.ts --loop"}}
import { DatabaseSync } from "node:sqlite"
import { ApplicationTracker } from "@jobsmith/core/tracker"
import { paidAnswerProvider } from "@jobsmith/answers"
import { paidResumeProvider } from "@jobsmith/resume"
import { apply } from "./index.ts"

interface Claimed {
  entitlement?: { plan: "free" | "paid"; active: boolean }
  run: {
    id: string; userId: string; jobId: string; source: string; slug: string; externalId: string
    company: string; title: string; location: string; applyUrl: string; skills: string[]
  } | null
  profile?: {
    name?: string; email?: string; phone?: string; skills?: string[]; yearsExperience?: number | null
    resumeFileName?: string; resumeData?: string; resumeMediaType?: string
  } | null
  savedAnswers?: { userId: string; question: string; value: string }[]
}

export type Claim = Claimed & { run: NonNullable<Claimed["run"]> }

async function execute(claimed: Claim) {
  const run = claimed.run
  const profile = claimed.profile ?? {}
  const name = profile.name?.trim() ?? ""
  const [firstName, ...rest] = name.split(/\s+/)
  const resume = profile.resumeData
    ? paidResumeProvider({ userId: run.userId, file: {
        name: profile.resumeFileName || "resume.pdf",
        mediaType: profile.resumeMediaType || "application/pdf",
        bytes: Buffer.from(profile.resumeData, "base64"),
      } })
    : paidResumeProvider(null)
  const tracker = new ApplicationTracker(new DatabaseSync(":memory:"))
  const proof = await apply({
    jobId: run.jobId,
    job: {
      source: run.source as never, slug: run.slug, externalId: run.externalId, company: run.company,
      title: run.title, location: run.location, description: "", skills: run.skills, applyUrl: run.applyUrl,
    },
    profile: {
      userId: run.userId, skills: profile.skills ?? [], yearsExperience: profile.yearsExperience ?? undefined,
      fullName: name || undefined, firstName: firstName || undefined,
      lastName: rest.join(" ") || undefined, email: profile.email || undefined, phone: profile.phone || undefined,
    },
    saved: claimed.savedAnswers ?? [],
  }, {
    tracker,
    entitlement: async () => claimed.entitlement ?? null,
    resume,
    answer: paidAnswerProvider,
  })
  const { runId: _localRunId, userId: _userId, jobId: _jobId, ...outcome } = proof
  return outcome
}

if (import.meta.main) {
  let payload = ""
  process.stdin.setEncoding("utf8")
  for await (const chunk of process.stdin) payload += chunk
  process.stdout.write(JSON.stringify(await execute(JSON.parse(payload))))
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
    headcount: [], remote: [], // Aggregated links are for manual review only.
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
      values.push(file.name)
    } else {
      const answer = await deps.answer(profile, personal, job, question)
      if (answer.kind === "input" || !answer.value.trim() ||
          (field.options && field.options.filter(option => option === answer.value).length !== 1)) {
        return { state: "paused", pending: { kind: "question", ...question } } as const
      }
      values.push(answer.value)
    }
  }

  for (const [i, field] of initial.form.fields.entries()) {
    const check = await page.evaluate(inspect, { url: url.href, form: initial.form })
    if (check.kind === "paused") return { state: "paused", pending: check.pending } as const
    const control = page.locator("input, textarea, select").nth(field.index)
    if (field.type === "file") await control.setInputFiles(upload!)
    else if (field.options) await control.selectOption({ label: values[i]! })
    else await control.fill(values[i]!)
  }
  return { state: "ready", form: initial.form, values } as const
}

export function restrictTabs(context: Pick<BrowserContext, "on">, page: Page) {
  context.on("page", extra => { if (extra !== page) void extra.close().catch(() => {}) })
  return page.addInitScript(() => { window.open = () => null })
}

async function run(request: Application, deps: Dependencies, url: URL): Promise<Outcome> {
  let ownedBrowser: Browser | undefined
  let context: BrowserContext | undefined
  let attempted = false
  const uncertain = { state: "unconfirmed", reason: "Submission attempted without a verified receipt." } as const
  let stage = "opening an isolated browser context"
  try {
    const { getBrowser, serveOffline } = deps
    const browser = getBrowser ? await getBrowser() : await chromium.launch()
    if (!getBrowser) ownedBrowser = browser
    context = await browser.newContext({ serviceWorkers: "block", offline: !!serveOffline })
    context.setDefaultTimeout(10_000)
    await context.routeWebSocket("**/*", socket => socket.close())
    await context.route("**/*", async route => {
      const req = route.request()
      if (new URL(req.url()).origin !== url.origin || (!attempted && req.method() !== "GET")) {
        return route.abort()
      }
      if (serveOffline) return serveOffline(route)
      // Playwright's continue() follows redirects without routing each hop.
      try {
        const response = await route.fetch({ maxRedirects: 0, timeout: 15_000 })
        if (response.status() >= 300 && response.status() < 400) await route.abort()
        else await route.fulfill({ response })
      } catch {
        await route.abort().catch(() => {})
      }
    })
    stage = "loading or filling the application form"
    const page = await context.newPage()
    await restrictTabs(context, page)
    const prepared = await prepare(page, url, request, deps)
    if (prepared.state !== "ready") return prepared
    if (await page.evaluate(receipt, url.origin)) {
      return { state: "failed", reason: "Receipt visible before submission." }
    }
    // From this boundary even a lost browser connection could mean a successful click.
    attempted = true
    const result = await page.evaluate(inspect, {
      url: url.href, form: prepared.form, values: prepared.values,
    })
    if (result.kind === "paused") return { state: "paused", pending: result.pending }
    const handle = await page.waitForFunction(receipt, url.origin, { timeout: 4_000 })
    const confirmation = await handle.jsonValue()
    return confirmation ? { state: "submitted", confirmation } : uncertain
  } catch {
    // Browser errors may include answers, paths or page contents.
    return attempted ? uncertain : { state: "failed", reason: "Error " + stage + "." }
  } finally {
    await context?.close().catch(() => {})
    await ownedBrowser?.close().catch(() => {})
  }
}

export async function apply(request: Application, deps: Dependencies): Promise<Proof> {
  const key = { userId: request.profile.userId, jobId: request.jobId }
  const { tracker } = deps
  if (!key.userId.trim() || !key.jobId.trim()) return tracker.reject(key, "Missing user or canonical job ID.")
  let entitlement: Parameters<PlanGate>[0]
  try {
    entitlement = await deps.entitlement(key.userId)
  } catch {
    entitlement = null
  }
  const decision = planGate(entitlement, "autoApply")
  if (!decision.allowed) return tracker.reject(key, decision.reason)
  const url = officialUrl(request.job)
  if (!url) return tracker.reject(key, "Unapproved application URL.")
  const id = tracker.claim(key)
  if (!id) return tracker.reject(key, "Duplicate application blocked.")
  return tracker.finish(id, await run(request, deps, url))
}
import type { FormQuestion } from "@jobsmith/answers"
import type { Pending } from "@jobsmith/core/tracker"

interface Field extends FormQuestion {
  index: number
  type: string
}

export interface Form {
  action: string
  fields: Field[]
}

type Inspection =
  | { kind: "ready"; form: Form }
  | { kind: "paused"; pending: Pending }
  | { kind: "clicked" }

// Serialized by Playwright. Keep the final DOM check and click in one browser task.
export function inspect(expected: { url: string; form?: Form; values?: string[] }): Inspection {
  const pause = (pending: Pending): Inspection => ({ kind: "paused", pending })
  const review = (text: string) => pause({ kind: "review", text })
  const hints = Array.from(document.querySelectorAll("input, textarea, select")).map(control =>
    ["aria-label", "placeholder", "autocomplete"].map(name => control.getAttribute(name)).join(" "))
  const text = [document.body.innerText, ...hints].join("\n")
  if (/captcha|verify (?:that )?you(?:'re| are) human|not a robot/i.test(text) ||
      document.querySelector('[data-sitekey], [class*="captcha" i], [id*="captcha" i], iframe[src*="captcha" i], iframe[title*="captcha" i], [name*="captcha" i], .cf-turnstile')) {
    return pause({ kind: "captcha", text: "Complete the CAPTCHA on the company board." })
  }
  if (/\botp\b|one[- ]time[- ](?:code|pass\w*)|verification code|authentication code|passcode/i.test(text) ||
      document.querySelector('input[autocomplete="one-time-code"], input[name*="otp" i], input[id*="otp" i]')) {
    return pause({ kind: "otp", text: "Complete one-time verification directly on the company board." })
  }
  if (/\b(?:sign[ -]?in|log[ -]?in|password)\b/i.test(text) ||
      document.querySelector('input[type="password"], input[autocomplete*="password"], input[name*="password" i]')) {
    return pause({ kind: "login", text: "Sign in directly on the company board." })
  }

  const form = document.forms[0]
  if (location.href !== expected.url || !form || document.forms.length !== 1) {
    return review("Review the application page. A single application form is required.")
  }
  if (Array.from(document.querySelectorAll("*")).some(element => element.shadowRoot) ||
      document.querySelector('iframe, [contenteditable]:not([contenteditable=false]), [role="combobox"]:not(select), [role="radio"], [role="checkbox"], [role="textbox"]:not(input, textarea)')) {
    return review("Review embedded or custom application controls on the company board.")
  }
  const submitters = Array.from(form.elements).filter(
    (el): el is HTMLButtonElement | HTMLInputElement =>
      (el instanceof HTMLButtonElement || el instanceof HTMLInputElement) && el.type === "submit",
  )
  const [submit] = submitters
  if (submitters.length !== 1 || !submit || submit.closest("[hidden]") ||
      getComputedStyle(submit).display === "none" || getComputedStyle(submit).visibility !== "visible" ||
      !/^(?:submit(?: application)?|apply(?: now)?)$/i.test((submit.innerText || submit.value).trim())) {
    return review("Identify the application submit button on the company board.")
  }
  const action = submit.hasAttribute("formaction") ? submit.formAction : form.action
  if (new URL(action).origin !== location.origin || form.target || submit.formTarget) {
    return review("Verify the application destination on the company board.")
  }

  const fields: Field[] = []
  const values: string[] = []
  const controls = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
    "input, textarea, select",
  )
  for (const [index, control] of controls.entries()) {
    const type = control.type
    if (type === "hidden" || type === "submit" || type === "button" || type === "reset") continue
    const labels = Array.from(control.labels ?? []).map(label => {
      const copy = label.cloneNode(true) as HTMLElement
      copy.querySelectorAll("input, textarea, select").forEach(child => child.remove())
      return copy.textContent?.trim()
    })
    const labelledBy = control.getAttribute("aria-labelledby")?.split(/\s+/)
      .map(id => document.getElementById(id)?.textContent).join(" ")
    const names = [labels.join(" "), labelledBy, control.getAttribute("aria-label")]
      .map(value => value?.replace(/\s+/g, " ").trim()).filter(Boolean)
    const label = names[0]
    if (new Set(names).size > 1) return review("Clarify conflicting field labels: " + names.join(" / "))
    if (!label || control.form !== form) {
      return review("Identify application field " + (index + 1) + (control.name ? " (" + control.name + ")" : "") + ".")
    }
    const legend = control.closest("fieldset")?.querySelector("legend")?.textContent?.trim()
    const field: Field = { index, type, text: legend ? legend + " — " + label : label }
    if (control instanceof HTMLSelectElement) {
      field.options = Array.from(control.options).filter(option => !option.matches(":disabled") && option.value)
        .map(option => option.label)
    }
    if (!["text", "email", "tel", "url", "number", "textarea", "select-one", "file"].includes(type) ||
        control.matches(":disabled, [readonly]") || (control instanceof HTMLInputElement && control.list)) {
      return review("Complete this field on the company board: " + field.text)
    }
    fields.push(field)
    values.push(control instanceof HTMLInputElement && type === "file" ? control.files?.[0]?.name ?? "" :
      control instanceof HTMLSelectElement ? control.selectedOptions[0]?.label ?? "" : control.value)
  }
  if (!fields.length) return review("Check the empty application form.")
  const current = { action, fields }
  if (!expected.form) return { kind: "ready", form: current }
  if (JSON.stringify(current) !== JSON.stringify(expected.form)) {
    const added = fields.find(field => !expected.form?.fields.some(old => old.text === field.text))
    return added ? pause({ kind: "question", text: added.text, ...(added.options && { options: added.options }) }) :
      review("Review the changed application fields and options.")
  }
  if (!expected.values) return { kind: "ready", form: current }
  if (JSON.stringify(values) !== JSON.stringify(expected.values) ||
      submit.matches(":disabled") || !form.matches(":valid")) {
    return review("Review the completed application and correct any invalid fields.")
  }
  submit.click()
  return { kind: "clicked" }
}

// Require a complete, visible receipt line. Generic thank-you text is ambiguous.
export function receipt(origin: string): string | undefined {
  if (location.origin !== origin) return
  return document.body?.innerText.split(/\n/).map(line => line.trim()).find(line =>
    /^(?:(?:your )?application (?:has been )?(?:successfully )?(?:submitted|received)(?: successfully)?|we (?:have )?received your application|thank you for applying)[.!]?$/i.test(line))
}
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
  assert.equal(result.state, "failed")
  assert.match(result.reason, /opening an isolated browser context/)
  assert.deepEqual(tracker.history(key), [result])
  assert.ok(tracker.claim(key))
  assert.equal(starts(), 1)
})

let browser: Browser
let unavailable: string | undefined
async function hasBrowser(t: TestContext) {
  if (!browser && !unavailable) {
    try {
      browser = await chromium.launch()
    } catch (error) {
      if (process.env.GITHUB_ACTIONS === "true") throw error
      if (!(error instanceof Error) || !error.message.includes("Executable doesn't exist")) throw error
      unavailable = "Chromium is missing. Run npx playwright install chromium."
    }
  }
  if (unavailable) t.skip(unavailable)
  return !!browser
}
after(async () => { await browser?.close() })

const standard = `
  <label for="name">Full name *</label><input id="name" required>
  <label>Email<input id="email" type="email" required></label>
  <label>Can you relocate?<select id="move" required>
    <option value="">Choose</option><option value="n">No</option><option value="y">Yes</option>
  </select></label>
  <label>Resume<input id="cv" type="file" required></label>`

function fixture(t: TestContext, extra = "", message = "Application received!") {
  const { deps, tracker } = setup(t)
  const submissions: string[] = []
  let visits = 0
  const body = `<!doctype html><form method="post">${standard}${extra}
    <button type="submit">Submit application</button></form>
    <script>
      document.forms[0].addEventListener("submit", event => {
        event.preventDefault()
        const file = document.querySelector("#cv").files[0]
        console.log(JSON.stringify([document.querySelector("#name").value,
          document.querySelector("#email").value, document.querySelector("#move").value,
          file.name, file.type, file.size]))
        document.body.textContent = ${JSON.stringify(message)}
      })
    </script>`
  deps.getBrowser = async () => browser
  deps.serveOffline = async route => {
    const req = route.request()
    if (req.url() !== request.job.applyUrl || req.method() !== "GET") return route.abort()
    req.frame().page().on("console", event => { if (event.type() === "log") submissions.push(event.text()) })
    visits++
    await route.fulfill({ contentType: "text/html", body })
  }
  return { deps, tracker, submissions, visits: () => visits }
}

test("offline form fills, uploads, confirms, closes and blocks another run", async t => {
  if (!await hasBrowser(t)) return
  const { deps, tracker, submissions, visits } = fixture(t)
  const proof = await apply(request, deps)
  assert.equal(proof.state, "submitted")
  assert.equal(proof.confirmation, "Application received!")
  assert.deepEqual(tracker.history(key), [proof])
  assert.equal((await apply(request, deps)).state, "failed")
  assert.equal(visits(), 1)
  assert.deepEqual(submissions, [JSON.stringify(["Sam Example", "sam@example.test", "y", "resume.pdf", "application/pdf", 7])])
  assert.equal(browser.contexts().length, 0)
})

for (const [description, kind, extra] of [
  ["an unknown question", "question", "<label>Preferred shift?<select><option>Day</option><option>Night</option></select></label>"],
  ["a CAPTCHA widget", "captcha", '<div class="g-recaptcha"></div>'],
  ["a login wall", "login", '<input type="password">'],
  ["an OTP input", "otp", '<input autocomplete="one-time-code">'],
  ["an accessible verification prompt", "otp", '<input aria-label="Verification code">'],
  ["an off-site action", "review", '<script>document.forms[0].action = "https://example.test/elsewhere"</script>'],
  ["a CAPTCHA revealed during fill", "captcha", '<script>document.querySelector("#email").oninput = () => document.body.append("CAPTCHA")</script>'],
] as const) {
  test("offline form pauses before submit for " + description, async t => {
    if (!await hasBrowser(t)) return
    const { deps, tracker, submissions } = fixture(t, extra)
    const proof = await apply(request, deps)
    assert.equal(proof.state, "paused")
    assert.equal(proof.pending.kind, kind)
    if (kind === "question") assert.deepEqual(proof.pending, {
      kind: "question", text: "Preferred shift?", options: ["Day", "Night"],
    })
    assert.deepEqual(tracker.history(key), [proof])
    assert.deepEqual(submissions, [])
    assert.equal(browser.contexts().length, 0)
  })
}

test("ambiguous response locks out a second submission", async t => {
  if (!await hasBrowser(t)) return
  const { deps, tracker, submissions, visits } = fixture(t, "", "Thanks. Application not submitted.")
  const proof = await apply(request, deps)
  assert.equal(proof.state, "unconfirmed")
  assert.equal((await apply(request, deps)).state, "failed")
  assert.deepEqual(tracker.history(key)[0], proof)
  assert.equal(submissions.length, 1)
  assert.equal(visits(), 1)
})

test("pre-existing confirmation cannot become proof", async t => {
  if (!await hasBrowser(t)) return
  const { deps, submissions } = fixture(t, "<p>Application received!</p>")
  assert.equal((await apply(request, deps)).state, "failed")
  assert.deepEqual(submissions, [])
})

test("a new question between fields stops filling before the next control", async t => {
  if (!await hasBrowser(t)) return
  const { deps, submissions } = fixture(t, `<script>
    document.querySelector("#name").oninput = () => {
      const label = document.createElement("label")
      label.textContent = "Notice period?"
      const input = document.createElement("input")
      input.oninput = () => console.log("unexpected fill")
      label.append(input)
      document.querySelector("#name").after(label)
    }
  </script>`)
  const proof = await apply(request, deps)
  assert.equal(proof.state, "paused")
  assert.deepEqual(proof.pending, { kind: "question", text: "Notice period?" })
  assert.deepEqual(submissions, [])
})

test("controlled local multipart form pauses, resumes and records the confirmation page", async t => {
  if (!await hasBrowser(t)) return
  const { deps, tracker } = setup(t)
  deps.getBrowser = async () => browser
  const posts: string[] = []
  deps.serveOffline = async route => {
    const req = route.request()
    if (req.url() === request.job.applyUrl && req.method() === "GET") {
      return route.fulfill({ contentType: "text/html", body: `
        <form action="/confirmation" method="post" enctype="multipart/form-data">
          <label>Full name<input name="name" required></label>
          <label>Email<input name="email" type="email" required></label>
          <label>Phone<input name="phone" type="tel" required></label>
          <label>Resume<input name="resume" type="file" required></label>
          <label>Preferred shift?<input name="shift" required></label>
          <button type="submit">Submit application</button>
        </form>` })
    }
    if (req.method() !== "POST" || new URL(req.url()).pathname !== "/confirmation") return route.abort()
    posts.push(req.postDataBuffer()!.toString())
    await route.fulfill({ contentType: "text/html", body: "<main>Application received!</main>" })
  }
  const form = { ...request, profile: { ...request.profile, phone: "5550100" }, saved: [] }
  const paused = await apply(form, deps)
  assert.equal(paused.state, "paused")
  assert.deepEqual(paused.pending, { kind: "question", text: "Preferred shift?" })
  assert.equal(posts.length, 0)
  const proof = await apply({ ...form, saved: [{ userId: key.userId, question: paused.pending.text, value: "Day" }] }, deps)
  assert.equal(proof.state, "submitted")
  assert.equal(proof.confirmation, "Application received!")
  assert.deepEqual(tracker.history(key), [paused, proof])
  assert.equal(posts.length, 1)
  for (const value of ["Sam Example", "sam@example.test", "5550100", "resume.pdf", "fixture", "Day"])
    assert.ok(posts[0]!.includes(value))
})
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
import NextAuth from "next-auth"
import Google from "next-auth/providers/google"
import GitHub from "next-auth/providers/github"
import Credentials from "next-auth/providers/credentials"
import { DrizzleAdapter } from "@auth/drizzle-adapter"
import { eq } from "drizzle-orm"
import { getDb } from "./lib/db"
import { users } from "./lib/db/schema"
import { normalizeEmail, validateLogin } from "./lib/auth/validation"
import { verifyPassword } from "./lib/auth/password"

const db = getDb()

const providers = [
  ...(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET ? [Google] : []),
  ...(process.env.AUTH_GITHUB_ID && process.env.AUTH_GITHUB_SECRET ? [GitHub] : []),
  Credentials({
    name: "Email and password",
    credentials: {
      email: { label: "Email", type: "email" },
      password: { label: "Password", type: "password" },
    },
    async authorize(credentials) {
      const email = typeof credentials?.email === "string" ? credentials.email : ""
      const password = typeof credentials?.password === "string" ? credentials.password : ""
      if (validateLogin({ email, password })) return null
      const database = getDb()
      if (!database) return null
      const [user] = await database
        .select()
        .from(users)
        .where(eq(users.email, normalizeEmail(email)))
        .limit(1)
      if (!user?.passwordHash) return null
      if (!(await verifyPassword(password, user.passwordHash))) return null
      return { id: user.id, name: user.name, email: user.email, image: user.image }
    },
  }),
]

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...(db ? { adapter: DrizzleAdapter(db) } : {}),
  providers,
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  callbacks: {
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
total 16
drwxr-xr-x  7 mj  staff   224 Dec 28 16:11 .
drwxr-xr-x  5 mj  staff   160 Dec 20 16:07 ..
-rw-r--r--  1 mj  staff  1279 Dec 21 11:18 README.md
drwxr-xr-x  5 mj  staff   160 Dec 28 16:11 deploy
-rw-r--r--  1 mj  staff   240 Dec 21 11:09 package.json
drwxr-xr-x  6 mj  staff   192 Dec 28 16:11 src
drwxr-xr-x  4 mj  staff   128 Dec 28 16:13 test
/private/tmp/jobsmith-check.p76f7axM/node_modules/drizzle-orm
/private/tmp/jobsmith-verify-1228/node_modules/drizzle-orm
/private/tmp/jobsmith13.7wf1uY/node_modules/drizzle-orm
/Users/mj/Desktop/Virtual-Meet-Ai/node_modules/@better-auth/cli/node_modules/drizzle-orm
/Users/mj/Desktop/jobsmith/node_modules/drizzle-orm
/Users/mj/Desktop/Backend-code-main/Virtual-Meet-Ai-Advance/node_modules/@better-auth/cli/node_modules/drizzle-orm
/Users/mj/Desktop/Backend-code-main/Virtual-Meet-Ai-Advance-Testing/node_modules/@better-auth/cli/node_modules/drizzle-orm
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

exec
/bin/bash -lc 'node node_modules/playwright/cli.js install chromium --only-shell' in /Users/mj/Desktop/jobsmith
2026-12-29T08:13:29.927442Z ERROR codex_app_server::bespoke_event_handling: client approval request failed
 exited 1:
2026-12-29T08:13:29.945610Z ERROR codex_core::tools::router: error=exec_command failed: CreateProcess { message: "Rejected(\"approval request failed\")" }
exec
/bin/bash -lc 'ls -lad node_modules/.*-*/ | head -60; ls -la apps/web/node_modules | head; ls -lad /private/tmp/jobsmith*/node_modules/drizzle-orm; cat apps/web/lib/db/schema.ts; cat apps/web/app/profile/profile-flow.tsx | head -132; cat apps/web/lib/profile/profile.ts | grep -n -i resume; cat packages/{resume,answers}/src/index.ts; cat apps/web/next.config.ts; cat apps/web/app/terms/page.tsx; cat apps/web/app/privacy/page.tsx; git status --short; npm pack drizzle-orm@0.45.4 --pack-destination /private/tmp --fetch-retries=0 --cache /private/tmp/jobsmith14-npm' in /Users/mj/Desktop/jobsmith
 exited 1 in 3493ms:
drwxr-xr-x  10 mj  staff  320 Dec 28 14:34 node_modules/.bcryptjs-vdUWNz8r/
drwxr-xr-x  17 mj  staff  544 May 22  2026 node_modules/.playwright-M1ceNnmJ/
ls: apps/web/node_modules: No such file or directory
drwxr-xr-x  2 mj  staff  64 Dec 28 16:12 /private/tmp/jobsmith-agent.RlsgikjN/node_modules/drizzle-orm
drwxr-xr-x  2 mj  wheel  64 Dec 28 14:33 /private/tmp/jobsmith-check.p76f7axM/node_modules/drizzle-orm
drwxr-xr-x  2 mj  staff  64 Dec 28 16:12 /private/tmp/jobsmith-task10.zQ6dAqB5/node_modules/drizzle-orm
drwxr-xr-x  2 mj  wheel  64 Dec 28 17:38 /private/tmp/jobsmith-verify-1228/node_modules/drizzle-orm
drwxr-xr-x  2 mj  wheel  64 Dec 28 18:54 /private/tmp/jobsmith13.7wf1uY/node_modules/drizzle-orm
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
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  providerOrderId: text("providerOrderId").notNull().unique(),
  providerPaymentId: text("providerPaymentId"),
  amountPaise: integer("amountPaise").notNull(),
  currency: text("currency").notNull().default("INR"),
  status: text("status").notNull().default("created"),
  createdAt: timestamp("createdAt", { mode: "date" }).defaultNow(),
  updatedAt: timestamp("updatedAt", { mode: "date" }).defaultNow(),
})

export const jobs = pgTable("job", {
  id: text("id").primaryKey(),
  source: text("source").notNull(), externalId: text("externalId").notNull(), slug: text("slug").notNull(),
  company: text("company").notNull(), title: text("title").notNull(), location: text("location").notNull(),
  remote: boolean("remote").notNull().default(false), postedAt: text("postedAt"),
  applyUrl: text("applyUrl").notNull(), linkType: text("linkType"),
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
  updatedAt: timestamp("updatedAt", { mode: "date" }).defaultNow(),
})

export const digestLogs = pgTable("digest_log", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  status: text("status").notNull(), jobCount: integer("jobCount").notNull().default(0), detail: text("detail"),
  createdAt: timestamp("createdAt", { mode: "date" }).defaultNow(),
})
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
      setStatus("Saved in this browser. Sign in to save it to your account.")
      setBusy(false); return
    }
    try {
      const response = await fetch("/api/profile", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(profile),
      })
      const data = await response.json()
      setStatus(response.ok ? "Profile saved to your account. Matched jobs are re-scored — open See matched jobs and review jobs for the Paid agent. Queueing awaits the Oracle host."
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

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="grid gap-6">
        <section className="panel p-6">
          <p className="label">Step 1 · Resume</p>
          <h2 className="mt-3 text-2xl font-semibold">Upload once, correct what we read</h2>
          <p className="mt-2 leading-6 text-neutral-400">PDF, DOCX or TXT up to 5 MB. Parsing happens on the server. Saving to your account stores the file privately so Paid can upload it to forms you approve.</p>
          <label className="mt-5 flex cursor-pointer flex-col items-center rounded-xl border border-dashed border-neutral-700 px-5 py-8 text-center hover:border-neutral-400">
            <span className="font-medium">{busy ? "Reading…" : "Choose resume"}</span>
            <span className="mt-1 text-sm text-neutral-500">{profile.resumeFileName || "No file selected"}</span>
            <input className="sr-only" type="file" accept=".pdf,.docx,.txt,.md" disabled={busy}
              onChange={event => upload(event.target.files?.[0])} />
          </label>
          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <input className="field mt-0 flex-1" value={manualSkills} placeholder="Or type skills: React, Node.js, PostgreSQL"
              onChange={event => setManualSkills(event.target.value)} />
            <button className="secondary" type="button" onClick={() => {
              update({ skills: splitList(manualSkills) }); setStatus("Skills added. Matches below are re-scored.")
            }}>Use these skills</button>
          </div>
          {status && <p className="mt-4 text-sm leading-6 text-emerald-300" role="status">{status}</p>}
        </section>

        <section className="panel p-6">
          <p className="label">Step 2 · Check parsed details</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {field("Name", "name")}{field("Headline", "headline", "Frontend Developer")}
            {field("Email", "email")}{field("Phone", "phone")}
            {field("Current location", "location", "Gurugram, India")}
            <label className="text-sm text-neutral-300">Years of experience
              <input className="field" type="number" min="0" max="50" step="0.5"
                value={profile.yearsExperience ?? ""}
                onChange={event => update({ yearsExperience: event.target.value === "" ? null : Number(event.target.value) })} />
            </label>
          </div>
          <div className="mt-4 grid gap-4">
            {listField("Skills", "skills", "React, TypeScript, Node.js")}
            {listField("Links", "links", "github.com/you, linkedin.com/in/you")}
            {field("Education", "education")}
            <label className="text-sm text-neutral-300">Summary
              <textarea className="field h-28 py-3" value={profile.summary}
                onChange={event => update({ summary: event.target.value })} />
18:  resumeFileName: string
19:  resumeText: string
20:  resumeData?: string
21:  resumeMediaType?: string
28:  availability: "Immediate", workAuthorization: "India", resumeFileName: "", resumeText: "",
102:export function parseResumeText(text: string, fileName = ""): CandidateProfile {
115:    !/(resume|curriculum|developer|engineer|skills|experience|education|profile|summary)/i.test(line),
134:    resumeFileName: fileName,
135:    resumeText: clean.slice(0, 60000),
155:    resumeFileName: text("resumeFileName", 240), resumeText: text("resumeText", 60000),
156:    resumeData: typeof value.resumeData === "string" && value.resumeData.length <= 7000000 ? value.resumeData : undefined,
157:    resumeMediaType: text("resumeMediaType", 120) || undefined,
import type { Job } from "@jobsmith/core"

export type ResumeFile = { name: string; mediaType: string } & (
  | { path: string }
  | { bytes: Uint8Array }
)

export type ResumeProvider = (userId: string, job: Job) => Promise<
  | { ok: true; file: ResumeFile }
  | { ok: false; reason: string }
>

// The composition layer supplies the authorized upload from private storage.
export function paidResumeProvider(upload: { userId: string; file: ResumeFile } | null): ResumeProvider {
  return async userId => {
    if (!upload || !userId || upload.userId !== userId) {
      return { ok: false, reason: "Upload your resume before applying." }
    }
    const { file } = upload
    if (!file.name.trim() || /[/\\]/.test(file.name) || !file.mediaType.trim() ||
        !("path" in file ? file.path.trim() : file.bytes.length)) {
      return { ok: false, reason: "Replace the invalid resume upload." }
    }
    return { ok: true, file }
  }
}
import type { Job, Profile } from "@jobsmith/core"

export interface ApplicationProfile extends Profile {
  fullName?: string
  firstName?: string
  lastName?: string
  email?: string
  phone?: string
}

export interface SavedAnswer {
  userId: string
  question: string
  value: string
}

export interface FormQuestion {
  text: string
  options?: readonly string[]
}

export type AnswerProvider = (
  profile: ApplicationProfile, saved: readonly SavedAnswer[], job: Job, question: FormQuestion,
) => Promise<
  | { kind: "answer"; value: string; source: "profile" | "saved" }
  | { kind: "input"; question: FormQuestion }
>

function key(text: string) {
  return text.trim().replace(/\s+/g, " ").replace(/\s*\*$/, "").toLowerCase()
}

function fromProfile(profile: ApplicationProfile, label: string) {
  switch (label) {
    case "full name": return profile.fullName
    case "first name": return profile.firstName
    case "last name": return profile.lastName
    case "email":
    case "email address": return profile.email
    case "phone":
    case "phone number": return profile.phone
    case "years of experience":
      if (profile.yearsExperience !== undefined && Number.isFinite(profile.yearsExperience) &&
          profile.yearsExperience >= 0) return String(profile.yearsExperience)
  }
}

export const paidAnswerProvider: AnswerProvider = async (profile, saved, _job, question) => {
  const input = { kind: "input", question } as const
  const label = key(question.text)
  if (!label || /password|passcode|\botp\b|one[- ]time|verification code|captcha/.test(label)) return input
  const known = fromProfile(profile, label)?.trim()
  const values = new Set(saved
    .filter(item => item.userId === profile.userId && key(item.question) === label)
    .map(item => item.value.trim()))
  if (known) values.add(known)
  const [value] = values
  if (values.size !== 1 || !value) return input
  if (question.options && question.options.filter(option => option === value).length !== 1) return input
  return { kind: "answer", value, source: known ? "profile" : "saved" }
}
import type { NextConfig } from "next"

export default {
  transpilePackages: ["@jobsmith/core"],
  devIndicators: false,
} satisfies NextConfig
export const metadata = { title: "Terms · Jobsmith" }
export default function Terms() {
  return <main className="wrap max-w-3xl py-16">
    <p className="label">Terms</p>
    <h1 className="mt-3 text-4xl font-semibold tracking-tight">Terms of Use</h1>
    <p className="mt-3 text-sm text-neutral-500">Last updated 28 December 2026</p>
    <div className="mt-10 grid gap-8 leading-7 text-neutral-300">
      <section><h2 className="text-xl font-semibold text-white">The service</h2><p className="mt-2">Jobsmith helps fresher and junior developers discover and track jobs from official company boards and approved sources. Job details belong to employers and may change or close without notice; always check the official posting.</p></section>
      <section><h2 className="text-xl font-semibold text-white">Your information</h2><p className="mt-2">You are responsible for reviewing parsed resume fields and application answers for accuracy. Do not submit information you do not have the right to use.</p></section>
      <section><h2 className="text-xl font-semibold text-white">Applications</h2><p className="mt-2">The Paid agent uses your uploaded resume only on official company forms you approve and records proof in your tracker. The agent pauses and asks you for help with unknown questions, CAPTCHA, OTP or login. Jobsmith cannot guarantee interviews or employment.</p></section>
      <section><h2 className="text-xl font-semibold text-white">Plans</h2><p className="mt-2">Free includes matches, a tracker and a daily digest for ₹0. Paid costs ₹299/month for 30 days of access, allows up to 10 user-approved applications per day, and does not renew automatically. Payment activation is pending Razorpay KYC. Agent queueing awaits the Oracle host.</p></section>
      <section><h2 className="text-xl font-semibold text-white">Contact</h2><p className="mt-2">Questions: <a className="underline" href="mailto:mayankjangid0007@gmail.com">mayankjangid0007@gmail.com</a>.</p></section>
    </div>
  </main>
}
export const metadata = { title: "Privacy Policy · Jobsmith" }
export default function Privacy() {
  return <main className="wrap max-w-3xl py-16">
    <p className="label">Privacy</p>
    <h1 className="mt-3 text-4xl font-semibold tracking-tight">Privacy Policy</h1>
    <p className="mt-3 text-sm text-neutral-500">Last updated 28 December 2026</p>
    <div className="mt-10 grid gap-8 leading-7 text-neutral-300">
      <section><h2 className="text-xl font-semibold text-white">What we collect</h2><p className="mt-2">Account details from email, Google or GitHub sign-in; profile details you review and save, such as skills, links, location, preferences and extracted resume text; and application tracker states you create. When you save your profile to an account, your resume file is stored privately in the database so Paid can upload it to forms you approve.</p></section>
      <section><h2 className="text-xl font-semibold text-white">Why we use it</h2><p className="mt-2">Both Free and Paid use your profile to match jobs, maintain your tracker and prepare your daily digest. With your approval, the Paid agent will also send your uploaded resume to official company forms and save proof in your tracker. Payment activation is pending Razorpay KYC. Agent queueing awaits the Oracle host. Jobsmith never asks for or stores Naukri, LinkedIn, Internshala or other portal passwords.</p></section>
      <section><h2 className="text-xl font-semibold text-white">Service providers</h2><p className="mt-2">Jobsmith uses Vercel for hosting, Neon for the database, Razorpay for payments, Google and GitHub for optional sign-in, official ATS boards and Headcount Labs for job listings. If Gemini resume parsing is enabled, extracted resume text may be sent to Google Gemini to identify profile fields; otherwise parsing runs with the built-in parser.</p></section>
      <section><h2 className="text-xl font-semibold text-white">Sharing and sale</h2><p className="mt-2">We do not sell personal data. Profile information is sent to an employer only when you apply or approve an application that contains it.</p></section>
      <section><h2 className="text-xl font-semibold text-white">Your choices</h2><p className="mt-2">You can correct profile fields before saving, browse jobs without an account, and request access or deletion of your account data by emailing <a className="underline" href="mailto:mayankjangid0007@gmail.com">mayankjangid0007@gmail.com</a>.</p></section>
      <section><h2 className="text-xl font-semibold text-white">Security and retention</h2><p className="mt-2">Passwords for email accounts are stored only as bcrypt hashes. Data is kept while your account is active or as needed to provide the service and meet legal obligations.</p></section>
    </div>
  </main>
}
 M bridge/RESULT.md
npm error code ENOTFOUND
npm error syscall getaddrinfo
npm error errno ENOTFOUND
npm error network request to https://registry.npmjs.org/drizzle-orm failed, reason: getaddrinfo ENOTFOUND registry.npmjs.org
npm error network This is a problem related to network connectivity.
npm error network In most cases you are behind a proxy or have bad network settings.
npm error network
npm error network If you are behind a proxy, please make sure that the
npm error network 'proxy' config is set properly.  See: 'npm help config'
npm error A complete log of this run can be found in: /private/tmp/jobsmith14-npm/_logs/2026-12-29T08_13_37_170Z-debug-0.log

exec
/bin/bash -lc "ls -la node_modules | head -100; cat apps/web/app/profile/page.tsx apps/web/app/api/profile/parse/route.ts apps/web/app/api/tracker/route.ts; cat apps/web/app/jobs/board.tsx | sed -n '1,103p;233,302p'; cat apps/web/app/jobs/data.ts | sed -n '120,168p'; cat apps/web/app/page.tsx | head -44; cat README.md; cat packages/core/src/index.ts | head -120; cat .github/workflows/*" in /Users/mj/Desktop/jobsmith
 succeeded in 243ms:
total 232
drwxr-xr-x  78 mj  staff    2496 Dec 29 13:43 .
drwxr-xr-x  20 mj  staff     640 Dec 29 13:33 ..
drwxr-xr-x  10 mj  staff     320 Dec 28 14:34 .bcryptjs-vdUWNz8r
drwxr-xr-x   9 mj  staff     288 Dec 20 16:57 .bin
-rw-r--r--   1 mj  staff  115778 Dec 28 18:54 .package-lock.json
lrwxr-xr-x   1 mj  staff      56 Dec 21 11:09 .playwright-M1ceNnmJ -> /Users/mj/Library/Caches/ms-playwright-go/1.57.0/package
drwxr-xr-x   3 mj  staff      96 Dec 20 16:57 @alloc
drwxr-xr-x   4 mj  staff     128 Dec 29 13:43 @auth
drwxr-xr-x   3 mj  staff      96 Dec 29 13:43 @drizzle-team
drwxr-xr-x   3 mj  staff      96 Dec 20 16:57 @emnapi
drwxr-xr-x  28 mj  staff     896 Dec 29 13:43 @esbuild
drwxr-xr-x   4 mj  staff     128 Dec 29 13:43 @esbuild-kit
drwxr-xr-x  29 mj  staff     928 Dec 29 13:43 @img
drwxr-xr-x   9 mj  staff     288 Dec 21 11:09 @jobsmith
drwxr-xr-x   7 mj  staff     224 Dec 20 16:57 @jridgewell
drwxr-xr-x   3 mj  staff      96 Dec 29 13:43 @neondatabase
drwxr-xr-x  11 mj  staff     352 Dec 29 13:43 @next
drwxr-xr-x   3 mj  staff      96 Dec 28 16:12 @panva
drwxr-xr-x   3 mj  staff      96 Dec 20 16:57 @swc
drwxr-xr-x  17 mj  staff     544 Dec 29 13:43 @tailwindcss
drwxr-xr-x   6 mj  staff     192 Dec 28 14:34 @types
drwxr-xr-x   6 mj  staff     192 Dec 20 16:57 baseline-browser-mapping
drwxr-xr-x  10 mj  staff     320 Dec 28 16:12 bcryptjs
drwxr-xr-x   6 mj  staff     192 Dec 28 16:12 buffer-from
drwxr-xr-x   7 mj  staff     224 Dec 20 16:57 caniuse-lite
drwxr-xr-x   5 mj  staff     160 Dec 20 16:57 client-only
drwxr-xr-x   7 mj  staff     224 Dec 20 16:57 csstype
drwxr-xr-x   7 mj  staff     224 Dec 20 16:57 detect-libc
drwxr-xr-x   2 mj  staff      64 Dec 28 16:12 drizzle-kit
drwxr-xr-x   2 mj  staff      64 Dec 28 16:12 drizzle-orm
drwxr-xr-x   7 mj  staff     224 Dec 20 16:57 enhanced-resolve
drwxr-xr-x  11 mj  staff     352 Dec 20 16:21 entities
drwxr-xr-x   2 mj  staff      64 Dec 28 16:12 esbuild
drwxr-xr-x   2 mj  staff      64 Dec 28 16:12 fsevents
drwxr-xr-x   2 mj  staff      64 Dec 28 16:12 get-tsconfig
drwxr-xr-x   9 mj  staff     288 Dec 20 16:57 graceful-fs
drwxr-xr-x   7 mj  staff     224 Dec 20 16:57 jiti
drwxr-xr-x   2 mj  staff      64 Dec 28 16:12 jose
drwxr-xr-x   6 mj  staff     192 Dec 20 16:57 lightningcss
drwxr-xr-x   2 mj  staff      64 Dec 28 16:12 lightningcss-android-arm64
drwxr-xr-x   2 mj  staff      64 Dec 28 16:12 lightningcss-darwin-arm64
drwxr-xr-x   6 mj  staff     192 Dec 20 16:57 lightningcss-darwin-x64
drwxr-xr-x   2 mj  staff      64 Dec 28 16:12 lightningcss-freebsd-x64
drwxr-xr-x   2 mj  staff      64 Dec 28 16:12 lightningcss-linux-arm-gnueabihf
drwxr-xr-x   2 mj  staff      64 Dec 28 16:12 lightningcss-linux-arm64-gnu
drwxr-xr-x   2 mj  staff      64 Dec 28 16:12 lightningcss-linux-arm64-musl
drwxr-xr-x   2 mj  staff      64 Dec 28 16:12 lightningcss-linux-x64-gnu
drwxr-xr-x   2 mj  staff      64 Dec 28 16:12 lightningcss-linux-x64-musl
drwxr-xr-x   2 mj  staff      64 Dec 28 16:12 lightningcss-win32-arm64-msvc
drwxr-xr-x   2 mj  staff      64 Dec 28 16:12 lightningcss-win32-x64-msvc
drwxr-xr-x   6 mj  staff     192 Dec 20 16:57 magic-string
drwxr-xr-x  16 mj  staff     512 Dec 20 16:57 nanoid
drwxr-xr-x  62 mj  staff    1984 Dec 20 16:57 next
drwxr-xr-x   2 mj  staff      64 Dec 28 16:12 next-auth
drwxr-xr-x   2 mj  staff      64 Dec 28 16:12 oauth4webapi
drwxr-xr-x   9 mj  staff     288 Dec 20 16:57 picocolors
drwxr-xr-x  17 mj  staff     544 Dec 28 16:12 playwright
drwxr-xr-x   2 mj  staff      64 Dec 28 16:12 playwright-core
drwxr-xr-x   6 mj  staff     192 Dec 20 16:57 postcss
drwxr-xr-x   8 mj  staff     256 Dec 22 19:33 postgres
drwxr-xr-x   2 mj  staff      64 Dec 28 16:12 preact
drwxr-xr-x   2 mj  staff      64 Dec 28 16:12 preact-render-to-string
drwxr-xr-x  13 mj  staff     416 Dec 20 16:57 react
drwxr-xr-x  24 mj  staff     768 Dec 20 16:57 react-dom
drwxr-xr-x   6 mj  staff     192 Dec 28 16:12 resolve-pkg-maps
drwxr-xr-x  10 mj  staff     320 Dec 20 16:57 scheduler
drwxr-xr-x  13 mj  staff     416 Dec 20 16:57 semver
drwxr-xr-x   9 mj  staff     288 Dec 20 16:57 sharp
drwxr-xr-x  10 mj  staff     320 Dec 28 16:12 source-map
drwxr-xr-x   8 mj  staff     256 Dec 20 16:57 source-map-js
drwxr-xr-x   9 mj  staff     288 Dec 28 16:12 source-map-support
drwxr-xr-x  19 mj  staff     608 Dec 20 16:57 styled-jsx
drwxr-xr-x  10 mj  staff     320 Dec 20 16:57 tailwindcss
drwxr-xr-x   7 mj  staff     224 Dec 20 16:57 tapable
drwxr-xr-x  14 mj  staff     448 Dec 20 16:57 tslib
drwxr-xr-x   3 mj  staff      96 Dec 28 16:12 tsx
drwxr-xr-x   9 mj  staff     288 Dec 20 16:21 typescript
drwxr-xr-x  48 mj  staff    1536 Dec 20 16:21 undici-types
import { eq } from "drizzle-orm"
import { getSessionSafe } from "../../auth"
import { getDb } from "../../lib/db"
import { profiles, users } from "../../lib/db/schema"
import { sanitizeProfile, type CandidateProfile } from "../../lib/profile/profile"
import { currentJobs } from "../../lib/paid/server"
import { ProfileFlow } from "./profile-flow"

export const metadata = { title: "Your profile · Jobsmith" }
export const dynamic = "force-dynamic"

async function savedProfile(): Promise<{ signedIn: boolean; profile: CandidateProfile | null }> {
  const session = await getSessionSafe()
  if (!session?.user) return { signedIn: false, profile: null }
  const db = getDb()
  if (!db) return { signedIn: true, profile: null }
  try {
    let userId = session.user.id
    if (!userId && session.user.email) {
      const [user] = await db.select({ id: users.id }).from(users).where(eq(users.email, session.user.email)).limit(1)
      userId = user?.id
    }
    if (!userId) return { signedIn: true, profile: null }
    const [profile] = await db.select().from(profiles).where(eq(profiles.userId, userId)).limit(1)
    return { signedIn: true, profile: profile ? sanitizeProfile(profile) : null }
  } catch { return { signedIn: true, profile: null } }
}

export default async function ProfilePage() {
  const [{ signedIn, profile }, { jobs }] = await Promise.all([savedProfile(), currentJobs()])
  return (
    <main className="wrap py-12">
      <p className="label">Resume profile</p>
      <h1 className="mt-3 max-w-3xl text-4xl font-semibold tracking-tight sm:text-5xl">Resume ek baar, jobs roz apne aap.</h1>
      <p className="mt-4 max-w-2xl leading-7 text-neutral-400">
        Browse without login. Upload a resume or enter skills, correct the details, then see every current job re-scored with matched and missing skills.
      </p>
      <div className="mt-9"><ProfileFlow jobs={jobs} initialNow={Date.now()} signedIn={signedIn} initialProfile={profile} /></div>
    </main>
  )
}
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
import { NextResponse } from "next/server"
import { and, eq } from "drizzle-orm"
import { currentUser } from "../../../lib/paid/server"
import { getDb } from "../../../lib/db"
import { trackerEntries } from "../../../lib/db/schema"
export const runtime = "nodejs"
const statuses = ["Saved", "Skipped", "Applied"]
export async function GET() {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  try {
    const rows = await db.select().from(trackerEntries).where(eq(trackerEntries.userId, user.id))
    return NextResponse.json({ tracker: Object.fromEntries(rows.map(row => [row.jobId, row.status])) })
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
  const [paid, setPaid] = useState<{ signedIn: boolean; active: boolean; queueReady: boolean; checkoutConfigured: boolean } | null>(null)
  const [queueMessage, setQueueMessage] = useState("")
  const [queueBusy, setQueueBusy] = useState(false)

  useEffect(() => {
    fetch("/api/profile").then(async response => {
      if (!response.ok) return
      const data = await response.json()
      if (Array.isArray(data.profile?.skills) && data.profile.skills.length)
        setInput(current => current || data.profile.skills.join(", "))
    }).catch(() => {})
    fetch("/api/paid/queue").then(async response => {
      if (!response.ok) { setPaid({ signedIn: false, active: false, queueReady: false, checkoutConfigured: false }); return }
      const data = await response.json()
      setPaid({ signedIn: true, active: Boolean(data.entitlement?.active), queueReady: Boolean(data.queueReady), checkoutConfigured: Boolean(data.checkoutConfigured) })
    }).catch(() => setPaid({ signedIn: false, active: false, queueReady: false, checkoutConfigured: false }))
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
    } catch { setQueueMessage("Could not reach the queue. Nothing was submitted.") }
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
                      <input type="checkbox" className="size-4 accent-emerald-400" checked={selected.includes(job.id)}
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
              : !paid.queueReady ? "Paid · ₹299/month · Up to 10 approved applications a day. Queueing awaits the Oracle host. Payment activation is pending Razorpay KYC."
              : !paid.signedIn ? "Sign in, save your profile, then queue agent applications."
              : paid.active ? "The agent fills approved official forms with your uploaded resume and pauses for unknown questions, CAPTCHA, OTP or login."
              : paid.checkoutConfigured ? "Paid is ₹299/month. Activate it in your dashboard to queue agent applications."
              : "Payment activation is pending Razorpay KYC."}
          </span>
        </p>
        {queueMessage && <p className="w-full text-sm text-emerald-300" role="status">{queueMessage}</p>}
        <div className="ml-auto flex flex-wrap gap-2">
          {selected.length > 0 && (
            <button className="secondary px-4 py-2" onClick={() => setSelected([])}>Clear</button>
          )}
          {!paid?.signedIn && paid !== null
            ? <a className="primary px-5 py-3" href="/login">Sign in for Paid agent</a>
            : paid && !paid.active
              ? <a className="primary px-5 py-3" href="/dashboard">{paid.checkoutConfigured ? "Activate Paid" : "Paid · payment pending KYC"}</a>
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
}

// Mirror of the server rule: the Paid agent only fills official ATS
// forms, never company-site or login-wall links.
export function agentEligible(job: Pick<Listing, "source" | "slug" | "applyUrl" | "linkType">) {
  if (job.linkType === "login-wall" || job.linkType === "company-site") return false
  const url = URL.parse(job.applyUrl)
  if (!url || url.protocol !== "https:" || url.username || url.password || url.port) return false
  // Headcount rows carry the aggregator as source; a direct-ats link is
  // eligible when its host is a known official board. The slug check is
  // skipped there because the stored slug is Headcount's, not the board's.
  if (job.source === "headcount") {
    if (job.linkType !== "direct-ats") return false
    return Object.values(officialHosts).some(hosts => hosts(job.slug).includes(url.hostname))
      || url.hostname.endsWith(".recruitee.com")
  }
  const hosts = officialHosts[job.source]?.(job.slug)
  if (!hosts || !hosts.includes(url.hostname)) return false
  return job.source === "recruitee" || url.pathname.toLowerCase().includes(`/${job.slug.toLowerCase()}/`)
    || url.searchParams.get("for")?.toLowerCase() === job.slug.toLowerCase()
}

const indiaDay = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
})

// Asia/Kolkata midnight occurs at 18:30 UTC, independent of the browser zone.
export function nextIndiaMidnight(now: number) {
  const midnight = new Date(now)
  midnight.setUTCHours(18, 30, 0, 0)
  if (midnight.getTime() <= now) midnight.setUTCDate(midnight.getUTCDate() + 1)
  return midnight.getTime()
}

export function isNewToday(job: Pick<Listing, "firstSeenAt">, now: number) {
  if (!job.firstSeenAt) return false
  const seen = Date.parse(job.firstSeenAt)
  return seen <= now && indiaDay.format(seen) === indiaDay.format(now)
}

export function newJobIds(visible: readonly Listing[], now: number) {
  return new Set(visible.filter(job => isNewToday(job, now)).map(job => job.id))
}
import Link from "next/link"
import { JobCredits } from "./credits"
import { currentJobs } from "../lib/paid/server"
import { dateLabel, sourceNames } from "./jobs/data"

const plans = [
  { name: "Free", price: "₹0", note: "forever", cta: "Browse jobs", href: "/jobs",
    features: ["Matched fresher & junior jobs", "Matched and missing skills", "Official apply links", "Save, skip and applied tracker", "Daily email digest"] },
  { name: "Paid", price: "₹299", note: "/month · payment pending Razorpay KYC", cta: "View Paid in dashboard", href: "/dashboard",
    features: ["Everything in Free", "Queueing awaits the Oracle host", "Up to 10 approved applications a day", "Auto-apply with your uploaded resume", "Official company forms only", "Pauses for unknown questions, CAPTCHA, OTP or login", "Proof in your tracker"] },
]

const faqs = [
  ["Do I need to log in to browse jobs?", "No. Search, filters, job details and official apply links are open. Login is needed only to save your profile to an account or use the Paid agent."],
  ["Where do the jobs come from?", "Official company boards on Greenhouse, Lever, Ashby, Workable, SmartRecruiters and Recruitee, with Headcount Labs as an additional approved source through the daily refresh."],
  ["Will Jobsmith ask for my Naukri or LinkedIn password?", "Never. Paid applies only on official company forms. If a form needs login, OTP, CAPTCHA or an answer we do not have, the agent pauses and asks you."],
  ["How is my match score calculated?", "It is the share of skills detected in the job posting that also appear in your corrected profile. Every score shows matched and missing skills; it is not a hiring probability."],
  ["What happens to my resume?", "The uploaded file is read to extract text. When you save your profile to an account, the file is stored privately so Paid can upload it to approved forms. See the privacy policy for details."],
  ["What comes with Free?", "For ₹0 you get resume-matched jobs, an application tracker and a daily email digest."],
  ["How does Paid work?", "Paid costs ₹299/month. Payment activation awaits Razorpay KYC and queueing awaits the Oracle host. Once live, approve up to 10 applications per day. The agent uses your uploaded resume on official company forms, pauses for missing answers, CAPTCHA, OTP or login, and records proof in your tracker."],
]

export default async function Home() {
  const current = await currentJobs()
  const jobs = current.jobs
  const { summary } = current
  const sources = [...new Set(jobs.map(job => sourceNames[job.source]))]
  const featured = jobs[0]
  return (
    <main>
      <section className="hero-glow">
        <div className="wrap grid items-center gap-12 py-16 sm:py-24 lg:grid-cols-[1.05fr_.95fr]">
          <div className="reveal">
            <p className="label mb-6 flex items-center gap-3"><span className="h-px w-8 bg-emerald-400" />For fresher &amp; junior developers — India, remote &amp; foreign</p>
            <h1 className="text-[clamp(3rem,7vw,5.8rem)] leading-[.98] font-semibold tracking-[-0.07em]">
              Resume ek baar.<br /><span className="text-neutral-500">Jobs roz apne aap.</span>
            </h1>
            <p className="mt-7 max-w-xl text-lg leading-8 text-neutral-400">
              Upload your resume, correct what Jobsmith reads, and see real openings from official company boards scored against your skills — with the reason for every match.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="/profile" className="primary px-6 py-3.5 text-base">Upload resume →</Link>
              <Link href="/jobs" className="secondary px-6 py-3.5 text-base">Browse jobs, no login</Link>
            </div>
# Jobsmith

[Jobsmith](https://jobsmith-roan.vercel.app) · [Browse developer jobs](https://jobsmith-roan.vercel.app/jobs)

Jobsmith helps freshers and junior developers find India, remote and foreign jobs that match
their resume. Each match shows which skills overlap and which are missing.

Search by company, title or skill and filter by role, region (India, remote,
foreign), city and remote work. Browsing needs no login. Upload a resume at
`/profile` (PDF, DOCX or TXT), correct the parsed fields, and every listing
is re-scored with matched and missing skills. Save, Skip and Applied are
stored on your account when signed in, otherwise in this browser. Only the
official posting link takes you to an application.

## Current live status (23 December 2026)

- **429 real listings** in the production database after the 23 December
  refresh: **40 India, 56 remote, 333 foreign**. Counts on the site are
  computed from the listings actually served.
- Sources: official company boards on Greenhouse, Lever, Ashby, Workable,
  SmartRecruiters and Recruitee, plus Headcount Labs and the Himalayas,
  Arbeitnow and Remotive remote feeds. A daily Vercel Cron refresh merges,
  dedupes and stores jobs in Neon; the bundled snapshot is only a fallback
  if the database is unreachable.
- Sign-in works with Google, GitHub and email/password. Profiles, tracker
  entries and digest preferences are stored in Neon.
- Daily digest: opt-in toggle, Brevo sending code and cron route are
  configured. No digest email is claimed as sent until a real run is
  verified in the digest log.
- Tests: 83 total, 72 passed, 0 failed, 11 skipped locally because
  Chromium is unavailable; CI installs Chromium and runs them.

## Plans

| Plan | How it works |
| --- | --- |
| Free | ₹0 with explained matches, tracker, daily digest and manual applications. |
| Paid (₹299/month, payment pending Razorpay KYC) | Includes everything in Free. Once queueing is live, the agent will use your uploaded resume and saved answers to apply on official forms. It records the confirmation state and a tracker entry for each attempt. |

Paid costs ₹299/month for 30 days of access. Queueing awaits the Oracle host. Razorpay checkout code and signature tests are ready; payment activation is pending KYC and keys, so no live checkout or paid entitlement is offered yet. Signed-in Paid users approve up to 10 official ATS applications per day in the dashboard; the queue worker claims them, pauses for an unknown question, CAPTCHA, OTP or login wall, and records proof or the stop reason. It never guesses or asks for portal passwords. Run the worker with `JOBSMITH_URL` and `AGENT_WORKER_SECRET`: `node apps/agent/src/queue-worker.ts --loop`.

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
from [the curated boards](apps/worker/src/boards.ts) and optionally Headcount
Labs. The worker needs network access. It prints filter counts and exits 1
if any board fails. A partial run can still publish listings. See
[refresh behavior](apps/worker/README.md).

The website reads refreshed jobs from Neon and falls back to the last verified bundled snapshot. Vercel Cron calls `/api/cron/refresh-jobs` daily; it uses Headcount Labs, merges and dedupes listings, and stores refresh counts.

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
| `packages/sources` | Six public ATS connectors and optional Headcount Labs |
| `packages/resume` | ResumeProvider supplies the uploaded resume for Paid |
| `packages/answers` | AnswerProvider resolves profile fields and saved answers |

The providers keep file selection and answers outside the apply engine. The `bridge/` scripts run development tasks on the laptop.

## Job-source research

On 19 December 2026, the developer tested 6,198 company board identifiers.
Of 5,455 live boards, **646 had jobs in India**. The cleaned boards yielded
11,980 India jobs, including **437 non-senior developer roles**. Only 21
had junior or intern in the title, so a title-only search for those words
would miss many potential matches.

A separate Headcount Labs sample contained **55 clean India junior developer
jobs** with direct company or ATS links and **0 login walls**. To enable
this source, provide `HEADCOUNT_API_KEY` in the worker environment.
See [quota and storage settings](apps/worker/README.md#headcount-labs).

See the [eight-stage evidence pack](EVIDENCE.md), [project plan](docs/PLAN.md)
and [coding rules](AGENTS.md) for the GeeksforGeeks x OpenAI Build with Codex challenge.

The profile flow at `/profile` parses PDF, DOCX and TXT resumes with a built-in parser and re-scores current jobs. Gemini enrichment is optional through `GEMINI_API_KEY` and is not required.

## Known limitations

- **Payment is not live.** Razorpay checkout, signature verification and
  webhook entitlement code are built and tested, but activation waits on
  Razorpay KYC and production keys. The site labels this everywhere and
  grants no paid entitlement without a verified payment.
- **The apply agent needs a host.** The queue, claim/complete APIs and
  Playwright worker are built; the worker must run on a machine with
  Chromium (`JOBSMITH_URL` + `AGENT_WORKER_SECRET`). There is no
  always-on hosted worker yet, and no real application has been submitted
  through Paid so far.
- Per-job resume tailoring, a LinkedIn browser extension and priority apply are coming later inside the same Paid plan.
- Foreign listings carry a work-authorization/sponsorship warning; remote
  listings say to check country eligibility. Jobsmith does not verify
  sponsorship for you.


## Oracle Ubuntu 24.04 ARM64 agent

Use one dedicated unprivileged SSH login with sudo, cgroup v2 and at least
8 GiB RAM. Run a single supervisor. Deploy the matching web routes and
database migrations first. The installer enables lingering for boot,
installs Node 24 and Playwright Chromium, and preserves existing settings.

```sh
sudo apt-get update && sudo apt-get install -y git
git clone https://github.com/Mayank-jangid007/jobsmith.git ~/jobsmith
bash ~/jobsmith/apps/agent/deploy/install.sh
nano ~/.config/jobsmith.env
# JOBSMITH_URL is the HTTPS web origin. Set AGENT_WORKER_SECRET to match Vercel.
systemctl --user enable --now jobsmith.service
systemctl --user status jobsmith.service
journalctl --user -u jobsmith.service -n 30 -f
systemctl --user stop jobsmith.service
# Update from main, reinstall locked dependencies, then start
bash ~/jobsmith/apps/agent/deploy/install.sh
systemctl --user start jobsmith.service
```

Check that lastPoll advances on empty or claimed events. Heartbeats every
15 seconds include lastClaim, lastOutcome and active count since startup.
Repeated poll-error or completion-error events require investigation.
Six transient user services can each use 1 GiB for 120 seconds, one
user and one tab each. Stop drains claims. Interrupted runs and claims
lost for five minutes require manual review before retrying. Verify on
the host with an empty queue before enabling paid traffic.

### Paid rollout

Apply the web migrations through `0004_paid_entitlements.sql` before
deploying the renamed routes. The migration keeps subscription expiry and
activation unchanged. For the separate core Postgres adapter apply
`packages/core/migrations/002_paid.sql` after its initial schema. Local SQLite
upgrades on open. After verifying Oracle polling, set `AGENT_QUEUE_ENABLED`
to `true` on the web host. Only after KYC and all Razorpay keys are ready
set `RAZORPAY_KYC_APPROVED` to `true`. Both switches default to off.
export type BoardSource = "greenhouse" | "lever" | "ashby" | "workable" | "smartrecruiters" | "recruitee"

export type Source = BoardSource | "headcount" | "remote"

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
  firstSeenAt?: string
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
    headcount?: {
      status: "complete" | "capped" | "failed"
      returned: number; invalid: number; loginWalls: number; directAts: number; companySites: number
      eligible: number; cached: number; expired: number; addedBoards: number; merged: number
    }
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
type Entitlement = { plan: "free" | "paid"; active: boolean }

// Supply only entitlements resolved by the server for the authenticated user.
export type PlanGate = (entitlement: Entitlement | null, action: Action) => {
  allowed: boolean
  reason: string
  capabilities: readonly Action[]
}

const capabilitiesByPlan: Record<Entitlement["plan"], readonly Action[]> = {
  free: ["match"],
  paid: ["match", "autoApply"],
}

export const planGate: PlanGate = (entitlement, action) => {
  if (entitlement?.active !== true || !Object.hasOwn(capabilitiesByPlan, entitlement.plan)) {
    return { allowed: false, reason: "Unknown or inactive entitlement", capabilities: [] }
  }
  const capabilities = [...capabilitiesByPlan[entitlement.plan]]
  const allowed = capabilities.includes(action)
  const reason = allowed ? "Included in plan" : "Unavailable on this plan"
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

exec
/bin/bash -lc 'mkdir -p .jobsmith/task14; cp package*.json .jobsmith/task14/; for dir in apps/* packages/*; do mkdir -p ".jobsmith/task14/$dir"; cp "$dir/package.json" ".jobsmith/task14/$dir/"; done; cat apps/web/tsconfig.json tsconfig.json; cat apps/agent/deploy/jobsmith.service; ls ~/Library/Caches | grep -Ei '"'playwright|chrome|chromium|puppeteer'; ls -la ~/.cache/puppeteer/*/* 2>/dev/null | head; ls -la node_modules/@auth/*" in /Users/mj/Desktop/jobsmith
 succeeded in 172ms:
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
[Unit]
Description=Jobsmith application queue supervisor

[Service]
WorkingDirectory=%h/jobsmith
EnvironmentFile=%h/.config/jobsmith.env
ExecStart=%h/.local/node/bin/node apps/agent/src/queue-worker.ts --loop
Restart=on-failure
RestartSec=10
MemoryMax=512M
TasksMax=64
KillMode=mixed
TimeoutStopSec=210
UMask=0077

[Install]
WantedBy=default.target
chrome_crashpad_handler
ms-playwright-go
/Users/mj/.cache/puppeteer/chrome-headless-shell/mac-148.0.7778.97:
total 0
drwxr-xr-x   3 mj  staff   96 Aug 14 08:53 .
drwxr-xr-x   3 mj  staff   96 Aug 14 08:53 ..
drwxr-xr-x  16 mj  staff  512 Aug 14 08:53 chrome-headless-shell-mac-x64

/Users/mj/.cache/puppeteer/chrome/mac-148.0.7778.97:
total 0
drwxr-xr-x  3 mj  staff   96 Aug 14 08:53 .
drwxr-xr-x  3 mj  staff   96 Aug 14 08:53 ..
node_modules/@auth/core:
total 0
drwxr-xr-x  2 mj  staff   64 Dec 28 16:12 .
drwxr-xr-x  4 mj  staff  128 Dec 29 13:43 ..

node_modules/@auth/drizzle-adapter:
total 0
drwxr-xr-x  2 mj  staff   64 Dec 28 16:12 .
drwxr-xr-x  4 mj  staff  128 Dec 29 13:43 ..

exec
/bin/bash -lc 'npm ci --ignore-scripts --no-fund --no-audit --fetch-retries=1' in /Users/mj/Desktop/jobsmith/.jobsmith/task14
2026-12-29T08:13:53.792731Z ERROR codex_app_server::bespoke_event_handling: client approval request failed
 exited 1:
2026-12-29T08:13:53.798112Z ERROR codex_core::tools::router: error=exec_command failed: CreateProcess { message: "Rejected(\"approval request failed\")" }
exec
/bin/bash -lc "node --input-type=module -e 'import {chromium} from \"playwright\"; const b=await chromium.launch({executablePath:process.env.HOME+\"/.cache/puppeteer/chrome-headless-shell/mac-148.0.7778.97/chrome-headless-shell-mac-x64/chrome-headless-shell\"}); console.log(b.version());await b.close()'" in /Users/mj/Desktop/jobsmith
 exited 1 in 3447ms:
node:internal/modules/run_main:107
    triggerUncaughtException(
    ^

browserType.launch: Target page, context or browser has been closed
Browser logs:

<launching> /Users/mj/.cache/puppeteer/chrome-headless-shell/mac-148.0.7778.97/chrome-headless-shell-mac-x64/chrome-headless-shell --disable-field-trial-config --disable-background-networking --disable-background-timer-throttling --disable-backgrounding-occluded-windows --disable-back-forward-cache --disable-breakpad --disable-client-side-phishing-detection --disable-component-extensions-with-background-pages --disable-component-update --no-default-browser-check --disable-default-apps --disable-dev-shm-usage --disable-extensions --disable-features=AcceptCHFrame,AvoidUnnecessaryBeforeUnloadCheckSync,DestroyProfileOnBrowserClose,DialMediaRouteProvider,GlobalMediaControls,HttpsUpgrades,LensOverlay,MediaRouter,PaintHolding,ThirdPartyStoragePartitioning,Translate,AutoDeElevate,RenderDocument,OptimizationHints --enable-features=CDPScreenshotNewSurface --allow-pre-commit-input --disable-hang-monitor --disable-ipc-flooding-protection --disable-popup-blocking --disable-prompt-on-repost --disable-renderer-backgrounding --force-color-profile=srgb --metrics-recording-only --no-first-run --password-store=basic --use-mock-keychain --no-service-autorun --export-tagged-pdf --disable-search-engine-choice-screen --unsafely-disable-devtools-self-xss-warnings --edge-skip-compat-layer-relaunch --enable-automation --disable-infobars --disable-search-engine-choice-screen --disable-sync --enable-unsafe-swiftshader --headless --hide-scrollbars --mute-audio --blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4 --no-sandbox --user-data-dir=/var/folders/pr/r9jpzx6d6y953w05ljpzmd9m0000gn/T/playwright_chromiumdev_profile-LJhXEy --remote-debugging-pipe --no-startup-window
<launched> pid=94131
[pid=94131][err] [1229/134401.725138:ERROR:base/power_monitor/thermal_state_observer_mac.mm:140] ThermalStateObserverMac unable to register to power notifications. Result: 9
Call log:
[2m  - <launching> /Users/mj/.cache/puppeteer/chrome-headless-shell/mac-148.0.7778.97/chrome-headless-shell-mac-x64/chrome-headless-shell --disable-field-trial-config --disable-background-networking --disable-background-timer-throttling --disable-backgrounding-occluded-windows --disable-back-forward-cache --disable-breakpad --disable-client-side-phishing-detection --disable-component-extensions-with-background-pages --disable-component-update --no-default-browser-check --disable-default-apps --disable-dev-shm-usage --disable-extensions --disable-features=AcceptCHFrame,AvoidUnnecessaryBeforeUnloadCheckSync,DestroyProfileOnBrowserClose,DialMediaRouteProvider,GlobalMediaControls,HttpsUpgrades,LensOverlay,MediaRouter,PaintHolding,ThirdPartyStoragePartitioning,Translate,AutoDeElevate,RenderDocument,OptimizationHints --enable-features=CDPScreenshotNewSurface --allow-pre-commit-input --disable-hang-monitor --disable-ipc-flooding-protection --disable-popup-blocking --disable-prompt-on-repost --disable-renderer-backgrounding --force-color-profile=srgb --metrics-recording-only --no-first-run --password-store=basic --use-mock-keychain --no-service-autorun --export-tagged-pdf --disable-search-engine-choice-screen --unsafely-disable-devtools-self-xss-warnings --edge-skip-compat-layer-relaunch --enable-automation --disable-infobars --disable-search-engine-choice-screen --disable-sync --enable-unsafe-swiftshader --headless --hide-scrollbars --mute-audio --blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4 --no-sandbox --user-data-dir=/var/folders/pr/r9jpzx6d6y953w05ljpzmd9m0000gn/T/playwright_chromiumdev_profile-LJhXEy --remote-debugging-pipe --no-startup-window[22m
[2m  - <launched> pid=94131[22m
[2m  - [pid=94131][err] [1229/134401.725138:ERROR:base/power_monitor/thermal_state_observer_mac.mm:140] ThermalStateObserverMac unable to register to power notifications. Result: 9[22m
[2m  - [pid=94131] <gracefully close start>[22m
[2m  - [pid=94131] <kill>[22m
[2m  - [pid=94131] <will force kill>[22m
[2m  - [pid=94131] exception while trying to kill process: Error: kill ESRCH[22m
[2m  - [pid=94131] <process did exit: exitCode=null, signal=SIGTRAP>[22m
[2m  - [pid=94131] starting temporary directories cleanup[22m
[2m  - [pid=94131] finished temporary directories cleanup[22m
[2m  - [pid=94131] <gracefully close end>[22m

    at /Users/mj/Desktop/jobsmith/[eval1]:1:61

Node.js v24.11.0

codex
I found two issues a healthy heartbeat wouldn’t reveal. Railway starts a worker that calls `systemd-run` for each claim, and the browser engine rejects direct ATS links from Headcount that the web queue accepts. I’ll fix both. The local checkout also has empty dependency folders, and automatic approval rejected npm and Chromium downloads. I’ll check what I can run from the local caches.
exec
/bin/bash -lc "find /Users/mj/Desktop /Users/mj/.npm /Users/mj/Library/Caches /private/tmp \\( -path '*/next-auth/package.json' -o -path '*/@neondatabase/serverless/package.json' -o -path '*/@auth/drizzle-adapter/package.json' -o -name 'drizzle-orm*.tgz' \\) -print 2>/dev/null" in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc "cat apps/web/drizzle/0002_paid_plan.sql; cat apps/web/app/jobs/data.ts | sed -n '95,125p'; cat packages/core/package.json; cat apps/web/test/jobs.test.ts | grep -A38 'agentEligible'; cat packages/core/src/tracker.ts; cat apps/web/drizzle/0004_paid_entitlements.sql; cat apps/web/app/layout.tsx; cat apps/web/lib/auth/actions.ts; cat apps/web/app/profile/profile-flow.tsx | tail -58; cat apps/web/lib/profile/profile.ts | tail -34; cat apps/web/README.md; cat apps/agent/README.md; cat apps/web/data/jobs.json | head -c 1300; cat apps/agent/deploy/install.sh" in /Users/mj/Desktop/jobsmith
 succeeded in 926ms:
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
  if (!skills.length) return []
  return jobs.flatMap(job => {
    const result = explain(job, skills)
    return result && result.score > 0 ? [{ job, ...result }] : []
  }).sort((a, b) => b.score - a.score || (b.job.postedAt ?? "").localeCompare(a.job.postedAt ?? ""))
}

const officialHosts: Record<string, (slug: string) => string[]> = {
  greenhouse: () => ["boards.greenhouse.io", "job-boards.greenhouse.io", "boards.eu.greenhouse.io", "job-boards.eu.greenhouse.io"],
  lever: () => ["jobs.lever.co", "jobs.eu.lever.co"],
  ashby: () => ["jobs.ashbyhq.com"],
  workable: () => ["apply.workable.com"],
  smartrecruiters: () => ["jobs.smartrecruiters.com"],
  recruitee: slug => [`${slug.toLowerCase()}.recruitee.com`],
}

// Mirror of the server rule: the Paid agent only fills official ATS
// forms, never company-site or login-wall links.
export function agentEligible(job: Pick<Listing, "source" | "slug" | "applyUrl" | "linkType">) {
  if (job.linkType === "login-wall" || job.linkType === "company-site") return false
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
import { agentEligible, matchedJobs } from "../app/jobs/data.ts"

test("matched-for-you keeps only overlapping jobs, best score first", () => {
  const skills = parseSkills("React, SQL, Java")
  const matched = matchedJobs(jobs, skills)
  assert.deepEqual(matched.map(item => [item.job.id, item.score]), [[first.id, 67], [second.id, 50]])
  assert.deepEqual(matched[0]?.matchedSkills, ["React", "SQL"])
  assert.deepEqual(matched[0]?.missingSkills, ["C++"])
  assert.deepEqual(matchedJobs(jobs, []), [])
  assert.deepEqual(matchedJobs(jobs, ["rust"]), [])
})

test("Paid agent selection is limited to official ATS forms", () => {
  assert.equal(agentEligible({ ...first, applyUrl: "https://boards.greenhouse.io/example/jobs/1" }), true)
  assert.equal(agentEligible({ ...first, applyUrl: "https://example.com/jobs/1" }), false)
  assert.equal(agentEligible({ ...first, source: "headcount", linkType: "login-wall", applyUrl: "https://boards.greenhouse.io/example/jobs/1" }), false)
  assert.equal(agentEligible({ ...first, source: "headcount", linkType: "direct-ats", applyUrl: "https://boards.greenhouse.io/example/jobs/1" }), true)
})

test("New starts at midnight in Kolkata and expires on the next local date", async () => {
  const { newJobIds } = await import("../app/jobs/data.ts")
  const before = { ...first, firstSeenAt: "2026-12-24T18:29:00.000Z" }
  const after = { ...second, firstSeenAt: "2026-12-24T18:31:00.000Z" }
  const now = Date.parse("2026-12-24T18:32:00.000Z")
  assert.deepEqual([...newJobIds([before, after], now)], [after.id])
  assert.equal(newJobIds([after], Date.parse("2026-12-25T18:30:00Z")).size, 0)
  assert.equal(newJobIds([after], now + 86_400_000).size, 0)
})

test("unknown, invalid, future and snapshot dates never invent arrivals", async () => {
  const { newJobIds } = await import("../app/jobs/data.ts")
  const now = Date.parse(first.postedAt!)
  assert.equal(newJobIds([first, { ...second, firstSeenAt: "invalid" },
    { ...third, firstSeenAt: new Date(now + 1).toISOString() }], now).size, 0)
  assert.equal(newJobIds((data as JobsSnapshot).jobs, Date.parse(data.generatedAt)).size, 0)
})

test("new counts follow visible region and skill matches", async () => {
  const { newJobIds, matchedJobs } = await import("../app/jobs/data.ts")
  const now = Date.parse(first.postedAt!)
  const rows = [first, { ...second, location: "Remote" }, { ...third, location: "London" }]
    .map(job => ({ ...job, firstSeenAt: first.postedAt }))
  for (const region of ["india", "remote", "foreign"] as const) {
    const visible = findJobs(rows, { ...defaults, region }, {})
    assert.equal(newJobIds(visible, now).size, 1)
    assert.equal(newJobIds(matchedJobs(visible, ["react"]).map(item => item.job), now).size, region === "india" ? 1 : 0)
  }
})

test("a direct source replacing a duplicate preserves the earliest first-seen date", async () => {
  const { mergeListings } = await import("../lib/paid/logic.ts")
  const previous = { ...first, source: "headcount", linkType: "company-site", firstSeenAt: first.postedAt } as const
  const [job] = mergeListings([previous], [{ ...first, firstSeenAt: second.postedAt }])
  assert.equal(job?.source, first.source)
  assert.equal(job?.firstSeenAt, first.postedAt)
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
-- Existing subscription keys are normalized together in migration 0005.
ALTER TABLE "subscription" ALTER COLUMN "plan" SET DEFAULT 'paid';
import Link from "next/link"
import { snapshot } from "./snapshot"
import { HeadcountCredit } from "./credits"
import { getSessionSafe, signOut } from "../auth"
import "./globals.css"

export const metadata = {
  title: "Jobsmith — Developer jobs in India",
  description: "Explore skill matches for fresher and junior developers on official company boards.",
}

export default async function Layout({ children }: { children: React.ReactNode }) {
  const session = await getSessionSafe()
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
            <Link href="/profile" className="hidden text-neutral-400 hover:text-white sm:block">Profile</Link>
            <Link href="/#how" className="hidden text-neutral-400 hover:text-white lg:block">How it works</Link>
            <Link href="/#plans" className="text-neutral-400 hover:text-white">Plans</Link>
            <Link href="/jobs" className="secondary px-3 py-2">Jobs <span aria-hidden="true">↗</span></Link>
            {session?.user ? (
              <>
                <Link href="/dashboard" className="flex items-center gap-2 text-neutral-300 hover:text-white">
                  {session.user.image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={session.user.image} alt="" width={24} height={24} className="rounded-full" />
                  )}
                  <span className="hidden max-w-32 truncate sm:block">{session.user.name ?? session.user.email}</span>
                </Link>
                <form action={async () => { "use server"; await signOut({ redirectTo: "/" }) }}>
                  <button className="text-neutral-400 hover:text-white" type="submit">Log out</button>
                </form>
              </>
            ) : (
              <>
                <Link href="/login" className="text-neutral-400 hover:text-white">Log in</Link>
                <Link href="/signup" className="primary px-3 py-2">Sign up</Link>
              </>
            )}
          </nav>
        </header>
        {children}
        <footer className="border-t border-neutral-800 py-10 text-sm text-neutral-500">
          <div className="wrap flex flex-wrap gap-x-6 gap-y-3">
            <span className="mr-auto text-neutral-300">Jobsmith — official-board jobs for India&apos;s junior developers.</span>
            <Link className="hover:text-white" href="/jobs">Jobs</Link>
            <Link className="hover:text-white" href="/profile">Profile</Link>
            <Link className="hover:text-white" href="/privacy">Privacy</Link>
            <Link className="hover:text-white" href="/terms">Terms</Link>
          </div>
        </footer>
        {snapshot?.counts.headcount && <HeadcountCredit />}
      </body>
    </html>
  )
}
"use server"

import { redirect } from "next/navigation"
import { eq } from "drizzle-orm"
import { signIn } from "../../auth"
import { getDb } from "../db"
import { users } from "../db/schema"
import { normalizeEmail, validateSignup } from "./validation"
import { hashPassword } from "./password"

export async function signUp(formData: FormData) {
  const name = String(formData.get("name") ?? "")
  const email = normalizeEmail(String(formData.get("email") ?? ""))
  const password = String(formData.get("password") ?? "")
  const error = validateSignup({ name, email, password })
  if (error) redirect(`/signup?error=${encodeURIComponent(error)}`)

  const db = getDb()
  if (!db) redirect(`/signup?error=${encodeURIComponent("Sign-up is not configured yet. Please try again later.")}`)

  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1)
  if (existing) redirect(`/signup?error=${encodeURIComponent("An account with this email already exists. Log in instead.")}`)

  await db.insert(users).values({ name: name.trim(), email, passwordHash: await hashPassword(password) })
  await signIn("credentials", { email, password, redirectTo: "/dashboard" })
}

export async function logIn(formData: FormData) {
  const email = normalizeEmail(String(formData.get("email") ?? ""))
  const password = String(formData.get("password") ?? "")
  try {
    await signIn("credentials", { email, password, redirectTo: "/dashboard" })
  } catch (error) {
    // signIn redirects on success; only credential failures land here.
    if (error instanceof Error && error.message.includes("NEXT_REDIRECT")) throw error
    redirect(`/login?error=${encodeURIComponent("Invalid email or password.")}`)
  }
}

export async function logInWith(provider: "google" | "github") {
  await signIn(provider, { redirectTo: "/dashboard" })
}
            {listField("Links", "links", "github.com/you, linkedin.com/in/you")}
            {field("Education", "education")}
            <label className="text-sm text-neutral-300">Summary
              <textarea className="field h-28 py-3" value={profile.summary}
                onChange={event => update({ summary: event.target.value })} />
            </label>
          </div>
        </section>

        <section className="panel p-6">
          <p className="label">Step 3 · Additional details</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {listField("Target roles", "targetRoles", "Frontend, Full stack")}
            {listField("Preferred cities", "preferredCities", "Bengaluru, Remote")}
            <label className="text-sm text-neutral-300">Work mode
              <select className="field" value={profile.workMode} onChange={event => update({ workMode: event.target.value })}>
                {["Any", "Remote", "Hybrid", "On-site"].map(mode => <option key={mode}>{mode}</option>)}
              </select>
            </label>
            {field("Expected CTC", "expectedCtc", "₹5 LPA")}
            {field("Availability", "availability", "Immediate")}
            {field("Work authorization", "workAuthorization", "India")}
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <button className="primary px-5 py-3" type="button" disabled={busy} onClick={save}>
              {signedIn ? "Save profile" : "Save in browser"}
            </button>
            {!signedIn && <Link className="secondary px-5 py-3" href="/login">Sign in to save to account</Link>}
            <Link className="primary px-5 py-3" href="/jobs">See matched jobs</Link>
          </div>
        </section>
      </div>

      <aside className="panel p-6 lg:sticky lg:top-6">
        <p className="label">Re-scored matches</p>
        <p className="mt-2 text-sm text-neutral-400">Free (₹0) includes matches, a tracker and a daily digest. With Paid (₹299/month), you can approve up to 10 applications a day using your uploaded resume. Payment awaits Razorpay KYC and queueing awaits the Oracle host.</p>
        <h2 className="mt-3 text-xl font-semibold">{profile.skills.length ? "Matched for you" : "Add skills to score jobs"}</h2>
        <div className="mt-5 grid gap-4">
          {matches.map(({ job, score, matchedSkills, missingSkills }) => (
            <article key={job.id} className="border-t border-neutral-800 pt-4">
              <div className="flex items-start justify-between gap-3">
                <div><p className="text-sm text-neutral-400">{job.company} · {job.location}</p>
                  <h3 className="mt-1 font-medium leading-6"><Link prefetch={false} className="hover:underline" href={{ pathname: "/jobs/detail", query: { id: job.id } }}>{job.title}</Link>
                    {fresh.has(job.id) && <NewBadge />}</h3></div>
                <strong className="text-emerald-300">{profile.skills.length ? `${score}%` : "—"}</strong>
              </div>
              {profile.skills.length > 0 && <p className="mt-2 text-sm leading-6 text-neutral-400">
                Matched: {matchedSkills.join(", ") || "None"}<br />Missing: {missingSkills.join(", ") || "None"}
              </p>}
              <a className="mt-2 inline-block text-sm underline" href={job.applyUrl} target="_blank" rel="noopener noreferrer">Official posting ↗</a>
            </article>
          ))}
          {!matches.length && <p className="text-neutral-400">No current listings with detected skills.</p>}
        </div>
      </aside>
    </div>
  )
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
# Jobsmith web

The Next.js, TypeScript and Tailwind website and dashboard belong here.
Show resume and profile review, match reasons, filter counts, manual apply
links, paid application controls, pending questions and tracker states.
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

This version supports a single native form on a recognized HTTPS ATS host,
with labeled text, select and resume controls and a clear submit button.
It restricts requests to the board origin and blocks redirects. Custom
domains, embedded forms and unsupported controls require manual review.
Each context closes after the run, so login sessions do not persist.
For the offline browser tests, install Chromium as described in
`docs/decisions.md`. The test transport serves local HTML and disables
network access in the browser context.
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
      "source": "greenhouse",
      "slug": "nice",
      "externalId": "5078898101",
      "applyUrl": "https://boards.eu.greenhouse.io/nice/jobs/5078898101?gh_jid=5078898101",
      "skills": [
        "Java",
        "Spring Boot",
        "AWS"
      ],
      "postedAt": "2026-12-16T08:37:08.000Z"
    },
    {
      "id": "lever/hevodata/4eccaf98-ba19-42ea-b040-e0976d4dadfe",
      "company": "Hevo Data",
      "title": "Associate SDE",
      "location": "Bangalore, India",
      "remote": false,
      "source": "lever",
      "slug": "hevodata",
      "externalId": "4eccaf98-ba19-42ea-b040-e0976d4dadfe",
      "applyUrl": "https://jobs.lever.co/hevodata/4eccaf98-ba19-42ea-b040-e0976d4dadfe/apply",
      "skills": [
        "Java",
        "TypeScript",
        "Python"
      ],
      "post#!/usr/bin/env bash
set -euo pipefail
[[ $(uname -m) == aarch64 && $EUID != 0 && -f /sys/fs/cgroup/cgroup.controllers ]] || { echo "Use an unprivileged Ubuntu ARM64 login with sudo and cgroup v2"; exit 1; }
sudo apt-get update
sudo apt-get install -y git curl ca-certificates xz-utils
sudo loginctl enable-linger "$USER"
repo=$HOME/jobsmith
if [[ ! -d $repo/.git ]]; then
  git clone https://github.com/Mayank-jangid007/jobsmith.git "$repo"
fi
cd "$repo"
systemctl --user stop jobsmith.service 2>/dev/null || true
git pull --ff-only
version=v24.11.0
archive=node-$version-linux-arm64.tar.xz
tmp=$(mktemp -d)
(
  cd "$tmp"
  for file in "$archive" SHASUMS256.txt; do
    curl -fsSLO "https://nodejs.org/dist/$version/$file"
  done
  grep "  $archive$" SHASUMS256.txt | sha256sum -c -
  mkdir -p "$HOME/.local/node"
  tar -xJf "$archive" --strip-components=1 -C "$HOME/.local/node"
  unlink "$archive"
  unlink SHASUMS256.txt
)
rmdir "$tmp"
export PATH="$HOME/.local/node/bin:$PATH"
npm ci
node node_modules/playwright/cli.js install --with-deps chromium
mkdir -p ~/.config/systemd/user
[[ -e ~/.config/jobsmith.env ]] || install -m 600 apps/agent/deploy/.env.example ~/.config/jobsmith.env
install -m 644 apps/agent/deploy/jobsmith.service ~/.config/systemd/user/
systemctl --user daemon-reload
echo "Set ~/.config/jobsmith.env before starting jobsmith.service"

exec
/bin/bash -lc 'npm run typecheck > .jobsmith/task14/baseline 2>&1; cat .jobsmith/task14/baseline' in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc "cat .jobsmith/task14/baseline; cat apps/web/app/jobs/data.ts | head -25; cat apps/web/drizzle/meta/_journal.json; cat apps/web/lib/paid/digest.ts | head -35; cat apps/web/app/page.tsx | sed -n '115,160p'; rg \"applyUrl\" packages/sources/src | head -35; ls -la node_modules/@jobsmith" in /Users/mj/Desktop/jobsmith
 succeeded in 142ms:

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web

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
{
  "version": "7",
  "dialect": "postgresql",
  "entries": [
    {
      "idx": 0,
      "version": "7",
      "when": 1797918969445,
      "tag": "0000_silly_nekra",
      "breakpoints": true
    },
    {
      "idx": 1,
      "version": "7",
      "when": 1798008663783,
      "tag": "0001_next_may_parker",
      "breakpoints": true
    },
    {
      "idx": 2,
      "version": "7",
      "when": 1798095063783,
      "tag": "0002_paid_plan",
      "breakpoints": true
    },
    {
      "idx": 3,
      "version": "7",
      "when": 1798181463783,
      "tag": "0003_free_plan",
      "breakpoints": true
    },
    {
      "idx": 4,
      "version": "7",
      "when": 1798454800000,
      "tag": "0004_paid_entitlements",
      "breakpoints": true
    },
    {
      "idx": 5,
      "version": "7",
      "when": 1798541200000,
      "tag": "0005_subscription_keys",
      "breakpoints": true
    }
  ]
}
import type { Listing } from "@jobsmith/core"
export function digestHtml(name: string, jobs: { job: Listing; score: number; matchedSkills: string[] }[]) {
  const rows = jobs.map(({ job, score, matchedSkills }) =>
    `<li><a href="${job.applyUrl}">${job.title}</a> — ${job.company}, ${job.location} · ${score}% match (${matchedSkills.join(", ") || "profile match"})</li>`).join("")
  return `<p>Hi ${name || "there"},</p><p>Your new Jobsmith matches:</p><ul>${rows}</ul><p><a href="https://jobsmith-roan.vercel.app/jobs">See all jobs</a></p>`
}
export async function sendBrevoDigest(input: { to: string; name: string; html: string }) {
  const key = process.env.BREVO_API_KEY, from = process.env.DIGEST_FROM_EMAIL
  if (!key || !from) throw new Error("Brevo digest provider is not configured")
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST", headers: { "content-type": "application/json", "api-key": key },
    body: JSON.stringify({ sender: { email: from, name: process.env.DIGEST_FROM_NAME || "Jobsmith" }, to: [{ email: input.to, name: input.name }], subject: "Your new Jobsmith job matches", htmlContent: input.html }),
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) throw new Error(`Brevo HTTP ${response.status}`)
  return response.json().catch(() => ({}))
}
          <article className="feature-card">
            <strong className="text-4xl">{summary.total.toLocaleString("en-IN")}</strong>
            <p className="mt-2 text-neutral-400">distinct junior listings currently stored from official boards and approved feeds — {summary.india} in India, {summary.remote} remote and {summary.foreign} foreign.</p>
          </article>
          <article className="feature-card"><h3 className="font-semibold">Stop-and-ask agent</h3><p className="mt-2 leading-6 text-neutral-400">Unknown question, CAPTCHA, OTP or login wall means pause — never guess.</p></article>
          <article className="feature-card"><h3 className="font-semibold">Proof, not promises</h3><p className="mt-2 leading-6 text-neutral-400">Tracker states and application outcomes stay visible instead of disappearing into a portal.</p></article>
          <article className="feature-card"><h3 className="font-semibold">Your data stays yours</h3><p className="mt-2 leading-6 text-neutral-400">No Naukri, LinkedIn or Internshala passwords. Account-saved resumes are stored privately for applications you approve.</p></article>
        </div>
      </section>

      <section id="plans" className="border-y border-neutral-800 py-20">
        <div className="wrap">
          <p className="label">Plans</p>
          <h2 className="mt-3 text-4xl font-semibold tracking-tight">Start free. Upgrade when applying becomes the bottleneck.</h2>
          <div className="mt-10 grid gap-4 lg:grid-cols-2">
            {plans.map(plan => (
              <article key={plan.name} className={`feature-card ${plan.name === "Paid" ? "border-emerald-400/60 bg-emerald-400/[0.04]" : ""}`}>
                <div className="flex items-center justify-between">
                  <h3 className="text-xl font-semibold">{plan.name}</h3>

                </div>
                <p className="mt-6"><strong className="text-4xl tracking-tight">{plan.price}</strong> <span className="text-sm text-neutral-500">{plan.note}</span></p>
                <ul className="mt-6 grid gap-3 text-sm leading-6 text-neutral-300">
                  {plan.features.map(feature => <li key={feature}>✓&nbsp; {feature}</li>)}
                </ul>
                <Link href={plan.href} className={`${plan.name === "Paid" ? "primary" : "secondary"} mt-8 w-full py-3`}>{plan.cta}</Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="wrap grid gap-10 py-20 lg:grid-cols-[.8fr_1.2fr]">
        <div><p className="label">FAQ</p><h2 className="mt-3 text-4xl font-semibold tracking-tight">Straight answers.</h2></div>
        <div className="divide-y divide-neutral-800 border-y border-neutral-800">
          {faqs.map(([question, answer]) => (
            <details key={question} className="group py-5">
              <summary className="cursor-pointer list-none font-medium marker:hidden">{question}<span className="float-right text-neutral-500 group-open:rotate-45">+</span></summary>
              <p className="mt-3 max-w-2xl leading-7 text-neutral-400">{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="wrap pb-24">
        <div className="rounded-3xl border border-neutral-800 bg-neutral-950 px-6 py-14 text-center sm:px-12">
packages/sources/src/headcount.ts:    const applyUrl = optionalText(value(post.application_url)) || optionalText(value(post.posting_url))
packages/sources/src/headcount.ts:    const link = classifyLink(applyUrl)
packages/sources/src/headcount.ts:      applyUrl, linkType: link.type, attribution,
packages/sources/src/recruitee.ts:        applyUrl: required(row.careers_apply_url ?? row.careers_url, "careers URL"),
packages/sources/src/greenhouse.ts:        applyUrl: required(row.absolute_url, "absolute_url"),
packages/sources/src/workable.ts:        applyUrl: required(row.application_url ?? row.url ?? row.shortlink, "application URL"),
packages/sources/src/lever.ts:        applyUrl: required(row.applyUrl, "applyUrl"),
packages/sources/src/remote.ts:      const url = required(text(row.applicationLink ?? row.url ?? row.applyUrl), "url")
packages/sources/src/remote.ts:        applyUrl: url,
packages/sources/src/ashby.ts:        applyUrl: required(row.applyUrl, "applyUrl"),
packages/sources/src/smartrecruiters.ts:        applyUrl: required(row.applyUrl ?? row.postingUrl ?? posting, "posting URL"),
packages/sources/src/connector.ts:  const url = new URL(posting.applyUrl)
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

 succeeded in 23732ms:

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web


> typecheck
> tsc --noEmit

app/api/agent/claim/route.ts(2,55): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/agent/complete/route.ts(2,25): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/billing/verify/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/billing/webhook/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/cron/daily-digest/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/cron/refresh-jobs/route.ts(1,22): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/digest/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/paid/queue/route.ts(2,31): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/profile/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/tracker/route.ts(2,25): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/tracker/route.ts(13,69): error TS7006: Parameter 'row' implicitly has an 'any' type.
app/profile/page.tsx(1,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
auth.ts(1,22): error TS2307: Cannot find module 'next-auth' or its corresponding type declarations.
auth.ts(2,20): error TS2307: Cannot find module 'next-auth/providers/google' or its corresponding type declarations.
auth.ts(3,20): error TS2307: Cannot find module 'next-auth/providers/github' or its corresponding type declarations.
auth.ts(4,25): error TS2307: Cannot find module 'next-auth/providers/credentials' or its corresponding type declarations.
auth.ts(5,32): error TS2307: Cannot find module '@auth/drizzle-adapter' or its corresponding type declarations.
auth.ts(6,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
auth.ts(23,21): error TS7006: Parameter 'credentials' implicitly has an 'any' type.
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
lib/paid/server.ts(1,50): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
lib/paid/server.ts(115,45): error TS7006: Parameter 'run' implicitly has an 'any' type.
npm error Lifecycle script `typecheck` failed with error:
npm error code 2
npm error path /Users/mj/Desktop/jobsmith/apps/web
npm error workspace @jobsmith/web
npm error location /Users/mj/Desktop/jobsmith/apps/web
npm error command failed
npm error command sh -c tsc --noEmit

exec
/bin/bash -lc "cat .jobsmith/task14/baseline | head -60; cat packages/sources/src/headcount.ts | grep -A32 'function classifyLink'; cat apps/web/test/jobs.test.ts | head -26; ls -lah ~/Library/Logs/DiagnosticReports | grep -i 'chrome' | tail -4" in /Users/mj/Desktop/jobsmith
 succeeded in 74ms:

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web


> typecheck
> tsc --noEmit

app/api/agent/claim/route.ts(2,55): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/agent/complete/route.ts(2,25): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/billing/verify/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/billing/webhook/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/cron/daily-digest/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/cron/refresh-jobs/route.ts(1,22): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/digest/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/paid/queue/route.ts(2,31): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/profile/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/tracker/route.ts(2,25): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
app/api/tracker/route.ts(13,69): error TS7006: Parameter 'row' implicitly has an 'any' type.
app/profile/page.tsx(1,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
auth.ts(1,22): error TS2307: Cannot find module 'next-auth' or its corresponding type declarations.
auth.ts(2,20): error TS2307: Cannot find module 'next-auth/providers/google' or its corresponding type declarations.
auth.ts(3,20): error TS2307: Cannot find module 'next-auth/providers/github' or its corresponding type declarations.
auth.ts(4,25): error TS2307: Cannot find module 'next-auth/providers/credentials' or its corresponding type declarations.
auth.ts(5,32): error TS2307: Cannot find module '@auth/drizzle-adapter' or its corresponding type declarations.
auth.ts(6,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
auth.ts(23,21): error TS7006: Parameter 'credentials' implicitly has an 'any' type.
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
lib/paid/server.ts(1,50): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
lib/paid/server.ts(115,45): error TS7006: Parameter 'run' implicitly has an 'any' type.
npm error Lifecycle script `typecheck` failed with error:
npm error code 2
npm error path /Users/mj/Desktop/jobsmith/apps/web
npm error workspace @jobsmith/web
npm error location /Users/mj/Desktop/jobsmith/apps/web
npm error command failed
npm error command sh -c tsc --noEmit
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
-rw-------@  1 mj    _analyticsusers    13K Dec 28 16:10 Google Chrome-2026-12-28-161013.ips
-rw-------@  1 mj    _analyticsusers    11K Dec 28 14:37 chrome-headless-shell-2026-12-28-143723.ips
-rw-------@  1 mj    _analyticsusers    11K Dec 29 13:44 chrome-headless-shell-2026-12-29-134426.ips

 exited 1 in 72678ms:
/Users/mj/Desktop/mstrymessage/node_modules/next-auth/package.json

exec
/bin/bash -lc "node --input-type=module <<'TASK14'
import {readFileSync,writeFileSync,mkdirSync} from \"node:fs\"
import {dirname} from \"node:path\"
const read=p=>readFileSync(p,\"utf8\")
const write=(p,s)=>{mkdirSync(dirname(p),{recursive:true});writeFileSync(p,s)}
const change=(p,...pairs)=>{let s=read(p); for(const [a,b] of pairs){let v=s.replace(a,b);if(v===s)throw Error(p+\" missing \"+a);s=v}write(p,s)}
const web=\"apps/web/\",agent=\"apps/agent/\",app=web+\"app/\",api=app+\"api/\",paid=web+\"lib/paid/\"
write(\"packages/core/src/official.ts\", "'`import type { BoardSource, Job } from "./index.ts"

const hosts: Record<Exclude<BoardSource, "recruitee">, string[]> = {
  greenhouse: ["boards.greenhouse.io", "job-boards.greenhouse.io", "boards.eu.greenhouse.io", "job-boards.eu.greenhouse.io"],
  lever: ["jobs.lever.co", "jobs.eu.lever.co"],
  ashby: ["jobs.ashbyhq.com"],
  workable: ["apply.workable.com"],
  smartrecruiters: ["jobs.smartrecruiters.com"],
}

type Destination = Pick<Job, "source" | "slug" | "applyUrl" | "linkType">

// Resolve an approved direct link before persisting the run. The aggregator'"'s
// slug describes the feed, while the agent needs the actual board and tenant.
export function officialBoard(job: Destination) {
  if (job.linkType === \"login-wall\" || job.linkType === \"company-site\") return null
  const url = URL.parse(job.applyUrl)
  if ("'!url || url.protocol !== "https:" || url.username || url.password || url.port) return null
  const tenant = /''^([a-z0-9-]+)'"\\\\.recruitee\\\\.com"'$/.exec(url.hostname)?.[1]
  const source: BoardSource | undefined = tenant ? "recruitee" :
    (Object.keys(hosts) as (keyof typeof hosts)[]).find(key => hosts[key].includes(url.hostname))
  if (!source) return null
  const slug = tenant ?? (source === "greenhouse" && url.pathname.startsWith("/embed/")
    ? url.searchParams.get("for") : /''^'"\\\\/(["'^/]+)'"\\\\/["'^/]/.exec(url.pathname)?.[1])
  if (!slug || !/''^['"\\\\w.-]+"'$/.test(slug) || url.pathname === "/") return null
  if (job.source === "headcount") {
    if (job.linkType !== "direct-ats") return null
  } else if (source !== job.source || slug.toLowerCase() !== job.slug.toLowerCase()) return null
  return { source, slug, url }
}

export function isOfficialBoardJob(job: Destination) {
  return officialBoard(job) !== null
}
`)
write("packages/core/src/index.ts",read("packages/core/src/index.ts")+'"'\\nexport { officialBoard, isOfficialBoardJob } from \"./official.ts\"\\n')
change(paid+\"logic.ts\",[/const officialHosts[\\s\\S]*?(?=export function jobKey)/, 'export { isOfficialBoardJob } from \"@jobsmith/core\"\\n\\n'])
change(app+\"jobs/data.ts\",[/const officialHosts[\\s\\S]*?(?=const indiaDay)/, 'export { isOfficialBoardJob as agentEligible } from \"@jobsmith/core\"\\n\\n'])
change(agent+\"src/index.ts\",['import { planGate,','import { officialBoard, planGate,'],[/function officialUrl[\\s\\S]*?(?=async function prepare)/,''],['officialUrl(request.job)','officialBoard(request.job)?.url'])
change(paid+\"server.ts\",['import type { Listing }','import { officialBoard, type Listing }'],['jobId: job.id, source: job.source, slug: job.slug,','jobId: job.id, source: officialBoard(job)"'!.source, slug: officialBoard(job)!.slug,'"'])
change(agent+\"src/queue-worker.ts\",['export function isolated(claim: Claim): Promise<Outcome> {',"'`export function isolated(claim: Claim): Promise<Outcome> {
  return runChild(claim, true)
}

// Railway has no systemd user bus. Run the same short-lived entry point
// directly, passing only browser runtime settings and the single claim.
export function containerRun(claim: Claim): Promise<Outcome> {
  return runChild(claim, false)
}

function runChild(claim: Claim, systemd: boolean): Promise<Outcome> {`],[/    const child = spawn'"\\(\"systemd-run\"[\\s\\S]*?\\{ stdio: \\[\"pipe\", \"pipe\", \"ignore\"\\] \\}\\)/,"'`    const script = import.meta.dirname + "/run.ts"
    const { HOME, PATH, TMPDIR, PLAYWRIGHT_BROWSERS_PATH, LD_LIBRARY_PATH } = process.env
    const child = systemd
      ? spawn("systemd-run", ["--user", "--pipe", "--quiet", "--wait", "--collect",
          ...limits.map(value => "--property=" + value), process.execPath, script],
          { stdio: ["pipe", "pipe", "ignore"] })
      : spawn(process.execPath, [script], {
          env: { HOME, PATH, TMPDIR, PLAYWRIGHT_BROWSERS_PATH, LD_LIBRARY_PATH },
          timeout: 120_000, killSignal: "SIGKILL", stdio: ["pipe", "pipe", "ignore"],
        })`],['"'stop.signal, isolated, fetch','stop.signal, process.argv.includes(\"--container\") ? containerRun : isolated, fetch'])
write(\"railway.json\",JSON.stringify({"'$schema:"https://railway.com/railway.schema.json",build:{builder:"DOCKERFILE",dockerfilePath:"apps/agent/Dockerfile"},deploy:{startCommand:"node apps/agent/src/queue-worker.ts --loop --container"}},null,2)+"'"\\n\")
write(agent+\"Dockerfile\","'`FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/agent/package.json apps/agent/
COPY packages/core/package.json packages/core/
COPY packages/answers/package.json packages/answers/
COPY packages/resume/package.json packages/resume/
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN npm ci --workspace @jobsmith/agent --omit=dev && '"\\\\
    node node_modules/playwright/cli.js install --with-deps --only-shell chromium
COPY apps/agent/src apps/agent/src
COPY packages/core/src packages/core/src
COPY packages/answers/src packages/answers/src
COPY packages/resume/src packages/resume/src
USER node
CMD [\"node\", \"apps/agent/src/queue-worker.ts\", \"--loop\", \"--container\"]
"'`)
write(agent+"test/queue.test.ts",read(agent+"test/queue.test.ts")+`
test("container runner executes the real child and preserves PlanGate without systemd", async () => {
  const { containerRun } = await import("../src/queue-worker.ts")
  const outcome = await containerRun({
    entitlement: { plan: "free", active: true },
    run: { id: "1", userId: "u", jobId: "j", source: "lever", slug: "fixture", externalId: "1",
      company: "Fixture", title: "Developer", location: "India", applyUrl: "https://example.invalid", skills: [] },
  })
  assert.deepEqual(outcome, { state: "failed", reason: "Unavailable on this plan" })
})
`)
write(web+"test/paid.test.ts",read(web+"test/paid.test.ts")+`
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
`)
TASK14
npm run typecheck > .jobsmith/task14/types 2>&1 & types=$!; npm test > .jobsmith/task14/tests 2>&1; echo tests=$?; tail -12 .jobsmith/task14/tests; wait $types; echo typecheck=$?; diff -u .jobsmith/task14/baseline .jobsmith/task14/types | head -60' in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc "tail -30 .jobsmith/task14/tests; cat packages/core/src/official.ts; cat .jobsmith/task14/types | head -12; ls -lah /private/tmp/jobsmith14*; command -v docker; cat apps/web/drizzle/0003_free_plan.sql | head -20; node -e 'const f=require(\"fs\");const p=f.readdirSync(process.env.HOME+\"/Library/Logs/DiagnosticReports\").filter(f=>f.startsWith(\"chrome-headless-shell-2026-12-29\")).at(-1); if(p){const log=JSON.parse(f.readFileSync(process.env.HOME+\"/Library/Logs/DiagnosticReports/\"+p,\"utf8\").split(\"\\n\").slice(1).join(\"\\n\")); console.log(log.threads.find(t=>t.triggered).frames.map(f=>f.symbol??f.imageOffset).slice(0,18))}'" in /Users/mj/Desktop/jobsmith
 succeeded in 48ms:
✔ Ashby counts unlisted exclusions and preserves India eligibility and official form (1.936336ms)
✔ Workable uses the shortcode, details and direct application URL (2.584235ms)
✔ Workable widget fields retain flat and secondary locations, publication and remote status (3.591838ms)
✔ Workable fetches Fioneer directly from the widget API with redirects blocked (1.261954ms)
✔ SmartRecruiters advances by returned rows and links to public postings (3.27429ms)
✔ an incomplete SmartRecruiters board fails instead of returning partial results (2.723656ms)
✔ Recruitee retains secondary locations, requirements and the form link (2.564232ms)
✔ a valid empty board is a successful fetch (4.024092ms)
✔ a nested transport error identifies the failed lookup (3.675001ms)
✔ all connectors surface HTTP errors and Retry-After (1.743189ms)
✔ invalid boards fail before fetching and malformed postings keep their row number (0.643299ms)
✔ network, JSON, shape and unsafe URL errors cannot look like empty boards (3.373332ms)
✔ wrapped fields, public posting selection, seniority, country and rejected records are counted (94.077175ms)
✔ only supported ATS hosts and posting paths yield board slugs (2.640853ms)
✔ absent key and invalid cap make no requests, absent usage fails closed (4.603351ms)
✔ usage at cap stops after a free count and a short budget bounds the very first page (4.752315ms)
✔ opaque cursors retain page size and account usage can halt a walk before its next page (6.731952ms)
✔ a per-run record budget stops after whole pages and returns a resume cursor (11.515138ms)
✔ HTTP errors expose retry guidance without echoing secrets or retrying (0.930078ms)
✔ a bad response after a charge counts the records and never follows another page (1.132305ms)
✔ remote feed rows normalize to India-eligible developer jobs (7.321983ms)
✔ foreign junior jobs are kept and counted, senior and core-Java removed transparently (4.561995ms)
ℹ tests 106
ℹ suites 0
ℹ pass 94
ℹ fail 0
ℹ cancelled 0
ℹ skipped 12
ℹ todo 0
ℹ duration_ms 5616.076085
import type { BoardSource, Job } from "./index.ts"

const hosts: Record<Exclude<BoardSource, "recruitee">, string[]> = {
  greenhouse: ["boards.greenhouse.io", "job-boards.greenhouse.io", "boards.eu.greenhouse.io", "job-boards.eu.greenhouse.io"],
  lever: ["jobs.lever.co", "jobs.eu.lever.co"],
  ashby: ["jobs.ashbyhq.com"],
  workable: ["apply.workable.com"],
  smartrecruiters: ["jobs.smartrecruiters.com"],
}

type Destination = Pick<Job, "source" | "slug" | "applyUrl" | "linkType">

// Resolve an approved direct link before persisting the run. The aggregator's
// slug describes the feed, while the agent needs the actual board and tenant.
export function officialBoard(job: Destination) {
  if (job.linkType === "login-wall" || job.linkType === "company-site") return null
  const url = URL.parse(job.applyUrl)
  if (!url || url.protocol !== "https:" || url.username || url.password || url.port) return null
  const tenant = /^([a-z0-9-]+)\.recruitee\.com$/.exec(url.hostname)?.[1]
  const source: BoardSource | undefined = tenant ? "recruitee" :
    (Object.keys(hosts) as (keyof typeof hosts)[]).find(key => hosts[key].includes(url.hostname))
  if (!source) return null
  const slug = tenant ?? (source === "greenhouse" && url.pathname.startsWith("/embed/")
    ? url.searchParams.get("for") : /^\/([^/]+)\/[^/]/.exec(url.pathname)?.[1])
  if (!slug || !/^[\w.-]+$/.test(slug) || url.pathname === "/") return null
  if (job.source === "headcount") {
    if (job.linkType !== "direct-ats") return null
  } else if (source !== job.source || slug.toLowerCase() !== job.slug.toLowerCase()) return null
  return { source, slug, url }
}

export function isOfficialBoardJob(job: Destination) {
  return officialBoard(job) !== null
}

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web

/private/tmp/jobsmith14-browser:
total 0
drwxr-xr-x    3 mj    wheel    96B Dec 29 13:43 .
drwxrwxrwt  110 root  wheel   3.4K Dec 29 13:45 ..
drwxr-xr-x    3 mj    wheel    96B Dec 29 13:43 .links

/private/tmp/jobsmith14-npm:
total 0
drwxr-xr-x    4 mj    wheel   128B Dec 29 13:43 .
drwxrwxrwt  110 root  wheel   3.4K Dec 29 13:45 ..
drwxr-xr-x    4 mj    wheel   128B Dec 29 13:43 _logs
-rw-r--r--    1 mj    wheel     0B Dec 29 13:43 _update-notifier-last-checked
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
[
  'rust_png$cxxbridge1$194$ResultOfWriter$unwrap',
  'rust_png$cxxbridge1$194$ResultOfWriter$unwrap',
  'rust_png$cxxbridge1$194$ResultOfWriter$unwrap',
  'media$cxxbridge1$194$init_symphonia_decoder',
  'cxxbridge1$box$xml_ffi$XmlReadState$drop',
  'media$cxxbridge1$194$init_symphonia_decoder',
  'media$cxxbridge1$194$init_symphonia_decoder',
  'start'
]

 succeeded in 14403ms:
tests=0
✔ HTTP errors expose retry guidance without echoing secrets or retrying (0.930078ms)
✔ a bad response after a charge counts the records and never follows another page (1.132305ms)
✔ remote feed rows normalize to India-eligible developer jobs (7.321983ms)
✔ foreign junior jobs are kept and counted, senior and core-Java removed transparently (4.561995ms)
ℹ tests 106
ℹ suites 0
ℹ pass 94
ℹ fail 0
ℹ cancelled 0
ℹ skipped 12
ℹ todo 0
ℹ duration_ms 5616.076085
typecheck=2

exec
/bin/bash -lc "node --input-type=module -e 'import {chromium} from \"playwright\"; const b=await chromium.launch({executablePath:process.env.HOME+\"/.cache/puppeteer/chrome-headless-shell/mac-148.0.7778.97/chrome-headless-shell-mac-x64/chrome-headless-shell\"}); console.log(b.version());await b.close()'" in /Users/mj/Desktop/jobsmith
2026-12-29T08:15:58.960956Z ERROR codex_app_server::bespoke_event_handling: client approval request failed
 exited 1:
2026-12-29T08:15:58.963805Z ERROR codex_core::tools::router: error=exec_command failed: CreateProcess { message: "Rejected(\"approval request failed\")" }
exec
/bin/bash -lc "npm cache ls | grep -E '(@neondatabase|next-auth|@auth/|drizzle-orm|drizzle-adapter|drizzle-kit|@auth%2[fF]|neondatabase%2[fF])' | head -50; cat packages/sources/src/links.ts; ls node_modules/playwright/; ls /private/tmp/jobsmith13-cache" in /Users/mj/Desktop/jobsmith
 succeeded in 3295ms:
make-fetch-happen:request-cache:https://registry.npmjs.org/@auth%2fcore
make-fetch-happen:request-cache:https://registry.npmjs.org/drizzle-orm
make-fetch-happen:request-cache:https://registry.npmjs.org/drizzle-orm/-/drizzle-orm-0.41.0.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/next-auth
make-fetch-happen:request-cache:https://registry.npmjs.org/next-auth/-/next-auth-4.24.14.tgz
security-advisory:drizzle-orm:/Nb+v90IduH9I/oY32TFP1Rek3Pyr4qeiqx1JjHll/Y7906EdpUtRqndFmPPzbkiX1H22IHNJjTCLn0V6+VqXA==
security-advisory:next-auth:jgNKbD1g2xtLR9EzCpVPstLkFagyH2KsT0W2IxZoNjkIjh50R+CAA8nmUADuJMfe795sB2kK2W+wyWE5IP/aMA==
security-advisory:next-auth:Zuil3OZRQMq4Jj+9Ah/FT6Sm8+teuVppw4j5Z60Ru+8v1ZlSYaI16ay+Z/x2Bybj/HbCzL1APHou/V0NcslSVA==
cat: packages/sources/src/links.ts: No such file or directory
LICENSE
NOTICE
README.md
ThirdPartyNotices.txt
api.json
bin
browsers.json
cli.js
index.d.ts
index.js
index.mjs
lib
package.json
protocol.yml
types
_logs
_update-notifier-last-checked

exec
/bin/bash -lc "rg -n 'classifyLink' packages/sources; cat apps/web/app/snapshot.ts; ls -la .jobsmith/task14/node_modules 2>/dev/null; ls -la node_modules/.bin; ls /Users/mj/Library/Caches | grep -Ei 'npm|yarn|bun|pnpm'; cat apps/web/test/auth.test.ts" in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
packages/sources/src/index.ts:8:export { classifyLink } from "./headcount-links.ts"
packages/sources/src/headcount-links.ts:9:export function classifyLink(href: string): Link | null {
packages/sources/src/headcount.ts:5:import { classifyLink } from "./headcount-links.ts"
packages/sources/src/headcount.ts:51:    const link = classifyLink(applyUrl)
packages/sources/test/headcount.test.ts:3:import { classifyLink, headcount } from "../src/index.ts"
packages/sources/test/headcount.test.ts:88:    assert.deepEqual(classifyLink("https://" + path), { type: "direct-ats", board: { source, slug: "acme" } })
packages/sources/test/headcount.test.ts:92:    assert.equal(classifyLink("https://" + path)?.type, "login-wall")
packages/sources/test/headcount.test.ts:94:  assert.deepEqual(classifyLink("https://boards.greenhouse.io/embed/job_app?for=example&token=123")?.board,
packages/sources/test/headcount.test.ts:96:  assert.equal(classifyLink("https://jobs.lever.co.evil.invalid/acme/1")?.board, undefined)
packages/sources/test/headcount.test.ts:97:  assert.equal(classifyLink("https://user@example.org"), null)
packages/sources/test/headcount.test.ts:98:  assert.equal(classifyLink("http://example.org"), null)
import type { JobsSnapshot } from "@jobsmith/core"
import data from "../data/jobs.json"
import { publicSnapshot } from "./jobs/data"

// Import on the server so fixtures never enter the browser's job list.
export const snapshot = publicSnapshot(data as JobsSnapshot)
total 0
drwxr-xr-x   9 mj  staff   288 Dec 20 16:57 .
drwxr-xr-x  78 mj  staff  2496 Dec 29 13:43 ..
lrwxr-xr-x   1 mj  staff    40 Dec 20 16:57 baseline-browser-mapping -> ../baseline-browser-mapping/dist/cli.cjs
lrwxr-xr-x   1 mj  staff    24 Dec 20 16:57 jiti -> ../jiti/lib/jiti-cli.mjs
lrwxr-xr-x   1 mj  staff    24 Dec 20 16:57 nanoid -> ../nanoid/bin/nanoid.cjs
lrwxr-xr-x   1 mj  staff    21 Dec 20 16:57 next -> ../next/dist/bin/next
lrwxr-xr-x   1 mj  staff    23 Dec 20 16:57 semver -> ../semver/bin/semver.js
lrwxr-xr-x   1 mj  staff    21 Dec 20 16:21 tsc -> ../typescript/bin/tsc
lrwxr-xr-x   1 mj  staff    26 Dec 20 16:21 tsserver -> ../typescript/bin/tsserver
$(CFBundleIdentifier)
com.apple.siri.bundleservicecache.plist
pnpm
import assert from "node:assert/strict"
import test from "node:test"
import { normalizeEmail, validateLogin, validateSignup } from "../lib/auth/validation.ts"
import { hashPassword, verifyPassword } from "../lib/auth/password.ts"

test("signup validation accepts a valid account and rejects bad input", () => {
  assert.equal(validateSignup({ name: "Mayank", email: " A@B.com ", password: "password123" }), null)
  assert.match(validateSignup({ name: "", email: "a@b.com", password: "password123" }) ?? "", /Name/)
  assert.match(validateSignup({ name: "M", email: "not-an-email", password: "password123" }) ?? "", /email/)
  assert.match(validateSignup({ name: "M", email: "a@b.com", password: "short" }) ?? "", /8 characters/)
})

test("login validation and email normalization", () => {
  assert.equal(normalizeEmail("  User@Example.COM "), "user@example.com")
  assert.equal(validateLogin({ email: "a@b.com", password: "x" }), null)
  assert.match(validateLogin({ email: "a@b.com", password: "" }) ?? "", /Password/)
})

test("passwords are bcrypt-hashed, never stored plain", async () => {
  const hash = await hashPassword("correct horse battery")
  assert.notEqual(hash, "correct horse battery")
  assert.match(hash, /^\$2[aby]\$/)
  assert.equal(await verifyPassword("correct horse battery", hash), true)
  assert.equal(await verifyPassword("wrong password", hash), false)
})

exec
/bin/bash -lc "cat packages/sources/src/headcount-links.ts; find ~/Library/pnpm ~/Library/Caches/pnpm ~/.bun -iname '*drizzle*' -o -iname '*neondatabase*' -o -iname '*next-auth*' 2>/dev/null | head -40; ls /private/tmp/jobsmith13.7wf1uY; ls /Users/mj/.cache" in /Users/mj/Desktop/jobsmith
 succeeded in 1960ms:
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
  let slug = tenant ?? first
  if (/^(?:boards|job-boards)(?:\.eu)?\.greenhouse\.io$/.test(host)
    && first === "embed" && second === "job_app" && url.searchParams.has("token")) {
    source = "greenhouse"
    slug = url.searchParams.get("for") ?? undefined
  }
  if (source && slug && /^[\w-][\w.-]*$/.test(slug)) {
    return { type: "direct-ats", board: { source, slug } }
  }
  if (/(^|\.)(?:myworkdayjobs\.com|myworkdaysite\.com|icims\.com|taleo\.net|successfactors\.(?:com|eu)|oraclecloud\.com)$/.test(host)
    || host === "apply.workable.com" || host === "jobs.smartrecruiters.com") return { type: "direct-ats" }
  return { type: "company-site" }
}
apps
node_modules
package-lock.json
package.json
packages
review
chrome-devtools-mcp
opencode
pkg
prisma
puppeteer

codex
The container runner passed a test that starts the real child process and checks that Free access stops before browser launch. I’ll now wire demo checkout to the existing subscription table, with separate provider labels and no Razorpay order or payment record.
exec
/bin/bash -lc "node --input-type=module <<'TASK14'
import {readFileSync,writeFileSync,mkdirSync} from \"node:fs\"
import {dirname} from \"node:path\"
const read=p=>readFileSync(p,\"utf8\")
const write=(p,s)=>{mkdirSync(dirname(p),{recursive:true});writeFileSync(p,s)}
const change=(p,...pairs)=>{let s=read(p); for(const [a,b] of pairs){let v=s.replace(a,b);if(v===s)throw Error(p+\" missing \"+a);s=v}write(p,s)}
const web=\"apps/web/\",agent=\"apps/agent/\",app=web+\"app/\",api=app+\"api/\",paid=web+\"lib/paid/\"
const classify=\"packages/sources/src/headcount-links.ts\"
write(\"packages/core/src/official.ts\",read(classify).replace('from \"@jobsmith/core\"','from \"./index.ts\"')+"'`
type Destination = Pick<Job, "source" | "slug" | "applyUrl" | "linkType">

// Keep the feed'"'s canonical job ID, but persist the actual board and tenant.
export function officialBoard(job: Destination) {
  if (job.linkType === \"login-wall\" || job.linkType === \"company-site\") return null
  const board = classifyLink(job.applyUrl)?.board
  if ("'!board) return null
  if (job.source === "headcount") {
    if (job.linkType !== "direct-ats") return null
  } else if (board.source !== job.source || board.slug.toLowerCase() !== job.slug.toLowerCase()) return null
  return { ...board, url: new URL(job.applyUrl) }
}

export function isOfficialBoardJob(job: Destination) {
  return officialBoard(job) !== null
}
`)
change("packages/core/src/index.ts",["export { officialBoard,", "export { classifyLink, officialBoard,"])
write(classify,'"'export { classifyLink } from \"@jobsmith/core\"\\n')
write(paid+\"readiness.ts\",read(paid+\"readiness.ts\")+"'`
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
`)
write(web+".env.example",read(web+".env.example")+'"'DEMO_PAYMENT_ENABLED=\\n')
change(paid+\"logic.ts\",['export interface EntitlementRow {','export interface EntitlementRow {\\n  provider?: string'],['now = new Date()) {','now = new Date(), demoEnabled = false) {\\n  if (row?.provider === \"demo\" && ("'!demoEnabled || !row.currentPeriodEnd)) return false'"'],['export function verifyHmacSha256',"'`export function demoSubscription(userId: string, now = new Date()) {
  return {
    userId, plan: "paid", status: "active", provider: "demo",
    providerSubscriptionId: null, providerCustomerId: null,
    currentPeriodEnd: new Date(now.getTime() + 30 * 86_400_000), updatedAt: now,
  }
}

export function verifyHmacSha256`])
change(paid+"server.ts",['"'import { isPaidActive,','import { demoPaymentReady } from \"./readiness\"\\nimport { demoSubscription, isPaidActive,'],['const active = isPaidActive(row)','const active = isPaidActive(row, new Date(), demoPaymentReady())'],['      active,','      active, demo: active && row?.provider === \"demo\",'],['set: { plan: \"paid\", status: \"active\", providerSubscriptionId:', 'set: { plan: \"paid\", status: \"active\", provider: \"razorpay\", providerSubscriptionId:'],['function rowToListing',"'`export async function activateDemo(userId: string) {
  const db = getDb()
  if (!db || !demoPaymentReady()) return null
  const grant = demoSubscription(userId)
  // One guarded write prevents double clicks from extending the expiry or
  // overwriting a live Razorpay entitlement.
  const [created] = await db.insert(subscriptions).values(grant).onConflictDoUpdate({
    target: subscriptions.userId,
    set: grant,
    setWhere: sql'"\\"'`${'"'"'${subscriptions.status}'"'} <> 'active' OR "'${'"'"'${subscriptions.currentPeriodEnd}'"'} <= now()\\"'`,
  }).returning({ end: subscriptions.currentPeriodEnd })
  return created?.end ?? null
}

function rowToListing`])
write(api+"billing/demo/route.ts",`import { NextResponse } from "next/server"
import { demoPaymentReady } from "../../../../lib/paid/readiness"
import { activateDemo, currentUser } from "../../../../lib/paid/server"

export const runtime = "nodejs"

export async function POST(request: Request) {
  if (!demoPaymentReady()) return NextResponse.json({ error: "Demo payment (test mode) is disabled." }, { status: 403 })
  const user = await currentUser()
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json" ||
      (await request.json().catch(() => null))?.confirmDemo !== true) {
    return NextResponse.json({ error: "Confirm demo payment (test mode)." }, { status: 400 })
  }
  try {
    const currentPeriodEnd = await activateDemo(user.id)
    if (!currentPeriodEnd) return NextResponse.json({ error: "Paid is already active or demo payment is unavailable." }, { status: 409 })
    return NextResponse.json({ mode: "demo", amountCharged: 0, plan: "paid", currentPeriodEnd })
  } catch {
    return NextResponse.json({ error: "Could not activate demo access. Try again later." }, { status: 503 })
  }
}
`)
for (const route of ["order","verify","webhook"]) change(api+"billing/"+route+"/route.ts",[/[A-Za-z ]+awaits Razorpay KYC and the Oracle host/,"Razorpay checkout is unavailable"])
change(api+"agent/claim/route.ts",["eq, gt, isNull, lt, or","eq, gt, isNull, lt, ne, or"],["import { queueReady }","import { demoPaymentReady, queueReady }"],['"'      or(isNull(subscriptions.currentPeriodEnd)',"'`      or(ne(subscriptions.provider, "demo"), demoPaymentReady() ? gt(subscriptions.currentPeriodEnd, new Date()) : undefined),
      or(isNull(subscriptions.currentPeriodEnd)`])
change(api+"paid/queue/route.ts",["checkoutReady, queueReady","checkoutMode, queueReady"],["checkoutConfigured: checkoutReady(), runs, jobs:","checkoutMode: checkoutMode(), runs, totalJobs: jobs.length, jobs:"],[/Queueing awaits the Oracle host/g,"The agent queue is disabled"])
write(web+"test/paid.test.ts",read(web+"test/paid.test.ts")+`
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
`)
TASK14
npm run typecheck > .jobsmith/task14/types 2>&1 & types=$!; npm test > .jobsmith/task14/tests 2>&1; echo tests=$?; tail -12 .jobsmith/task14/tests; wait $types; echo typecheck=$?; diff -u .jobsmith/task14/baseline .jobsmith/task14/types | head -60' in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc 'head -85 apps/web/lib/paid/server.ts; cat apps/web/app/api/billing/order/route.ts | head -14; cat packages/sources/package.json; head -20 .jobsmith/task14/types; tail -20 .jobsmith/task14/tests; ls -la /Users/mj/Library/pnpm/store | head; cat apps/web/app/jobs/board.tsx | tail -41; git status --short' in /Users/mj/Desktop/jobsmith
 succeeded in 207ms:
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm"
import { officialBoard, type Listing } from "@jobsmith/core"
import { getSessionSafe } from "../../auth"
import { snapshot } from "../../app/snapshot"
import { getDb } from "../db"
import {
  applicationRuns, billingOrders, jobs as jobsTable, profiles, refreshRuns, savedAnswers, subscriptions, users,
} from "../db/schema"
import { demoPaymentReady } from "./readiness"
import { demoSubscription, isPaidActive, isOfficialBoardJob, jobKey, listingFromJob, mergeStoredListings, queueDecision, summarizeListings } from "./logic"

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
import { json } from "node:stream/consumers"
import { request } from "node:https"
import { NextResponse } from "next/server"
import { PAID_PRICE_PAISE } from "../../../../lib/paid/logic"
import { billingOrders, currentUser, entitlementFor } from "../../../../lib/paid/server"
import { getDb } from "../../../../lib/db"
import { checkoutReady } from "../../../../lib/paid/readiness"
export const runtime = "nodejs"
export async function POST() {
  if (!checkoutReady()) return NextResponse.json({ error: "Razorpay checkout is unavailable" }, { status: 503 })
  const user = await currentUser()
  if (!user) return NextResponse.json({ error: "Sign in to buy Paid" }, { status: 401 })
  if ((await entitlementFor(user.id)).active) return NextResponse.json({ error: "Paid is already active" }, { status: 409 })
  const keyId = process.env.RAZORPAY_KEY_ID, keySecret = process.env.RAZORPAY_KEY_SECRET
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

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web

✔ Free and unknown entitlements record failures without starting a browser (23.666599ms)
✔ rejects unrelated hosts, credentials, other boards and insecure URLs before launch (38.200298ms)
✔ duplicate attempts never open a context or replace the original record (5.136601ms)
✔ browser startup failure leaves a safe reason and a retryable claim (5.005129ms)
﹣ offline form fills, uploads, confirms, closes and blocks another run (97.882121ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for an unknown question (4.923567ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for a CAPTCHA widget (0.454782ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for a login wall (0.154393ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for an OTP input (0.470487ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for an accessible verification prompt (0.266978ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for an off-site action (0.13071ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for a CAPTCHA revealed during fill (0.118537ms) # Chromium is missing. Run npx playwright install chromium.
﹣ ambiguous response locks out a second submission (0.269407ms) # Chromium is missing. Run npx playwright install chromium.
﹣ pre-existing confirmation cannot become proof (0.208716ms) # Chromium is missing. Run npx playwright install chromium.
﹣ a new question between fields stops filling before the next control (0.214521ms) # Chromium is missing. Run npx playwright install chromium.
﹣ controlled local multipart form pauses, resumes and records the confirmation page (0.560697ms) # Chromium is missing. Run npx playwright install chromium.
✔ missing queue configuration fails before polling (3.446414ms)
✔ six isolated runs drain on stop, with safe logs and interrupted claims held for review (197.96688ms)
✔ a user keeps only the initial tab (1559.500536ms)
✔ container runner executes the real child and preserves PlanGate without systemd (2465.817291ms)
total 0
drwxr-xr-x  3 mj  staff   96 Mar 19  2026 .
drwxr-xr-x  3 mj  staff   96 Mar 19  2026 ..
drwxr-xr-x  5 mj  staff  160 Mar 19  2026 v10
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
              : !paid.queueReady ? "Paid · ₹299/month · Up to 10 approved applications a day. Queueing awaits the Oracle host. Payment activation is pending Razorpay KYC."
              : !paid.signedIn ? "Sign in, save your profile, then queue agent applications."
              : paid.active ? "The agent fills approved official forms with your uploaded resume and pauses for unknown questions, CAPTCHA, OTP or login."
              : paid.checkoutConfigured ? "Paid is ₹299/month. Activate it in your dashboard to queue agent applications."
              : "Payment activation is pending Razorpay KYC."}
          </span>
        </p>
        {queueMessage && <p className="w-full text-sm text-emerald-300" role="status">{queueMessage}</p>}
        <div className="ml-auto flex flex-wrap gap-2">
          {selected.length > 0 && (
            <button className="secondary px-4 py-2" onClick={() => setSelected([])}>Clear</button>
          )}
          {!paid?.signedIn && paid !== null
            ? <a className="primary px-5 py-3" href="/login">Sign in for Paid agent</a>
            : paid && !paid.active
              ? <a className="primary px-5 py-3" href="/dashboard">{paid.checkoutConfigured ? "Activate Paid" : "Paid · payment pending KYC"}</a>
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
 M apps/agent/src/index.ts
 M apps/agent/src/queue-worker.ts
 M apps/agent/test/queue.test.ts
 M apps/web/.env.example
 M apps/web/app/api/agent/claim/route.ts
 M apps/web/app/api/billing/order/route.ts
 M apps/web/app/api/billing/verify/route.ts
 M apps/web/app/api/billing/webhook/route.ts
 M apps/web/app/api/paid/queue/route.ts
 M apps/web/app/jobs/data.ts
 M apps/web/lib/paid/logic.ts
 M apps/web/lib/paid/readiness.ts
 M apps/web/lib/paid/server.ts
 M apps/web/test/paid.test.ts
 M bridge/RESULT.md
 M packages/core/src/index.ts
 M packages/sources/src/headcount-links.ts
 M railway.json
?? apps/agent/Dockerfile
?? apps/web/app/api/billing/demo/
?? packages/core/src/official.ts

codex
**Verification is blocked locally.** Automatic approval rejected the clean npm install, the Playwright download, and launching the installed headless browser outside the sandbox. The installed shell exited with SIGTRAP inside it. I’ll continue implementing and testing the flow, and I’ll keep the real browser result separate from passing unit tests.
 succeeded in 19621ms:
tests=0
✔ HTTP errors expose retry guidance without echoing secrets or retrying (1.967911ms)
✔ a bad response after a charge counts the records and never follows another page (2.055073ms)
✔ remote feed rows normalize to India-eligible developer jobs (94.100308ms)
✔ foreign junior jobs are kept and counted, senior and core-Java removed transparently (5.1972ms)
ℹ tests 108
ℹ suites 0
ℹ pass 96
ℹ fail 0
ℹ cancelled 0
ℹ skipped 12
ℹ todo 0
ℹ duration_ms 9523.474951
typecheck=2
--- .jobsmith/task14/baseline	2026-12-29 13:44:52.000000000 +0530
+++ .jobsmith/task14/types	2026-12-29 13:47:27.000000000 +0530
@@ -6,7 +6,7 @@
 > typecheck
 > tsc --noEmit
 
-app/api/agent/claim/route.ts(2,55): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
+app/api/agent/claim/route.ts(2,59): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 app/api/agent/complete/route.ts(2,25): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 app/api/billing/verify/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 app/api/billing/webhook/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
@@ -42,7 +42,7 @@
 lib/db/schema.ts(133,4): error TS7006: Parameter 'table' implicitly has an 'any' type.
 lib/db/schema.ts(150,4): error TS7006: Parameter 'table' implicitly has an 'any' type.
 lib/paid/server.ts(1,50): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
-lib/paid/server.ts(115,45): error TS7006: Parameter 'run' implicitly has an 'any' type.
+lib/paid/server.ts(130,45): error TS7006: Parameter 'run' implicitly has an 'any' type.
 npm error Lifecycle script `typecheck` failed with error:
 npm error code 2
 npm error path /Users/mj/Desktop/jobsmith/apps/web

exec
/bin/bash -lc "cat apps/web/app/api/paid/queue/route.ts; cat apps/web/app/dashboard/paid-panel.tsx; cat apps/web/app/jobs/board.tsx | sed -n '184,225p'; cat apps/web/app/page.tsx | grep -Ei 'Paid|plan|agent|KYC'" in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
import { NextResponse } from "next/server"
import { and, desc, eq } from "drizzle-orm"
import { applicationRuns, currentJobs, currentUser, enqueueJobs, entitlementFor, savedAnswers } from "../../../../lib/paid/server"
import { isOfficialBoardJob } from "../../../../lib/paid/logic"
import { getDb } from "../../../../lib/db"
import { checkoutMode, queueReady } from "../../../../lib/paid/readiness"
export const runtime = "nodejs"
export async function GET() {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  const entitlement = await entitlementFor(user.id), db = getDb()
  let runs: unknown[] = []
  if (db) { try { runs = await db.select().from(applicationRuns).where(eq(applicationRuns.userId, user.id)).orderBy(desc(applicationRuns.createdAt)).limit(50) } catch { /* migration pending */ } }
  const { jobs } = await currentJobs()
  return NextResponse.json({ entitlement, queueReady: queueReady(), checkoutMode: checkoutMode(), runs, totalJobs: jobs.length, jobs: jobs.filter(isOfficialBoardJob) })
}
export async function POST(request: Request) {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  if (!queueReady()) return NextResponse.json({ error: "The agent queue is disabled" }, { status: 503 })
  const body = await request.json().catch(() => ({})) as { jobIds?: unknown }
  const jobIds = Array.isArray(body.jobIds) ? body.jobIds.filter((id): id is string => typeof id === "string").slice(0, 10) : []
  try { return NextResponse.json({ ok: true, ...(await enqueueJobs(user.id, jobIds)) }) }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Could not queue applications" }, { status: 400 }) }
}
export async function PATCH(request: Request) {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  if (!queueReady()) return NextResponse.json({ error: "The agent queue is disabled" }, { status: 503 })
  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  if (!(await entitlementFor(user.id)).active) return NextResponse.json({ error: "Paid plan is not active" }, { status: 403 })
  const runId = String(body.runId ?? ""), answer = String(body.answer ?? "").trim()
  if (!runId || !answer) return NextResponse.json({ error: "Answer is required" }, { status: 400 })
  const [run] = await db.select().from(applicationRuns).where(and(eq(applicationRuns.id, runId), eq(applicationRuns.userId, user.id))).limit(1)
  if (!run || run.status !== "paused" || run.stopReason !== "question" || !run.pendingQuestion) return NextResponse.json({ error: "This run is not waiting for an answer" }, { status: 409 })
  await db.insert(savedAnswers).values({ userId: user.id, question: run.pendingQuestion, value: answer, updatedAt: new Date() })
    .onConflictDoUpdate({ target: [savedAnswers.userId, savedAnswers.question], set: { value: answer, updatedAt: new Date() } })
  await db.update(applicationRuns).set({ status: "queued", stopReason: null, pendingQuestion: null, claimedBy: null, claimedAt: null, updatedAt: new Date() }).where(eq(applicationRuns.id, run.id))
  return NextResponse.json({ ok: true })
}
"use client"

import { useEffect, useState } from "react"
import type { Listing } from "@jobsmith/core"

interface Run {
  id: string; company: string; title: string; location: string; status: string
  stopReason?: string | null; pendingQuestion?: string | null
  proof?: { confirmation?: string; reason?: string } | null; createdAt?: string
}
interface State {
  entitlement: { plan: string; active: boolean; currentPeriodEnd?: string | null }
  queueReady: boolean
  checkoutConfigured: boolean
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

  async function load() {
    const response = await fetch("/api/paid/queue")
    const data = await response.json()
    if (response.ok) setState(data)
    else setMessage(data.error || "Could not load Paid")
  }
  useEffect(() => { void load() }, [])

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

  async function queue() {
    setBusy(true)
    const response = await fetch("/api/paid/queue", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jobIds: selected }),
    })
    const data = await response.json()
    setMessage(response.ok ? `${data.queued} application(s) queued. ${data.duplicates} duplicate(s) skipped.` : data.error)
    if (response.ok) setSelected([])
    await load(); setBusy(false)
  }

  async function answer(run: Run) {
    const response = await fetch("/api/paid/queue", {
      method: "PATCH", headers: { "content-type": "application/json" },
      body: JSON.stringify({ runId: run.id, answer: answers[run.id] }),
    })
    const data = await response.json()
    setMessage(response.ok ? "Answer saved and application re-queued." : data.error)
    await load()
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
            {!state.checkoutConfigured && <p>Payment activation is pending Razorpay KYC.</p>}
            {!state.queueReady && <p>Agent queueing awaits the Oracle host.</p>}
          </div>
          {!active && state.checkoutConfigured && (
            <button className="primary px-5 py-3" disabled={busy} onClick={upgrade}>
              Upgrade to Paid · ₹299/month
            </button>
          )}
        </div>
        {message && <p className="mt-4 text-sm text-emerald-300" role="status">{message}</p>}
      </div>

      {active && state.queueReady && (
        <div className="panel p-6">
          <h2 className="text-xl font-semibold">Approve applications</h2>
          <p className="mt-2 text-sm leading-6 text-neutral-400">Only official ATS forms are listed. Select a batch; nothing is submitted without this approval.</p>
          <div className="mt-5 grid gap-3">
            {state.jobs.map(job => (
              <label key={job.id} className="flex cursor-pointer gap-3 rounded-xl border border-neutral-800 p-4 hover:border-neutral-600">
                <input type="checkbox" className="mt-1 size-4 accent-emerald-400" checked={selected.includes(job.id)}
                  onChange={event => setSelected(current => event.target.checked ? [...current, job.id].slice(0, 10) : current.filter(id => id !== job.id))} />
                <span><strong>{job.title}</strong><span className="block text-sm text-neutral-400">{job.company} · {job.location} · {job.source}</span></span>
              </label>
            ))}
            {!state.jobs.length && <p className="text-neutral-400">No official-form jobs are available in the current refresh.</p>}
          </div>
          <button className="primary mt-5 px-5 py-3" disabled={busy || !selected.length} onClick={queue}>
            Queue {selected.length || ""} approved application{selected.length === 1 ? "" : "s"}
          </button>
        </div>
      )}

      <div className="panel p-6">
        <h2 className="text-xl font-semibold">Application queue &amp; proof</h2>
        <div className="mt-5 grid gap-3">
          {state.runs.map(run => (
            <article key={run.id} className="rounded-xl border border-neutral-800 p-4">
              <div className="flex flex-wrap justify-between gap-2">
                <strong>{run.title}</strong><span className="text-sm capitalize text-emerald-300">{run.status}</span>
              </div>
              <p className="mt-1 text-sm text-neutral-400">{run.company} · {run.location}</p>
              {run.proof?.confirmation && <p className="mt-2 text-sm">Proof: {run.proof.confirmation}</p>}
              {(run.stopReason || run.proof?.reason) && <p className="mt-2 text-sm text-amber-300">{run.pendingQuestion || run.stopReason || run.proof?.reason}</p>}
              {active && state.queueReady && run.status === "paused" && run.stopReason === "question" && run.pendingQuestion && (
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input className="field mt-0 flex-1" placeholder="Your answer" value={answers[run.id] ?? ""}
                    onChange={event => setAnswers(current => ({ ...current, [run.id]: event.target.value }))} />
                  <button className="secondary" onClick={() => answer(run)}>Save &amp; re-queue</button>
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
import { currentJobs } from "../lib/paid/server"
const plans = [
  { name: "Paid", price: "₹299", note: "/month · payment pending Razorpay KYC", cta: "View Paid in dashboard", href: "/dashboard",
  ["Do I need to log in to browse jobs?", "No. Search, filters, job details and official apply links are open. Login is needed only to save your profile to an account or use the Paid agent."],
  ["Will Jobsmith ask for my Naukri or LinkedIn password?", "Never. Paid applies only on official company forms. If a form needs login, OTP, CAPTCHA or an answer we do not have, the agent pauses and asks you."],
  ["What happens to my resume?", "The uploaded file is read to extract text. When you save your profile to an account, the file is stored privately so Paid can upload it to approved forms. See the privacy policy for details."],
  ["How does Paid work?", "Paid costs ₹299/month. Payment activation awaits Razorpay KYC and queueing awaits the Oracle host. Once live, approve up to 10 applications per day. The agent uses your uploaded resume on official company forms, pauses for missing answers, CAPTCHA, OTP or login, and records proof in your tracker."],
            ["03", "Apply with control", "Apply yourself free. The Paid agent will ask before applying and pause when it needs your help."],
          <article className="feature-card"><h3 className="font-semibold">Stop-and-ask agent</h3><p className="mt-2 leading-6 text-neutral-400">Unknown question, CAPTCHA, OTP or login wall means pause — never guess.</p></article>
      <section id="plans" className="border-y border-neutral-800 py-20">
          <p className="label">Plans</p>
            {plans.map(plan => (
              <article key={plan.name} className={`feature-card ${plan.name === "Paid" ? "border-emerald-400/60 bg-emerald-400/[0.04]" : ""}`}>
                  <h3 className="text-xl font-semibold">{plan.name}</h3>
                <p className="mt-6"><strong className="text-4xl tracking-tight">{plan.price}</strong> <span className="text-sm text-neutral-500">{plan.note}</span></p>
                  {plan.features.map(feature => <li key={feature}>✓&nbsp; {feature}</li>)}
                <Link href={plan.href} className={`${plan.name === "Paid" ? "primary" : "secondary"} mt-8 w-full py-3`}>{plan.cta}</Link>

exec
/bin/bash -lc "node --input-type=module <<'TASK14'
import {readFileSync,writeFileSync,mkdirSync} from \"node:fs\"
import {dirname} from \"node:path\"
const read=p=>readFileSync(p,\"utf8\")
const write=(p,s)=>{mkdirSync(dirname(p),{recursive:true});writeFileSync(p,s)}
const change=(p,...pairs)=>{let s=read(p); for(const [a,b] of pairs){let v=s.replace(a,b);if(v===s)throw Error(p+\" missing \"+a);s=v}write(p,s)}
const web=\"apps/web/\",agent=\"apps/agent/\",app=web+\"app/\",api=app+\"api/\",paid=web+\"lib/paid/\"
change(app+\"page.tsx\",['const plans = [',"'`import { checkoutMode } from "../lib/paid/readiness"

export default async function Home() {
  const mode = checkoutMode()
  const demo = mode === "demo"
  const priceNote = demo ? "Demo payment (test mode) · ₹0 charged"
    : mode === "razorpay" ? "30 days, no automatic renewal" : "Checkout unavailable"
  const plans = [`],['"'note: \"/month · payment pending Razorpay KYC\", cta: \"View Paid in dashboard\"', 'note: \"/month · \" + priceNote, cta: demo ? \"Demo payment (test mode)\" : \"View Paid in dashboard\"'],['\"Queueing awaits the Oracle host\", ', ''],['\"Paid costs ₹299/month. Payment activation awaits Razorpay KYC and queueing awaits the Oracle host. Once live, approve up to 10 applications per day.', "'`"Paid costs ₹299/month. " + priceNote + ". " + (demo ? "Only checkout is simulated. Approved applications go to real employers. " : "") + "Approve up to 10 applications per day.`],['"'\\nexport default async function Home() {\\n  const current','\\n  const current'])
let home=read(app+\"page.tsx\")
write(app+\"page.tsx\",home.replace(/  const plans = \\[[\\s\\S]*?\\n\\]\\n\\n  const current/,s=>s.split(\"\\n\").map((line,i)=>i && line && "'!line.startsWith("  const current")?"  "+line:line).join("'"\\n\")).replace('from \"./jobs/data\"\\n\\nimport','from \"./jobs/data\"\\nimport'))
change(app+\"terms/page.tsx\",['28 December','29 December'],[\"Payment activation is pending Razorpay KYC. Agent queueing awaits the Oracle host.\",\"When checkout says “Demo payment (test mode)”, you pay ₹0. Test access ends when test mode is disabled or after 30 days, whichever comes first. Approved applications are real.\"])
change(app+\"privacy/page.tsx\",['28 December','29 December'],[\"Payment activation is pending Razorpay KYC. Agent queueing awaits the Oracle host.\",\"Demo payment (test mode) records test access without collecting payment details.\"],[\"Razorpay for payments\",\"Railway for the application worker, Razorpay for live checkout only\"])
change(app+\"profile/profile-flow.tsx\",[' Queueing awaits the Oracle host.', ''],['With Paid (₹299/month), you can approve up to 10 applications a day using your uploaded resume. Payment awaits Razorpay KYC and queueing awaits the Oracle host.', 'With Paid, you can approve up to 10 real applications a day using your uploaded resume. <Link className=\"underline\" href=\"/dashboard\">Check your plan</Link>.'])
change(app+\"profile/page.tsx\",['    return { signedIn: true, profile: profile ? sanitizeProfile(profile) : null }','    const saved = profile ? sanitizeProfile(profile) : null\\n    if (saved) delete saved.resumeData\\n    return { signedIn: true, profile: saved }'])
change(app+\"jobs/board.tsx\",['checkoutConfigured: boolean','checkoutMode: \"demo\" | \"razorpay\" | \"unavailable\"; demo: boolean'],[/checkoutConfigured: false/g,'checkoutMode: \"unavailable\", demo: false'],['checkoutConfigured: Boolean(data.checkoutConfigured)','checkoutMode: data.checkoutMode, demo: Boolean(data.entitlement?.demo)'],['setInput(current => current || data.profile.skills.join(\", \"))','setInput(data.profile.skills.join(\", \"))'],['Could not reach the queue. Nothing was submitted.', 'Queue status unknown. Check your dashboard before trying again.'],[/              : "'!paid.queueReady['"\\s\\S]*?pending Razorpay KYC\\.\"\\}/,"'`              : !paid.signedIn ? "Sign in and save your resume before approving applications."
              : !paid.queueReady ? "The agent queue is disabled."
              : paid.active ? (paid.demo ? "Demo payment (test mode) · ₹0 charged. " : "") + "Approval sends real applications with your saved resume. Limit 10 per day."
              : paid.checkoutMode === "demo" ? "Demo payment (test mode) · Activate Paid at no charge. Applications are real."
              : paid.checkoutMode === "razorpay" ? "Activate Paid for ₹299/month in your dashboard."
              : "Checkout is unavailable."}`],['"'{paid.checkoutConfigured ? \"Activate Paid\" : \"Paid · payment pending KYC\"}','{paid.checkoutMode === \"demo\" ? \"Demo payment (test mode)\" : \"View Paid\"}'],['          {selected.length > 0 && (','          {paid?.active && <Link href=\"/dashboard#tracker\" className=\"secondary px-4 py-2\">Track applications</Link>}\\n          {selected.length > 0 && ('],['checked={selected.includes(job.id)}','checked={selected.includes(job.id)} disabled={queueBusy || (selected.length >= 10 && "'!selected.includes(job.id))}'"'])
change(app+\"dashboard/paid-panel.tsx\",['useEffect, useState','useEffect, useRef, useState'],['proof?: { confirmation?', 'applyUrl: string\\n  proof?: { pending?: { options?: string[] }; confirmation?'],['active: boolean; currentPeriodEnd','active: boolean; demo?: boolean; currentPeriodEnd'],['  checkoutConfigured: boolean','  checkoutMode: \"demo\" | \"razorpay\" | \"unavailable\"\\n  totalJobs: number'],[/  async function load\\(\\)[\\s\\S]*?(?=  async function upgrade)/,"'`  const latest = useRef(0)
  async function load() {
    const id = ++latest.current
    try {
      const response = await fetch("/api/paid/queue", { cache: "no-store" })
      const data = await response.json()
      if (id !== latest.current) return
      if (response.ok) setState(data)
      else setMessage(data.error || "Could not load Paid")
    } catch { setMessage("Could not refresh the tracker. Reload to check its status.") }
  }
  useEffect(() => { void load() }, [])
  const pending = state?.runs.some(run => ["queued", "claimed"].includes(run.status))
  useEffect(() => {
    if (!pending || busy) return
    const timer = setInterval(() => { if (!document.hidden) void load() }, 8000)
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

`],[/  async function queue'"\\(\\)[\\s\\S]*?(?=  if \\("'!state'"\\))/, "'`  async function submit(run?: Run) {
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

`],[/            '"\\{"'!state.checkoutConfigured['"\\s\\S]*?(?=            <button className=\"primary px-5 py-3\" disabled=\\{busy\\} onClick=\\{upgrade\\})/,"'`            {state.entitlement.demo && <p className="mt-2 text-emerald-300">Demo payment (test mode) · ₹0 charged. Access ends early if test mode is disabled.</p>}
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
`],['"'<div className=\"panel p-6\">\\n          <h2 className=\"text-xl font-semibold\">Approve applications</h2>','<details className=\"panel p-6\">\\n          <summary className=\"cursor-pointer text-xl font-semibold\">Approve applications · {state.jobs.length} of {state.totalJobs} jobs eligible</summary>'],['Only official ATS forms are listed. Select a batch; nothing is submitted without this approval.', 'Select up to 10 official forms. Approval sends real applications with your saved resume.'],['checked={selected.includes(job.id)}','checked={selected.includes(job.id)} disabled={busy || (selected.length >= 10 && "'!selected.includes(job.id))}'"'],['onClick={queue}', 'onClick={() => submit()}'],['        </div>\\n      )}\\n\\n      <div className=\"panel p-6\">\\n        <h2 className=\"text-xl font-semibold\">Application queue &amp; proof</h2>',"'`        </details>
      )}

      <div id="tracker" className="panel p-6">
        <h2 className="text-xl font-semibold">Application tracker &amp; proof</h2>
        {pending && <p className="mt-2 text-sm text-neutral-400">Checking for new questions and receipts every 8 seconds.</p>}`],['"'{run.company} · {run.location}</p>', '{run.company} · {run.location} · <a className=\"underline\" href={run.applyUrl} target=\"_blank\" rel=\"noopener noreferrer\">Official form</a></p>'],[/                  <input className=\"field mt-0[\\s\\S]*?onClick=\\{\\(\\) => answer\\(run\\)\\}/,"'`                  {run.proof?.pending?.options ? (
                    <select className="field mt-0 flex-1" aria-label={run.pendingQuestion} value={answers[run.id] ?? ""}
                      onChange={event => setAnswers(current => ({ ...current, [run.id]: event.target.value }))}>
                      <option value="">Choose your answer</option>
                      {run.proof.pending.options.map(option => <option key={option}>{option}</option>)}
                    </select>
                  ) : (
                    <input className="field mt-0 flex-1" aria-label={run.pendingQuestion} placeholder="Your answer" value={answers[run.id] ?? ""}
                      onChange={event => setAnswers(current => ({ ...current, [run.id]: event.target.value }))} />
                  )}
                  <button className="secondary" disabled={busy || !answers[run.id]?.trim()} onClick={() => submit(run)}`])

TASK14
npm run typecheck > .jobsmith/task14/types 2>&1 & types=$!; npm test > .jobsmith/task14/tests 2>&1; echo tests=$?; tail -12 .jobsmith/task14/tests; wait $types; echo typecheck=$?; diff -u .jobsmith/task14/baseline .jobsmith/task14/types | head -60' in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc "head -32 apps/web/app/page.tsx; cat apps/web/lib/paid/server.ts | sed -n '103,151p'; cat apps/web/app/api/agent/complete/route.ts; head -40 .jobsmith/task14/types; cat apps/web/app/jobs/board.tsx | tail -36; cat packages/core/src/official.ts; node -p 'require(\"../Virtual-Meet-Ai/node_modules/@better-auth/cli/node_modules/drizzle-orm/package.json\").version'; cat ../Virtual-Meet-Ai/node_modules/@better-auth/cli/node_modules/drizzle-orm/neon-http/driver.d.ts | head -70; cat apps/web/app/api/agent/claim/route.ts" in /Users/mj/Desktop/jobsmith
 succeeded in 66ms:
import Link from "next/link"
import { JobCredits } from "./credits"
import { currentJobs } from "../lib/paid/server"
import { dateLabel, sourceNames } from "./jobs/data"
import { checkoutMode } from "../lib/paid/readiness"

export default async function Home() {
  const mode = checkoutMode()
  const demo = mode === "demo"
  const priceNote = demo ? "Demo payment (test mode) · ₹0 charged"
    : mode === "razorpay" ? "30 days, no automatic renewal" : "Checkout unavailable"
  const plans = [
    { name: "Free", price: "₹0", note: "forever", cta: "Browse jobs", href: "/jobs",
      features: ["Matched fresher & junior jobs", "Matched and missing skills", "Official apply links", "Save, skip and applied tracker", "Daily email digest"] },
    { name: "Paid", price: "₹299", note: "/month · " + priceNote, cta: demo ? "Demo payment (test mode)" : "View Paid in dashboard", href: "/dashboard",
      features: ["Everything in Free", "Up to 10 approved applications a day", "Auto-apply with your uploaded resume", "Official company forms only", "Pauses for unknown questions, CAPTCHA, OTP or login", "Proof in your tracker"] },
  ]

  const faqs = [
    ["Do I need to log in to browse jobs?", "No. Search, filters, job details and official apply links are open. Login is needed only to save your profile to an account or use the Paid agent."],
    ["Where do the jobs come from?", "Official company boards on Greenhouse, Lever, Ashby, Workable, SmartRecruiters and Recruitee, with Headcount Labs as an additional approved source through the daily refresh."],
    ["Will Jobsmith ask for my Naukri or LinkedIn password?", "Never. Paid applies only on official company forms. If a form needs login, OTP, CAPTCHA or an answer we do not have, the agent pauses and asks you."],
    ["How is my match score calculated?", "It is the share of skills detected in the job posting that also appear in your corrected profile. Every score shows matched and missing skills; it is not a hiring probability."],
    ["What happens to my resume?", "The uploaded file is read to extract text. When you save your profile to an account, the file is stored privately so Paid can upload it to approved forms. See the privacy policy for details."],
    ["What comes with Free?", "For ₹0 you get resume-matched jobs, an application tracker and a daily email digest."],
    ["How does Paid work?", "Paid costs ₹299/month. " + priceNote + ". " + (demo ? "Only checkout is simulated. Approved applications go to real employers. " : "") + "Approve up to 10 applications per day. The agent uses your uploaded resume on official company forms, pauses for missing answers, CAPTCHA, OTP or login, and records proof in your tracker."],
  ]

  const current = await currentJobs()
  const jobs = current.jobs
  const { summary } = current
  const sources = [...new Set(jobs.map(job => sourceNames[job.source]))]
    return fromSnapshot
  }
}

export async function enqueueJobs(userId: string, jobIds: string[]) {
  const db = getDb()
  if (!db) throw new Error("Database is not configured")
  const entitlement = await entitlementFor(userId)
  const { jobs: available } = await currentJobs()
  const selected = [...new Map(jobIds.map(id => [id, available.find(job => job.id === id)] as const)).values()]
    .filter((job): job is Listing => Boolean(job))
  if (selected.length !== new Set(jobIds).size) throw new Error("One or more selected jobs are no longer available")
  const ineligible = selected.filter(job => !isOfficialBoardJob(job))
  if (ineligible.length) throw new Error("Paid applies only on official ATS forms; remove company-site or login-wall jobs")
  const keys = selected.map(jobKey)
  const existing = keys.length
    ? await db.select().from(applicationRuns)
      .where(and(eq(applicationRuns.userId, userId), inArray(applicationRuns.jobKey, keys)))
    : []
  const start = new Date(); start.setHours(0, 0, 0, 0)
  const today = await db.select({ id: applicationRuns.id }).from(applicationRuns)
    .where(and(eq(applicationRuns.userId, userId), gte(applicationRuns.createdAt, start)))
  const decision = queueDecision({
    entitled: entitlement.active, requested: selected.length,
    usedToday: today.length, alreadyQueued: existing.length,
  })
  if (!decision.allowed) throw new Error(decision.reason)
  const existingKeys = new Set(existing.map(run => run.jobKey))
  const fresh = selected.filter(job => !existingKeys.has(jobKey(job)))
  if (fresh.length) {
    await db.insert(applicationRuns).values(fresh.map(job => ({
      userId, jobKey: jobKey(job), jobId: job.id, source: officialBoard(job)!.source, slug: officialBoard(job)!.slug,
      externalId: job.externalId, company: job.company, title: job.title, location: job.location,
      applyUrl: job.applyUrl, skills: [...job.skills], status: "queued", updatedAt: new Date(),
    }))).onConflictDoNothing()
  }
  // A paused run the user answered is re-queued by the answer endpoint; other
  // existing runs stay as proof and are never duplicated.
  return { queued: fresh.length, duplicates: existing.length, capacity: decision.capacity }
}

export async function storeJobs(listings: Listing[]) {
  const db = getDb()
  if (!db) throw new Error("Database is not configured")
  // One upsert per chunk instead of one round trip per job; a repeated id
  // inside a single statement would break ON CONFLICT, so dedupe first.
  const unique = [...new Map(listings.map(job => [job.id, job])).values()]
  const now = new Date()
  for (let start = 0; start < unique.length; start += 50) {
import { NextResponse } from "next/server"
import { and, eq } from "drizzle-orm"
import { secretMatches, validateWorkerOutcome } from "../../../../lib/paid/logic"
import { applicationRuns } from "../../../../lib/paid/server"
import { getDb } from "../../../../lib/db"
export const runtime = "nodejs"
export async function POST(request: Request) {
  if (!secretMatches(request.headers.get("x-agent-secret"), process.env.AGENT_WORKER_SECRET)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  const runId = String(body.runId ?? ""), workerId = String(body.workerId ?? "")
  const outcome = validateWorkerOutcome(body.outcome)
  if (!runId || !workerId || !outcome) return NextResponse.json({ error: "Valid runId, workerId and outcome with proof are required" }, { status: 400 })
  const status = outcome.state === "submitted" ? "submitted" : outcome.state
  const [updated] = await db.update(applicationRuns).set({
    status, claimedBy: null,
    proof: outcome as unknown as Record<string, unknown>,
    stopReason: outcome.state === "paused" ? outcome.pending.kind : outcome.state === "submitted" ? null : outcome.reason,
    pendingQuestion: outcome.state === "paused" ? outcome.pending.text : null,
    submittedAt: outcome.state === "submitted" ? new Date() : null,
    updatedAt: new Date(),
  }).where(and(eq(applicationRuns.id, runId), eq(applicationRuns.claimedBy, workerId), eq(applicationRuns.status, "claimed"))).returning()
  if (!updated) return NextResponse.json({ error: "Run is not claimed by this worker" }, { status: 409 })
  return NextResponse.json({ ok: true, run: updated })
}

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web


> typecheck
> tsc --noEmit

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
import type { BoardSource, Job } from "./index.ts"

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
  let slug = tenant ?? first
  if (/^(?:boards|job-boards)(?:\.eu)?\.greenhouse\.io$/.test(host)
    && first === "embed" && second === "job_app" && url.searchParams.has("token")) {
    source = "greenhouse"
    slug = url.searchParams.get("for") ?? undefined
  }
  if (source && slug && /^[\w-][\w.-]*$/.test(slug)) {
    return { type: "direct-ats", board: { source, slug } }
  }
  if (/(^|\.)(?:myworkdayjobs\.com|myworkdaysite\.com|icims\.com|taleo\.net|successfactors\.(?:com|eu)|oraclecloud\.com)$/.test(host)
    || host === "apply.workable.com" || host === "jobs.smartrecruiters.com") return { type: "direct-ats" }
  return { type: "company-site" }
}

type Destination = Pick<Job, "source" | "slug" | "applyUrl" | "linkType">

// Keep the feed's canonical job ID, but persist the actual board and tenant.
export function officialBoard(job: Destination) {
  if (job.linkType === "login-wall" || job.linkType === "company-site") return null
  const board = classifyLink(job.applyUrl)?.board
  if (!board) return null
  if (job.source === "headcount") {
    if (job.linkType !== "direct-ats") return null
  } else if (board.source !== job.source || board.slug.toLowerCase() !== job.slug.toLowerCase()) return null
  return { ...board, url: new URL(job.applyUrl) }
}

export function isOfficialBoardJob(job: Destination) {
  return officialBoard(job) !== null
}
0.33.0
import type { NeonQueryFunction } from '@neondatabase/serverless';
import type { BatchItem, BatchResponse } from "../batch.js";
import { entityKind } from "../entity.js";
import type { Logger } from "../logger.js";
import { PgDatabase } from "../pg-core/db.js";
import { PgDialect } from "../pg-core/dialect.js";
import type { RelationalSchemaConfig, TablesRelationalConfig } from "../relations.js";
import type { DrizzleConfig } from "../utils.js";
import { type NeonHttpClient, type NeonHttpQueryResultHKT, NeonHttpSession } from "./session.js";
export interface NeonDriverOptions {
    logger?: Logger;
}
export declare class NeonHttpDriver {
    private client;
    private dialect;
    private options;
    static readonly [entityKind]: string;
    constructor(client: NeonHttpClient, dialect: PgDialect, options?: NeonDriverOptions);
    createSession(schema: RelationalSchemaConfig<TablesRelationalConfig> | undefined): NeonHttpSession<Record<string, unknown>, TablesRelationalConfig>;
    initMappers(): void;
}
export declare class NeonHttpDatabase<TSchema extends Record<string, unknown> = Record<string, never>> extends PgDatabase<NeonHttpQueryResultHKT, TSchema> {
    static readonly [entityKind]: string;
    batch<U extends BatchItem<'pg'>, T extends Readonly<[U, ...U[]]>>(batch: T): Promise<BatchResponse<T>>;
}
export declare function drizzle<TSchema extends Record<string, unknown> = Record<string, never>>(client: NeonQueryFunction<any, any>, config?: DrizzleConfig<TSchema>): NeonHttpDatabase<TSchema>;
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

exec
/bin/bash -lc "npm pack drizzle-orm@0.41.0 --offline --ignore-scripts --silent --pack-destination .jobsmith/task14 && tar -xzf .jobsmith/task14/drizzle-orm-0.41.0.tgz -C .jobsmith/task14; cat .jobsmith/task14/types | grep -vE '2307|7006|7031'; git diff --stat; cat apps/web/lib/paid/logic.ts | sed -n '97,170p'; cat apps/web/drizzle.config.ts" in /Users/mj/Desktop/jobsmith
 succeeded in 17368ms:
tests=0
✔ HTTP errors expose retry guidance without echoing secrets or retrying (1.587884ms)
✔ a bad response after a charge counts the records and never follows another page (1.49347ms)
✔ remote feed rows normalize to India-eligible developer jobs (4.036435ms)
✔ foreign junior jobs are kept and counted, senior and core-Java removed transparently (13.673015ms)
ℹ tests 108
ℹ suites 0
ℹ pass 96
ℹ fail 0
ℹ cancelled 0
ℹ skipped 12
ℹ todo 0
ℹ duration_ms 4559.26812
typecheck=2
--- .jobsmith/task14/baseline	2026-12-29 13:44:52.000000000 +0530
+++ .jobsmith/task14/types	2026-12-29 13:48:42.000000000 +0530
@@ -6,7 +6,7 @@
 > typecheck
 > tsc --noEmit
 
-app/api/agent/claim/route.ts(2,55): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
+app/api/agent/claim/route.ts(2,59): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 app/api/agent/complete/route.ts(2,25): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 app/api/billing/verify/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 app/api/billing/webhook/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
@@ -42,7 +42,7 @@
 lib/db/schema.ts(133,4): error TS7006: Parameter 'table' implicitly has an 'any' type.
 lib/db/schema.ts(150,4): error TS7006: Parameter 'table' implicitly has an 'any' type.
 lib/paid/server.ts(1,50): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
-lib/paid/server.ts(115,45): error TS7006: Parameter 'run' implicitly has an 'any' type.
+lib/paid/server.ts(130,45): error TS7006: Parameter 'run' implicitly has an 'any' type.
 npm error Lifecycle script `typecheck` failed with error:
 npm error code 2
 npm error path /Users/mj/Desktop/jobsmith/apps/web

 succeeded in 1691ms:

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web


> typecheck
> tsc --noEmit

npm error Lifecycle script `typecheck` failed with error:
npm error code 2
npm error path /Users/mj/Desktop/jobsmith/apps/web
npm error workspace @jobsmith/web
npm error location /Users/mj/Desktop/jobsmith/apps/web
npm error command failed
npm error command sh -c tsc --noEmit
 apps/agent/src/index.ts                   |   21 +-
 apps/agent/src/queue-worker.ts            |   25 +-
 apps/agent/test/queue.test.ts             |   10 +
 apps/web/.env.example                     |    1 +
 apps/web/app/api/agent/claim/route.ts     |    5 +-
 apps/web/app/api/billing/order/route.ts   |    2 +-
 apps/web/app/api/billing/verify/route.ts  |    2 +-
 apps/web/app/api/billing/webhook/route.ts |    2 +-
 apps/web/app/api/paid/queue/route.ts      |    8 +-
 apps/web/app/dashboard/paid-panel.tsx     |  127 +-
 apps/web/app/jobs/board.tsx               |   28 +-
 apps/web/app/jobs/data.ts                 |   29 +-
 apps/web/app/page.tsx                     |   37 +-
 apps/web/app/privacy/page.tsx             |    6 +-
 apps/web/app/profile/page.tsx             |    4 +-
 apps/web/app/profile/profile-flow.tsx     |    4 +-
 apps/web/app/terms/page.tsx               |    4 +-
 apps/web/lib/paid/logic.ts                |   39 +-
 apps/web/lib/paid/readiness.ts            |   12 +
 apps/web/lib/paid/server.ts               |   27 +-
 apps/web/test/paid.test.ts                |   41 +
 bridge/RESULT.md                          | 8046 +++++++++++++++++++++++------
 packages/core/src/index.ts                |    2 +
 packages/sources/src/headcount-links.ts   |   41 +-
 railway.json                              |   11 +-
 25 files changed, 6776 insertions(+), 1758 deletions(-)
}

export function listingFromJob(job: Job): Listing {
  const { description: _description, countries: _countries, ...rest } = job
  return { ...rest, remote: Boolean(job.remote), id: `${job.source}/${job.slug}/${job.externalId}` }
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
    return { allowed: false, reason: `Paid allows ${PAID_DAILY_CAP} applications per day; ${capacity} remain today`, capacity }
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
          ? { options: pending.options.filter((item): item is string => typeof item === "string").slice(0, 30) }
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
import { defineConfig } from "drizzle-kit"

export default defineConfig({
  dialect: "postgresql",
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
})

exec
/bin/bash -lc 'ls .jobsmith/task14; npm pack drizzle-orm@0.41.0 --offline --ignore-scripts --pack-destination .jobsmith/task14 2>&1 | tail -15; cat apps/web/lib/paid/readiness.ts; ls -la /private/tmp/jobsmith-npm.SVmKJ85T | head' in /Users/mj/Desktop/jobsmith
 succeeded in 341ms:
apps
baseline
package-lock.json
package.json
packages
tests
types
npm error code ENOTCACHED
npm error request to https://registry.npmjs.org/drizzle-orm failed: cache mode is 'only-if-cached' but no cached response is available.
npm error Log files were not written due to an error writing to the directory: /Users/mj/.npm/_logs
npm error You can rerun the command with `--loglevel=verbose` to see the logs in your terminal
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
total 0
drwx------    6 mj    wheel   192 Dec 28 17:44 .
drwxrwxrwt  110 root  wheel  3520 Dec 29 13:48 ..
drwxr-xr-x    3 mj    wheel    96 Dec 29 12:19 _cacache
drwxr-xr-x    3 mj    wheel    96 Dec 28 17:44 _logs
-rw-r--r--    1 mj    wheel     0 Dec 28 17:44 _update-notifier-last-checked
drwxr-xr-x    3 mj    wheel    96 Dec 29 12:19 node_modules

exec
/bin/bash -lc 'cat ../Virtual-Meet-Ai/node_modules/@better-auth/cli/node_modules/drizzle-orm/neon-http/session.js | grep -A32 "async batch"; cat ../Virtual-Meet-Ai/node_modules/@better-auth/cli/node_modules/drizzle-orm/pg-core/query-builders/raw.js; ls -la /private/tmp/jobsmith-npm.SVmKJ85T/ | head; git status --short | tail -18' in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
  async batch(queries) {
    const preparedQueries = [];
    const builtQueries = [];
    for (const query of queries) {
      const preparedQuery = query._prepare();
      const builtQuery = preparedQuery.getQuery();
      preparedQueries.push(preparedQuery);
      builtQueries.push(
        this.client(builtQuery.sql, builtQuery.params, {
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
    const result = await this.client(query, params, { arrayMode: true, fullResults: true });
    return result;
  }
  // change return type to QueryRows<false>
  async queryObjects(query, params) {
    return this.client(query, params, { arrayMode: false, fullResults: true });
  }
  async transaction(_transaction, _config = {}) {
    throw new Error("No transactions support in neon-http driver");
  }
}
class NeonTransaction extends PgTransaction {
  static [entityKind] = "NeonHttpTransaction";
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
//# sourceMappingURL=raw.js.maptotal 0
drwx------    6 mj    wheel   192 Dec 28 17:44 .
drwxrwxrwt  110 root  wheel  3520 Dec 29 13:48 ..
drwxr-xr-x    3 mj    wheel    96 Dec 29 12:19 _cacache
drwxr-xr-x    3 mj    wheel    96 Dec 28 17:44 _logs
-rw-r--r--    1 mj    wheel     0 Dec 28 17:44 _update-notifier-last-checked
drwxr-xr-x    3 mj    wheel    96 Dec 29 12:19 node_modules
 M apps/web/app/jobs/board.tsx
 M apps/web/app/jobs/data.ts
 M apps/web/app/page.tsx
 M apps/web/app/privacy/page.tsx
 M apps/web/app/profile/page.tsx
 M apps/web/app/profile/profile-flow.tsx
 M apps/web/app/terms/page.tsx
 M apps/web/lib/paid/logic.ts
 M apps/web/lib/paid/readiness.ts
 M apps/web/lib/paid/server.ts
 M apps/web/test/paid.test.ts
 M bridge/RESULT.md
 M packages/core/src/index.ts
 M packages/sources/src/headcount-links.ts
 M railway.json
?? apps/agent/Dockerfile
?? apps/web/app/api/billing/demo/
?? packages/core/src/official.ts

codex
The checkout and dashboard now distinguish demo access from Razorpay and warn that approved applications are real. I’m tightening the queue next. Two simultaneous approvals could exceed the daily cap, and a stale answer could requeue a run after its status changed.
exec
/bin/bash -lc "node --input-type=module <<'TASK14'
import {readFileSync,writeFileSync,mkdirSync} from \"node:fs\"
import {dirname} from \"node:path\"
const read=p=>readFileSync(p,\"utf8\")
const write=(p,s)=>{mkdirSync(dirname(p),{recursive:true});writeFileSync(p,s)}
const change=(p,...pairs)=>{let s=read(p); for(const [a,b] of pairs){let v=s.replace(a,b);if(v===s)throw Error(p+\" missing \"+a);s=v}write(p,s)}
const web=\"apps/web/\",agent=\"apps/agent/\",app=web+\"app/\",api=app+\"api/\",paid=web+\"lib/paid/\"
change(paid+\"logic.ts\",['import { planGate,','import { officialBoard, planGate,'],['export function queueDecision',"'`export class QueueError extends Error {}

export function approvedJobs(jobIds: string[], available: Listing[]) {
  if (!jobIds.length || jobIds.length > PAID_DAILY_CAP) throw new QueueError("Select 1 to 10 jobs")
  const byId = new Map(available.map(job => [job.id, job]))
  return Array.from(new Set(jobIds), id => {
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
}

export function queueDecision`],['"'export function secretMatches',"'`export function screeningAnswer(run: {
  status: string; stopReason: string | null; pendingQuestion: string | null; proof: unknown
}, question: unknown, value: unknown) {
  const proof = validateWorkerOutcome(run.proof)
  if (run.status !== "paused" || run.stopReason !== "question" || !run.pendingQuestion ||
      run.pendingQuestion !== question || proof?.state !== "paused" || proof.pending.kind !== "question" ||
      proof.pending.text !== question || typeof value !== "string") return null
  const answer = value.trim()
  if (!answer || /password|passcode|'"\\\\botp\\\\b|one[- ]time|verification code|captcha/i.test(run.pendingQuestion)) return null
  const options = proof.pending.options
  if (options && options.filter(option => option === answer).length "'!== 1) return null
  return answer
}

export function secretMatches`],['"'.slice(0, 30) }',' }'])
change(paid+\"server.ts\",['import { and, desc, eq, gte, inArray, sql }','import { desc, eq, sql }'],['import { officialBoard, type Listing }','import type { Listing }'],['demoSubscription, isPaidActive, isOfficialBoardJob, jobKey,','approvedJobs, demoSubscription, isPaidActive, PAID_DAILY_CAP, QueueError,'],[/  const \\{ jobs: available \\}[\\s\\S]*?(?=\\n\\}\\n\\nexport async function storeJobs)/,"'`  if (!entitlement.active) throw new QueueError("Paid plan is not active")
  const { jobs } = await currentJobs()
  const selected = approvedJobs(jobIds, jobs)
  const [profile] = await db.select({ ready: sql<boolean>'"\\"'`coalesce(length(${'"'"'${profiles.resumeData}'"'}), 0) > 0\\"'` })
    .from(profiles).where(eq(profiles.userId, userId)).limit(1)
  if (!profile?.ready) throw new QueueError("Upload your resume and save it to your account before approving jobs")

  // Neon batches run in one transaction. Lock first so the following statement
  // sees the last approval'"'s committed counts even when two tabs race.
  const [, result] = await db.batch([
    db.select({ id: users.id }).from(users).where(eq(users.id, userId)).for(\"update\"),
    db.execute<{ used: number; fresh: number; queued: number }>(sql\\"'`
      WITH prior AS (
        SELECT * FROM application_run WHERE "userId" = ${'"'"'${userId}'"'}
      ), fresh AS (
        SELECT j.* FROM jsonb_populate_recordset(NULL::application_run, "'${'"'"'${JSON.stringify(selected)}'"'}::jsonb) j
        WHERE NOT EXISTS (SELECT 1 FROM prior p WHERE p.\"jobKey\" = j.\"jobKey\"
          OR p.\"jobId\" = j.\"jobId\" OR p.\"applyUrl\" = j.\"applyUrl\")
        AND NOT EXISTS (SELECT 1 FROM tracker_entry t WHERE t.\"userId\" = "'${'"'"'${userId}'"'}
          AND t.\"jobId\" = j.\"jobId\" AND t.status = 'Applied')
      ), counts AS (
        SELECT count(*)::int AS used, (SELECT count(*)::int FROM fresh) AS fresh
        FROM prior WHERE (\"createdAt\" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date
          = (now() AT TIME ZONE 'Asia/Kolkata')::date
      ), inserted AS (
        INSERT INTO application_run
          (id, \"userId\", \"jobKey\", \"jobId\", source, slug, \"externalId\", company, title, location, \"applyUrl\", skills)
        SELECT id, "'${'"'"'${userId}'"'}, \"jobKey\", \"jobId\", source, slug, \"externalId\", company, title, location, \"applyUrl\", skills
        FROM fresh WHERE (SELECT used + fresh FROM counts) <= "'${'"'"'${PAID_DAILY_CAP}'"'}
        ON CONFLICT DO NOTHING RETURNING id
      )
      SELECT used, fresh, (SELECT count(*)::int FROM inserted) AS queued FROM counts
    \\"'`),
  ])
  const { used, fresh, queued } = result.rows[0]!
  const decision = queueDecision({
    entitled: entitlement.active, requested: selected.length, usedToday: used, alreadyQueued: selected.length - fresh,
  })
  if (!decision.allowed) throw new QueueError(decision.reason)
  return { queued, duplicates: jobIds.length - queued, capacity: decision.capacity - queued }`])
change(api+"paid/queue/route.ts",['"'and, desc, eq','and, desc, eq, sql'],['entitlementFor, savedAnswers','entitlementFor'],['import { isOfficialBoardJob }','import { isOfficialBoardJob, QueueError, screeningAnswer }'],['.orderBy(desc(applicationRuns.createdAt)).limit(50)', '.orderBy(desc(applicationRuns.updatedAt))'],['  const jobIds = Array.isArray(body.jobIds) ? body.jobIds.filter((id): id is string => typeof id === \"string\").slice(0, 10) : []',"'`  const jobIds = body?.jobIds
  if (!Array.isArray(jobIds) || !jobIds.every(id => typeof id === "string" && id)) {
    return NextResponse.json({ error: "Select valid jobs" }, { status: 400 })
  }`],['"'error instanceof Error ? error.message : \"Could not queue applications\"','error instanceof QueueError ? error.message : \"Could not queue applications\"'],[/  const runId = String\\(body.runId[\\s\\S]*?(?=  return NextResponse.json\\(\\{ ok: true \\}\\))/,"'`  const runId = String(body?.runId ?? "")
  const [run] = await db.select().from(applicationRuns).where(and(eq(applicationRuns.id, runId), eq(applicationRuns.userId, user.id))).limit(1)
  const answer = run && screeningAnswer(run, body.question, body.answer)
  if (!run || !answer) return NextResponse.json({ error: "Check the current question and allowed answers." }, { status: 409 })

  // Save only if we still own this exact pause. A lost response or stale
  // browser must never reset a claimed, submitted or unconfirmed run.
  const result = await db.execute(sql'"\\"'`
    WITH resumed AS (
      UPDATE application_run SET status = '"'queued', \"stopReason\" = NULL, \"pendingQuestion\" = NULL,
        \"claimedBy\" = NULL, proof = NULL, \"updatedAt\" = now()
      WHERE id = "'${'"'"'${runId}'"'} AND \"userId\" = "'${'"'"'${user.id}'"'} AND status = 'paused'
        AND \"stopReason\" = 'question' AND \"pendingQuestion\" = "'${'"'"'${run.pendingQuestion}'"'}
        AND proof = "'${'"'"'${JSON.stringify(run.proof)}'"'}::jsonb
      RETURNING \"userId\"
    )
    INSERT INTO saved_answer (id, \"userId\", question, value)
    SELECT "'${'"'"'${crypto.randomUUID()}'"'}, \"userId\", "'${'"'"'${run.pendingQuestion}'"'}, "'${'"'"'${answer}'"'} FROM resumed
    ON CONFLICT (\"userId\", question) DO UPDATE SET value = excluded.value, \"updatedAt\" = now()
    RETURNING id
  \\"'`)
  if (!result.rows.length) return NextResponse.json({ error: "This question has already changed." }, { status: 409 })
`])
change(api+"tracker/route.ts",['"'import { trackerEntries }','import { applicationRuns, trackerEntries }'],[/    const rows = await db.select\\(\\).from\\(trackerEntries\\)[\\s\\S]*?\\}\\)\\n  \\} catch/,"'`    // Confirmed runs already hold the receipt. Project them into the same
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
  } catch`])
write(web+"test/paid.test.ts",read(web+"test/paid.test.ts")+`
test("approval resolves only current server listings and never truncates a batch", async () => {
  const { approvedJobs } = await import("../lib/paid/logic.ts")
  const feed = job({ source: "headcount", slug: "india", id: "headcount/india/9", linkType: "direct-ats" })
  const runs = approvedJobs([feed.id, feed.id], [feed])
  assert.equal(runs.length, 1)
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
`)
TASK14
npm run typecheck > .jobsmith/task14/types 2>&1 & types=$!; npm test > .jobsmith/task14/tests 2>&1; echo tests=$?; tail -12 .jobsmith/task14/tests; wait $types; echo typecheck=$?; diff -u .jobsmith/task14/baseline .jobsmith/task14/types | head -60' in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc "npm root -g; cat apps/web/lib/paid/server.ts | sed -n '103,165p'; cat apps/web/app/api/paid/queue/route.ts; cat apps/web/app/api/tracker/route.ts | head -28; cat .jobsmith/task14/types | grep -vE '2307|7006|7031'; cat .jobsmith/task14/tests | tail -12; which psql; ls /Applications | grep -E 'Docker|Postgres'; ls -la .jobsmith/task14/; git diff --check -- . ':"'!bridge'"' " in /Users/mj/Desktop/jobsmith
 succeeded in 115ms:
/Users/mj/.nvm/versions/node/v24.11.0/lib/node_modules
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
import { NextResponse } from "next/server"
import { and, desc, eq, sql } from "drizzle-orm"
import { applicationRuns, currentJobs, currentUser, enqueueJobs, entitlementFor } from "../../../../lib/paid/server"
import { isOfficialBoardJob, QueueError, screeningAnswer } from "../../../../lib/paid/logic"
import { getDb } from "../../../../lib/db"
import { checkoutMode, queueReady } from "../../../../lib/paid/readiness"
export const runtime = "nodejs"
export async function GET() {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  const entitlement = await entitlementFor(user.id), db = getDb()
  let runs: unknown[] = []
  if (db) { try { runs = await db.select().from(applicationRuns).where(eq(applicationRuns.userId, user.id)).orderBy(desc(applicationRuns.updatedAt)) } catch { /* migration pending */ } }
  const { jobs } = await currentJobs()
  return NextResponse.json({ entitlement, queueReady: queueReady(), checkoutMode: checkoutMode(), runs, totalJobs: jobs.length, jobs: jobs.filter(isOfficialBoardJob) })
}
export async function POST(request: Request) {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  if (!queueReady()) return NextResponse.json({ error: "The agent queue is disabled" }, { status: 503 })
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

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web


> typecheck
> tsc --noEmit

✔ HTTP errors expose retry guidance without echoing secrets or retrying (1.385919ms)
✔ a bad response after a charge counts the records and never follows another page (1.23438ms)
✔ remote feed rows normalize to India-eligible developer jobs (21.081625ms)
✔ foreign junior jobs are kept and counted, senior and core-Java removed transparently (7.607879ms)
ℹ tests 110
ℹ suites 0
ℹ pass 98
ℹ fail 0
ℹ cancelled 0
ℹ skipped 12
ℹ todo 0
ℹ duration_ms 4452.679449
total 288
drwxr-xr-x  9 mj  staff     288 Dec 29 13:45 .
drwxr-xr-x  6 mj  staff     192 Dec 29 13:43 ..
drwxr-xr-x  5 mj  staff     160 Dec 29 13:43 apps
-rw-r--r--  1 mj  staff    4335 Dec 29 13:44 baseline
-rw-r--r--  1 mj  staff  115921 Dec 29 13:43 package-lock.json
-rw-r--r--  1 mj  staff     529 Dec 29 13:43 package.json
drwxr-xr-x  6 mj  staff     192 Dec 29 13:43 packages
-rw-r--r--  1 mj  staff   10882 Dec 29 13:50 tests
-rw-r--r--  1 mj  staff      96 Dec 29 13:50 types

 succeeded in 11583ms:
tests=0
✔ HTTP errors expose retry guidance without echoing secrets or retrying (1.385919ms)
✔ a bad response after a charge counts the records and never follows another page (1.23438ms)
✔ remote feed rows normalize to India-eligible developer jobs (21.081625ms)
✔ foreign junior jobs are kept and counted, senior and core-Java removed transparently (7.607879ms)
ℹ tests 110
ℹ suites 0
ℹ pass 98
ℹ fail 0
ℹ cancelled 0
ℹ skipped 12
ℹ todo 0
ℹ duration_ms 4452.679449
typecheck=2
--- .jobsmith/task14/baseline	2026-12-29 13:44:52.000000000 +0530
+++ .jobsmith/task14/types	2026-12-29 13:50:14.000000000 +0530
@@ -6,17 +6,16 @@
 > typecheck
 > tsc --noEmit
 
-app/api/agent/claim/route.ts(2,55): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
+app/api/agent/claim/route.ts(2,59): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 app/api/agent/complete/route.ts(2,25): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 app/api/billing/verify/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 app/api/billing/webhook/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 app/api/cron/daily-digest/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 app/api/cron/refresh-jobs/route.ts(1,22): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 app/api/digest/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
-app/api/paid/queue/route.ts(2,31): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
+app/api/paid/queue/route.ts(2,36): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 app/api/profile/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 app/api/tracker/route.ts(2,25): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
-app/api/tracker/route.ts(13,69): error TS7006: Parameter 'row' implicitly has an 'any' type.
 app/profile/page.tsx(1,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 auth.ts(1,22): error TS2307: Cannot find module 'next-auth' or its corresponding type declarations.
 auth.ts(2,20): error TS2307: Cannot find module 'next-auth/providers/google' or its corresponding type declarations.
@@ -41,8 +40,7 @@
 lib/db/schema.ts(122,4): error TS7006: Parameter 'table' implicitly has an 'any' type.
 lib/db/schema.ts(133,4): error TS7006: Parameter 'table' implicitly has an 'any' type.
 lib/db/schema.ts(150,4): error TS7006: Parameter 'table' implicitly has an 'any' type.
-lib/paid/server.ts(1,50): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
-lib/paid/server.ts(115,45): error TS7006: Parameter 'run' implicitly has an 'any' type.
+lib/paid/server.ts(1,31): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 npm error Lifecycle script `typecheck` failed with error:
 npm error code 2
 npm error path /Users/mj/Desktop/jobsmith/apps/web

exec
/bin/bash -lc "node --input-type=module <<'JS'
import {createRequire} from 'node:module'
import fs from 'node:fs'
const require=createRequire(process.execPath)
const c=require('../lib/node_modules/npm/node_modules/cacache')
const key=\"make-fetch-happen:request-cache:https://registry.npmjs.org/drizzle-orm/-/drizzle-orm-0.41.0.tgz\"
const v=await c.get(process.env.HOME+'/.npm/_cacache',key)
console.log(v.data.length)
fs.writeFileSync(\".jobsmith/task14/orm.tgz\",v.data)
JS
if test -f .jobsmith/task14/orm.tgz; then tar -xzf .jobsmith/task14/orm.tgz -C .jobsmith/task14; fi
ls .jobsmith/task14/package/neon-http 2>/dev/null; cat .jobsmith/task14/types | grep -vE '2307|7006|7031'; cat apps/web/app/dashboard/paid-panel.tsx | tail -112; cat apps/web/lib/paid/logic.ts | tail -86" in /Users/mj/Desktop/jobsmith
 succeeded in 895ms:
1137098
tar: Failed to set default locale
driver.cjs
driver.cjs.map
driver.d.cts
driver.d.ts
driver.js
driver.js.map
index.cjs
index.cjs.map
index.d.cts
index.d.ts
index.js
index.js.map
migrator.cjs
migrator.cjs.map
migrator.d.cts
migrator.d.ts
migrator.js
migrator.js.map
session.cjs
session.cjs.map
session.d.cts
session.d.ts
session.js
session.js.map

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web


> typecheck
> tsc --noEmit

npm error Lifecycle script `typecheck` failed with error:
npm error code 2
npm error path /Users/mj/Desktop/jobsmith/apps/web
npm error workspace @jobsmith/web
npm error location /Users/mj/Desktop/jobsmith/apps/web
npm error command failed
npm error command sh -c tsc --noEmit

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
            Queue {selected.length || ""} approved application{selected.length === 1 ? "" : "s"}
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
                    <input className="field mt-0 flex-1" aria-label={run.pendingQuestion} placeholder="Your answer" value={answers[run.id] ?? ""}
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
export function approvedJobs(jobIds: string[], available: Listing[]) {
  if (!jobIds.length || jobIds.length > PAID_DAILY_CAP) throw new QueueError("Select 1 to 10 jobs")
  const byId = new Map(available.map(job => [job.id, job]))
  return Array.from(new Set(jobIds), id => {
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
    return { allowed: false, reason: `Paid allows ${PAID_DAILY_CAP} applications per day; ${capacity} remain today`, capacity }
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

exec
/bin/bash -lc "cat > .jobsmith/task14/partial.json <<'JSON'
{\"extends\":\"../../apps/web/tsconfig.json\",\"compilerOptions\":{\"paths\":{\"drizzle-orm\":[\"./package/index.d.ts\"],\"drizzle-orm/*\":[\"./package/*/index.d.ts\"]}}}
JSON
node_modules/.bin/tsc -p .jobsmith/task14/partial.json > .jobsmith/task14/partial.log; cat .jobsmith/task14/partial.log; ls .jobsmith/task14/package/neon-http; cat .jobsmith/task14/package/neon-http/session.js | sed -n '38,124p'" in /Users/mj/Desktop/jobsmith
 succeeded in 5257ms:
apps/web/auth.ts(1,22): error TS2307: Cannot find module 'next-auth' or its corresponding type declarations.
apps/web/auth.ts(2,20): error TS2307: Cannot find module 'next-auth/providers/google' or its corresponding type declarations.
apps/web/auth.ts(3,20): error TS2307: Cannot find module 'next-auth/providers/github' or its corresponding type declarations.
apps/web/auth.ts(4,25): error TS2307: Cannot find module 'next-auth/providers/credentials' or its corresponding type declarations.
apps/web/auth.ts(5,32): error TS2307: Cannot find module '@auth/drizzle-adapter' or its corresponding type declarations.
apps/web/auth.ts(23,21): error TS7006: Parameter 'credentials' implicitly has an 'any' type.
apps/web/auth.ts(47,11): error TS7031: Binding element 'token' implicitly has an 'any' type.
apps/web/auth.ts(47,18): error TS7031: Binding element 'user' implicitly has an 'any' type.
apps/web/auth.ts(51,15): error TS7031: Binding element 'session' implicitly has an 'any' type.
apps/web/auth.ts(51,24): error TS7031: Binding element 'token' implicitly has an 'any' type.
apps/web/drizzle.config.ts(1,30): error TS2307: Cannot find module 'drizzle-kit' or its corresponding type declarations.
apps/web/lib/db/index.ts(1,22): error TS2307: Cannot find module '@neondatabase/serverless' or its corresponding type declarations.
apps/web/lib/db/schema.ts(4,41): error TS2307: Cannot find module 'next-auth/adapters' or its corresponding type declarations.
driver.cjs
driver.cjs.map
driver.d.cts
driver.d.ts
driver.js
driver.js.map
index.cjs
index.cjs.map
index.d.cts
index.d.ts
index.js
index.js.map
migrator.cjs
migrator.cjs.map
migrator.d.cts
migrator.d.ts
migrator.js
migrator.js.map
session.cjs
session.cjs.map
session.d.cts
session.d.ts
session.js
session.js.map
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

exec
/bin/bash -lc "cat apps/web/lib/profile/extract.ts | head -26; cat apps/agent/src/run.ts; cat apps/agent/src/queue-worker.ts | head -63; cat apps/web/lib/paid/logic.ts | head -35; git diff --numstat -- . ':"'!bridge'"'" in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
import { inflateRawSync, inflateSync } from "node:zlib"

function decodePdfString(value: string) {
  return value.replace(/\\([nrtbf()\\])/g, (_, char: string) =>
    ({ n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", "(": "(", ")": ")", "\\": "\\" }[char] ?? char))
    .replace(/\\([0-7]{1,3})/g, (_, octal: string) => String.fromCharCode(parseInt(octal, 8)))
}

export function extractPdfText(buffer: Buffer) {
  const source = buffer.toString("latin1")
  const chunks: string[] = []
  const streamPattern = /stream\r?\n([\s\S]*?)\r?\nendstream/g
  for (const match of source.matchAll(streamPattern)) {
    const raw = Buffer.from(match[1] ?? "", "latin1")
    let content = ""
    for (const inflate of [inflateSync, inflateRawSync]) {
      try { content = inflate(raw).toString("latin1"); break } catch { /* try next */ }
    }
    if (!content) content = match[1] ?? ""
    for (const text of content.matchAll(/\((?:\\.|[^()\\])*\)\s*Tj/g)) {
      chunks.push(decodePdfString(text[0].slice(1, text[0].lastIndexOf(")"))))
    }
    for (const array of content.matchAll(/\[([\s\S]*?)\]\s*TJ/g)) {
      const parts = [...(array[1] ?? "").matchAll(/\((?:\\.|[^()\\])*\)/g)]
        .map(part => decodePdfString(part[0].slice(1, -1)))
      if (parts.length) chunks.push(parts.join(""))
import { DatabaseSync } from "node:sqlite"
import { ApplicationTracker } from "@jobsmith/core/tracker"
import { paidAnswerProvider } from "@jobsmith/answers"
import { paidResumeProvider } from "@jobsmith/resume"
import { apply } from "./index.ts"

interface Claimed {
  entitlement?: { plan: "free" | "paid"; active: boolean }
  run: {
    id: string; userId: string; jobId: string; source: string; slug: string; externalId: string
    company: string; title: string; location: string; applyUrl: string; skills: string[]
  } | null
  profile?: {
    name?: string; email?: string; phone?: string; skills?: string[]; yearsExperience?: number | null
    resumeFileName?: string; resumeData?: string; resumeMediaType?: string
  } | null
  savedAnswers?: { userId: string; question: string; value: string }[]
}

export type Claim = Claimed & { run: NonNullable<Claimed["run"]> }

async function execute(claimed: Claim) {
  const run = claimed.run
  const profile = claimed.profile ?? {}
  const name = profile.name?.trim() ?? ""
  const [firstName, ...rest] = name.split(/\s+/)
  const resume = profile.resumeData
    ? paidResumeProvider({ userId: run.userId, file: {
        name: profile.resumeFileName || "resume.pdf",
        mediaType: profile.resumeMediaType || "application/pdf",
        bytes: Buffer.from(profile.resumeData, "base64"),
      } })
    : paidResumeProvider(null)
  const tracker = new ApplicationTracker(new DatabaseSync(":memory:"))
  const proof = await apply({
    jobId: run.jobId,
    job: {
      source: run.source as never, slug: run.slug, externalId: run.externalId, company: run.company,
      title: run.title, location: run.location, description: "", skills: run.skills, applyUrl: run.applyUrl,
    },
    profile: {
      userId: run.userId, skills: profile.skills ?? [], yearsExperience: profile.yearsExperience ?? undefined,
      fullName: name || undefined, firstName: firstName || undefined,
      lastName: rest.join(" ") || undefined, email: profile.email || undefined, phone: profile.phone || undefined,
    },
    saved: claimed.savedAnswers ?? [],
  }, {
    tracker,
    entitlement: async () => claimed.entitlement ?? null,
    resume,
    answer: paidAnswerProvider,
  })
  const { runId: _localRunId, userId: _userId, jobId: _jobId, ...outcome } = proof
  return outcome
}

if (import.meta.main) {
  let payload = ""
  process.stdin.setEncoding("utf8")
  for await (const chunk of process.stdin) payload += chunk
  process.stdout.write(JSON.stringify(await execute(JSON.parse(payload))))
}
import { spawn } from "node:child_process"
import { setTimeout as sleep } from "node:timers/promises"
import type { Outcome } from "@jobsmith/core/tracker"
import type { Claim } from "./run.ts"

export function config(env: NodeJS.ProcessEnv) {
  const secret = env.AGENT_WORKER_SECRET?.trim()
  if (!secret) throw new Error("AGENT_WORKER_SECRET is required")
  const url = URL.parse(env.JOBSMITH_URL ?? "")
  if (!url || url.protocol !== "https:" || url.username || url.password || url.href !== url.origin + "/")
    throw new Error("JOBSMITH_URL must be the HTTPS queue origin")
  return { secret, baseUrl: url.origin }
}

// A transient user service accounts for the entire Chromium process tree.
// Only stdin carries the claim. The queue secret stays in the supervisor.
export const limits = ["MemoryMax=1G", "MemorySwapMax=0", "RuntimeMaxSec=120", "TimeoutStopSec=5", "OOMPolicy=kill"]
export function isolated(claim: Claim): Promise<Outcome> {
  return runChild(claim, true)
}

// Railway has no systemd user bus. Run the same short-lived entry point
// directly, passing only browser runtime settings and the single claim.
export function containerRun(claim: Claim): Promise<Outcome> {
  return runChild(claim, false)
}

function runChild(claim: Claim, systemd: boolean): Promise<Outcome> {
  return new Promise((resolve, reject) => {
    const script = import.meta.dirname + "/run.ts"
    const { HOME, PATH, TMPDIR, PLAYWRIGHT_BROWSERS_PATH, LD_LIBRARY_PATH } = process.env
    const child = systemd
      ? spawn("systemd-run", ["--user", "--pipe", "--quiet", "--wait", "--collect",
          ...limits.map(value => "--property=" + value), process.execPath, script],
          { stdio: ["pipe", "pipe", "ignore"] })
      : spawn(process.execPath, [script], {
          env: { HOME, PATH, TMPDIR, PLAYWRIGHT_BROWSERS_PATH, LD_LIBRARY_PATH },
          timeout: 120_000, killSignal: "SIGKILL", stdio: ["pipe", "pipe", "ignore"],
        })
    let output = ""
    child.stdout.on("data", chunk => { output += chunk })
    child.on("error", reject)
    child.stdin.on("error", () => {}) // early termination is handled on close
    child.stdin.end(JSON.stringify(claim))
    child.on("close", code => {
      if (code !== 0) return reject(new Error("Run stopped"))
      try { resolve(JSON.parse(output)) } catch { reject(new Error("Missing proof")) }
    })
  })
}

export async function poll(options: ReturnType<typeof config>, signal: AbortSignal,
  execute = isolated, fetchFn = fetch, log = console.log, loop = true) {
  const workerId = crypto.randomUUID()
  const active = new Map<string, Promise<void>>()
  let lastClaim: string | null = null
  let lastOutcome: string | null = null
  let lastPoll: string | null = null
  const status = (event: string) => log(JSON.stringify({ event, lastPoll, lastClaim, lastOutcome, active: active.size }))
  async function post(path: string, data: object) {
    const response = await fetchFn(options.baseUrl + "/api/agent/" + path, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(15_000),
      headers: { "content-type": "application/json", "x-agent-secret": options.secret },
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
2	19	apps/agent/src/index.ts
21	4	apps/agent/src/queue-worker.ts
10	0	apps/agent/test/queue.test.ts
1	0	apps/web/.env.example
3	2	apps/web/app/api/agent/claim/route.ts
1	1	apps/web/app/api/billing/order/route.ts
1	1	apps/web/app/api/billing/verify/route.ts
1	1	apps/web/app/api/billing/webhook/route.ts
34	16	apps/web/app/api/paid/queue/route.ts
12	3	apps/web/app/api/tracker/route.ts
86	41	apps/web/app/dashboard/paid-panel.tsx
15	13	apps/web/app/jobs/board.tsx
1	28	apps/web/app/jobs/data.ts
21	16	apps/web/app/page.tsx
3	3	apps/web/app/privacy/page.tsx
3	1	apps/web/app/profile/page.tsx
2	2	apps/web/app/profile/profile-flow.tsx
2	2	apps/web/app/terms/page.tsx
46	29	apps/web/lib/paid/logic.ts
12	0	apps/web/lib/paid/readiness.ts
58	34	apps/web/lib/paid/server.ts
66	0	apps/web/test/paid.test.ts
2	0	packages/core/src/index.ts
1	40	packages/sources/src/headcount-links.ts
10	1	railway.json

exec
/bin/bash -lc "head -44 apps/web/lib/profile/profile.ts; cat apps/web/lib/profile/profile.ts | sed -n '102,138p'; cat apps/web/test/profile.test.ts | head -70; cat .jobsmith/task14/package/neon-http/session.d.ts | grep -C3 QueryResult; cat apps/web/lib/paid/server.ts | head -14; cat apps/agent/Dockerfile; git status --short --untracked-files=all | tail -20; ls /private/tmp/jobsmith-agent.RlsgikjN/ | head; command -v podman || true" in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
export interface CandidateProfile {
  name: string
  headline: string
  email: string
  phone: string
  location: string
  yearsExperience: number | null
  skills: string[]
  links: string[]
  summary: string
  education: string
  targetRoles: string[]
  preferredCities: string[]
  workMode: string
  expectedCtc: string
  availability: string
  workAuthorization: string
  resumeFileName: string
  resumeText: string
  resumeData?: string
  resumeMediaType?: string
}

export const emptyProfile: CandidateProfile = {
  name: "", headline: "", email: "", phone: "", location: "",
  yearsExperience: null, skills: [], links: [], summary: "", education: "",
  targetRoles: [], preferredCities: [], workMode: "Any", expectedCtc: "",
  availability: "Immediate", workAuthorization: "India", resumeFileName: "", resumeText: "",
}

const skillAliases: Record<string, string[]> = {
  "JavaScript": ["javascript", "js", "ecmascript"],
  "TypeScript": ["typescript", "ts"],
  "React": ["react", "react.js", "reactjs"],
  "Next.js": ["next.js", "nextjs", "next js"],
  "Node.js": ["node.js", "nodejs", "node js", "node"],
  "Express": ["express", "express.js", "expressjs"],
  "HTML": ["html", "html5"], "CSS": ["css", "css3"],
  "Tailwind CSS": ["tailwind", "tailwindcss", "tailwind css"],
  "Python": ["python"], "Java": ["java"], "Spring Boot": ["spring boot", "springboot"],
  "C++": ["c++", "cpp"], "C#": ["c#", "csharp"], "Go": ["golang", "go"],
  "SQL": ["sql"], "PostgreSQL": ["postgresql", "postgres"],
  "MySQL": ["mysql"], "MongoDB": ["mongodb", "mongo"],
  "Redis": ["redis"], "AWS": ["aws", "amazon web services"],
export function parseResumeText(text: string, fileName = ""): CandidateProfile {
  const clean = text.replace(/\r/g, "").replace(/[ \t]+/g, " ").trim()
  const lines = clean.split("\n").map(line => line.trim()).filter(Boolean)
  const email = firstMatch(clean, /([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/i)
  const phone = firstMatch(clean, /(\+?91[\s-]?[6-9]\d{9}|\b[6-9]\d{9}\b)/)
  const links = [...new Set((clean.match(/(?:https?:\/\/|www\.)[^\s),]+|(?:github|linkedin)\.com\/[^\s),]+/gi) ?? [])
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

import assert from "node:assert/strict"
import test from "node:test"
import { deflateRawSync } from "node:zlib"
import { extractDocxText, extractPdfText } from "../lib/profile/extract.ts"
import { parseResumeText, sanitizeProfile, scoreJob } from "../lib/profile/profile.ts"

test("resume parser extracts contact, skills, links and experience", () => {
  const profile = parseResumeText(`
    Mayank Jangid
    Full Stack Developer
    Gurugram, India · mayank@example.com · +91 9876543210
    github.com/example
    1 year of experience building React.js, Next.js, TypeScript, Node.js and PostgreSQL apps.
    BCA, Lucky Institute of Professional Studies
  `, "resume.txt")
  assert.equal(profile.name, "Mayank Jangid")
  assert.equal(profile.email, "mayank@example.com")
  assert.equal(profile.yearsExperience, 1)
  assert.deepEqual(profile.skills, ["TypeScript", "React", "Next.js", "Node.js", "PostgreSQL", "Git"])
  assert.match(profile.links[0] ?? "", /github\.com/)
})

test("profile sanitizer bounds fields and canonicalizes skills", () => {
  const profile = sanitizeProfile({ name: " A ", skills: ["react.js", "React", "Node"], yearsExperience: 99 })
  assert.equal(profile.name, "A")
  assert.deepEqual(profile.skills, ["React", "Node.js"])
  assert.equal(profile.yearsExperience, 50)
})

test("job re-score explains matched and missing skills with aliases", () => {
  assert.deepEqual(scoreJob(["React.js", "Node"], { skills: ["React", "Node.js", "Python"] }), {
    matchedSkills: ["React", "Node.js"], missingSkills: ["Python"], score: 67,
  })
})

test("PDF text extraction reads compressed text streams", () => {
  const stream = deflateRawSync(Buffer.from("BT (React Developer) Tj (TypeScript) Tj ET"))
  const pdf = Buffer.concat([Buffer.from("%PDF-1.4\nstream\n"), stream, Buffer.from("\nendstream")])
  assert.match(extractPdfText(pdf), /React Developer/)
})

test("DOCX text extraction reads document.xml", () => {
  const xml = Buffer.from("<w:document><w:p><w:r><w:t>Node.js Developer</w:t></w:r></w:p></w:document>")
  const compressed = deflateRawSync(xml)
  const name = Buffer.from("word/document.xml")
  const local = Buffer.alloc(30)
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8)
  local.writeUInt32LE(compressed.length, 18); local.writeUInt32LE(xml.length, 22)
  local.writeUInt16LE(name.length, 26)
  const central = Buffer.alloc(46)
  central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(8, 10)
  central.writeUInt32LE(compressed.length, 20); central.writeUInt32LE(xml.length, 24)
  central.writeUInt16LE(name.length, 28)
  const centralOffset = local.length + name.length + compressed.length
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10)
  end.writeUInt32LE(central.length + name.length, 12); end.writeUInt32LE(centralOffset, 16)
  const docx = Buffer.concat([local, name, compressed, central, name, end])
  assert.equal(extractDocxText(docx), "Node.js Developer")
})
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
--
export interface NeonHttpSessionOptions {
    logger?: Logger;
}
export declare class NeonHttpSession<TFullSchema extends Record<string, unknown>, TSchema extends TablesRelationalConfig> extends PgSession<NeonHttpQueryResultHKT, TFullSchema, TSchema> {
    private client;
    private schema;
    private options;
--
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
FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/agent/package.json apps/agent/
COPY packages/core/package.json packages/core/
COPY packages/answers/package.json packages/answers/
COPY packages/resume/package.json packages/resume/
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN npm ci --workspace @jobsmith/agent --omit=dev && \
    node node_modules/playwright/cli.js install --with-deps --only-shell chromium
COPY apps/agent/src apps/agent/src
COPY packages/core/src packages/core/src
COPY packages/answers/src packages/answers/src
COPY packages/resume/src packages/resume/src
USER node
CMD ["node", "apps/agent/src/queue-worker.ts", "--loop", "--container"]
 M apps/web/app/api/tracker/route.ts
 M apps/web/app/dashboard/paid-panel.tsx
 M apps/web/app/jobs/board.tsx
 M apps/web/app/jobs/data.ts
 M apps/web/app/page.tsx
 M apps/web/app/privacy/page.tsx
 M apps/web/app/profile/page.tsx
 M apps/web/app/profile/profile-flow.tsx
 M apps/web/app/terms/page.tsx
 M apps/web/lib/paid/logic.ts
 M apps/web/lib/paid/readiness.ts
 M apps/web/lib/paid/server.ts
 M apps/web/test/paid.test.ts
 M bridge/RESULT.md
 M packages/core/src/index.ts
 M packages/sources/src/headcount-links.ts
 M railway.json
?? apps/agent/Dockerfile
?? apps/web/app/api/billing/demo/route.ts
?? packages/core/src/official.ts
node_modules

exec
/bin/bash -lc 'mkdir -p .jobsmith/task14/image; cp package*.json .jobsmith/task14/image; for p in apps/agent packages/answers packages/resume packages/core; do mkdir -p ".jobsmith/task14/image/$p"; cp "$p/package.json" ".jobsmith/task14/image/$p"; done; cd .jobsmith/task14/image; npm ci --dry-run --workspace @jobsmith/agent --omit=dev --offline --no-audit --no-fund --ignore-scripts' in /Users/mj/Desktop/jobsmith
 succeeded in 489ms:
add @jobsmith/resume undefined
add @jobsmith/core undefined
add @jobsmith/answers undefined
add @jobsmith/agent undefined
add postgres 3.4.7
add playwright-core 1.57.0
add playwright 1.57.0
add fsevents 2.3.2

added 8 packages in 447ms

exec
/bin/bash -lc "cat apps/web/lib/profile/extract.ts | tail -16; cat apps/web/app/api/billing/demo/route.ts; cat apps/agent/src/index.ts | sed -n '85,146p'; cat apps/web/lib/paid/readiness.ts" in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
        .replace(/<[^>]+>/g, "")
        .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"').replace(/&apos;/g, "'").trim()
    }
    offset += 46 + nameLength + extraLength + commentLength
  }
  throw new Error("DOCX document text not found")
}

export function extractResumeText(buffer: Buffer, fileName: string) {
  const lower = fileName.toLowerCase()
  if (lower.endsWith(".txt") || lower.endsWith(".md")) return buffer.toString("utf8")
  if (lower.endsWith(".pdf")) return extractPdfText(buffer)
  if (lower.endsWith(".docx")) return extractDocxText(buffer)
  throw new Error("Upload a PDF, DOCX or TXT resume")
}
import { NextResponse } from "next/server"
import { demoPaymentReady } from "../../../../lib/paid/readiness"
import { activateDemo, currentUser } from "../../../../lib/paid/server"

export const runtime = "nodejs"

export async function POST(request: Request) {
  if (!demoPaymentReady()) return NextResponse.json({ error: "Demo payment (test mode) is disabled." }, { status: 403 })
  const user = await currentUser()
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json" ||
      (await request.json().catch(() => null))?.confirmDemo !== true) {
    return NextResponse.json({ error: "Confirm demo payment (test mode)." }, { status: 400 })
  }
  try {
    const currentPeriodEnd = await activateDemo(user.id)
    if (!currentPeriodEnd) return NextResponse.json({ error: "Paid is already active or demo payment is unavailable." }, { status: 409 })
    return NextResponse.json({ mode: "demo", amountCharged: 0, plan: "paid", currentPeriodEnd })
  } catch {
    return NextResponse.json({ error: "Could not activate demo access. Try again later." }, { status: 503 })
  }
}
    const browser = getBrowser ? await getBrowser() : await chromium.launch()
    if (!getBrowser) ownedBrowser = browser
    context = await browser.newContext({ serviceWorkers: "block", offline: !!serveOffline })
    context.setDefaultTimeout(10_000)
    await context.routeWebSocket("**/*", socket => socket.close())
    await context.route("**/*", async route => {
      const req = route.request()
      if (new URL(req.url()).origin !== url.origin || (!attempted && req.method() !== "GET")) {
        return route.abort()
      }
      if (serveOffline) return serveOffline(route)
      // Playwright's continue() follows redirects without routing each hop.
      try {
        const response = await route.fetch({ maxRedirects: 0, timeout: 15_000 })
        if (response.status() >= 300 && response.status() < 400) await route.abort()
        else await route.fulfill({ response })
      } catch {
        await route.abort().catch(() => {})
      }
    })
    stage = "loading or filling the application form"
    const page = await context.newPage()
    await restrictTabs(context, page)
    const prepared = await prepare(page, url, request, deps)
    if (prepared.state !== "ready") return prepared
    if (await page.evaluate(receipt, url.origin)) {
      return { state: "failed", reason: "Receipt visible before submission." }
    }
    // From this boundary even a lost browser connection could mean a successful click.
    attempted = true
    const result = await page.evaluate(inspect, {
      url: url.href, form: prepared.form, values: prepared.values,
    })
    if (result.kind === "paused") return { state: "paused", pending: result.pending }
    const handle = await page.waitForFunction(receipt, url.origin, { timeout: 4_000 })
    const confirmation = await handle.jsonValue()
    return confirmation ? { state: "submitted", confirmation } : uncertain
  } catch {
    // Browser errors may include answers, paths or page contents.
    return attempted ? uncertain : { state: "failed", reason: "Error " + stage + "." }
  } finally {
    await context?.close().catch(() => {})
    await ownedBrowser?.close().catch(() => {})
  }
}

export async function apply(request: Application, deps: Dependencies): Promise<Proof> {
  const key = { userId: request.profile.userId, jobId: request.jobId }
  const { tracker } = deps
  if (!key.userId.trim() || !key.jobId.trim()) return tracker.reject(key, "Missing user or canonical job ID.")
  let entitlement: Parameters<PlanGate>[0]
  try {
    entitlement = await deps.entitlement(key.userId)
  } catch {
    entitlement = null
  }
  const decision = planGate(entitlement, "autoApply")
  if (!decision.allowed) return tracker.reject(key, decision.reason)
  const url = officialBoard(request.job)?.url
  if (!url) return tracker.reject(key, "Unapproved application URL.")
  const id = tracker.claim(key)
  if (!id) return tracker.reject(key, "Duplicate application blocked.")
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

exec
/bin/bash -lc "node --input-type=module <<'TASK14'
import {readFileSync,writeFileSync,mkdirSync} from \"node:fs\"
import {dirname} from \"node:path\"
const read=p=>readFileSync(p,\"utf8\")
const write=(p,s)=>{mkdirSync(dirname(p),{recursive:true});writeFileSync(p,s)}
const change=(p,...pairs)=>{let s=read(p); for(const [a,b] of pairs){let v=s.replace(a,b);if(v===s)throw Error(p+\" missing \"+a);s=v}write(p,s)}
const web=\"apps/web/\",agent=\"apps/agent/\",app=web+\"app/\",api=app+\"api/\",paid=web+\"lib/paid/\"
const demo=api+\"billing/demo/route.ts\"
write(paid+\"demo.ts\","'`import { demoPaymentReady } from "./readiness.ts"

export async function demoCheckout(request: Request, dependencies: {
  currentUser: () => Promise<{ id: string } | null>
  activateDemo: (id: string) => Promise<Date | null>
}, env: Partial<NodeJS.ProcessEnv> = process.env) {
  const { currentUser, activateDemo } = dependencies
`+read(demo).slice(read(demo).indexOf("  if (!demoPaymentReady")).replace("demoPaymentReady()", "demoPaymentReady(env)").replaceAll("NextResponse.json","Response.json"))
write(demo,`import { demoCheckout } from "../../../../lib/paid/demo"
import { activateDemo, currentUser } from "../../../../lib/paid/server"

export const runtime = "nodejs"

export function POST(request: Request) {
  return demoCheckout(request, { currentUser, activateDemo })
}
`)
write(web+"test/paid.test.ts",read(web+"test/paid.test.ts")+`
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
`)
change("package.json",['"'    \"worker\":','    \"test:paid\": \"REQUIRE_PLAYWRIGHT=true node --test --test-name-pattern=controlled apps/agent/test/agent.test.ts\",\\n    \"worker\":'])
change(agent+\"src/run.ts\",['import { apply }','import { apply, type Dependencies }'],['applyUrl: string; skills: string[]','applyUrl: string; skills: readonly string[]'],['async function execute(claimed: Claim) {',"'`export async function execute(claimed: Claim, offline?: Required<Pick<Dependencies, "serveOffline" | "getBrowser">>) {`],['"'  const tracker = new ApplicationTracker(new DatabaseSync(\":memory:\"))','  const db = new DatabaseSync(\":memory:\")\\n  const tracker = new ApplicationTracker(db)'],['    tracker,','    tracker, ...offline,'],['  })\\n  const { runId:', '  }).finally(() => db.close())\\n  const { runId:'])
change(agent+\"test/agent.test.ts\",['browser = await chromium.launch()', 'browser = await chromium.launch({ executablePath: process.env.TEST_CHROMIUM_EXECUTABLE || undefined })'],['if (process.env.GITHUB_ACTIONS === \"true\")','if (process.env.GITHUB_ACTIONS === \"true\" || process.env.REQUIRE_PLAYWRIGHT === \"true\")'])
write(agent+\"test/agent.test.ts\",read(agent+\"test/agent.test.ts\")+"'`
test("controlled queue goes from matched resume through a question to one confirmed submission", async t => {
  const { poll } = await import("../src/queue-worker.ts")
  const { execute } = await import("../src/run.ts")
  const { parseResumeText, sanitizeProfile } = await import("../../web/lib/profile/profile.ts")
  const { matchedJobs } = await import("../../web/app/jobs/data.ts")
  const { approvedJobs, demoSubscription, isPaidActive, screeningAnswer, validateWorkerOutcome } =
    await import("../../web/lib/paid/logic.ts")
  const text = "Sam Example'"\\\\nsam@example.test\\\\nTypeScript Developer in Bengaluru\"
  const profile = sanitizeProfile({ ...parseResumeText(text, \"resume.txt\"),
    resumeData: Buffer.from(text).toString(\"base64\"), resumeMediaType: \"text/plain\" })
  const job = { ...request.job, source: \"headcount\" as const, slug: \"india\", linkType: \"direct-ats\" as const,
    id: key.jobId, remote: false, skills: [\"TypeScript\", \"Python\"] }
  const [match] = matchedJobs([job], profile.skills)
  assert.equal(match?.score, 50)
  const [approved] = approvedJobs([match"'!.job.id], [job])
  const run = { ...approved!, userId: key.userId }
  assert.equal(run.source, "lever")
  const grant = demoSubscription(run.userId)
  const entitlement = { plan: grant.plan, active: isPaidActive(grant, new Date(), true) }
  assert.equal(entitlement.active, true)
  if (!await hasBrowser(t)) return

  const savedAnswers: { userId: string; question: string; value: string }[] = []
  const history: unknown[] = []
  const posts: string[] = []
  const transport: typeof fetch = async (url, init) => {
    const data = JSON.parse(String(init?.body))
    if (String(url).endsWith("/claim")) return Response.json({ run, profile, entitlement, savedAnswers })
    assert.equal(data.runId, run.id)
    history.push(validateWorkerOutcome(data.outcome))
    return Response.json({ ok: true })
  }
  const cycle = () => poll({ baseUrl: "https://queue.test", secret: "fixture" }, new AbortController().signal,
    claim => execute(claim, {
      getBrowser: async () => browser,
      serveOffline: async route => {
        const req = route.request()
        if (req.url() !== job.applyUrl) return route.abort()
        if (req.method() === "GET") return route.fulfill({ contentType: "text/html", body: '"\\"'`
          <form method="post" enctype="multipart/form-data">
            <label>Full name<input name="name" required></label>
            <label>Email<input type="email" name="email" required></label>
            <label>Resume<input type="file" name="resume" required></label>
            <label>Preferred shift?<select name="shift"><option>Day</option><option>Night</option></select></label>
            <button type="submit">Submit application</button>
          </form>'"\\"'` })
        if (req.method() !== "POST") return route.abort()
        posts.push(req.postDataBuffer()!.toString())
        await route.fulfill({ contentType: "text/html", body: "<main>Application received!</main>" })
      },
    }), transport, () => {}, false)

  await cycle()
  assert.equal(posts.length, 0)
  const question = "Preferred shift?"
  const paused = { state: "paused", pending: { kind: "question", text: question, options: ["Day", "Night"] } }
  assert.deepEqual(history, [paused])
  const answer = screeningAnswer({ status: "paused", stopReason: "question", pendingQuestion: question, proof: history[0] }, question, "Night")
  assert.ok(answer)
  savedAnswers.push({ userId: run.userId, question, value: answer })
  await cycle()
  assert.deepEqual(history, [paused, { state: "submitted", confirmation: "Application received!" }])
  assert.equal(posts.length, 1)
  for (const field of ["Sam Example", "sam@example.test", "resume.txt", "Night"]) assert.ok(posts[0]!.includes(field))
  assert.equal(browser.contexts().length, 0)
})
`)
TASK14
npm run typecheck > .jobsmith/task14/types 2>&1 & types=$!; npm test > .jobsmith/task14/tests 2>&1; echo tests=$?; tail -12 .jobsmith/task14/tests; wait $types; echo typecheck=$?; diff -u .jobsmith/task14/baseline .jobsmith/task14/types | head -60' in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc 'TEST_CHROMIUM_EXECUTABLE="$HOME/.cache/puppeteer/chrome-headless-shell/mac-148.0.7778.97/chrome-headless-shell-mac-x64/chrome-headless-shell" npm run test:paid > .jobsmith/task14/controlled.log 2>&1; result=$?; grep -E '"'controlled|exitCode=|ℹ|AssertionError' .jobsmith/task14/controlled.log | cut -c 1-220; exit "'$result' in /Users/mj/Desktop/jobsmith
 exited 1 in 2491ms:
> REQUIRE_PLAYWRIGHT=true node --test --test-name-pattern=controlled apps/agent/test/agent.test.ts
✖ controlled local multipart form pauses, resumes and records the confirmation page (567.61831ms)
✖ controlled queue goes from matched resume through a question to one confirmed submission (468.935081ms)
ℹ tests 2
ℹ suites 0
ℹ pass 0
ℹ fail 2
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 2124.061536
✖ controlled local multipart form pauses, resumes and records the confirmation page (567.61831ms)
  [2m  - [pid=95158] <process did exit: exitCode=null, signal=SIGTRAP>[22m
✖ controlled queue goes from matched resume through a question to one confirmed submission (468.935081ms)
  [2m  - [pid=95159] <process did exit: exitCode=null, signal=SIGTRAP>[22m

exec
/bin/bash -lc "cat .jobsmith/task14/types | head -12; tail -23 .jobsmith/task14/tests; grep -E 'controlled|exitCode=|ℹ|AssertionError' .jobsmith/task14/controlled.log | cut -c 1-180; cat apps/web/lib/paid/demo.ts; git diff --check -- . ':"'!bridge'"'; cat apps/web/app/api/profile/route.ts; cat .jobsmith/task14/partial.json; node_modules/.bin/tsc -p .jobsmith/task14/partial.json > .jobsmith/task14/partial.log; cat .jobsmith/task14/partial.log" in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc 'TEST_CHROMIUM_EXECUTABLE="$HOME/.cache/puppeteer/chrome-headless-shell/mac-148.0.7778.97/chrome-headless-shell-mac-x64/chrome-headless-shell" npm run test:paid' in /Users/mj/Desktop/jobsmith
2026-12-29T08:22:00.843921Z ERROR codex_app_server::bespoke_event_handling: client approval request failed
 exited 1:
2026-12-29T08:22:00.847481Z ERROR codex_core::tools::router: error=exec_command failed: CreateProcess { message: "Rejected(\"approval request failed\")" }
exec
/bin/bash -lc 'npm run build > .jobsmith/task14/build.log 2>&1; result=$?; tail -70 .jobsmith/task14/build.log; exit $result' in /Users/mj/Desktop/jobsmith
 succeeded in 22500ms:
tests=0
✔ HTTP errors expose retry guidance without echoing secrets or retrying (1.479465ms)
✔ a bad response after a charge counts the records and never follows another page (1.317987ms)
✔ remote feed rows normalize to India-eligible developer jobs (3.591106ms)
✔ foreign junior jobs are kept and counted, senior and core-Java removed transparently (6.076567ms)
ℹ tests 112
ℹ suites 0
ℹ pass 99
ℹ fail 0
ℹ cancelled 0
ℹ skipped 13
ℹ todo 0
ℹ duration_ms 6050.902368
typecheck=2
--- .jobsmith/task14/baseline	2026-12-29 13:44:52.000000000 +0530
+++ .jobsmith/task14/types	2026-12-29 13:52:05.000000000 +0530
@@ -6,17 +6,16 @@
 > typecheck
 > tsc --noEmit
 
-app/api/agent/claim/route.ts(2,55): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
+app/api/agent/claim/route.ts(2,59): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 app/api/agent/complete/route.ts(2,25): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 app/api/billing/verify/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 app/api/billing/webhook/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 app/api/cron/daily-digest/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 app/api/cron/refresh-jobs/route.ts(1,22): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 app/api/digest/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
-app/api/paid/queue/route.ts(2,31): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
+app/api/paid/queue/route.ts(2,36): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 app/api/profile/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 app/api/tracker/route.ts(2,25): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
-app/api/tracker/route.ts(13,69): error TS7006: Parameter 'row' implicitly has an 'any' type.
 app/profile/page.tsx(1,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 auth.ts(1,22): error TS2307: Cannot find module 'next-auth' or its corresponding type declarations.
 auth.ts(2,20): error TS2307: Cannot find module 'next-auth/providers/google' or its corresponding type declarations.
@@ -41,8 +40,7 @@
 lib/db/schema.ts(122,4): error TS7006: Parameter 'table' implicitly has an 'any' type.
 lib/db/schema.ts(133,4): error TS7006: Parameter 'table' implicitly has an 'any' type.
 lib/db/schema.ts(150,4): error TS7006: Parameter 'table' implicitly has an 'any' type.
-lib/paid/server.ts(1,50): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
-lib/paid/server.ts(115,45): error TS7006: Parameter 'run' implicitly has an 'any' type.
+lib/paid/server.ts(1,31): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 npm error Lifecycle script `typecheck` failed with error:
 npm error code 2
 npm error path /Users/mj/Desktop/jobsmith/apps/web

 succeeded in 12159ms:

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web


> typecheck
> tsc --noEmit

✔ a valid empty board is a successful fetch (8.897418ms)
✔ a nested transport error identifies the failed lookup (1.041026ms)
✔ all connectors surface HTTP errors and Retry-After (2.918138ms)
✔ invalid boards fail before fetching and malformed postings keep their row number (0.999239ms)
✔ network, JSON, shape and unsafe URL errors cannot look like empty boards (2.860554ms)
✔ wrapped fields, public posting selection, seniority, country and rejected records are counted (120.199594ms)
✔ only supported ATS hosts and posting paths yield board slugs (1.391282ms)
✔ absent key and invalid cap make no requests, absent usage fails closed (1.963081ms)
✔ usage at cap stops after a free count and a short budget bounds the very first page (7.183658ms)
✔ opaque cursors retain page size and account usage can halt a walk before its next page (8.285765ms)
✔ a per-run record budget stops after whole pages and returns a resume cursor (8.873483ms)
✔ HTTP errors expose retry guidance without echoing secrets or retrying (1.479465ms)
✔ a bad response after a charge counts the records and never follows another page (1.317987ms)
✔ remote feed rows normalize to India-eligible developer jobs (3.591106ms)
✔ foreign junior jobs are kept and counted, senior and core-Java removed transparently (6.076567ms)
ℹ tests 112
ℹ suites 0
ℹ pass 99
ℹ fail 0
ℹ cancelled 0
ℹ skipped 13
ℹ todo 0
ℹ duration_ms 6050.902368
> REQUIRE_PLAYWRIGHT=true node --test --test-name-pattern=controlled apps/agent/test/agent.test.ts
✖ controlled local multipart form pauses, resumes and records the confirmation page (567.61831ms)
✖ controlled queue goes from matched resume through a question to one confirmed submission (468.935081ms)
ℹ tests 2
ℹ suites 0
ℹ pass 0
ℹ fail 2
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 2124.061536
✖ controlled local multipart form pauses, resumes and records the confirmation page (567.61831ms)
  [2m  - [pid=95158] <process did exit: exitCode=null, signal=SIGTRAP>[22m
✖ controlled queue goes from matched resume through a question to one confirmed submission (468.935081ms)
  [2m  - [pid=95159] <process did exit: exitCode=null, signal=SIGTRAP>[22m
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
{"extends":"../../apps/web/tsconfig.json","compilerOptions":{"paths":{"drizzle-orm":["./package/index.d.ts"],"drizzle-orm/*":["./package/*/index.d.ts"]}}}
apps/web/auth.ts(1,22): error TS2307: Cannot find module 'next-auth' or its corresponding type declarations.
apps/web/auth.ts(2,20): error TS2307: Cannot find module 'next-auth/providers/google' or its corresponding type declarations.
apps/web/auth.ts(3,20): error TS2307: Cannot find module 'next-auth/providers/github' or its corresponding type declarations.
apps/web/auth.ts(4,25): error TS2307: Cannot find module 'next-auth/providers/credentials' or its corresponding type declarations.
apps/web/auth.ts(5,32): error TS2307: Cannot find module '@auth/drizzle-adapter' or its corresponding type declarations.
apps/web/auth.ts(23,21): error TS7006: Parameter 'credentials' implicitly has an 'any' type.
apps/web/auth.ts(47,11): error TS7031: Binding element 'token' implicitly has an 'any' type.
apps/web/auth.ts(47,18): error TS7031: Binding element 'user' implicitly has an 'any' type.
apps/web/auth.ts(51,15): error TS7031: Binding element 'session' implicitly has an 'any' type.
apps/web/auth.ts(51,24): error TS7031: Binding element 'token' implicitly has an 'any' type.
apps/web/drizzle.config.ts(1,30): error TS2307: Cannot find module 'drizzle-kit' or its corresponding type declarations.
apps/web/lib/db/index.ts(1,22): error TS2307: Cannot find module '@neondatabase/serverless' or its corresponding type declarations.
apps/web/lib/db/schema.ts(4,41): error TS2307: Cannot find module 'next-auth/adapters' or its corresponding type declarations.

exec
/bin/bash -lc "cat .jobsmith/task14/types | grep -c 'error TS'; cat .jobsmith/task14/build.log | tail -14; cat apps/web/app/api/billing/verify/route.ts | head -14; git diff --stat -- . ':"'!bridge'"'; ls -ald apps/web/node_modules; rg -n -i 'awaits|pending KYC|Oracle host|KYC|payment activation' apps/web --glob '"'!*.json'"'" in /Users/mj/Desktop/jobsmith
 succeeded in 21ms:
35

> build
> npm run build -w @jobsmith/web


> build
> next build --webpack

▲ Next.js 16.3.0 (webpack)
✓ Running next.config.ts took 168ms

  Creating an optimized production build ...
import { NextResponse } from "next/server"
import { eq } from "drizzle-orm"
import { verifyRazorpayCheckout } from "../../../../lib/paid/logic"
import { activatePaid, billingOrders, currentUser } from "../../../../lib/paid/server"
import { getDb } from "../../../../lib/db"
import { checkoutReady } from "../../../../lib/paid/readiness"
export const runtime = "nodejs"
export async function POST(request: Request) {
  if (!checkoutReady()) return NextResponse.json({ error: "Razorpay checkout is unavailable" }, { status: 503 })
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  const orderId = String(body.razorpay_order_id ?? ""), paymentId = String(body.razorpay_payment_id ?? ""), signature = String(body.razorpay_signature ?? "")
  const secret = process.env.RAZORPAY_KEY_SECRET
  if (!secret || !verifyRazorpayCheckout(orderId, paymentId, signature, secret)) return NextResponse.json({ error: "Payment signature did not verify" }, { status: 400 })
ls: apps/web/node_modules: No such file or directory
 apps/agent/src/index.ts                   |  21 +----
 apps/agent/src/queue-worker.ts            |  25 +++++-
 apps/agent/src/run.ts                     |  13 +--
 apps/agent/test/agent.test.ts             |  71 ++++++++++++++++-
 apps/agent/test/queue.test.ts             |  10 +++
 apps/web/.env.example                     |   1 +
 apps/web/app/api/agent/claim/route.ts     |   5 +-
 apps/web/app/api/billing/order/route.ts   |   2 +-
 apps/web/app/api/billing/verify/route.ts  |   2 +-
 apps/web/app/api/billing/webhook/route.ts |   2 +-
 apps/web/app/api/paid/queue/route.ts      |  50 ++++++++----
 apps/web/app/api/tracker/route.ts         |  15 +++-
 apps/web/app/dashboard/paid-panel.tsx     | 127 ++++++++++++++++++++----------
 apps/web/app/jobs/board.tsx               |  28 ++++---
 apps/web/app/jobs/data.ts                 |  29 +------
 apps/web/app/page.tsx                     |  37 +++++----
 apps/web/app/privacy/page.tsx             |   6 +-
 apps/web/app/profile/page.tsx             |   4 +-
 apps/web/app/profile/profile-flow.tsx     |   4 +-
 apps/web/app/terms/page.tsx               |   4 +-
 apps/web/lib/paid/logic.ts                |  75 +++++++++++-------
 apps/web/lib/paid/readiness.ts            |  12 +++
 apps/web/lib/paid/server.ts               |  92 ++++++++++++++--------
 apps/web/test/paid.test.ts                |  90 +++++++++++++++++++++
 package.json                              |   1 +
 packages/core/src/index.ts                |   2 +
 packages/sources/src/headcount-links.ts   |  41 +---------
 railway.json                              |  11 ++-
 28 files changed, 515 insertions(+), 265 deletions(-)
apps/web/.env.example:33:RAZORPAY_KYC_APPROVED=
apps/web/test/paid.test.ts:96:  assert.equal(checkoutReady({ ...env, RAZORPAY_KYC_APPROVED: "true" }), false)
apps/web/test/paid.test.ts:100:  assert.equal(checkoutReady({ ...ready, RAZORPAY_KYC_APPROVED: "true" }), true)
apps/web/test/paid.test.ts:116:test("demo payment only runs with the queue and stays separate from KYC checkout", async () => {
apps/web/test/paid.test.ts:124:  const approved = { ...env, DEMO_PAYMENT_ENABLED: "true", RAZORPAY_KYC_APPROVED: "true" }
apps/web/lib/paid/readiness.ts:6:  return queueReady(env) && env.RAZORPAY_KYC_APPROVED === "true" &&
apps/web/lib/paid/readiness.ts:10:// While KYC is pending, an explicitly enabled queue can offer zero-charge
apps/web/lib/paid/readiness.ts:11:// access. KYC approval always retires demo access, even before keys arrive.
apps/web/lib/paid/readiness.ts:13:  return queueReady(env) && env.RAZORPAY_KYC_APPROVED !== "true" &&

 exited 1 in 7282ms:

> build
> npm run build -w @jobsmith/web


> build
> next build --webpack

▲ Next.js 16.3.0 (webpack)
✓ Running next.config.ts took 168ms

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
/bin/bash -lc "cat apps/web/app/api/agent/claim/route.ts; cat .jobsmith/task14/types | grep -o 'error TS[0-9]*' | sort | uniq -c; cat apps/web/app/api/profile/route.ts | tail -18; node --input-type=module -e 'import {officialBoard} from \"@jobsmith/core\"; import snapshot from \"./apps/web/data/jobs.json\" with {type:\"json\"}; console.log(snapshot.jobs.map(j=>[j.source,officialBoard(j)?.slug,j.applyUrl]))'" in /Users/mj/Desktop/jobsmith
 succeeded in 21ms:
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
  24 error TS2307
   7 error TS7006
   4 error TS7031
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
[
  [
    'greenhouse',
    'nice',
    'https://boards.eu.greenhouse.io/nice/jobs/5078898101?gh_jid=5078898101'
  ],
  [
    'lever',
    'hevodata',
    'https://jobs.lever.co/hevodata/4eccaf98-ba19-42ea-b040-e0976d4dadfe/apply'
  ],
  [
    'ashby',
    'aiprise',
    'https://jobs.ashbyhq.com/aiprise/4994f7fc-b974-420f-9823-32d6c493f5c2/application'
  ],
  [
    'greenhouse',
    'nice',
    'https://boards.eu.greenhouse.io/nice/jobs/5020189101?gh_jid=5020189101'
  ],
  [
    'ashby',
    'aiprise',
    'https://jobs.ashbyhq.com/aiprise/ade1484a-8158-4a7f-8991-69ce294ca11d/application'
  ],
  [
    'smartrecruiters',
    'blueoptima',
    'https://jobs.smartrecruiters.com/blueoptima/744000154410554'
  ],
  [
    'recruitee',
    undefined,
    'https://transperfect.com/o/software-engineer-localization-automation-cicd/c/new'
  ],
  [
    'ashby',
    'aiprise',
    'https://jobs.ashbyhq.com/aiprise/3763c791-a387-4078-9ca4-00cbfbf9b1a6/application'
  ],
  [
    'ashby',
    'aiprise',
    'https://jobs.ashbyhq.com/aiprise/02112df8-70fa-4133-a860-151b5f585ed9/application'
  ],
  [
    'lever',
    'hevodata',
    'https://jobs.lever.co/hevodata/6cbbe304-e065-4711-bf3e-756795d2bc2a/apply'
  ],
  [
    'lever',
    'zimperium',
    'https://jobs.lever.co/zimperium/6b50bb8b-2a86-4e93-8c17-39b66f3e0789/apply'
  ],
  [
    'lever',
    'zimperium',
    'https://jobs.lever.co/zimperium/5b35759a-d445-4fcb-b255-d719330af055/apply'
  ],
  [
    'recruitee',
    undefined,
    'https://transperfect.com/o/bi-business-intelligence-developer-pune/c/new'
  ],
  [
    'lever',
    'hevodata',
    'https://jobs.lever.co/hevodata/53987105-3d28-42b1-9132-3672abcef2aa/apply'
  ],
  [
    'recruitee',
    undefined,
    'https://transperfect.com/o/software-engineer-3/c/new'
  ],
  [
    'recruitee',
    undefined,
    'https://transperfect.com/o/software-engineer-fullstack-net-angular-bangalore/c/new'
  ]
]

codex
The full suite has 99 passes and 13 browser skips. I also ran the two controlled tests separately with skips disabled. Both failed at Chrome startup before loading a form. The web build stopped on five missing `drizzle-orm` imports. I’ll record those results and finish checking the queue and deployment configuration.
exec
/bin/bash -lc "ls -la /usr/local/opt | grep -Ei 'postgres|pg|docker'; ls -la /opt/homebrew/opt | grep -Ei 'postgres|pg|docker'; command -v postgres; node -p \"process.version\"; grep -n 'KYC\\|Oracle\\|[Pp]ay\\|[Aa]gent\\|[Tt]est' README.md; git status --short; cat apps/web/lib/paid/logic.ts | head -52; ls -la .github/workflows; ls /private/tmp/jobsmith-task10.zQ6dAqB5/ | head" in /Users/mj/Desktop/jobsmith
 succeeded in 33ms:
lrwxr-xr-x   1 mj    admin    29 Dec  7  2025 postgresql@16 -> ../Cellar/postgresql@16/16.11
ls: /opt/homebrew/opt: No such file or directory
v24.11.0
30:- Tests: 83 total, 72 passed, 0 failed, 11 skipped locally because
38:| Paid (₹299/month, payment pending Razorpay KYC) | Includes everything in Free. Once queueing is live, the agent will use your uploaded resume and saved answers to apply on official forms. It records the confirmation state and a tracker entry for each attempt. |
40:Paid costs ₹299/month for 30 days of access. Queueing awaits the Oracle host. Razorpay checkout code and signature tests are ready; payment activation is pending KYC and keys, so no live checkout or paid entitlement is offered yet. Signed-in Paid users approve up to 10 official ATS applications per day in the dashboard; the queue worker claims them, pauses for an unknown question, CAPTCHA, OTP or login wall, and records proof or the stop reason. It never guesses or asks for portal passwords. Run the worker with `JOBSMITH_URL` and `AGENT_WORKER_SECRET`: `node apps/agent/src/queue-worker.ts --loop`.
49:npm test
63:The last local run skipped 11 browser tests because Chromium was unavailable.
65:system dependencies before running the tests and building the web app.
73:| `apps/agent` | Playwright form filling in isolated browser contexts, with duplicate protection and SQLite tracking |
83:On 19 December 2026, the developer tested 6,198 company board identifiers.
101:- **Payment is not live.** Razorpay checkout, signature verification and
102:  webhook entitlement code are built and tested, but activation waits on
103:  Razorpay KYC and production keys. The site labels this everywhere and
104:  grants no paid entitlement without a verified payment.
105:- **The apply agent needs a host.** The queue, claim/complete APIs and
116:## Oracle Ubuntu 24.04 ARM64 agent
126:bash ~/jobsmith/apps/agent/deploy/install.sh
134:bash ~/jobsmith/apps/agent/deploy/install.sh
152:upgrades on open. After verifying Oracle polling, set `AGENT_QUEUE_ENABLED`
153:to `true` on the web host. Only after KYC and all Razorpay keys are ready
154:set `RAZORPAY_KYC_APPROVED` to `true`. Both switches default to off.
 M apps/agent/src/index.ts
 M apps/agent/src/queue-worker.ts
 M apps/agent/src/run.ts
 M apps/agent/test/agent.test.ts
 M apps/agent/test/queue.test.ts
 M apps/web/.env.example
 M apps/web/app/api/agent/claim/route.ts
 M apps/web/app/api/billing/order/route.ts
 M apps/web/app/api/billing/verify/route.ts
 M apps/web/app/api/billing/webhook/route.ts
 M apps/web/app/api/paid/queue/route.ts
 M apps/web/app/api/tracker/route.ts
 M apps/web/app/dashboard/paid-panel.tsx
 M apps/web/app/jobs/board.tsx
 M apps/web/app/jobs/data.ts
 M apps/web/app/page.tsx
 M apps/web/app/privacy/page.tsx
 M apps/web/app/profile/page.tsx
 M apps/web/app/profile/profile-flow.tsx
 M apps/web/app/terms/page.tsx
 M apps/web/lib/paid/logic.ts
 M apps/web/lib/paid/readiness.ts
 M apps/web/lib/paid/server.ts
 M apps/web/test/paid.test.ts
 M bridge/RESULT.md
 M package.json
 M packages/core/src/index.ts
 M packages/sources/src/headcount-links.ts
 M railway.json
?? apps/agent/Dockerfile
?? apps/web/app/api/billing/demo/
?? apps/web/lib/paid/demo.ts
?? packages/core/src/official.ts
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
total 8
drwxr-xr-x  3 mj  staff   96 Dec 21 17:12 .
drwxr-xr-x  3 mj  staff   96 Dec 21 17:12 ..
-rw-r--r--  1 mj  staff  545 Dec 21 19:01 ci.yml
apps
node_modules

exec
/bin/bash -lc 'ls -la /usr/local/opt/postgresql@16/bin/{psql,postgres,initdb}; /usr/local/opt/postgresql@16/bin/initdb --no-locale -E UTF8 -D .jobsmith/task14/data --auth-local=trust --auth-host=reject --no-sync' in /Users/mj/Desktop/jobsmith
 exited 1 in 5855ms:
-r-xr-xr-x  1 mj  admin   190440 Dec  7  2025 /usr/local/opt/postgresql@16/bin/initdb
-r-xr-xr-x  1 mj  admin  8169256 Dec  7  2025 /usr/local/opt/postgresql@16/bin/postgres
-r-xr-xr-x  1 mj  admin   704336 Dec  7  2025 /usr/local/opt/postgresql@16/bin/psql
The files belonging to this database system will be owned by user "mj".
This user must also own the server process.

The database cluster will be initialized with locale "C".
The default text search configuration will be set to "english".

Data page checksums are disabled.

creating directory .jobsmith/task14/data ... ok
creating subdirectories ... ok
selecting dynamic shared memory implementation ... sysv
selecting default max_connections ... 20
selecting default shared_buffers ... 400kB
selecting default time zone ... Asia/Kolkata
creating configuration files ... ok
running bootstrap script ... 2026-12-29 13:53:14.718 IST [95378] FATAL:  could not create shared memory segment: Operation not permitted
2026-12-29 13:53:14.718 IST [95378] DETAIL:  Failed system call was shmget(key=14468494, size=56, 03600).
child process exited with exit code 1
initdb: removing data directory ".jobsmith/task14/data"

exec
/bin/bash -lc 'ls -la .jobsmith/task14/data | head; head -45 apps/web/drizzle/000{0,1}*.sql; cat apps/web/drizzle/0005_subscription_keys.sql; head -25 .jobsmith/task14/package/neon-http/session.js; cat .jobsmith/task14/package/neon-http/driver.js | head -36' in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
ls: .jobsmith/task14/data: No such file or directory
==> apps/web/drizzle/0000_silly_nekra.sql <==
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
ALTER TABLE "session" ADD CONSTRAINT "session_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
==> apps/web/drizzle/0001_next_may_parker.sql <==
CREATE TABLE "profile" (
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
ALTER TABLE "profile" ADD CONSTRAINT "profile_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;-- Match only the two historical UTF-8 product IDs, including installations
-- that already ran 0004. Leave unknown IDs, payment state and expiry intact.
UPDATE "subscription" SET "plan" = 'paid'
WHERE encode(convert_to("plan", 'UTF8'), 'hex') IN ('6261736963', '616476616e6365');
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

exec
/bin/bash -lc '/usr/local/opt/postgresql@16/bin/initdb --no-locale -E UTF8 -D .jobsmith/task14/data --auth-local=trust --auth-host=reject --no-sync' in /Users/mj/Desktop/jobsmith
2026-12-29T08:23:20.027934Z ERROR codex_app_server::bespoke_event_handling: client approval request failed
 exited 1:
2026-12-29T08:23:20.029550Z ERROR codex_core::tools::router: error=exec_command failed: CreateProcess { message: "Rejected(\"approval request failed\")" }
exec
/bin/bash -lc "cat apps/web/app/api/paid/queue/route.ts; cat apps/web/lib/paid/server.ts | head -155; cat .github/workflows/ci.yml; node -e 'console.log(require(\"./package-lock.json\").packages[\"apps/web\"])'; git diff --check -- . ':"'!bridge'"'" in /Users/mj/Desktop/jobsmith
 succeeded in 13ms:
import { NextResponse } from "next/server"
import { and, desc, eq, sql } from "drizzle-orm"
import { applicationRuns, currentJobs, currentUser, enqueueJobs, entitlementFor } from "../../../../lib/paid/server"
import { isOfficialBoardJob, QueueError, screeningAnswer } from "../../../../lib/paid/logic"
import { getDb } from "../../../../lib/db"
import { checkoutMode, queueReady } from "../../../../lib/paid/readiness"
export const runtime = "nodejs"
export async function GET() {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  const entitlement = await entitlementFor(user.id), db = getDb()
  let runs: unknown[] = []
  if (db) { try { runs = await db.select().from(applicationRuns).where(eq(applicationRuns.userId, user.id)).orderBy(desc(applicationRuns.updatedAt)) } catch { /* migration pending */ } }
  const { jobs } = await currentJobs()
  return NextResponse.json({ entitlement, queueReady: queueReady(), checkoutMode: checkoutMode(), runs, totalJobs: jobs.length, jobs: jobs.filter(isOfficialBoardJob) })
}
export async function POST(request: Request) {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  if (!queueReady()) return NextResponse.json({ error: "The agent queue is disabled" }, { status: 503 })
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
{
  name: '@jobsmith/web',
  dependencies: {
    '@auth/drizzle-adapter': '^1.11.3',
    '@jobsmith/core': '*',
    '@jobsmith/sources': '*',
    '@neondatabase/serverless': '^1.2.2',
    bcryptjs: '^3.0.3',
    'drizzle-orm': '^0.45.4',
    next: '16.3.0',
    'next-auth': '^5.0.0-beta.32',
    react: '19.3.1',
    'react-dom': '19.3.1'
  },
  devDependencies: {
    '@tailwindcss/postcss': '4.3.3',
    '@types/bcryptjs': '^2.4.6',
    '@types/node': '24.13.2',
    '@types/react': '19.3.3',
    '@types/react-dom': '19.3.0',
    'drizzle-kit': '^0.31.11',
    postcss: '8.5.34',
    tailwindcss: '4.3.3',
    typescript: '5.9.3'
  }
}

exec
/bin/bash -lc "git diff -- apps/agent/src apps/web/app/api/agent/claim/route.ts apps/web/app/profile/page.tsx; cat apps/web/app/jobs/board.tsx | head -65; cat apps/web/app/jobs/data.ts | sed -n '34,96p'; cat apps/web/test/paid.test.ts | tail -95; cat .jobsmith/task14/build.log | head -28" in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
diff --git a/apps/agent/src/index.ts b/apps/agent/src/index.ts
index 2c636a2..4933bac 100644
--- a/apps/agent/src/index.ts
+++ b/apps/agent/src/index.ts
@@ -1,6 +1,6 @@
 import { readFile } from "node:fs/promises"
 import { chromium, type Browser, type BrowserContext, type Page, type Route } from "playwright"
-import { planGate, type Job, type PlanGate } from "@jobsmith/core"
+import { officialBoard, planGate, type Job, type PlanGate } from "@jobsmith/core"
 import type { ApplicationTracker, Outcome, Proof } from "@jobsmith/core/tracker"
 import type { AnswerProvider, ApplicationProfile, SavedAnswer } from "@jobsmith/answers"
 import type { ResumeProvider } from "@jobsmith/resume"
@@ -23,23 +23,6 @@ export interface Dependencies {
   serveOffline?: (route: Route) => Promise<void>
 }
 
-function officialUrl(job: Job) {
-  const url = URL.parse(job.applyUrl)
-  if (!url || url.protocol !== "https:" || url.username || url.password || url.port ||
-      !/^[\w.-]+$/.test(job.slug)) return null
-  const hosts: Record<Job["source"], string[]> = {
-    headcount: [], remote: [], // Aggregated links are for manual review only.
-    greenhouse: ["boards.greenhouse.io", "job-boards.greenhouse.io"],
-    lever: ["jobs.lever.co", "jobs.eu.lever.co"],
-    ashby: ["jobs.ashbyhq.com"],
-    workable: ["apply.workable.com"],
-    smartrecruiters: ["jobs.smartrecruiters.com"],
-    recruitee: [job.slug.toLowerCase() + ".recruitee.com"],
-  }
-  return Object.hasOwn(hosts, job.source) && hosts[job.source].includes(url.hostname) &&
-    (job.source === "recruitee" || url.pathname.startsWith("/" + job.slug + "/")) ? url : null
-}
-
 async function prepare(page: Page, url: URL, request: Application, deps: Dependencies) {
   const response = await page.goto(url.href, { waitUntil: "domcontentloaded" })
   const initial = await page.evaluate(inspect, { url: url.href })
@@ -157,7 +140,7 @@ export async function apply(request: Application, deps: Dependencies): Promise<P
   }
   const decision = planGate(entitlement, "autoApply")
   if (!decision.allowed) return tracker.reject(key, decision.reason)
-  const url = officialUrl(request.job)
+  const url = officialBoard(request.job)?.url
   if (!url) return tracker.reject(key, "Unapproved application URL.")
   const id = tracker.claim(key)
   if (!id) return tracker.reject(key, "Duplicate application blocked.")
diff --git a/apps/agent/src/queue-worker.ts b/apps/agent/src/queue-worker.ts
index 8906a9a..7e21511 100644
--- a/apps/agent/src/queue-worker.ts
+++ b/apps/agent/src/queue-worker.ts
@@ -16,10 +16,27 @@ export function config(env: NodeJS.ProcessEnv) {
 // Only stdin carries the claim. The queue secret stays in the supervisor.
 export const limits = ["MemoryMax=1G", "MemorySwapMax=0", "RuntimeMaxSec=120", "TimeoutStopSec=5", "OOMPolicy=kill"]
 export function isolated(claim: Claim): Promise<Outcome> {
+  return runChild(claim, true)
+}
+
+// Railway has no systemd user bus. Run the same short-lived entry point
+// directly, passing only browser runtime settings and the single claim.
+export function containerRun(claim: Claim): Promise<Outcome> {
+  return runChild(claim, false)
+}
+
+function runChild(claim: Claim, systemd: boolean): Promise<Outcome> {
   return new Promise((resolve, reject) => {
-    const child = spawn("systemd-run", ["--user", "--pipe", "--quiet", "--wait", "--collect",
-      ...limits.map(value => "--property=" + value), process.execPath,
-      import.meta.dirname + "/run.ts"], { stdio: ["pipe", "pipe", "ignore"] })
+    const script = import.meta.dirname + "/run.ts"
+    const { HOME, PATH, TMPDIR, PLAYWRIGHT_BROWSERS_PATH, LD_LIBRARY_PATH } = process.env
+    const child = systemd
+      ? spawn("systemd-run", ["--user", "--pipe", "--quiet", "--wait", "--collect",
+          ...limits.map(value => "--property=" + value), process.execPath, script],
+          { stdio: ["pipe", "pipe", "ignore"] })
+      : spawn(process.execPath, [script], {
+          env: { HOME, PATH, TMPDIR, PLAYWRIGHT_BROWSERS_PATH, LD_LIBRARY_PATH },
+          timeout: 120_000, killSignal: "SIGKILL", stdio: ["pipe", "pipe", "ignore"],
+        })
     let output = ""
     child.stdout.on("data", chunk => { output += chunk })
     child.on("error", reject)
@@ -100,5 +117,5 @@ export async function poll(options: ReturnType<typeof config>, signal: AbortSign
 if (import.meta.main) {
   const stop = new AbortController()
   for (const name of ["SIGINT", "SIGTERM"]) process.on(name, () => stop.abort())
-  await poll(config(process.env), stop.signal, isolated, fetch, console.log, process.argv.includes("--loop"))
+  await poll(config(process.env), stop.signal, process.argv.includes("--container") ? containerRun : isolated, fetch, console.log, process.argv.includes("--loop"))
 }
diff --git a/apps/agent/src/run.ts b/apps/agent/src/run.ts
index 17c80e3..f2ac359 100644
--- a/apps/agent/src/run.ts
+++ b/apps/agent/src/run.ts
@@ -2,13 +2,13 @@ import { DatabaseSync } from "node:sqlite"
 import { ApplicationTracker } from "@jobsmith/core/tracker"
 import { paidAnswerProvider } from "@jobsmith/answers"
 import { paidResumeProvider } from "@jobsmith/resume"
-import { apply } from "./index.ts"
+import { apply, type Dependencies } from "./index.ts"
 
 interface Claimed {
   entitlement?: { plan: "free" | "paid"; active: boolean }
   run: {
     id: string; userId: string; jobId: string; source: string; slug: string; externalId: string
-    company: string; title: string; location: string; applyUrl: string; skills: string[]
+    company: string; title: string; location: string; applyUrl: string; skills: readonly string[]
   } | null
   profile?: {
     name?: string; email?: string; phone?: string; skills?: string[]; yearsExperience?: number | null
@@ -19,7 +19,7 @@ interface Claimed {
 
 export type Claim = Claimed & { run: NonNullable<Claimed["run"]> }
 
-async function execute(claimed: Claim) {
+export async function execute(claimed: Claim, offline?: Required<Pick<Dependencies, "serveOffline" | "getBrowser">>) {
   const run = claimed.run
   const profile = claimed.profile ?? {}
   const name = profile.name?.trim() ?? ""
@@ -31,7 +31,8 @@ async function execute(claimed: Claim) {
         bytes: Buffer.from(profile.resumeData, "base64"),
       } })
     : paidResumeProvider(null)
-  const tracker = new ApplicationTracker(new DatabaseSync(":memory:"))
+  const db = new DatabaseSync(":memory:")
+  const tracker = new ApplicationTracker(db)
   const proof = await apply({
     jobId: run.jobId,
     job: {
@@ -45,11 +46,11 @@ async function execute(claimed: Claim) {
     },
     saved: claimed.savedAnswers ?? [],
   }, {
-    tracker,
+    tracker, ...offline,
     entitlement: async () => claimed.entitlement ?? null,
     resume,
     answer: paidAnswerProvider,
-  })
+  }).finally(() => db.close())
   const { runId: _localRunId, userId: _userId, jobId: _jobId, ...outcome } = proof
   return outcome
 }
diff --git a/apps/web/app/api/agent/claim/route.ts b/apps/web/app/api/agent/claim/route.ts
index e6a3fa4..4f8af4a 100644
--- a/apps/web/app/api/agent/claim/route.ts
+++ b/apps/web/app/api/agent/claim/route.ts
@@ -1,9 +1,9 @@
 import { NextResponse } from "next/server"
-import { and, asc, eq, gt, isNull, lt, or, sql } from "drizzle-orm"
+import { and, asc, eq, gt, isNull, lt, ne, or, sql } from "drizzle-orm"
 import { nextUserJob, secretMatches } from "../../../../lib/paid/logic"
 import { applicationRuns, entitlementFor, subscriptions, profiles, savedAnswers } from "../../../../lib/paid/server"
 import { getDb } from "../../../../lib/db"
-import { queueReady } from "../../../../lib/paid/readiness"
+import { demoPaymentReady, queueReady } from "../../../../lib/paid/readiness"
 export const runtime = "nodejs"
 export async function POST(request: Request) {
   if (!secretMatches(request.headers.get("x-agent-secret"), process.env.AGENT_WORKER_SECRET)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
@@ -24,6 +24,7 @@ export async function POST(request: Request) {
     .innerJoin(history, eq(history.userId, runs.userId))
     .innerJoin(subscriptions, eq(subscriptions.userId, runs.userId))
     .where(and(eq(runs.status, "queued"), eq(subscriptions.plan, "paid"), eq(subscriptions.status, "active"),
+      or(ne(subscriptions.provider, "demo"), demoPaymentReady() ? gt(subscriptions.currentPeriodEnd, new Date()) : undefined),
       or(isNull(subscriptions.currentPeriodEnd), gt(subscriptions.currentPeriodEnd, new Date()))))
     .orderBy(asc(runs.createdAt), asc(runs.id))
   const run = nextUserJob(queued, [...busy.map((row: { userId: string }) => row.userId), ...(body.busy ?? [])])
diff --git a/apps/web/app/profile/page.tsx b/apps/web/app/profile/page.tsx
index bacad46..b4bae5f 100644
--- a/apps/web/app/profile/page.tsx
+++ b/apps/web/app/profile/page.tsx
@@ -22,7 +22,9 @@ async function savedProfile(): Promise<{ signedIn: boolean; profile: CandidatePr
     }
     if (!userId) return { signedIn: true, profile: null }
     const [profile] = await db.select().from(profiles).where(eq(profiles.userId, userId)).limit(1)
-    return { signedIn: true, profile: profile ? sanitizeProfile(profile) : null }
+    const saved = profile ? sanitizeProfile(profile) : null
+    if (saved) delete saved.resumeData
+    return { signedIn: true, profile: saved }
   } catch { return { signedIn: true, profile: null } }
 }
 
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
    fetch("/api/paid/queue").then(async response => {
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

> build
> npm run build -w @jobsmith/web


> build
> next build --webpack

▲ Next.js 16.3.0 (webpack)
✓ Running next.config.ts took 168ms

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

exec
/bin/bash -lc "node --input-type=module <<'TASK14'
import {readFileSync,writeFileSync,mkdirSync} from \"node:fs\"
import {dirname} from \"node:path\"
const read=p=>readFileSync(p,\"utf8\")
const write=(p,s)=>{mkdirSync(dirname(p),{recursive:true});writeFileSync(p,s)}
const change=(p,...pairs)=>{let s=read(p); for(const [a,b] of pairs){let v=s.replace(a,b);if(v===s)throw Error(p+\" missing \"+a);s=v}write(p,s)}
const web=\"apps/web/\",agent=\"apps/agent/\",app=web+\"app/\",api=app+\"api/\",paid=web+\"lib/paid/\"
change(paid+\"logic.ts\",['  return Array.from(new Set(jobIds), id => {','  const rows = Array.from(new Set(jobIds), id => {'],['  })\\n}\\n\\nexport function queueDecision',"'`  })
  // Different feeds can list the same form with different titles or IDs.
  return rows.filter((row, index) => !rows.slice(0, index).some(other =>
    other.jobKey === row.jobKey || other.applyUrl === row.applyUrl))
}

export function queueDecision`],['"'applications per day; "'${capacity} remain today'"','applications per day. "'${capacity} remain today'"'])
change(web+\"test/paid.test.ts\",['  assert.equal(runs.length, 1)',"'`  assert.equal(runs.length, 1)
  const alias = job({ title: "Different display title" })
  assert.equal(approvedJobs([feed.id, alias.id], [feed, alias]).length, 1)`])
change(api+"paid/queue/route.ts",['"'export async function GET() {','export async function GET(request: Request) {'],[/  let runs: unknown\\[\\] = \\[\\][\\s\\S]*?(?=  const \\{ jobs \\})/,"'`  if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  let runs
  try {
    runs = await db.select().from(applicationRuns).where(eq(applicationRuns.userId, user.id)).orderBy(desc(applicationRuns.updatedAt))
  } catch {
    return NextResponse.json({ error: "Tracker unavailable. Check again before approving jobs." }, { status: 503 })
  }
  if (new URL(request.url).searchParams.has("tracker")) return NextResponse.json({ runs, entitlement, queueReady: queueReady(), checkoutMode: checkoutMode() })
`],['"'  const body = await request.json().catch(() => ({})) as { jobIds?: unknown }',"'`  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return NextResponse.json({ error: "Send the approved jobs as JSON" }, { status: 415 })
  }
  const body = await request.json().catch(() => ({})) as { jobIds?: unknown }`])
change(app+"dashboard/paid-panel.tsx",['"'  async function load() {','  async function load(trackerOnly = false) {'],['fetch(\"/api/paid/queue\", { cache:', 'fetch(trackerOnly ? \"/api/paid/queue?tracker\" : \"/api/paid/queue\", { cache:'],['if (response.ok) setState(data)','if (response.ok) setState(previous => trackerOnly ? { ...previous, ...data } : data)'],['if ("'!document.hidden) void load()'"', 'if ("'!document.hidden) void load(true)'"'],['Queue {selected.length || \"\"} approved application','Approve and queue {selected.length || \"\"} application'],['Your answer\" value=', 'Your answer\" autoComplete=\"off\" value='])
change(app+\"jobs/board.tsx\",['fetch(\"/api/paid/queue\").then', 'fetch(\"/api/paid/queue?tracker\").then'],['        {queueMessage &&',"'`        {selected.length > 0 && <p className="w-full text-sm text-neutral-300">
          {jobs.filter(job => selected.includes(job.id)).map(job => job.company + " · " + job.title).join(" / ")}
        </p>}
        {queueMessage &&`])
change(app+"profile/profile-flow.tsx",['"'Saved in this browser. Sign in to save it to your account.', 'Saved profile details in this browser. Sign in and upload the file again to save your resume to your account.'])
change(\"README.md\",['Only the\\nofficial posting link takes you to an application.', 'Use an official posting link to apply manually, or approve a batch for the Paid agent.'],['## Current live status (23 December 2026)','## Listing snapshot and account features (23 December 2026)'],[/- Tests: 83 total[\\s\\S]*?(?=\\n## Plans)/,''],[/\\| Paid \\(₹299[\\s\\S]*?(?=## Run locally)/,"'`| Paid (₹299/month) | Free features plus up to 10 approved applications a day, uploaded resume, saved answers and confirmation tracking. **Demo payment (test mode)** charges ₹0 while Razorpay KYC is pending. |

### Test Paid

**Only payment is simulated. Approvals can send real applications to employers.**
The demo checkout asks for no payment details, creates no Razorpay order and
grants the signed-in account up to 30 days of Paid access without renewal.

1. Sign in at '"\\"'`/login'"\\"'`. In '"\\"'`/profile'"\\"'`, upload a resume, review the parsed fields and save to the account.
2. In '"\\"'`/dashboard'"\\"'`, confirm **Demo payment (test mode)**. Check the test label and expiry.
3. Open '"\\"'`/jobs'"\\"'` and review matched and missing skills. Select eligible jobs. Approve and queue only if you intend to apply. The limit resets at midnight in India. Repeat selections are counted and skipped.
4. Open '"\\"'`/dashboard#tracker'"\\"'`. The worker claims the run and the tracker refreshes while work is pending. A missing screening answer pauses the run. Save the answer to requeue that same run. CAPTCHA, OTP, login and unsupported controls require manual attention on the board. Never enter portal credentials in Jobsmith.
5. Check the receipt or stop reason. Only confirmed submissions appear as Applied. Review unconfirmed attempts directly with the company before taking further action.

For a safe rehearsal, use '"\\"'`npm run test:paid'"\\"'` after installing Chromium.
It runs two controlled Playwright tests with local HTML and offline browser
contexts. Missing Chromium fails this command. No employer, Neon account,
Railway queue or payment service is contacted.

`],['"'npm install\\nnpm run typecheck','npm install\\nnpx playwright install --only-shell chromium\\nnpm run typecheck'],['The last local run skipped 11 browser tests because Chromium was unavailable.', 'See [RESULT.md](RESULT.md) for the latest local checks and their limitations.'],[/- \\*\\*Payment is not live[\\s\\S]*?(?=- Per-job)/,"'`- Razorpay KYC is pending. **Demo payment (test mode)** is the only checkout offered during this test window.
- The owner verified Railway polling on 29 December 2026. A heartbeat does not establish a successful browser submission. The agent supports a single native form with labeled inputs. It stops for custom controls, embedded forms and unsupported destinations.
`],['"'## Oracle Ubuntu 24.04 ARM64 agent',"'`## Railway agent

The root Railway config selects '"\\"'`apps/agent/Dockerfile'"\\"'` with Node 24, the locked
agent workspaces, Chromium headless shell and its Linux libraries. Set
'"\\"'`JOBSMITH_URL'"\\"'` to the HTTPS web origin and match '"\\"'`AGENT_WORKER_SECRET'"\\"'` on both
hosts. The container starts '"\\"'`node apps/agent/src/queue-worker.ts --loop --container'"\\"'`.
Each claim gets a separate Node child with a 120-second timeout. Railway
enforces container memory limits. Run one supervisor.

## Optional Oracle Ubuntu 24.04 ARM64 agent`],['"'through \\"'`0004_paid_entitlements.sql'"\\"'`'"','through \\"'`0005_subscription_keys.sql'"\\"'`'"'],[/After verifying Oracle polling[\\s\\S]*"'$/, `On the web host, set '"\\"'`AGENT_QUEUE_ENABLED=true'"\\"'` and the
matching worker secret after verifying polling.

**Demo payment (test mode)** is available to all signed-in accounts when the
queue is enabled and KYC is pending. Set '"\\"'`DEMO_PAYMENT_ENABLED=true'"\\"'` explicitly
when copying the environment template. An unset variable defaults to enabled
during this window. Set '"\\"'`DEMO_PAYMENT_ENABLED=false'"\\"'` to hide checkout, reject
new demo activations and stop demo grants from authorizing queueing, answers
or new claims. Already claimed work can finish. No new migration is required.

For live checkout, disable demo access, configure the Razorpay key ID, key
secret and webhook secret, and set '"\\"'`RAZORPAY_KYC_APPROVED=true'"\\"'` only after
approval. This also disables demo grants. Live checkout still requires
Razorpay verification. The two checkout paths cannot run together.
`])
change("docs/PLAN.md",['"'Payment awaits Razorpay KYC. Queueing awaits the Oracle host.', 'Demo payment (test mode) activates Paid at ₹0 while Razorpay KYC is pending. Railway polls the approved application queue.'])

TASK14
npm run typecheck > .jobsmith/task14/types 2>&1 & types="'$!; npm test > .jobsmith/task14/tests 2>&1; echo tests=$?; tail -12 .jobsmith/task14/tests; wait $types; echo typecheck=$?; diff -u .jobsmith/task14/baseline .jobsmith/task14/types | head -60' in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc "git diff --check -- . ':"'!bridge'"'; head -79 README.md; tail -54 README.md; head -40 apps/web/app/api/paid/queue/route.ts; cat .jobsmith/task14/types | grep -vE '2307|7006|7031'; cat .jobsmith/task14/tests | tail -14; cat apps/web/app/dashboard/paid-panel.tsx | head -68; git status --short; grep -n 'Await\\|await\\|KYC\\|Oracle\\|checkout' docs/PLAN.md" in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
# Jobsmith

[Jobsmith](https://jobsmith-roan.vercel.app) · [Browse developer jobs](https://jobsmith-roan.vercel.app/jobs)

Jobsmith helps freshers and junior developers find India, remote and foreign jobs that match
their resume. Each match shows which skills overlap and which are missing.

Search by company, title or skill and filter by role, region (India, remote,
foreign), city and remote work. Browsing needs no login. Upload a resume at
`/profile` (PDF, DOCX or TXT), correct the parsed fields, and every listing
is re-scored with matched and missing skills. Save, Skip and Applied are
stored on your account when signed in, otherwise in this browser. Use an official posting link to apply manually, or approve a batch for the Paid agent.

## Listing snapshot and account features (23 December 2026)

- **429 real listings** in the production database after the 23 December
  refresh: **40 India, 56 remote, 333 foreign**. Counts on the site are
  computed from the listings actually served.
- Sources: official company boards on Greenhouse, Lever, Ashby, Workable,
  SmartRecruiters and Recruitee, plus Headcount Labs and the Himalayas,
  Arbeitnow and Remotive remote feeds. A daily Vercel Cron refresh merges,
  dedupes and stores jobs in Neon; the bundled snapshot is only a fallback
  if the database is unreachable.
- Sign-in works with Google, GitHub and email/password. Profiles, tracker
  entries and digest preferences are stored in Neon.
- Daily digest: opt-in toggle, Brevo sending code and cron route are
  configured. No digest email is claimed as sent until a real run is
  verified in the digest log.

## Plans

| Plan | How it works |
| --- | --- |
| Free | ₹0 with explained matches, tracker, daily digest and manual applications. |
| Paid (₹299/month) | Free features plus up to 10 approved applications a day, uploaded resume, saved answers and confirmation tracking. **Demo payment (test mode)** charges ₹0 while Razorpay KYC is pending. |

### Test Paid

**Only payment is simulated. Approvals can send real applications to employers.**
The demo checkout asks for no payment details, creates no Razorpay order and
grants the signed-in account up to 30 days of Paid access without renewal.

1. Sign in at `/login`. In `/profile`, upload a resume, review the parsed fields and save to the account.
2. In `/dashboard`, confirm **Demo payment (test mode)**. Check the test label and expiry.
3. Open `/jobs` and review matched and missing skills. Select eligible jobs. Approve and queue only if you intend to apply. The limit resets at midnight in India. Repeat selections are counted and skipped.
4. Open `/dashboard#tracker`. The worker claims the run and the tracker refreshes while work is pending. A missing screening answer pauses the run. Save the answer to requeue that same run. CAPTCHA, OTP, login and unsupported controls require manual attention on the board. Never enter portal credentials in Jobsmith.
5. Check the receipt or stop reason. Only confirmed submissions appear as Applied. Review unconfirmed attempts directly with the company before taking further action.

For a safe rehearsal, use `npm run test:paid` after installing Chromium.
It runs two controlled Playwright tests with local HTML and offline browser
contexts. Missing Chromium fails this command. No employer, Neon account,
Railway queue or payment service is contacted.

## Run locally

Use Node.js 24 or newer. Run these commands from the repository root.

```sh
npm install
npx playwright install --only-shell chromium
npm run typecheck
npm test
npm run worker
npm run dev
```

Open [localhost:3000](http://localhost:3000) or the address printed by Next.js.
Run `npm run worker` whenever you want to refresh [the snapshot](apps/web/data/jobs.json)
from [the curated boards](apps/worker/src/boards.ts) and optionally Headcount
Labs. The worker needs network access. It prints filter counts and exits 1
if any board fails. A partial run can still publish listings. See
[refresh behavior](apps/worker/README.md).

The website reads refreshed jobs from Neon and falls back to the last verified bundled snapshot. Vercel Cron calls `/api/cron/refresh-jobs` daily; it uses Headcount Labs, merges and dedupes listings, and stores refresh counts.

See [RESULT.md](RESULT.md) for the latest local checks and their limitations.
[Push CI](.github/workflows/ci.yml) installs the Chromium headless shell and
system dependencies before running the tests and building the web app.

hosts. The container starts `node apps/agent/src/queue-worker.ts --loop --container`.
Each claim gets a separate Node child with a 120-second timeout. Railway
enforces container memory limits. Run one supervisor.

## Optional Oracle Ubuntu 24.04 ARM64 agent

Use one dedicated unprivileged SSH login with sudo, cgroup v2 and at least
8 GiB RAM. Run a single supervisor. Deploy the matching web routes and
database migrations first. The installer enables lingering for boot,
installs Node 24 and Playwright Chromium, and preserves existing settings.

```sh
sudo apt-get update && sudo apt-get install -y git
git clone https://github.com/Mayank-jangid007/jobsmith.git ~/jobsmith
bash ~/jobsmith/apps/agent/deploy/install.sh
nano ~/.config/jobsmith.env
# JOBSMITH_URL is the HTTPS web origin. Set AGENT_WORKER_SECRET to match Vercel.
systemctl --user enable --now jobsmith.service
systemctl --user status jobsmith.service
journalctl --user -u jobsmith.service -n 30 -f
systemctl --user stop jobsmith.service
# Update from main, reinstall locked dependencies, then start
bash ~/jobsmith/apps/agent/deploy/install.sh
systemctl --user start jobsmith.service
```

Check that lastPoll advances on empty or claimed events. Heartbeats every
15 seconds include lastClaim, lastOutcome and active count since startup.
Repeated poll-error or completion-error events require investigation.
Six transient user services can each use 1 GiB for 120 seconds, one
user and one tab each. Stop drains claims. Interrupted runs and claims
lost for five minutes require manual review before retrying. Verify on
the host with an empty queue before enabling paid traffic.

### Paid rollout

Apply the web migrations through `0005_subscription_keys.sql` before
deploying the renamed routes. The migration keeps subscription expiry and
activation unchanged. For the separate core Postgres adapter apply
`packages/core/migrations/002_paid.sql` after its initial schema. Local SQLite
upgrades on open. On the web host, set `AGENT_QUEUE_ENABLED=true` and the
matching worker secret after verifying polling.

**Demo payment (test mode)** is available to all signed-in accounts when the
queue is enabled and KYC is pending. Set `DEMO_PAYMENT_ENABLED=true` explicitly
when copying the environment template. An unset variable defaults to enabled
during this window. Set `DEMO_PAYMENT_ENABLED=false` to hide checkout, reject
new demo activations and stop demo grants from authorizing queueing, answers
or new claims. Already claimed work can finish. No new migration is required.

For live checkout, disable demo access, configure the Razorpay key ID, key
secret and webhook secret, and set `RAZORPAY_KYC_APPROVED=true` only after
approval. This also disables demo grants. Live checkout still requires
Razorpay verification. The two checkout paths cannot run together.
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

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web

✔ opaque cursors retain page size and account usage can halt a walk before its next page (5.23748ms)
✔ a per-run record budget stops after whole pages and returns a resume cursor (5.985217ms)
✔ HTTP errors expose retry guidance without echoing secrets or retrying (0.89353ms)
✔ a bad response after a charge counts the records and never follows another page (0.980971ms)
✔ remote feed rows normalize to India-eligible developer jobs (13.616423ms)
✔ foreign junior jobs are kept and counted, senior and core-Java removed transparently (7.869691ms)
ℹ tests 112
ℹ suites 0
ℹ pass 99
ℹ fail 0
ℹ cancelled 0
ℹ skipped 13
ℹ todo 0
ℹ duration_ms 4657.625156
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
 M README.md
 M apps/agent/src/index.ts
 M apps/agent/src/queue-worker.ts
 M apps/agent/src/run.ts
 M apps/agent/test/agent.test.ts
 M apps/agent/test/queue.test.ts
 M apps/web/.env.example
 M apps/web/app/api/agent/claim/route.ts
 M apps/web/app/api/billing/order/route.ts
 M apps/web/app/api/billing/verify/route.ts
 M apps/web/app/api/billing/webhook/route.ts
 M apps/web/app/api/paid/queue/route.ts
 M apps/web/app/api/tracker/route.ts
 M apps/web/app/dashboard/paid-panel.tsx
 M apps/web/app/jobs/board.tsx
 M apps/web/app/jobs/data.ts
 M apps/web/app/page.tsx
 M apps/web/app/privacy/page.tsx
 M apps/web/app/profile/page.tsx
 M apps/web/app/profile/profile-flow.tsx
 M apps/web/app/terms/page.tsx
 M apps/web/lib/paid/logic.ts
 M apps/web/lib/paid/readiness.ts
 M apps/web/lib/paid/server.ts
 M apps/web/test/paid.test.ts
 M bridge/RESULT.md
 M docs/PLAN.md
 M package.json
 M packages/core/src/index.ts
 M packages/sources/src/headcount-links.ts
 M railway.json
?? apps/agent/Dockerfile
?? apps/web/app/api/billing/demo/
?? apps/web/lib/paid/demo.ts
?? packages/core/src/official.ts
20:  uploaded resume, proof in the tracker and a pause for any unknown question, CAPTCHA, OTP or login. Demo payment (test mode) activates Paid at ₹0 while Razorpay KYC is pending. Railway polls the approved application queue. Every match shows matched and missing skills. Report
81:  tracker entry as awaiting input and ask the user. Resume only with a

 succeeded in 11842ms:
tests=0
✔ HTTP errors expose retry guidance without echoing secrets or retrying (0.89353ms)
✔ a bad response after a charge counts the records and never follows another page (0.980971ms)
✔ remote feed rows normalize to India-eligible developer jobs (13.616423ms)
✔ foreign junior jobs are kept and counted, senior and core-Java removed transparently (7.869691ms)
ℹ tests 112
ℹ suites 0
ℹ pass 99
ℹ fail 0
ℹ cancelled 0
ℹ skipped 13
ℹ todo 0
ℹ duration_ms 4657.625156
typecheck=2
--- .jobsmith/task14/baseline	2026-12-29 13:44:52.000000000 +0530
+++ .jobsmith/task14/types	2026-12-29 13:54:56.000000000 +0530
@@ -6,17 +6,16 @@
 > typecheck
 > tsc --noEmit
 
-app/api/agent/claim/route.ts(2,55): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
+app/api/agent/claim/route.ts(2,59): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 app/api/agent/complete/route.ts(2,25): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 app/api/billing/verify/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 app/api/billing/webhook/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 app/api/cron/daily-digest/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 app/api/cron/refresh-jobs/route.ts(1,22): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 app/api/digest/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
-app/api/paid/queue/route.ts(2,31): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
+app/api/paid/queue/route.ts(2,36): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 app/api/profile/route.ts(2,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 app/api/tracker/route.ts(2,25): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
-app/api/tracker/route.ts(13,69): error TS7006: Parameter 'row' implicitly has an 'any' type.
 app/profile/page.tsx(1,20): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 auth.ts(1,22): error TS2307: Cannot find module 'next-auth' or its corresponding type declarations.
 auth.ts(2,20): error TS2307: Cannot find module 'next-auth/providers/google' or its corresponding type declarations.
@@ -41,8 +40,7 @@
 lib/db/schema.ts(122,4): error TS7006: Parameter 'table' implicitly has an 'any' type.
 lib/db/schema.ts(133,4): error TS7006: Parameter 'table' implicitly has an 'any' type.
 lib/db/schema.ts(150,4): error TS7006: Parameter 'table' implicitly has an 'any' type.
-lib/paid/server.ts(1,50): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
-lib/paid/server.ts(115,45): error TS7006: Parameter 'run' implicitly has an 'any' type.
+lib/paid/server.ts(1,31): error TS2307: Cannot find module 'drizzle-orm' or its corresponding type declarations.
 npm error Lifecycle script `typecheck` failed with error:
 npm error code 2
 npm error path /Users/mj/Desktop/jobsmith/apps/web

exec
/bin/bash -lc "cat apps/web/app/credits.tsx; head -85 apps/web/app/page.tsx | tail -52; tail -55 .jobsmith/task14/types; ls -la node_modules/react-dom | head; cat .jobsmith/task14/tests | grep -E 'demo|controlled|approval resolves'" in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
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
  return (
    <main>
      <section className="hero-glow">
        <div className="wrap grid items-center gap-12 py-16 sm:py-24 lg:grid-cols-[1.05fr_.95fr]">
          <div className="reveal">
            <p className="label mb-6 flex items-center gap-3"><span className="h-px w-8 bg-emerald-400" />For fresher &amp; junior developers — India, remote &amp; foreign</p>
            <h1 className="text-[clamp(3rem,7vw,5.8rem)] leading-[.98] font-semibold tracking-[-0.07em]">
              Resume ek baar.<br /><span className="text-neutral-500">Jobs roz apne aap.</span>
            </h1>
            <p className="mt-7 max-w-xl text-lg leading-8 text-neutral-400">
              Upload your resume, correct what Jobsmith reads, and see real openings from official company boards scored against your skills — with the reason for every match.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="/profile" className="primary px-6 py-3.5 text-base">Upload resume →</Link>
              <Link href="/jobs" className="secondary px-6 py-3.5 text-base">Browse jobs, no login</Link>
            </div>
            <p className="mt-5 text-sm text-neutral-500">No portal passwords · No invented answers · Official forms only</p>
          </div>

          <section className="product-card reveal" aria-label="Current job preview">
            <div className="flex items-center justify-between border-b border-neutral-800 px-6 py-4">
              <span className="label">Current listings</span>
              <span className="flex items-center gap-2 text-xs text-emerald-300"><span className="size-2 animate-pulse rounded-full bg-emerald-400" />{jobs.length} jobs</span>
            </div>
            {featured ? <>
              <div className="px-6 py-6">
                <p className="text-sm text-neutral-400">{featured.company} · {featured.location}</p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight">{featured.title}</h2>
                <div className="mt-5 flex flex-wrap gap-2">
                  {featured.skills.map(skill => <span key={skill} className="skill-chip">{skill}</span>)}
                </div>
                <JobCredits job={featured} />
                <div className="mt-7 grid grid-cols-3 gap-3 text-center">
                  {[[summary.total, "jobs"], [summary.boards, "boards"], [summary.sources, "sources"]].map(([count, label]) => (
                    <div key={label} className="rounded-xl bg-neutral-900 px-2 py-4">
                      <strong className="block text-2xl">{count}</strong><span className="text-xs text-neutral-500">{label}</span>
                    </div>
                  ))}
                </div>
                <p className="mt-4 text-xs text-neutral-500">Refreshed {current.refreshedAt ? dateLabel(current.refreshedAt) : "recently"} · {summary.india} India · {summary.remote} remote · {summary.foreign} foreign</p>
              </div>
              <div className="border-t border-neutral-800 px-6 py-4">
                {jobs.slice(1, 3).map(job => (
                  <a key={job.id} href={job.applyUrl} target="_blank" rel="noopener noreferrer" className="flex justify-between gap-4 py-2 text-sm hover:text-emerald-300">
                    <span>{job.company} — {job.title}</span><span aria-hidden="true">↗</span>
                  </a>
                ))}
              </div>
            </> : <p className="px-6 py-10 text-neutral-400">Verified listings are unavailable until the next board refresh.</p>}
          </section>
        </div>
      </section>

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
auth.ts(23,21): error TS7006: Parameter 'credentials' implicitly has an 'any' type.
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
total 168
drwxr-xr-x  24 mj  staff   768 Dec 20 16:57 .
drwxr-xr-x  78 mj  staff  2496 Dec 29 13:43 ..
-rw-r--r--   1 mj  staff  1088 Dec 20 16:57 LICENSE
-rw-r--r--   1 mj  staff  1096 Dec 20 16:57 README.md
drwxr-xr-x  24 mj  staff   768 Dec 20 16:57 cjs
-rw-r--r--   1 mj  staff  1373 Dec 20 16:57 client.js
-rw-r--r--   1 mj  staff   101 Dec 20 16:57 client.react-server.js
-rw-r--r--   1 mj  staff  1359 Dec 20 16:57 index.js
-rw-r--r--   1 mj  staff  3054 Dec 20 16:57 package.json
﹣ controlled local multipart form pauses, resumes and records the confirmation page (0.427463ms) # Chromium is missing. Run npx playwright install chromium.
﹣ controlled queue goes from matched resume through a question to one confirmed submission (94.610206ms) # Chromium is missing. Run npx playwright install chromium.
✔ demo payment only runs with the queue and stays separate from KYC checkout (0.664226ms)
✔ demo grants are bounded, distinguishable and immediately disabled at switch-over (6.400876ms)
✔ approval resolves only current server listings and never truncates a batch (8.540891ms)
✔ demo checkout requires an authenticated explicit confirmation and ignores client identity (79.565219ms)

exec
/bin/bash -lc "node --input-type=commonjs <<'JS'
const assert=require('node:assert/strict'), fs=require('node:fs'), ts=require('typescript')
const {renderToStaticMarkup}=require('react-dom/server'), react=require('react')
const snap=require('./apps/web/data/jobs.json')
const {summarizeListings}=require('./apps/web/lib/paid/logic.ts')
const modules={
  '../lib/paid/server':{currentJobs:async()=>({jobs:snap.jobs,summary:summarizeListings(snap.jobs)})},
  '../lib/paid/readiness':require('./apps/web/lib/paid/readiness.ts'),
  './jobs/data':require('./apps/web/app/jobs/data.ts'),
}
function load(path) {
  const {outputText}=ts.transpileModule(fs.readFileSync('apps/web/app/'+path+'.tsx','utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2023,module:ts.ModuleKind.CommonJS,esModuleInterop:true}})
  const result={}
  new Function('exports','require',outputText)(result,id=>modules[id]||require(id))
  return result
}
modules['./credits']=load('credits')
const {default:home}=load('page')
const demo=\"Demo payment (test mode)\"
;(async()=>{
 Object.assign(process.env,{AGENT_QUEUE_ENABLED:'true',AGENT_WORKER_SECRET:'fixture',DEMO_PAYMENT_ENABLED:'true',RAZORPAY_KYC_APPROVED:'false'})
 const markup=renderToStaticMarkup(await home())
 assert.ok(markup.split(demo).length===4)
 assert.match(markup,/₹0 charged/)
 assert.match(markup,/Approved applications go to real employers/)
 process.env.DEMO_PAYMENT_ENABLED='false'
 const off=renderToStaticMarkup(await home())
 assert.ok("'!off.includes(demo) && off.includes('"'Checkout unavailable'))
 Object.assign(process.env,{RAZORPAY_KYC_APPROVED:'true',RAZORPAY_KEY_ID:'fixture',RAZORPAY_KEY_SECRET:'fixture',RAZORPAY_WEBHOOK_SECRET:'fixture'})
 const live=renderToStaticMarkup(await home())
 assert.ok("'!live.includes(demo) && live.includes('"'no automatic renewal'))
 console.log(\"Home React SSR: 3 modes passed on bundled listings\")
 const state={runs:[],totalJobs:0,jobs:[],entitlement:{active:false},queueReady:true,checkoutMode:'demo'}
 let first=true
 modules.react={...react,useState:initial=>{const x=react.useState(first?state:initial);first=false;return x}}
 const {PaidPanel}=load('dashboard/paid-panel')
 const panel=()=>{first=true;return renderToStaticMarkup(react.createElement(PaidPanel))}
 const free=panel()
 assert.ok(free.includes(demo) && free.includes(\"Confirm demo payment\") && "'!free.includes("Upgrade to Paid"))
 state.entitlement={active:true,demo:true}
 state.runs=[{id:'"'run',status:'paused',stopReason:'question',pendingQuestion:'Shift?',proof:{pending:{options:['Night','Day']}}}]
 const active=panel()
 assert.ok(active.includes(demo)&&active.includes('Save &amp; re-queue')&&active.includes('Night')&&"'!active.includes('"'Confirm demo payment'))
 state.runs=[{id:'run',status:'submitted',proof:{confirmation:'Application received"'!'"'}}]
 assert.match(panel(),/Application received"'!/)
 state.entitlement={active:false};state.checkoutMode="razorpay"
 assert.ok(!panel().includes(demo)&&panel().includes("Upgrade to Paid"))
 console.log("Dashboard React SSR: 4 injected states passed")
})()
JS' in /Users/mj/Desktop/jobsmith
 succeeded in 599ms:
Home React SSR: 3 modes passed on bundled listings
Dashboard React SSR: 4 injected states passed

codex
All seven React rendering checks passed with fixture data, covering pricing, FAQ, checkout, paused questions, and receipt display. The Railway dependency dry run also passed. I couldn’t start isolated PostgreSQL because the sandbox denied shared memory, so I’ll mark the database transactions as unverified.
exec
/bin/bash -lc "node --test 'apps/web/test/*.test.ts' > .jobsmith/task14/web-tests.log 2>&1; tail -8 .jobsmith/task14/web-tests.log; node_modules/.bin/tsc --noEmit > .jobsmith/task14/root.log 2>&1; echo root="'$?; cat .jobsmith/task14/root.log; node_modules/.bin/tsc -p .jobsmith/task14/partial.json > .jobsmith/task14/partial.log; echo cached-check=$?; cat .jobsmith/task14/partial.log' in /Users/mj/Desktop/jobsmith
 succeeded in 11071ms:
ℹ tests 42
ℹ suites 0
ℹ pass 42
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 1437.749079
root=0
cached-check=2
apps/web/auth.ts(1,22): error TS2307: Cannot find module 'next-auth' or its corresponding type declarations.
apps/web/auth.ts(2,20): error TS2307: Cannot find module 'next-auth/providers/google' or its corresponding type declarations.
apps/web/auth.ts(3,20): error TS2307: Cannot find module 'next-auth/providers/github' or its corresponding type declarations.
apps/web/auth.ts(4,25): error TS2307: Cannot find module 'next-auth/providers/credentials' or its corresponding type declarations.
apps/web/auth.ts(5,32): error TS2307: Cannot find module '@auth/drizzle-adapter' or its corresponding type declarations.
apps/web/auth.ts(23,21): error TS7006: Parameter 'credentials' implicitly has an 'any' type.
apps/web/auth.ts(47,11): error TS7031: Binding element 'token' implicitly has an 'any' type.
apps/web/auth.ts(47,18): error TS7031: Binding element 'user' implicitly has an 'any' type.
apps/web/auth.ts(51,15): error TS7031: Binding element 'session' implicitly has an 'any' type.
apps/web/auth.ts(51,24): error TS7031: Binding element 'token' implicitly has an 'any' type.
apps/web/drizzle.config.ts(1,30): error TS2307: Cannot find module 'drizzle-kit' or its corresponding type declarations.
apps/web/lib/db/index.ts(1,22): error TS2307: Cannot find module '@neondatabase/serverless' or its corresponding type declarations.
apps/web/lib/db/schema.ts(4,41): error TS2307: Cannot find module 'next-auth/adapters' or its corresponding type declarations.

exec
/bin/bash -lc "git diff --check -- . ':"'!bridge'"'; git diff --name-only -- . ':"'!bridge'"'; git ls-files --others --exclude-standard; grep -n 'Task 14' EVIDENCE.md RESULT.md; tail -8 .jobsmith/task14/web-tests.log; tail -8 .jobsmith/task14/tests; cat .jobsmith/task14/partial.log | head -20; cat apps/web/test/paid.test.ts | grep -c '"'^test'"'" in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
README.md
apps/agent/src/index.ts
apps/agent/src/queue-worker.ts
apps/agent/src/run.ts
apps/agent/test/agent.test.ts
apps/agent/test/queue.test.ts
apps/web/.env.example
apps/web/app/api/agent/claim/route.ts
apps/web/app/api/billing/order/route.ts
apps/web/app/api/billing/verify/route.ts
apps/web/app/api/billing/webhook/route.ts
apps/web/app/api/paid/queue/route.ts
apps/web/app/api/tracker/route.ts
apps/web/app/dashboard/paid-panel.tsx
apps/web/app/jobs/board.tsx
apps/web/app/jobs/data.ts
apps/web/app/page.tsx
apps/web/app/privacy/page.tsx
apps/web/app/profile/page.tsx
apps/web/app/profile/profile-flow.tsx
apps/web/app/terms/page.tsx
apps/web/lib/paid/logic.ts
apps/web/lib/paid/readiness.ts
apps/web/lib/paid/server.ts
apps/web/test/paid.test.ts
docs/PLAN.md
package.json
packages/core/src/index.ts
packages/sources/src/headcount-links.ts
railway.json
apps/agent/Dockerfile
apps/web/app/api/billing/demo/route.ts
apps/web/lib/paid/demo.ts
packages/core/src/official.ts
ℹ tests 42
ℹ suites 0
ℹ pass 42
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 1437.749079
ℹ tests 112
ℹ suites 0
ℹ pass 99
ℹ fail 0
ℹ cancelled 0
ℹ skipped 13
ℹ todo 0
ℹ duration_ms 4657.625156
apps/web/auth.ts(1,22): error TS2307: Cannot find module 'next-auth' or its corresponding type declarations.
apps/web/auth.ts(2,20): error TS2307: Cannot find module 'next-auth/providers/google' or its corresponding type declarations.
apps/web/auth.ts(3,20): error TS2307: Cannot find module 'next-auth/providers/github' or its corresponding type declarations.
apps/web/auth.ts(4,25): error TS2307: Cannot find module 'next-auth/providers/credentials' or its corresponding type declarations.
apps/web/auth.ts(5,32): error TS2307: Cannot find module '@auth/drizzle-adapter' or its corresponding type declarations.
apps/web/auth.ts(23,21): error TS7006: Parameter 'credentials' implicitly has an 'any' type.
apps/web/auth.ts(47,11): error TS7031: Binding element 'token' implicitly has an 'any' type.
apps/web/auth.ts(47,18): error TS7031: Binding element 'user' implicitly has an 'any' type.
apps/web/auth.ts(51,15): error TS7031: Binding element 'session' implicitly has an 'any' type.
apps/web/auth.ts(51,24): error TS7031: Binding element 'token' implicitly has an 'any' type.
apps/web/drizzle.config.ts(1,30): error TS2307: Cannot find module 'drizzle-kit' or its corresponding type declarations.
apps/web/lib/db/index.ts(1,22): error TS2307: Cannot find module '@neondatabase/serverless' or its corresponding type declarations.
apps/web/lib/db/schema.ts(4,41): error TS2307: Cannot find module 'next-auth/adapters' or its corresponding type declarations.
16

exec
/bin/bash -lc "cat apps/web/app/api/agent/complete/route.ts; cat packages/core/src/index.ts | tail -9; cat apps/web/lib/paid/readiness.ts; cat apps/web/app/dashboard/paid-panel.tsx | sed -n '68,115p'; cat apps/web/test/jobs.test.ts | grep 'test(' | wc -l; cat apps/agent/test/agent.test.ts | tail -90" in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
import { NextResponse } from "next/server"
import { and, eq } from "drizzle-orm"
import { secretMatches, validateWorkerOutcome } from "../../../../lib/paid/logic"
import { applicationRuns } from "../../../../lib/paid/server"
import { getDb } from "../../../../lib/db"
export const runtime = "nodejs"
export async function POST(request: Request) {
  if (!secretMatches(request.headers.get("x-agent-secret"), process.env.AGENT_WORKER_SECRET)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  const runId = String(body.runId ?? ""), workerId = String(body.workerId ?? "")
  const outcome = validateWorkerOutcome(body.outcome)
  if (!runId || !workerId || !outcome) return NextResponse.json({ error: "Valid runId, workerId and outcome with proof are required" }, { status: 400 })
  const status = outcome.state === "submitted" ? "submitted" : outcome.state
  const [updated] = await db.update(applicationRuns).set({
    status, claimedBy: null,
    proof: outcome as unknown as Record<string, unknown>,
    stopReason: outcome.state === "paused" ? outcome.pending.kind : outcome.state === "submitted" ? null : outcome.reason,
    pendingQuestion: outcome.state === "paused" ? outcome.pending.text : null,
    submittedAt: outcome.state === "submitted" ? new Date() : null,
    updatedAt: new Date(),
  }).where(and(eq(applicationRuns.id, runId), eq(applicationRuns.claimedBy, workerId), eq(applicationRuns.status, "claimed"))).returning()
  if (!updated) return NextResponse.json({ error: "Run is not claimed by this worker" }, { status: 409 })
  return NextResponse.json({ ok: true, run: updated })
}
    return { allowed: false, reason: "Unknown or inactive entitlement", capabilities: [] }
  }
  const capabilities = [...capabilitiesByPlan[entitlement.plan]]
  const allowed = capabilities.includes(action)
  const reason = allowed ? "Included in plan" : "Unavailable on this plan"
  return { allowed, reason, capabilities }
}

export { classifyLink, officialBoard, isOfficialBoardJob } from "./official.ts"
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

      18
          <label>Phone<input name="phone" type="tel" required></label>
          <label>Resume<input name="resume" type="file" required></label>
          <label>Preferred shift?<input name="shift" required></label>
          <button type="submit">Submit application</button>
        </form>` })
    }
    if (req.method() !== "POST" || new URL(req.url()).pathname !== "/confirmation") return route.abort()
    posts.push(req.postDataBuffer()!.toString())
    await route.fulfill({ contentType: "text/html", body: "<main>Application received!</main>" })
  }
  const form = { ...request, profile: { ...request.profile, phone: "5550100" }, saved: [] }
  const paused = await apply(form, deps)
  assert.equal(paused.state, "paused")
  assert.deepEqual(paused.pending, { kind: "question", text: "Preferred shift?" })
  assert.equal(posts.length, 0)
  const proof = await apply({ ...form, saved: [{ userId: key.userId, question: paused.pending.text, value: "Day" }] }, deps)
  assert.equal(proof.state, "submitted")
  assert.equal(proof.confirmation, "Application received!")
  assert.deepEqual(tracker.history(key), [paused, proof])
  assert.equal(posts.length, 1)
  for (const value of ["Sam Example", "sam@example.test", "5550100", "resume.pdf", "fixture", "Day"])
    assert.ok(posts[0]!.includes(value))
})

test("controlled queue goes from matched resume through a question to one confirmed submission", async t => {
  const { poll } = await import("../src/queue-worker.ts")
  const { execute } = await import("../src/run.ts")
  const { parseResumeText, sanitizeProfile } = await import("../../web/lib/profile/profile.ts")
  const { matchedJobs } = await import("../../web/app/jobs/data.ts")
  const { approvedJobs, demoSubscription, isPaidActive, screeningAnswer, validateWorkerOutcome } =
    await import("../../web/lib/paid/logic.ts")
  const text = "Sam Example\nsam@example.test\nTypeScript Developer in Bengaluru"
  const profile = sanitizeProfile({ ...parseResumeText(text, "resume.txt"),
    resumeData: Buffer.from(text).toString("base64"), resumeMediaType: "text/plain" })
  const job = { ...request.job, source: "headcount" as const, slug: "india", linkType: "direct-ats" as const,
    id: key.jobId, remote: false, skills: ["TypeScript", "Python"] }
  const [match] = matchedJobs([job], profile.skills)
  assert.equal(match?.score, 50)
  const [approved] = approvedJobs([match!.job.id], [job])
  const run = { ...approved!, userId: key.userId }
  assert.equal(run.source, "lever")
  const grant = demoSubscription(run.userId)
  const entitlement = { plan: grant.plan, active: isPaidActive(grant, new Date(), true) }
  assert.equal(entitlement.active, true)
  if (!await hasBrowser(t)) return

  const savedAnswers: { userId: string; question: string; value: string }[] = []
  const history: unknown[] = []
  const posts: string[] = []
  const transport: typeof fetch = async (url, init) => {
    const data = JSON.parse(String(init?.body))
    if (String(url).endsWith("/claim")) return Response.json({ run, profile, entitlement, savedAnswers })
    assert.equal(data.runId, run.id)
    history.push(validateWorkerOutcome(data.outcome))
    return Response.json({ ok: true })
  }
  const cycle = () => poll({ baseUrl: "https://queue.test", secret: "fixture" }, new AbortController().signal,
    claim => execute(claim, {
      getBrowser: async () => browser,
      serveOffline: async route => {
        const req = route.request()
        if (req.url() !== job.applyUrl) return route.abort()
        if (req.method() === "GET") return route.fulfill({ contentType: "text/html", body: `
          <form method="post" enctype="multipart/form-data">
            <label>Full name<input name="name" required></label>
            <label>Email<input type="email" name="email" required></label>
            <label>Resume<input type="file" name="resume" required></label>
            <label>Preferred shift?<select name="shift"><option>Day</option><option>Night</option></select></label>
            <button type="submit">Submit application</button>
          </form>` })
        if (req.method() !== "POST") return route.abort()
        posts.push(req.postDataBuffer()!.toString())
        await route.fulfill({ contentType: "text/html", body: "<main>Application received!</main>" })
      },
    }), transport, () => {}, false)

  await cycle()
  assert.equal(posts.length, 0)
  const question = "Preferred shift?"
  const paused = { state: "paused", pending: { kind: "question", text: question, options: ["Day", "Night"] } }
  assert.deepEqual(history, [paused])
  const answer = screeningAnswer({ status: "paused", stopReason: "question", pendingQuestion: question, proof: history[0] }, question, "Night")
  assert.ok(answer)
  savedAnswers.push({ userId: run.userId, question, value: answer })
  await cycle()
  assert.deepEqual(history, [paused, { state: "submitted", confirmation: "Application received!" }])
  assert.equal(posts.length, 1)
  for (const field of ["Sam Example", "sam@example.test", "resume.txt", "Night"]) assert.ok(posts[0]!.includes(field))
  assert.equal(browser.contexts().length, 0)
})

exec
/bin/bash -lc "node --input-type=module <<'TASK14'
import {readFileSync,writeFileSync,mkdirSync} from \"node:fs\"
import {dirname} from \"node:path\"
const read=p=>readFileSync(p,\"utf8\")
const write=(p,s)=>{mkdirSync(dirname(p),{recursive:true});writeFileSync(p,s)}
const change=(p,...pairs)=>{let s=read(p); for(const [a,b] of pairs){let v=s.replace(a,b);if(v===s)throw Error(p+\" missing \"+a);s=v}write(p,s)}
const web=\"apps/web/\",agent=\"apps/agent/\",app=web+\"app/\",api=app+\"api/\",paid=web+\"lib/paid/\"
write(\"RESULT.md\","'`# Task 14 verification · 29 December 2026

**Build, test and debug · Verification blocked.** Demo payment (test mode)
charges ₹0. Applications require separate approval and are real. No live
payment, employer submission, database change, push or deployment was made.

| Check on Node 24.11.0 | Result |
| --- | --- |
| Root '"\\"'`tsc --noEmit'"\\"'` | Exit 0, 0 diagnostics |
| '"\\"'`npm run typecheck'"\\"'` including web | Exit 2, 35 web diagnostics. 24 missing modules, 7 implicit parameter types and 4 implicit destructured types |
| '"\\"'`npm test'"\\"'` | Exit 0, 112 tests, 0 suites, 99 passed, 0 failed, 0 cancelled, 13 Chromium skips, 0 todo |
| Web tests separately | 42 passed of 42, 0 failed, 0 skipped |
| '"\\"'`npm run test:paid'"\\"'` with the installed Chrome headless shell | Exit 1, 2 tests, 0 passed, 2 failed, 0 skipped. Both browser processes exited with SIGTRAP before reaching the offline forms |
| '"\\"'`npm run build'"\\"'` | Exit 1, 5 unresolved drizzle-orm imports, 0 routes generated |
| Supplemental React rendering | 3 home modes and 4 dashboard states passed with local fixture data |
| Railway dependencies | Offline npm ci dry run accepted the Dockerfile workspace selection. 8 entries on this Mac. No container build or deployment |

The checkout began with empty dependency directories. Web typecheck initially
reported 37 diagnostics. Missing packages include Drizzle ORM, Drizzle Kit,
Neon, NextAuth and its Drizzle adapter. Download hosts failed DNS resolution.
Automatic approval rejected the isolated npm install, Chromium download,
external browser tests and initialization of a local PostgreSQL cluster.
The sandbox denied PostgreSQL shared memory. The production database was
never used as a fallback.

The owner reported Railway polling and a heartbeat without 401 on 29 December.
This run did not verify hosted login, account saves, SQL transactions, a
Railway claim or a browser receipt. After dependencies and Chromium are
available, rerun '"\\"'`npm run typecheck'"\\"'`, '"\\"'`npm test'"\\"'`, '"\\"'`npm run test:paid'"\\"'` and
'"\\"'`npm run build'"\\"'`. See [the rehearsal and switch-over guide](README.md#test-paid).

---

`+read("RESULT.md"))
write("EVIDENCE.md",read("EVIDENCE.md").trimEnd()+`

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
  '"\\"'`DEMO_PAYMENT_ENABLED=false'"\\"'` or approving KYC disables demo activation
  and authorization for new work. Razorpay still has separate verification.
- Debug — The owner verified Railway polling on 29 December. The old worker
  only launched claims through a systemd user service. Added a Railway
  container with Chromium and a timed child process, keeping systemd
  support. The web and engine also disagreed about direct Headcount links
  and EU boards. They now share the connector'"'s board classification and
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
"'`)
TASK14
npm run typecheck > .jobsmith/task14/types 2>&1 & types=$!; npm test > .jobsmith/task14/tests 2>&1; echo tests=$?; tail -8 .jobsmith/task14/tests; wait $types; echo typecheck=$?; grep -o '"'error TS[0-9]*' .jobsmith/task14/types | sort | uniq -c; npm run build > .jobsmith/task14/build.log 2>&1; echo build="'$?; grep '"'Module not found' .jobsmith/task14/build.log | sort | uniq -c; git diff --check -- . ':"'!bridge'"'; git status --short" in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc "head -36 RESULT.md; tail -52 EVIDENCE.md; git diff --check -- . ':"'!bridge'"'; git diff --stat -- . ':"'!bridge'"'; git ls-files --others --exclude-standard; cat .jobsmith/task14/tests | tail -9; cat .jobsmith/task14/types | head -9" in /Users/mj/Desktop/jobsmith
 succeeded in 51ms:
# Task 14 verification · 29 December 2026

**Build, test and debug · Verification blocked.** Demo payment (test mode)
charges ₹0. Applications require separate approval and are real. No live
payment, employer submission, database change, push or deployment was made.

| Check on Node 24.11.0 | Result |
| --- | --- |
| Root `tsc --noEmit` | Exit 0, 0 diagnostics |
| `npm run typecheck` including web | Exit 2, 35 web diagnostics. 24 missing modules, 7 implicit parameter types and 4 implicit destructured types |
| `npm test` | Exit 0, 112 tests, 0 suites, 99 passed, 0 failed, 0 cancelled, 13 Chromium skips, 0 todo |
| Web tests separately | 42 passed of 42, 0 failed, 0 skipped |
| `npm run test:paid` with the installed Chrome headless shell | Exit 1, 2 tests, 0 passed, 2 failed, 0 skipped. Both browser processes exited with SIGTRAP before reaching the offline forms |
| `npm run build` | Exit 1, 5 unresolved drizzle-orm imports, 0 routes generated |
| Supplemental React rendering | 3 home modes and 4 dashboard states passed with local fixture data |
| Railway dependencies | Offline npm ci dry run accepted the Dockerfile workspace selection. 8 entries on this Mac. No container build or deployment |

The checkout began with empty dependency directories. Web typecheck initially
reported 37 diagnostics. Missing packages include Drizzle ORM, Drizzle Kit,
Neon, NextAuth and its Drizzle adapter. Download hosts failed DNS resolution.
Automatic approval rejected the isolated npm install, Chromium download,
external browser tests and initialization of a local PostgreSQL cluster.
The sandbox denied PostgreSQL shared memory. The production database was
never used as a fallback.

The owner reported Railway polling and a heartbeat without 401 on 29 December.
This run did not verify hosted login, account saves, SQL transactions, a
Railway claim or a browser receipt. After dependencies and Chromium are
available, rerun `npm run typecheck`, `npm test`, `npm run test:paid` and
`npm run build`. See [the rehearsal and switch-over guide](README.md#test-paid).

---

# Jobsmith verification · 28 December 2026

Each stage ran npm run typecheck, npm test and npm run build. The sandbox blocked staging in the original checkout. The separate local review repository contains the commits. Nothing was pushed. Oracle host verification and Razorpay KYC remain pending. No real applications were sent.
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
 EVIDENCE.md                               |  48 +++++++++++
 README.md                                 |  70 +++++++++++-----
 RESULT.md                                 |  33 ++++++++
 apps/agent/src/index.ts                   |  21 +----
 apps/agent/src/queue-worker.ts            |  25 +++++-
 apps/agent/src/run.ts                     |  13 +--
 apps/agent/test/agent.test.ts             |  71 +++++++++++++++-
 apps/agent/test/queue.test.ts             |  10 +++
 apps/web/.env.example                     |   1 +
 apps/web/app/api/agent/claim/route.ts     |   5 +-
 apps/web/app/api/billing/order/route.ts   |   2 +-
 apps/web/app/api/billing/verify/route.ts  |   2 +-
 apps/web/app/api/billing/webhook/route.ts |   2 +-
 apps/web/app/api/paid/queue/route.ts      |  63 ++++++++++----
 apps/web/app/api/tracker/route.ts         |  15 +++-
 apps/web/app/dashboard/paid-panel.tsx     | 131 ++++++++++++++++++++----------
 apps/web/app/jobs/board.tsx               |  33 ++++----
 apps/web/app/jobs/data.ts                 |  29 +------
 apps/web/app/page.tsx                     |  37 +++++----
 apps/web/app/privacy/page.tsx             |   6 +-
 apps/web/app/profile/page.tsx             |   4 +-
 apps/web/app/profile/profile-flow.tsx     |   6 +-
 apps/web/app/terms/page.tsx               |   4 +-
 apps/web/lib/paid/logic.ts                |  80 +++++++++++-------
 apps/web/lib/paid/readiness.ts            |  12 +++
 apps/web/lib/paid/server.ts               |  92 +++++++++++++--------
 apps/web/test/paid.test.ts                |  92 +++++++++++++++++++++
 docs/PLAN.md                              |   2 +-
 package.json                              |   1 +
 packages/core/src/index.ts                |   2 +
 packages/sources/src/headcount-links.ts   |  41 +---------
 railway.json                              |  11 ++-
 32 files changed, 669 insertions(+), 295 deletions(-)
apps/agent/Dockerfile
apps/web/app/api/billing/demo/route.ts
apps/web/lib/paid/demo.ts
packages/core/src/official.ts
✔ foreign junior jobs are kept and counted, senior and core-Java removed transparently (11.532145ms)
ℹ tests 112
ℹ suites 0
ℹ pass 99
ℹ fail 0
ℹ cancelled 0
ℹ skipped 13
ℹ todo 0
ℹ duration_ms 4316.048764

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web


 succeeded in 16602ms:
tests=0
ℹ tests 112
ℹ suites 0
ℹ pass 99
ℹ fail 0
ℹ cancelled 0
ℹ skipped 13
ℹ todo 0
ℹ duration_ms 4316.048764
typecheck=2
  24 error TS2307
   7 error TS7006
   4 error TS7031
build=1
   5 Module not found: Can't resolve 'drizzle-orm'
 M EVIDENCE.md
 M README.md
 M RESULT.md
 M apps/agent/src/index.ts
 M apps/agent/src/queue-worker.ts
 M apps/agent/src/run.ts
 M apps/agent/test/agent.test.ts
 M apps/agent/test/queue.test.ts
 M apps/web/.env.example
 M apps/web/app/api/agent/claim/route.ts
 M apps/web/app/api/billing/order/route.ts
 M apps/web/app/api/billing/verify/route.ts
 M apps/web/app/api/billing/webhook/route.ts
 M apps/web/app/api/paid/queue/route.ts
 M apps/web/app/api/tracker/route.ts
 M apps/web/app/dashboard/paid-panel.tsx
 M apps/web/app/jobs/board.tsx
 M apps/web/app/jobs/data.ts
 M apps/web/app/page.tsx
 M apps/web/app/privacy/page.tsx
 M apps/web/app/profile/page.tsx
 M apps/web/app/profile/profile-flow.tsx
 M apps/web/app/terms/page.tsx
 M apps/web/lib/paid/logic.ts
 M apps/web/lib/paid/readiness.ts
 M apps/web/lib/paid/server.ts
 M apps/web/test/paid.test.ts
 M bridge/RESULT.md
 M docs/PLAN.md
 M package.json
 M packages/core/src/index.ts
 M packages/sources/src/headcount-links.ts
 M railway.json
?? apps/agent/Dockerfile
?? apps/web/app/api/billing/demo/
?? apps/web/lib/paid/demo.ts
?? packages/core/src/official.ts

codex
Task 14 implementation is in the workspace. **End-to-end verification remains blocked.**

- Added **Demo payment (test mode)** with ₹0 activation for up to 30 days. Razorpay remains intact.
- Fixed Railway claim execution and aligned official-board eligibility across the web and agent.
- Strengthened daily limits, duplicate protection, answer requeueing and tracker proof.

| Verification | Result |
|---|---|
| Root TypeScript | Passed |
| Web typecheck | 35 errors |
| Full tests | 99 passed, 0 failed, 13 skipped |
| Web tests | 42/42 passed |
| Strict Playwright tests | 2 failed at browser startup |
| Web build | 5 missing-module errors |

Automatic approval rejected dependency installation, browser execution outside the sandbox and local PostgreSQL initialization.

Demo checkout defaults on when the queue is enabled and KYC is pending. Set `DEMO_PAYMENT_ENABLED=false` to disable it.

Updated [RESULT.md](RESULT.md), [EVIDENCE.md](EVIDENCE.md) and [README.md](README.md).

No money was charged, no real application was submitted, and nothing was pushed. Bridge retains push responsibility.
tokens used
2,09,645
Task 14 implementation is in the workspace. **End-to-end verification remains blocked.**

- Added **Demo payment (test mode)** with ₹0 activation for up to 30 days. Razorpay remains intact.
- Fixed Railway claim execution and aligned official-board eligibility across the web and agent.
- Strengthened daily limits, duplicate protection, answer requeueing and tracker proof.

| Verification | Result |
|---|---|
| Root TypeScript | Passed |
| Web typecheck | 35 errors |
| Full tests | 99 passed, 0 failed, 13 skipped |
| Web tests | 42/42 passed |
| Strict Playwright tests | 2 failed at browser startup |
| Web build | 5 missing-module errors |

Automatic approval rejected dependency installation, browser execution outside the sandbox and local PostgreSQL initialization.

Demo checkout defaults on when the queue is enabled and KYC is pending. Set `DEMO_PAYMENT_ENABLED=false` to disable it.

Updated [RESULT.md](RESULT.md), [EVIDENCE.md](EVIDENCE.md) and [README.md](README.md).

No money was charged, no real application was submitted, and nothing was pushed. Bridge retains push responsibility.
