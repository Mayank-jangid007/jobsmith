OpenAI Codex v0.175.0
--------
workdir: /Users/mj/Desktop/jobsmith
model: gpt-6.3-astra
provider: openai
approval: never
sandbox: workspace-write [workdir, /tmp, $TMPDIR]
reasoning effort: high
reasoning summaries: none
session id: 01a2980f-f05d-73d2-a3b2-d9fb1b5abf51
--------
user
# Task 6 — Debug, refactor, CI and evidence completion
Reasoning-Effort: high

Read AGENTS.md, docs/PLAN.md and EVIDENCE.md first. Follow AGENTS.md exactly.
Stages: Debug + Refactor + Automate. One large task, all changes in this run.

1. Debug: fix the Workable connector redirect failure seen in the live run
   (workable/fioneer: fetch failed, unexpected redirect). Add a regression
   test with a fixture. Report root cause in EVIDENCE.md Stage 5.
2. Refactor: remove duplicated connector error handling into one shared
   helper in packages/sources, keep behaviour identical, tests must pass
   unchanged in count or grow. Record in EVIDENCE.md Stage 6.
3. Automate: add GitHub Actions CI (.github/workflows/ci.yml) running
   install, typecheck, test and web build on push. Add a worker refresh
   script entry (npm run worker) documented in README. Record Stage 8.
4. Evidence: complete EVIDENCE.md entries for Stages 5, 6 and 8 with date,
   prompt summary, model, reasoning level (high), result, verification
   with exact numbers, what went wrong and the fix. Leave Stage 7
   (Deploy) for the live URL entry.
5. Run typecheck, full tests and web build. Report exact results.
   Browser tests that cannot run must be named, not hidden.

Rules: free tiers only, no secrets, no portal scraping/passwords, no
silent filtering, demo data stays labelled. Do not push; bridge pushes.
codex
I’ll read the repo instructions, plan, and evidence first, then trace the Workable redirect and establish the test baseline. I’ll leave Stage 7 and pushing to the bridge.
exec
/bin/bash -lc 'cat AGENTS.md docs/PLAN.md EVIDENCE.md' in /Users/mj/Desktop/jobsmith
 succeeded in 34ms:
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
- Entries are written when the work happens, not reconstructed later.
- Only work actually done by Codex is credited to Codex. Research, design
  and review done by the developer (with AI assistance) are labelled as such.
- A `/status` screenshot is saved for major stages under `docs/evidence/`.

## Stage 1 — Understand (problem and research)

### 2026-12-19 — Job-source research (developer-led, before Codex build)

- What: Tested where India fresher developer jobs actually come from.
  Six ATS public APIs, six free remote feeds, five aggregator APIs,
  slug discovery across 6,198 company boards, and a clean Headcount Labs
  India junior sample.
- Key numbers: 646 India-relevant boards; 437 India non-senior developer
  jobs; 21 junior-title jobs; remote feeds gave ~1 India job total;
  Headcount sample 55 clean junior jobs, 0 login walls.
- Decision: Basic sourcing = 6 ATS APIs (direct apply forms) + Headcount
  Labs (volume) + remote feeds as Free extra. No portal scraping.
- Codex role: none yet. First Codex task is to validate this research
  summary against the repo docs and turn it into the worker design.

## Stage 2 — Plan

### 2026-12-20 — Task 1, planning and scaffolding

- Prompt summary — Validate README.md against AGENTS.md, plan the lifecycle,
  build order, contracts, data and risks, then scaffold npm workspaces and
  document each app and package without adding application code.
- Model and reasoning — Codex (GPT-6), high reasoning requested.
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
- Model and reasoning — Codex (GPT-6), high reasoning requested.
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
- Model and reasoning — Codex (GPT-6), high reasoning requested.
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
- Model and reasoning — Codex (GPT-6), medium reasoning requested.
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
- Model and reasoning — Codex (GPT-6), medium reasoning requested.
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
- Model and reasoning — Codex (GPT-6), high reasoning requested.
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

## Stage 4 — Test

### 2026-12-20 — Task 2, offline fixtures and CLI smoke check

- Prompt summary — Exercise normalization, filter counts, deduplication
  and match explanations using node:test with no network in tests. Run
  root typecheck and test scripts and record the results.
- Model and reasoning — Codex (GPT-6), high reasoning requested.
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
- Model and reasoning — Codex (GPT-6), medium reasoning requested.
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
- Model and reasoning — Codex (GPT-6), high reasoning requested.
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

## Stage 6 — Refactor

## Stage 7 — Deploy

## Stage 8 — Automate

exec
/bin/bash -lc "git status --short; node --version; npm --version; cat package.json apps/{worker,agent,web}/package.json packages/sources/package.json; rg --files -g 'AGENTS.md' -g '"'!node_modules'"' -g '*test*' -g 'packages/sources/**' -g 'apps/worker/**' -g '.github/**'; cat README.md; rg -n 'unexpected redirect|workable/fioneer|apply.workable|redirect:' --glob '"'!package-lock.json'"'" in /Users/mj/Desktop/jobsmith
 succeeded in 4833ms:
 M bridge/RESULT.md
v24.11.0
11.6.1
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
  "name": "@jobsmith/worker",
  "private": true,
  "type": "module",
  "dependencies": {
    "@jobsmith/core": "*",
    "@jobsmith/sources": "*"
  }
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
{
  "name": "@jobsmith/web",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "next dev",
    "build": "next build --webpack",
    "typecheck": "tsc --noEmit",
    "test": "node --test \"test/*.test.ts\""
  },
  "dependencies": {
    "@jobsmith/core": "*",
    "next": "16.3.0",
    "react": "19.3.1",
    "react-dom": "19.3.1"
  },
  "devDependencies": {
    "@tailwindcss/postcss": "4.3.3",
    "@types/react": "19.3.3",
    "@types/react-dom": "19.3.0",
    "postcss": "8.5.34",
    "tailwindcss": "4.3.3"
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
AGENTS.md
packages/sources/src/workable.ts
packages/sources/src/smartrecruiters.ts
packages/sources/src/index.ts
packages/sources/src/lever.ts
packages/sources/src/greenhouse.ts
packages/sources/src/ashby.ts
packages/sources/src/connector.ts
packages/sources/src/recruitee.ts
packages/sources/package.json
packages/sources/README.md
packages/core/test/tracker.test.ts
packages/core/test/core.test.ts
packages/sources/test/connectors.test.ts
packages/resume/test/resume.test.ts
packages/answers/test/answers.test.ts
apps/agent/test/agent.test.ts
apps/worker/src/jobs.ts
apps/worker/src/cli.ts
apps/worker/src/pipeline.ts
apps/worker/package.json
apps/worker/README.md
apps/web/test/demo.test.ts
apps/worker/test/worker.test.ts
# Jobsmith

Resume-matched jobs for India fresher and junior developers, with an agent that
applies on official company job boards — and stops to ask when a form asks
something it does not know.

## The problem

A fresher developer in India spends hours every day searching portals, most of
which show senior roles, sales roles, or jobs that need 3+ years. Applying is
the same form filled again and again. Auto-apply bots exist, but they blast
applications, guess answers, and ask for portal passwords.

Jobsmith takes the opposite approach:

- Jobs come only from official company boards (Greenhouse, Lever, Ashby,
  Workable, SmartRecruiters, Recruitee) and a job-data API — no portal
  scraping, no passwords.
- The user uploads a resume once. Jobs are matched against real skills and
  experience, with a match reason shown for every job.
- Free plan: matched jobs, the user applies himself.
- Paid plan: an agent fills the official form and applies, with proof and a
  tracker for every application.
- If a form asks something unknown, the agent stops and asks the user.
  It never guesses.

## Research behind it (19 Dec 2026)

- 646 company boards with India jobs verified through public ATS APIs
  (6,198 slugs tried, 5,455 live boards).
- 11,980 India jobs on clean boards; 437 India non-senior developer jobs;
  only 21 with junior/intern in the title — companies rarely say "junior",
  so the worker reads experience from the job description.
- Headcount Labs sample: 55 clean India junior developer jobs, 0 login walls,
  apply links on direct company/ATS forms.

## Stack

- Next.js + TypeScript + Tailwind (web)
- TypeScript worker (job fetching, filtering, matching)
- Neon Postgres (database), Cloudflare R2 (resume files)
- Playwright (apply agent, one browser context per user)
- Gemini / OpenRouter (resume parsing, unknown-question help)

## Status

In active development for the GeeksforGeeks x OpenAI Build with Codex
challenge. See `EVIDENCE.md` for the stage-by-stage build log and
`AGENTS.md` for the rules the coding agent follows.
apps/worker/test/worker.test.ts:118:      { shortcode: "d", title: job.title, location: { city: "Pune" }, url: "https://apply.workable.com/example/j/d/" },
bridge/TASK.md:8:   (workable/fioneer: fetch failed, unexpected redirect). Add a regression
apps/agent/src/index.ts:34:    workable: ["apply.workable.com"],
packages/sources/test/connectors.test.ts:72:  const applyUrl = "https://apply.workable.com/example/j/ABC/apply/"
bridge/RESULT.md:20:   (workable/fioneer: fetch failed, unexpected redirect). Add a regression
bridge/RESULT.md:440:/bin/bash -lc "git status --short; node --version; npm --version; cat package.json apps/{worker,agent,web}/package.json packages/sources/package.json; rg --files -g 'AGENTS.md' -g '"'!node_modules'"' -g '*test*' -g 'packages/sources/**' -g 'apps/worker/**' -g '.github/**'; cat README.md; rg -n 'unexpected redirect|workable/fioneer|apply.workable|redirect:' --glob '"'!package-lock.json'"'" in /Users/mj/Desktop/jobsmith
packages/sources/src/connector.ts:75:          const response = await request(api.url(board.slug, rows.length), { signal, redirect: "error" })

exec
/bin/bash -lc 'cat packages/sources/src/*.ts packages/sources/test/*.ts; cat apps/worker/src/{cli,pipeline}.ts apps/worker/README.md packages/sources/README.md; cat tsconfig.json; ls -la node_modules/playwright*; cat apps/agent/test/agent.test.ts | head -180' in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
import { connector, locations, optionalText, plainText, record, required } from "./connector.ts"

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
        externalId: required(row.id ?? row.jobUrl, "id or jobUrl"),
        title: required(row.title, "title"),
        ...locations(names, countries),
        description: optionalText(row.descriptionPlain) || plainText(row.descriptionHtml),
        applyUrl: required(row.applyUrl, "applyUrl"),
      }
    },
  }, request)
}
import type { CompanySlug, Job, Source, SourceConnector } from "@jobsmith/core"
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

export function connector(api: BoardApi, request: typeof fetch): SourceConnector {
  return {
    source: api.source,
    async fetchJobs(board) {
      if (board.source !== api.source || !/^[\w.-]+$/.test(board.slug) || /^\.+$/.test(board.slug)) {
        return { ok: false, error: "Invalid board source or slug" }
      }
      try {
        const rows: unknown[] = []
        const signal = AbortSignal.timeout(15_000)
        while (true) {
          const response = await request(api.url(board.slug, rows.length), { signal, redirect: "error" })
          if (!response.ok) {
            return {
              ok: false,
              error: "HTTP " + response.status,
              status: response.status,
              retryAfter: response.headers.get("retry-after") ?? undefined,
            }
          }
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
            throw new Error("Posting " + (index + 1) + ": " + String(cause))
          }
        }
        return { ok: true, before: rows.length, after: jobs.length, jobs }
      } catch (cause) {
        const error = cause instanceof Error ? cause.message : String(cause)
        const detail = cause instanceof Error && cause.cause instanceof Error
          ? " (" + cause.cause.message + ")" : ""
        return { ok: false, error: error + detail }
      }
    },
  }
}
import { connector, optionalText, plainText, record, required } from "./connector.ts"

export function greenhouse(request: typeof fetch = fetch) {
  return connector({
    source: "greenhouse",
    url: slug => "https://boards-api.greenhouse.io/v1/boards/" + slug + "/jobs?content=true",
    rows: body => record(body).jobs,
    normalize(row) {
      return {
        externalId: Number.isSafeInteger(row.id) ? String(row.id) : required(row.id, "id"),
        title: required(row.title, "title"),
        location: optionalText(record(row.location ?? {}).name),
        description: plainText(row.content),
        applyUrl: required(row.absolute_url, "absolute_url"),
      }
    },
  }, request)
}
export { greenhouse } from "./greenhouse.ts"
export { lever } from "./lever.ts"
export { ashby } from "./ashby.ts"
export { workable } from "./workable.ts"
export { smartrecruiters } from "./smartrecruiters.ts"
export { recruitee } from "./recruitee.ts"
import { connector, locations, optionalText, plainText, record, required } from "./connector.ts"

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
        externalId: required(row.id, "id"),
        title: required(row.text, "text"),
        ...locations([categories.location, ...others], [row.country]),
        description: sections.join("\n").trim(),
        applyUrl: required(row.applyUrl, "applyUrl"),
      }
    },
  }, request)
}
import { connector, locations, plainText, record, required } from "./connector.ts"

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
import { connector, locations, plainText, record, required } from "./connector.ts"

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
        externalId: id,
        title: required(row.name, "name"),
        ...locations([place.city ?? place.fullLocation], [place.country]),
        description: plainText(row.description),
        applyUrl: required(row.applyUrl ?? row.postingUrl ?? posting, "posting URL"),
      }
    },
  }, request)
}
import { connector, locations, plainText, record, required } from "./connector.ts"

export function workable(request: typeof fetch = fetch) {
  return connector({
    source: "workable",
    url: slug => "https://www.workable.com/api/accounts/" + slug + "?details=true",
    rows: body => record(body).jobs,
    normalize(row) {
      const place = typeof row.location === "string" ? { city: row.location } : record(row.location ?? {})
      return {
        externalId: required(row.shortcode, "shortcode"),
        title: required(row.title, "title"),
        ...locations([place.city, place.region], [place.countryCode, place.country]),
        description: [row.description, row.requirements, row.benefits].map(plainText).filter(Boolean).join("\n"),
        applyUrl: required(row.application_url ?? row.url ?? row.shortlink, "application URL"),
      }
    },
  }, request)
}
import assert from "node:assert/strict"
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
  const result = await success(workable(fixture("https://www.workable.com/api/accounts/example?details=true", {
    jobs: [{
      shortcode: "ABC", title: "Developer", location: { city: "Pune", countryCode: "IN" },
      description: "<p>React</p>", requirements: "SQL", application_url: applyUrl,
    }],
  })))
  assert.deepEqual(result.jobs, [{
    ...board, source: "workable", externalId: "ABC", title: "Developer", location: "Pune",
    countries: ["IN"], description: "React\nSQL", skills: ["React", "SQL"], applyUrl,
  }])
})

test("SmartRecruiters advances by returned rows and links to public postings", async () => {
  let offset = 0
  const result = await success(smartrecruiters(async input => {
    assert.equal(input, "https://api.smartrecruiters.com/v1/companies/example/postings?limit=100&offset=" + offset)
    return Response.json({ offset, totalFound: 2, content: [{
      id: String(++offset), name: "Java Developer", location: { city: "Remote", country: "in" },
      ref: "https://api.smartrecruiters.com/v1/companies/example/postings/" + offset,
    }] })
  }))
  assert.equal(result.before, 2)
  assert.equal(result.after, 2)
  assert.deepEqual(result.jobs.map(job => job.externalId), ["1", "2"])
  assert.deepEqual(result.jobs[1], {
    ...board, source: "smartrecruiters", externalId: "2", title: "Java Developer", location: "Remote",
    countries: ["in"], description: "", skills: ["Java"], applyUrl: "https://jobs.smartrecruiters.com/example/2",
  })
})

test("an incomplete SmartRecruiters board fails instead of returning partial results", async () => {
  const api = smartrecruiters(async () => Response.json({ totalFound: 1, content: [] }))
  const result = await api.fetchJobs({ ...board, source: api.source })
  if (result.ok) assert.fail("Expected an incomplete board error")
  assert.match(result.error, /Incomplete board/)
})

test("Recruitee retains secondary locations, requirements and the form link", async () => {
  const applyUrl = "https://example.recruitee.com/o/dev/c/new"
  const result = await success(recruitee(fixture("https://example.recruitee.com/api/offers", {
    offers: [{
      id: 45, title: "Developer", city: "London", country_code: "GB",
      locations: [{ city: "Pune", country_code: "IN" }], requirements: "<p>Python</p>",
      careers_apply_url: applyUrl, careers_url: "https://example.recruitee.com/o/dev",
    }],
  })))
  assert.deepEqual(result.jobs, [{
    ...board, source: "recruitee", externalId: "45", title: "Developer", location: "London / Pune",
    countries: ["GB", "IN"], description: "Python", skills: ["Python"], applyUrl,
  }])
})

test("a valid empty board is a successful fetch", async () => {
  assert.deepEqual(await success(lever(async () => Response.json([]))), {
    ok: true, before: 0, after: 0, jobs: [],
  })
})

test("a nested transport error identifies the failed lookup", async () => {
  const api = lever(async () => {
    throw new TypeError("fetch failed", { cause: new Error("getaddrinfo ENOTFOUND api.lever.co") })
  })
  assert.deepEqual(await api.fetchJobs({ ...board, source: "lever" }), {
    ok: false, error: "fetch failed (getaddrinfo ENOTFOUND api.lever.co)",
  })
})

test("all connectors surface HTTP errors and Retry-After", async () => {
  for (const create of [greenhouse, lever, ashby, workable, smartrecruiters, recruitee]) {
    const api = create(async () => new Response(null, { status: 429, headers: { "Retry-After": "60" } }))
    assert.deepEqual(await api.fetchJobs({ ...board, source: api.source }), {
      ok: false, error: "HTTP 429", status: 429, retryAfter: "60",
    })
  }
})

test("network, JSON, shape and unsafe URL errors cannot look like empty boards", async () => {
  const failures: (typeof fetch)[] = [
    async () => { throw new Error("offline") },
    async () => new Response("invalid JSON"),
    async () => Response.json({ jobs: {} }),
    async () => Response.json({ jobs: [{ title: "Missing id" }] }),
    async () => Response.json({ jobs: [{ id: 1, title: "Developer", absolute_url: "javascript:void(0)" }] }),
  ]
  for (const request of failures) {
    const result = await greenhouse(request).fetchJobs({ ...board, source: "greenhouse" })
    if (result.ok) assert.fail("Expected a connector error")
    assert.ok(result.error)
  }
})
import { runPipeline } from "./pipeline.ts"

const result = await runPipeline()
if (result.errors.length) process.exitCode = 1
import type { CompanySlug, Job, Source, SourceConnector } from "@jobsmith/core"
import { ashby, greenhouse, lever, recruitee, smartrecruiters, workable } from "@jobsmith/sources"
import { dedupeJobs, filterJobs } from "./jobs.ts"

export const sampleBoards: readonly CompanySlug[] = [
  { source: "greenhouse", slug: "razorpaysoftwareprivatelimited", company: "Razorpay" },
  { source: "lever", slug: "meesho", company: "Meesho" },
  { source: "ashby", slug: "aiprise", company: "AiPrise" },
  { source: "workable", slug: "fioneer", company: "SAP Fioneer" },
  { source: "smartrecruiters", slug: "Freshworks", company: "Freshworks" },
  { source: "recruitee", slug: "transperfect", company: "TransPerfect" },
]

export async function runPipeline(
  boards: readonly CompanySlug[] = sampleBoards,
  connectors: Record<Source, SourceConnector> = {
    greenhouse: greenhouse(), lever: lever(), ashby: ashby(),
    workable: workable(), smartrecruiters: smartrecruiters(), recruitee: recruitee(),
  },
  log: (line: string) => void = console.log,
) {
  const fetched: Job[] = []
  const errors: string[] = []
  const sources = new Map<Source, { fetched: number, failed: number }>()
  for (const board of boards) {
    const source = sources.get(board.source) ?? { fetched: 0, failed: 0 }
    sources.set(board.source, source)
    const label = board.source + "/" + board.slug
    const result = await connectors[board.source].fetchJobs(board)
    if (!result.ok) {
      source.failed++
      const retry = result.retryAfter ? " (Retry-After: " + result.retryAfter + ")" : ""
      const message = label + " failed: " + result.error + retry
      errors.push(message)
      log(message)
      continue
    }
    log(label + " returned " + result.before + ", listed " + result.after)
    source.fetched += result.after
    fetched.push(...result.jobs)
  }

  for (const [name, source] of sources) {
    log(name + " fetched: " + source.fetched + ", failed boards: " + source.failed)
  }
  const filtered = filterJobs(fetched)
  const unique = dedupeJobs(filtered.jobs)
  const counts = { fetched: fetched.length, afterFilter: filtered.after, afterDedupe: unique.after }
  log("Fetched: " + counts.fetched)
  log("After filter: " + counts.afterFilter)
  log("After dedupe: " + counts.afterDedupe)
  return { jobs: unique.jobs, counts, errors }
}
# Jobsmith worker

From the repository root, use Node.js 24 or newer and run `npm ci`, then
`npm run worker`. The sample reads public listings from Razorpay, Meesho,
AiPrise, SAP Fioneer, Freshworks and TransPerfect. It needs network access
and sends no credentials. Run
`npm run typecheck` and `npm test` for offline verification after install.

`runPipeline(boards)` accepts a list of source, slug and company records.
It reports each board's raw and listed totals, fetched jobs and failed
boards per source, then counts listed jobs
fetched, jobs after filtering and jobs after deduplication. A failed board
produces an error. The CLI finishes the other boards and exits 1 if any
failed. Ashby direct-link-only postings stay out of public results.

The filter looks for India in the location or country fields, including
common Indian cities. Remote alone is insufficient. It accepts junior and
unlevelled developer titles and excludes senior titles, level III or higher
and titles with a minimum of three or more years. It does not infer years
from descriptions. Company, title and location are compared ignoring case
and repeated whitespace. Each group keeps its other postings in
`alternatives` for review before any application decision.

Connectors recognize a limited set of skills in titles and descriptions.
Call `match(profile, job)` from `@jobsmith/core` for matched and missing
skills. The score is the rounded percentage of distinct job skills covered
by the profile, or zero when the job has no recognized skills.
# Jobsmith sources

Provide one TypeScript SourceConnector per permitted source. Planned
sources include Greenhouse, Lever, Ashby, Workable, SmartRecruiters,
Recruitee, Headcount Labs and approved remote feeds. Normalize listings
and preserve source IDs and official apply links.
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
lrwxr-xr-x  1 mj  staff  56 Dec 21 11:09 node_modules/playwright -> /Users/mj/Library/Caches/ms-playwright-go/1.57.0/package
import assert from "node:assert/strict"
import { after, test, type TestContext } from "node:test"
import { DatabaseSync } from "node:sqlite"
import { chromium, type Browser } from "playwright"
import { ApplicationTracker } from "@jobsmith/core/tracker"
import { basicAnswerProvider } from "@jobsmith/answers"
import { basicResumeProvider } from "@jobsmith/resume"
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
    tracker, entitlement: async () => ({ plan: "basic", active: true }),
    answer: basicAnswerProvider,
    resume: basicResumeProvider({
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

exec
/bin/bash -lc "curl --max-time 12 -sS -o /dev/null -D - 'https://www.workable.com/api/accounts/fioneer?details=true'; cat packages/core/src/index.ts; cat apps/worker/test/worker.test.ts; ls -la .github || true; ls -la ~/Library/Caches/ms-playwright/; npm test" in /Users/mj/Desktop/jobsmith
web search: 
 succeeded in 5122ms:
curl: (6) Could not resolve host: www.workable.com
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
  description: string
  applyUrl: string
  skills: readonly string[]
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
  assert.deepEqual(result.counts, { fetched: 3, afterFilter: 2, afterDedupe: 1 })
  assert.deepEqual(result.errors, ["ashby/other failed: HTTP 503"])
  assert.deepEqual(lines, [
    "greenhouse/example returned 2, listed 2", "lever/example-inc returned 1, listed 1",
    "ashby/other failed: HTTP 503",
    "greenhouse fetched: 2, failed boards: 0", "lever fetched: 1, failed boards: 0",
    "ashby fetched: 0, failed boards: 1", "Fetched: 3", "After filter: 2", "After dedupe: 1",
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

test("all six built-in boards run with injected offline responses", async () => {
  const lines: string[] = []
  const result = await runPipeline(undefined, {
    greenhouse: greenhouse(async () => Response.json({ jobs: [
      { id: 1, title: "Software Developer", location: { name: "India" }, absolute_url: job.applyUrl },
    ] })),
    lever: lever(async () => Response.json([{
      id: "b", text: "SDE", categories: { location: "Remote" }, country: "IN",
      applyUrl: "https://jobs.lever.co/example/b/apply",
    }])),
    ashby: ashby(async () => Response.json({ jobs: [
      { isListed: false },
      {
        title: "Software Engineer I", location: "Remote", address: { postalAddress: { addressCountry: "India" } },
        jobUrl: "https://jobs.ashbyhq.com/example/c", applyUrl: "https://jobs.ashbyhq.com/example/c/application",
      },
    ] })),
    workable: workable(async () => Response.json({ jobs: [
      { shortcode: "d", title: job.title, location: { city: "Pune" }, url: "https://apply.workable.com/example/j/d/" },
    ] })),
    smartrecruiters: smartrecruiters(async () => Response.json({
      totalFound: 1, content: [{ id: "123", name: job.title, location: { country: "in" } }],
    })),
    recruitee: recruitee(async () => Response.json({ offers: [
      { id: 6, title: job.title, country: "India", careers_url: "https://example.recruitee.com/o/dev" },
    ] })),
  }, line => lines.push(line))
  assert.deepEqual(result.counts, { fetched: 6, afterFilter: 6, afterDedupe: 6 })
  assert.deepEqual(result.errors, [])
  const sources = ["greenhouse", "lever", "ashby", "workable", "smartrecruiters", "recruitee"]
  assert.deepEqual(result.jobs.map(row => row.source), sources)
  for (const source of sources) assert.ok(lines.includes(source + " fetched: 1, failed boards: 0"))
})
ls: .github: No such file or directory
ls: /Users/mj/Library/Caches/ms-playwright/: No such file or directory

> test
> node --test "packages/*/test/*.test.ts" "apps/*/test/*.test.ts"

(node:84496) ExperimentalWarning: SQLite is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ Free and unknown entitlements record failures without starting a browser (5.677572ms)
✔ rejects unrelated hosts, credentials, other boards and insecure URLs before launch (4.680077ms)
✔ duplicate attempts never open a context or replace the original record (3.955877ms)
✔ browser startup failure leaves a safe reason and a retryable claim (19.60749ms)
﹣ offline form fills, uploads, confirms, closes and blocks another run (38.545178ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for an unknown question (1.272993ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for a CAPTCHA widget (0.372087ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for a login wall (0.188468ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for an OTP input (0.157809ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for an accessible verification prompt (0.64923ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for an off-site action (0.143895ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for a CAPTCHA revealed during fill (0.194809ms) # Chromium is missing. Run npx playwright install chromium.
﹣ ambiguous response locks out a second submission (0.386383ms) # Chromium is missing. Run npx playwright install chromium.
﹣ pre-existing confirmation cannot become proof (0.31336ms) # Chromium is missing. Run npx playwright install chromium.
﹣ a new question between fields stops filling before the next control (0.318362ms) # Chromium is missing. Run npx playwright install chromium.
✔ demo jobs have distinct IDs and explain partial and complete matches (27.727033ms)
✔ statuses can be replaced and undone without changing other jobs (0.85763ms)
✔ filter counts junior and unlevelled developer roles with positive India signals (7.515262ms)
✔ dedupe uses all three normalized fields and retains original source links (0.793469ms)
✔ empty input reports zero counts (0.380798ms)
✔ the pipeline prints every count and returns usable jobs across a partial outage (154.984381ms)
✔ all six built-in boards run with injected offline responses (9.611266ms)
✔ only exact, unambiguous profile and saved answers have a source (3.946121ms)
✔ unknown, other-user, conflicting, unsupported and sensitive answers request input (0.995164ms)
✔ match explains a rounded percentage without double-counting skills (4.3822ms)
✔ unknown requirements give no evidence for a match (0.373033ms)
✔ only paid plans allow auto-apply and only Advance allows tailoring (0.587313ms)
✔ unknown and inactive entitlements grant no capabilities (0.657489ms)
(node:84501) ExperimentalWarning: SQLite is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ claims exclude other workers and retain confirmation across restart (156.324366ms)
✔ only paused and pre-submit failures allow retry (2.003096ms)
✔ Basic returns only the authenticated user's usable upload (3.921988ms)
✔ Greenhouse keeps the post ID, official company URL and decoded description (53.423096ms)
✔ Lever uses the application form, extra locations and requirements list (17.737316ms)
✔ Ashby counts unlisted exclusions and preserves India eligibility and official form (6.301216ms)
✔ Workable uses the shortcode, details and direct application URL (1.77561ms)
✔ SmartRecruiters advances by returned rows and links to public postings (5.177105ms)
✔ an incomplete SmartRecruiters board fails instead of returning partial results (2.410985ms)
✔ Recruitee retains secondary locations, requirements and the form link (4.262847ms)
✔ a valid empty board is a successful fetch (5.945018ms)
✔ a nested transport error identifies the failed lookup (1.933568ms)
✔ all connectors surface HTTP errors and Retry-After (5.979495ms)
✔ network, JSON, shape and unsafe URL errors cannot look like empty boards (6.516873ms)
ℹ tests 42
ℹ suites 0
ℹ pass 31
ℹ fail 0
ℹ cancelled 0
ℹ skipped 11
ℹ todo 0
ℹ duration_ms 3029.233192

web search: https://www.workable.com/api/accounts/fioneer?details=true
web search: 
web search: https://www.workable.com/api/accounts/fioneer?details=true
web search: 
web search: Workable www.workable.com/api/accounts/ redirects to "widget" apply.workable.com API accounts details=true jobs ...
codex
The Workable connector calls a URL that redirects to the public widget API, and the shared fetcher rejects redirects. I’ll call the widget API directly and keep that protection for all six connectors. I also found `npm run worker` already exists, so I’ll verify it and document it in the root README.
exec
/bin/bash -lc "cat .gitignore; git ls-files package-lock.json; ls -la node_modules/.bin/*playwright*; ls -la ~/Library/Caches/ms-playwright-go/1.57.0; ls -d /private/tmp/*playwright* /private/tmp/*chrom* || true; rg -n 'node_modules/playwright|playwright-core|node_modules/next|linux-x64-gnu|linux-x64-musl' package-lock.json | head -50; command -v actionlint; command -v ruby; ls -la apps/web/next.config*; date -I; git diff --stat -- . ':"'!bridge'"'" in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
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
package-lock.json
ls: node_modules/.bin/*playwright*: No such file or directory
total 234480
drwxr-xr-x   5 mj  staff        160 May 22  2026 .
drwxr-xr-x   4 mj  staff        128 May 22  2026 ..
-rw-r--r--   1 mj  staff     143310 May 22  2026 LICENSE
-rwxr--r--   1 mj  staff  119907168 May 22  2026 node
drwxr-xr-x  17 mj  staff        544 May 22  2026 package
ls: /private/tmp/*chrom*: No such file or directory
ls: /private/tmp/*playwright*: No such file or directory
724:    "node_modules/@next/swc-linux-x64-gnu": {
726:      "resolved": "https://registry.npmjs.org/@next/swc-linux-x64-gnu/-/swc-linux-x64-gnu-16.3.0.tgz",
740:    "node_modules/@next/swc-linux-x64-musl": {
742:      "resolved": "https://registry.npmjs.org/@next/swc-linux-x64-musl/-/swc-linux-x64-musl-16.3.0.tgz",
830:        "@tailwindcss/oxide-linux-x64-gnu": "4.3.3",
831:        "@tailwindcss/oxide-linux-x64-musl": "4.3.3",
956:    "node_modules/@tailwindcss/oxide-linux-x64-gnu": {
958:      "resolved": "https://registry.npmjs.org/@tailwindcss/oxide-linux-x64-gnu/-/oxide-linux-x64-gnu-4.3.3.tgz",
973:    "node_modules/@tailwindcss/oxide-linux-x64-musl": {
975:      "resolved": "https://registry.npmjs.org/@tailwindcss/oxide-linux-x64-musl/-/oxide-linux-x64-musl-4.3.3.tgz",
1235:        "lightningcss-linux-x64-gnu": "1.32.0",
1236:        "lightningcss-linux-x64-musl": "1.32.0",
1388:    "node_modules/lightningcss-linux-x64-gnu": {
1390:      "resolved": "https://registry.npmjs.org/lightningcss-linux-x64-gnu/-/lightningcss-linux-x64-gnu-1.32.0.tgz",
1409:    "node_modules/lightningcss-linux-x64-musl": {
1411:      "resolved": "https://registry.npmjs.org/lightningcss-linux-x64-musl/-/lightningcss-linux-x64-musl-1.32.0.tgz",
1500:    "node_modules/next": {
1524:        "@next/swc-linux-x64-gnu": "16.3.0",
1525:        "@next/swc-linux-x64-musl": "16.3.0",
1553:    "node_modules/next/node_modules/postcss": {
1587:    "node_modules/playwright": {
1593:        "playwright-core": "1.57.0"
1605:    "node_modules/playwright-core": {
1607:      "resolved": "https://registry.npmjs.org/playwright-core/-/playwright-core-1.57.0.tgz",
1611:        "playwright-core": "cli.js"
/usr/bin/ruby
-rw-r--r--  1 mj  staff  145 Dec 20 16:57 apps/web/next.config.ts
date: option requires an argument -- I
usage: date [-jnRu] [-r seconds|file] [-v[+|-]val[ymwdHMS]]
            [-I[date | hours | minutes | seconds]]
            [-f fmt date | [[[mm]dd]HH]MM[[cc]yy][.ss]] [+format]

exec
/bin/bash -lc "node --input-type=module <<'NODE'
import { workable } from \"@jobsmith/sources\"
const api = workable(async (input, init) => {
  if (input === \"https://www.workable.com/api/accounts/fioneer?details=true\" && init.redirect === \"error\") {
    throw new TypeError(\"fetch failed\", { cause: new Error(\"unexpected redirect\") })
  }
  return Response.json({ jobs: [{shortcode:\"TEST\",title:\"Developer\",url:\"https://apply.workable.com/j/TEST/\"}] })
})
console.log(await api.fetchJobs({source:\"workable\",slug:\"fioneer\",company:\"SAP Fioneer\"}))
NODE
cat apps/web/next.config.ts; sed -n '1580,1622p' package-lock.json; cat node_modules/playwright/package.json | head -25; cat apps/agent/README.md; date '+%F %Z'" in /Users/mj/Desktop/jobsmith
 succeeded in 257ms:
{ ok: false, error: 'fetch failed (unexpected redirect)' }
import type { NextConfig } from "next"

export default {
  transpilePackages: ["@jobsmith/core"],
  devIndicators: false,
} satisfies NextConfig
    },
    "node_modules/picocolors": {
      "version": "1.1.1",
      "resolved": "https://registry.npmjs.org/picocolors/-/picocolors-1.1.1.tgz",
      "integrity": "sha512-xceH2snhtb5M9liqDsmEw56le376mTZkEX/jEb/RxNFyegNul7eNslCXP9FDj/Lcu0X8KEyMceP2ntpaHrDEVA==",
      "license": "ISC"
    },
    "node_modules/playwright": {
      "version": "1.57.0",
      "resolved": "https://registry.npmjs.org/playwright/-/playwright-1.57.0.tgz",
      "integrity": "sha512-ilYQj1s8sr2ppEJ2YVadYBN0Mb3mdo9J0wQ+UuDhzYqURwSoW4n1Xs5vs7ORwgDGmyEh33tRMeS8KhdkMoLXQw==",
      "license": "Apache-2.0",
      "dependencies": {
        "playwright-core": "1.57.0"
      },
      "bin": {
        "playwright": "cli.js"
      },
      "engines": {
        "node": ">=18"
      },
      "optionalDependencies": {
        "fsevents": "2.3.2"
      }
    },
    "node_modules/playwright-core": {
      "version": "1.57.0",
      "resolved": "https://registry.npmjs.org/playwright-core/-/playwright-core-1.57.0.tgz",
      "integrity": "sha512-agTcKlMw/mjBWOnD6kFZttAAGHgi/Nw0CZ2o6JqWSbMlI219lAFLZZCyqByTsvVAJq5XA5H8cA6PrvBRpBWEuQ==",
      "license": "Apache-2.0",
      "bin": {
        "playwright-core": "cli.js"
      },
      "engines": {
        "node": ">=18"
      }
    },
    "node_modules/postcss": {
      "version": "8.5.34",
      "resolved": "https://registry.npmjs.org/postcss/-/postcss-8.5.34.tgz",
      "integrity": "sha512-P1Qzj0XXZjMda74C7qiVnBG90UKNbyNUAOeQRBW8X63RsIMV57gevRqjnkELdwtZ/S2/uQFksJhmwuN8xShLPw==",
      "dev": true,
      "funding": [
{
  "name": "playwright-core",
  "version": "1.57.0",
  "description": "A high-level API to automate web browsers",
  "repository": {
    "type": "git",
    "url": "git+https://github.com/microsoft/playwright.git"
  },
  "homepage": "https://playwright.dev",
  "engines": {
    "node": ">=18"
  },
  "author": {
    "name": "Microsoft Corporation"
  },
  "license": "Apache-2.0",
  "exports": {
    ".": {
      "types": "./index.d.ts",
      "import": "./index.mjs",
      "require": "./index.js",
      "default": "./index.js"
    },
    "./package.json": "./package.json",
    "./lib/outofprocess": "./lib/outofprocess.js",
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
2026-12-21 IST

apply patch
patch: completed
/Users/mj/Desktop/jobsmith/packages/sources/test/connectors.test.ts
diff --git a/packages/sources/test/connectors.test.ts b/packages/sources/test/connectors.test.ts
index 91ac400caa56dce6d9bd52ad67f72016da3e9372..51094262c6b9322f897943d1c3aef52fdaf9c3ea
--- a/packages/sources/test/connectors.test.ts
+++ b/packages/sources/test/connectors.test.ts
@@ -82,6 +82,25 @@
   }])
 })
 
+test("Workable fetches Fioneer directly from the widget API with redirects blocked", async () => {
+  const applyUrl = "https://apply.workable.com/j/TEST/apply/"
+  const widget = fixture("https://apply.workable.com/api/v1/widget/accounts/fioneer?details=true", {
+    jobs: [{ shortcode: "TEST", title: "Developer", location: "Pune", application_url: applyUrl }],
+  })
+  const api = workable(async (input, init) => {
+    assert.equal(init?.redirect, "error")
+    if (input === "https://www.workable.com/api/accounts/fioneer?details=true") {
+      throw new TypeError("fetch failed", { cause: new Error("unexpected redirect") })
+    }
+    return widget(input, init)
+  })
+  const result = await api.fetchJobs({ source: "workable", slug: "fioneer", company: "SAP Fioneer" })
+  if (!result.ok) assert.fail(result.error)
+  assert.equal(result.before, 1)
+  assert.equal(result.after, 1)
+  assert.equal(result.jobs[0]?.applyUrl, applyUrl)
+})
+
 test("SmartRecruiters advances by returned rows and links to public postings", async () => {
   let offset = 0
   const result = await success(smartrecruiters(async input => {

exec
/bin/bash -lc 'npm run typecheck; tc=$?; node --test packages/sources/test/*.test.ts apps/worker/test/*.test.ts; tests=$?; echo "typecheck=$tc tests=$tests"; exit $((tc || tests))' in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc 'cat docs/decisions.md; PLAYWRIGHT_BROWSERS_PATH="$(mktemp -d -t jobsmith-browsers)" node node_modules/playwright/cli.js install chromium --only-shell' in /Users/mj/Desktop/jobsmith
 exited 1 in 2696ms:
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
Downloading Chromium Headless Shell 143.0.7499.4 (playwright build v1200)[2m from https://cdn.playwright.dev/dbazure/download/playwright/builds/chromium/1200/chromium-headless-shell-mac.zip[22m
(node:84575) [DEP0169] DeprecationWarning: `url.parse()` behavior is not standardized and prone to errors that have security implications. Use the WHATWG URL API instead. CVEs are not issued for `url.parse()` vulnerabilities.
(Use `node --trace-deprecation ...` to show where the warning was created)
Error: getaddrinfo ENOTFOUND cdn.playwright.dev
    at GetAddrInfoReqWrap.onlookupall [as oncomplete] (node:internal/dns/promises:101:17) {
  errno: -3008,
  code: 'ENOTFOUND',
  syscall: 'getaddrinfo',
  hostname: 'cdn.playwright.dev'
}
Downloading Chromium Headless Shell 143.0.7499.4 (playwright build v1200)[2m from https://playwright.download.prss.microsoft.com/dbazure/download/playwright/builds/chromium/1200/chromium-headless-shell-mac.zip[22m
(node:84578) [DEP0169] DeprecationWarning: `url.parse()` behavior is not standardized and prone to errors that have security implications. Use the WHATWG URL API instead. CVEs are not issued for `url.parse()` vulnerabilities.
(Use `node --trace-deprecation ...` to show where the warning was created)
Error: getaddrinfo ENOTFOUND playwright.download.prss.microsoft.com
    at GetAddrInfoReqWrap.onlookupall [as oncomplete] (node:internal/dns/promises:101:17) {
  errno: -3008,
  code: 'ENOTFOUND',
  syscall: 'getaddrinfo',
  hostname: 'playwright.download.prss.microsoft.com'
}
Downloading Chromium Headless Shell 143.0.7499.4 (playwright build v1200)[2m from https://cdn.playwright.dev/builds/chromium/1200/chromium-headless-shell-mac.zip[22m
(node:84579) [DEP0169] DeprecationWarning: `url.parse()` behavior is not standardized and prone to errors that have security implications. Use the WHATWG URL API instead. CVEs are not issued for `url.parse()` vulnerabilities.
(Use `node --trace-deprecation ...` to show where the warning was created)
Error: getaddrinfo ENOTFOUND cdn.playwright.dev
    at GetAddrInfoReqWrap.onlookupall [as oncomplete] (node:internal/dns/promises:101:17) {
  errno: -3008,
  code: 'ENOTFOUND',
  syscall: 'getaddrinfo',
  hostname: 'cdn.playwright.dev'
}
Downloading Chromium Headless Shell 143.0.7499.4 (playwright build v1200)[2m from https://cdn.playwright.dev/dbazure/download/playwright/builds/chromium/1200/chromium-headless-shell-mac.zip[22m
(node:84580) [DEP0169] DeprecationWarning: `url.parse()` behavior is not standardized and prone to errors that have security implications. Use the WHATWG URL API instead. CVEs are not issued for `url.parse()` vulnerabilities.
(Use `node --trace-deprecation ...` to show where the warning was created)
Error: getaddrinfo ENOTFOUND cdn.playwright.dev
    at GetAddrInfoReqWrap.onlookupall [as oncomplete] (node:internal/dns/promises:101:17) {
  errno: -3008,
  code: 'ENOTFOUND',
  syscall: 'getaddrinfo',
  hostname: 'cdn.playwright.dev'
}
Downloading Chromium Headless Shell 143.0.7499.4 (playwright build v1200)[2m from https://playwright.download.prss.microsoft.com/dbazure/download/playwright/builds/chromium/1200/chromium-headless-shell-mac.zip[22m
(node:84581) [DEP0169] DeprecationWarning: `url.parse()` behavior is not standardized and prone to errors that have security implications. Use the WHATWG URL API instead. CVEs are not issued for `url.parse()` vulnerabilities.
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

 exited 1 in 13545ms:

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web


> typecheck
> tsc --noEmit

✔ filter counts junior and unlevelled developer roles with positive India signals (97.466115ms)
✔ dedupe uses all three normalized fields and retains original source links (6.823869ms)
✔ empty input reports zero counts (1.208419ms)
✔ the pipeline prints every count and returns usable jobs across a partial outage (252.902824ms)
✔ all six built-in boards run with injected offline responses (28.799597ms)
✔ Greenhouse keeps the post ID, official company URL and decoded description (351.589184ms)
✔ Lever uses the application form, extra locations and requirements list (3.527002ms)
✔ Ashby counts unlisted exclusions and preserves India eligibility and official form (3.259545ms)
✔ Workable uses the shortcode, details and direct application URL (2.996879ms)
✖ Workable fetches Fioneer directly from the widget API with redirects blocked (3.651599ms)
✔ SmartRecruiters advances by returned rows and links to public postings (4.113039ms)
✔ an incomplete SmartRecruiters board fails instead of returning partial results (2.968345ms)
✔ Recruitee retains secondary locations, requirements and the form link (4.895764ms)
✔ a valid empty board is a successful fetch (2.560813ms)
✔ a nested transport error identifies the failed lookup (1.003135ms)
✔ all connectors surface HTTP errors and Retry-After (6.61397ms)
✔ network, JSON, shape and unsafe URL errors cannot look like empty boards (5.927202ms)
ℹ tests 17
ℹ suites 0
ℹ pass 16
ℹ fail 1
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 942.367093

✖ failing tests:

test at packages/sources/test/connectors.test.ts:85:1
✖ Workable fetches Fioneer directly from the widget API with redirects blocked (3.651599ms)
  AssertionError [ERR_ASSERTION]: fetch failed (unexpected redirect)
      at TestContext.<anonymous> (file:///Users/mj/Desktop/jobsmith/packages/sources/test/connectors.test.ts:98:26)
      at async Test.run (node:internal/test_runner/test:1113:7)
      at async Test.processPendingSubtests (node:internal/test_runner/test:788:7) {
    generatedMessage: false,
    code: 'ERR_ASSERTION',
    actual: undefined,
    expected: undefined,
    operator: 'fail',
    diff: 'simple'
  }
typecheck=0 tests=1

apply patch
patch: completed
/Users/mj/Desktop/jobsmith/packages/sources/src/workable.ts
/Users/mj/Desktop/jobsmith/packages/sources/test/connectors.test.ts
diff --git a/packages/sources/src/workable.ts b/packages/sources/src/workable.ts
index 5817e9fbadb70590681c87216d856e44c474680d..4b0f6e72a10c94faa6106a1cac62629a00238dfc
--- a/packages/sources/src/workable.ts
+++ b/packages/sources/src/workable.ts
@@ -3,7 +3,8 @@
 export function workable(request: typeof fetch = fetch) {
   return connector({
     source: "workable",
-    url: slug => "https://www.workable.com/api/accounts/" + slug + "?details=true",
+    // The www accounts route redirects here. Keep automatic redirects disabled.
+    url: slug => "https://apply.workable.com/api/v1/widget/accounts/" + slug + "?details=true",
     rows: body => record(body).jobs,
     normalize(row) {
       const place = typeof row.location === "string" ? { city: row.location } : record(row.location ?? {})
diff --git a/packages/sources/test/connectors.test.ts b/packages/sources/test/connectors.test.ts
index 91ac400caa56dce6d9bd52ad67f72016da3e9372..636c8167e40b39ad1b5d7b8fd228ee6779b6740f
--- a/packages/sources/test/connectors.test.ts
+++ b/packages/sources/test/connectors.test.ts
@@ -70,7 +70,7 @@
 
 test("Workable uses the shortcode, details and direct application URL", async () => {
   const applyUrl = "https://apply.workable.com/example/j/ABC/apply/"
-  const result = await success(workable(fixture("https://www.workable.com/api/accounts/example?details=true", {
+  const result = await success(workable(fixture("https://apply.workable.com/api/v1/widget/accounts/example?details=true", {
     jobs: [{
       shortcode: "ABC", title: "Developer", location: { city: "Pune", countryCode: "IN" },
       description: "<p>React</p>", requirements: "SQL", application_url: applyUrl,
@@ -82,6 +82,25 @@
   }])
 })
 
+test("Workable fetches Fioneer directly from the widget API with redirects blocked", async () => {
+  const applyUrl = "https://apply.workable.com/j/TEST/apply/"
+  const widget = fixture("https://apply.workable.com/api/v1/widget/accounts/fioneer?details=true", {
+    jobs: [{ shortcode: "TEST", title: "Developer", location: "Pune", application_url: applyUrl }],
+  })
+  const api = workable(async (input, init) => {
+    assert.equal(init?.redirect, "error")
+    if (input === "https://www.workable.com/api/accounts/fioneer?details=true") {
+      throw new TypeError("fetch failed", { cause: new Error("unexpected redirect") })
+    }
+    return widget(input, init)
+  })
+  const result = await api.fetchJobs({ source: "workable", slug: "fioneer", company: "SAP Fioneer" })
+  if (!result.ok) assert.fail(result.error)
+  assert.equal(result.before, 1)
+  assert.equal(result.after, 1)
+  assert.equal(result.jobs[0]?.applyUrl, applyUrl)
+})
+
 test("SmartRecruiters advances by returned rows and links to public postings", async () => {
   let offset = 0
   const result = await success(smartrecruiters(async input => {

exec
/bin/bash -lc 'npm run typecheck; tc=$?; node --test packages/sources/test/*.test.ts apps/worker/test/*.test.ts; tests=$?; echo "typecheck=$tc tests=$tests"; exit $((tc || tests))' in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc "npm run worker; ruby -ryaml -e 'puts YAML::VERSION'; git status --short; cat apps/web/tsconfig.json; rg -n 'ok: false|cause instanceof Error|catch \\(' packages/sources apps/worker; ls -la /Applications/ | grep -E 'Chrome|Chromium'; find ~/Library/Caches -iname '*headless*shell*' -maxdepth 5 2>/dev/null | head" in /Users/mj/Desktop/jobsmith
 succeeded in 5339ms:

> worker
> node apps/worker/src/cli.ts

greenhouse/razorpaysoftwareprivatelimited failed: fetch failed (getaddrinfo ENOTFOUND boards-api.greenhouse.io)
lever/meesho failed: fetch failed (getaddrinfo ENOTFOUND api.lever.co)
ashby/aiprise failed: fetch failed (getaddrinfo ENOTFOUND api.ashbyhq.com)
workable/fioneer failed: fetch failed (getaddrinfo ENOTFOUND apply.workable.com)
smartrecruiters/Freshworks failed: fetch failed (getaddrinfo ENOTFOUND api.smartrecruiters.com)
recruitee/transperfect failed: fetch failed (getaddrinfo ENOTFOUND transperfect.recruitee.com)
greenhouse fetched: 0, failed boards: 1
lever fetched: 0, failed boards: 1
ashby fetched: 0, failed boards: 1
workable fetched: 0, failed boards: 1
smartrecruiters fetched: 0, failed boards: 1
recruitee fetched: 0, failed boards: 1
Fetched: 0
After filter: 0
After dedupe: 0
3.1.0
 M bridge/RESULT.md
 M packages/sources/src/workable.ts
 M packages/sources/test/connectors.test.ts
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
packages/sources/test/connectors.test.ts:155:    ok: false, error: "fetch failed (getaddrinfo ENOTFOUND api.lever.co)",
packages/sources/test/connectors.test.ts:163:      ok: false, error: "HTTP 429", status: 429, retryAfter: "60",
packages/sources/src/connector.ts:69:        return { ok: false, error: "Invalid board source or slug" }
packages/sources/src/connector.ts:78:              ok: false,
packages/sources/src/connector.ts:97:          } catch (cause) {
packages/sources/src/connector.ts:102:      } catch (cause) {
packages/sources/src/connector.ts:103:        const error = cause instanceof Error ? cause.message : String(cause)
packages/sources/src/connector.ts:104:        const detail = cause instanceof Error && cause.cause instanceof Error
packages/sources/src/connector.ts:106:        return { ok: false, error: error + detail }
drwxrwxr-x@  3 mj    admin     96 Jul 19  2022 Google Chrome.app

 succeeded in 20322ms:

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web


> typecheck
> tsc --noEmit

✔ filter counts junior and unlevelled developer roles with positive India signals (8.34729ms)
✔ dedupe uses all three normalized fields and retains original source links (0.664892ms)
✔ empty input reports zero counts (0.26911ms)
✔ the pipeline prints every count and returns usable jobs across a partial outage (44.285899ms)
✔ all six built-in boards run with injected offline responses (7.28769ms)
✔ Greenhouse keeps the post ID, official company URL and decoded description (47.617956ms)
✔ Lever uses the application form, extra locations and requirements list (1.219595ms)
✔ Ashby counts unlisted exclusions and preserves India eligibility and official form (1.377905ms)
✔ Workable uses the shortcode, details and direct application URL (1.022725ms)
✔ Workable fetches Fioneer directly from the widget API with redirects blocked (0.959897ms)
✔ SmartRecruiters advances by returned rows and links to public postings (2.11377ms)
✔ an incomplete SmartRecruiters board fails instead of returning partial results (2.660421ms)
✔ Recruitee retains secondary locations, requirements and the form link (2.23614ms)
✔ a valid empty board is a successful fetch (1.259659ms)
✔ a nested transport error identifies the failed lookup (1.163595ms)
✔ all connectors surface HTTP errors and Retry-After (2.074917ms)
✔ network, JSON, shape and unsafe URL errors cannot look like empty boards (3.711666ms)
ℹ tests 17
ℹ suites 0
ℹ pass 17
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 394.858792
typecheck=0 tests=0

exec
/bin/bash -lc 'npm run worker' in /Users/mj/Desktop/jobsmith
 exited 1 in 385ms:

> worker
> node apps/worker/src/cli.ts

greenhouse/razorpaysoftwareprivatelimited failed: fetch failed (getaddrinfo ENOTFOUND boards-api.greenhouse.io)
lever/meesho failed: fetch failed (getaddrinfo ENOTFOUND api.lever.co)
ashby/aiprise failed: fetch failed (getaddrinfo ENOTFOUND api.ashbyhq.com)
workable/fioneer failed: fetch failed (getaddrinfo ENOTFOUND apply.workable.com)
smartrecruiters/Freshworks failed: fetch failed (getaddrinfo ENOTFOUND api.smartrecruiters.com)
recruitee/transperfect failed: fetch failed (getaddrinfo ENOTFOUND transperfect.recruitee.com)
greenhouse fetched: 0, failed boards: 1
lever fetched: 0, failed boards: 1
ashby fetched: 0, failed boards: 1
workable fetched: 0, failed boards: 1
smartrecruiters fetched: 0, failed boards: 1
recruitee fetched: 0, failed boards: 1
Fetched: 0
After filter: 0
After dedupe: 0

codex
The Fioneer fixture reproduced `fetch failed (unexpected redirect)` before the change. After switching endpoints, all 17 connector and worker tests passed. Both live worker attempts failed DNS lookups for all six boards, so I can verify the fix offline only.
web search: 
web search: https://github.com/actions/setup-node
apply patch
patch: completed
/Users/mj/Desktop/jobsmith/packages/sources/src/connector.ts
/Users/mj/Desktop/jobsmith/packages/sources/test/connectors.test.ts
diff --git a/packages/sources/src/connector.ts b/packages/sources/src/connector.ts
index b8f3b13e43e7f0523d9ee4dfab2671707dfb6804..f2234bb5a3c410c034f8457545561c22e1123df5
--- a/packages/sources/src/connector.ts
+++ b/packages/sources/src/connector.ts
@@ -1,4 +1,4 @@
-import type { CompanySlug, Job, Source, SourceConnector } from "@jobsmith/core"
+import type { CompanySlug, FetchResult, Job, Source, SourceConnector } from "@jobsmith/core"
 import { decodeHTML } from "entities"
 
 type Row = Record<string, unknown>
@@ -61,26 +61,30 @@
   return { ...board, ...posting, skills: [...skills.values()] }
 }
 
+function connectorFailure(failure: { response: Response } | { cause: unknown }): Extract<FetchResult, { ok: false }> {
+  if ("response" in failure) {
+    const { status, headers } = failure.response
+    return { ok: false, error: "HTTP " + status, status, retryAfter: headers.get("retry-after") ?? undefined }
+  }
+  const { cause } = failure
+  if (!(cause instanceof Error)) return { ok: false, error: String(cause) }
+  const detail = cause.cause instanceof Error ? " (" + cause.cause.message + ")" : ""
+  return { ok: false, error: cause.message + detail }
+}
+
 export function connector(api: BoardApi, request: typeof fetch): SourceConnector {
   return {
     source: api.source,
     async fetchJobs(board) {
       if (board.source !== api.source || !/^[\w.-]+$/.test(board.slug) || /^\.+$/.test(board.slug)) {
-        return { ok: false, error: "Invalid board source or slug" }
+        return connectorFailure({ cause: "Invalid board source or slug" })
       }
       try {
         const rows: unknown[] = []
         const signal = AbortSignal.timeout(15_000)
         while (true) {
           const response = await request(api.url(board.slug, rows.length), { signal, redirect: "error" })
-          if (!response.ok) {
-            return {
-              ok: false,
-              error: "HTTP " + response.status,
-              status: response.status,
-              retryAfter: response.headers.get("retry-after") ?? undefined,
-            }
-          }
+          if (!response.ok) return connectorFailure({ response })
           const body = await response.json()
           const page = api.rows(body)
           if (!Array.isArray(page)) throw new Error("Expected a jobs array")
@@ -95,15 +99,12 @@
             const posting = api.normalize(record(row), board.slug)
             if (posting) jobs.push(normalizeJob(board, posting))
           } catch (cause) {
-            throw new Error("Posting " + (index + 1) + ": " + String(cause))
+            return connectorFailure({ cause: "Posting " + (index + 1) + ": " + String(cause) })
           }
         }
         return { ok: true, before: rows.length, after: jobs.length, jobs }
       } catch (cause) {
-        const error = cause instanceof Error ? cause.message : String(cause)
-        const detail = cause instanceof Error && cause.cause instanceof Error
-          ? " (" + cause.cause.message + ")" : ""
-        return { ok: false, error: error + detail }
+        return connectorFailure({ cause })
       }
     },
   }
diff --git a/packages/sources/src/workable.ts b/packages/sources/src/workable.ts
index 5817e9fbadb70590681c87216d856e44c474680d..4b0f6e72a10c94faa6106a1cac62629a00238dfc
--- a/packages/sources/src/workable.ts
+++ b/packages/sources/src/workable.ts
@@ -3,7 +3,8 @@
 export function workable(request: typeof fetch = fetch) {
   return connector({
     source: "workable",
-    url: slug => "https://www.workable.com/api/accounts/" + slug + "?details=true",
+    // The www accounts route redirects here. Keep automatic redirects disabled.
+    url: slug => "https://apply.workable.com/api/v1/widget/accounts/" + slug + "?details=true",
     rows: body => record(body).jobs,
     normalize(row) {
       const place = typeof row.location === "string" ? { city: row.location } : record(row.location ?? {})
diff --git a/packages/sources/test/connectors.test.ts b/packages/sources/test/connectors.test.ts
index 91ac400caa56dce6d9bd52ad67f72016da3e9372..6b934f5b47944a621b299404547f14a835e45526
--- a/packages/sources/test/connectors.test.ts
+++ b/packages/sources/test/connectors.test.ts
@@ -70,7 +70,7 @@
 
 test("Workable uses the shortcode, details and direct application URL", async () => {
   const applyUrl = "https://apply.workable.com/example/j/ABC/apply/"
-  const result = await success(workable(fixture("https://www.workable.com/api/accounts/example?details=true", {
+  const result = await success(workable(fixture("https://apply.workable.com/api/v1/widget/accounts/example?details=true", {
     jobs: [{
       shortcode: "ABC", title: "Developer", location: { city: "Pune", countryCode: "IN" },
       description: "<p>React</p>", requirements: "SQL", application_url: applyUrl,
@@ -82,6 +82,25 @@
   }])
 })
 
+test("Workable fetches Fioneer directly from the widget API with redirects blocked", async () => {
+  const applyUrl = "https://apply.workable.com/j/TEST/apply/"
+  const widget = fixture("https://apply.workable.com/api/v1/widget/accounts/fioneer?details=true", {
+    jobs: [{ shortcode: "TEST", title: "Developer", location: "Pune", application_url: applyUrl }],
+  })
+  const api = workable(async (input, init) => {
+    assert.equal(init?.redirect, "error")
+    if (input === "https://www.workable.com/api/accounts/fioneer?details=true") {
+      throw new TypeError("fetch failed", { cause: new Error("unexpected redirect") })
+    }
+    return widget(input, init)
+  })
+  const result = await api.fetchJobs({ source: "workable", slug: "fioneer", company: "SAP Fioneer" })
+  if (!result.ok) assert.fail(result.error)
+  assert.equal(result.before, 1)
+  assert.equal(result.after, 1)
+  assert.equal(result.jobs[0]?.applyUrl, applyUrl)
+})
+
 test("SmartRecruiters advances by returned rows and links to public postings", async () => {
   let offset = 0
   const result = await success(smartrecruiters(async input => {
@@ -146,6 +165,25 @@
   }
 })
 
+test("invalid boards fail before fetching and malformed postings keep their row number", async () => {
+  let requests = 0
+  const api = greenhouse(async () => {
+    requests++
+    return Response.json({ jobs: [
+      { id: 1, title: "Developer", absolute_url: "https://careers.example.com/jobs/1" },
+      { title: "Missing id" },
+    ] })
+  })
+  assert.deepEqual(await api.fetchJobs({ ...board, source: api.source, slug: "../other" }), {
+    ok: false, error: "Invalid board source or slug",
+  })
+  assert.equal(requests, 0)
+  assert.deepEqual(await api.fetchJobs({ ...board, source: api.source }), {
+    ok: false, error: "Posting 2: Error: Invalid id",
+  })
+  assert.equal(requests, 1)
+})
+
 test("network, JSON, shape and unsafe URL errors cannot look like empty boards", async () => {
   const failures: (typeof fetch)[] = [
     async () => { throw new Error("offline") },

exec
/bin/bash -lc 'npm run typecheck; tc=$?; node --test packages/sources/test/*.test.ts apps/worker/test/*.test.ts; tests=$?; echo "typecheck=$tc tests=$tests"; exit $((tc || tests))' in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc 'set -e
checkdir="$(mktemp -d -t jobsmith-ci)"
echo "$checkdir"
for file in package.json package-lock.json apps/*/package.json packages/*/package.json; do
  mkdir -p "$checkdir/$(dirname "$file")"
  cp "$file" "$checkdir/$file"
done
cd "$checkdir"
npm ci --offline --dry-run --no-audit --no-fund --loglevel=error | tail -5
npm ci --offline --no-audit --no-fund --loglevel=error' in /Users/mj/Desktop/jobsmith
 succeeded in 20231ms:

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web


> typecheck
> tsc --noEmit

✔ filter counts junior and unlevelled developer roles with positive India signals (7.590277ms)
✔ dedupe uses all three normalized fields and retains original source links (4.07641ms)
✔ empty input reports zero counts (0.49323ms)
✔ the pipeline prints every count and returns usable jobs across a partial outage (97.522799ms)
✔ all six built-in boards run with injected offline responses (45.115658ms)
✔ Greenhouse keeps the post ID, official company URL and decoded description (86.722593ms)
✔ Lever uses the application form, extra locations and requirements list (1.926145ms)
✔ Ashby counts unlisted exclusions and preserves India eligibility and official form (4.478708ms)
✔ Workable uses the shortcode, details and direct application URL (1.90085ms)
✔ Workable fetches Fioneer directly from the widget API with redirects blocked (6.629111ms)
✔ SmartRecruiters advances by returned rows and links to public postings (3.708492ms)
✔ an incomplete SmartRecruiters board fails instead of returning partial results (2.524291ms)
✔ Recruitee retains secondary locations, requirements and the form link (2.535319ms)
✔ a valid empty board is a successful fetch (15.221054ms)
✔ a nested transport error identifies the failed lookup (15.18294ms)
✔ all connectors surface HTTP errors and Retry-After (2.95301ms)
✔ invalid boards fail before fetching and malformed postings keep their row number (7.848103ms)
✔ network, JSON, shape and unsafe URL errors cannot look like empty boards (17.987542ms)
ℹ tests 18
ℹ suites 0
ℹ pass 18
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 635.252248
typecheck=0 tests=0

exec
/bin/bash -lc 'git diff -- packages/sources; git status --short --untracked-files=all | head -40' in /Users/mj/Desktop/jobsmith
 succeeded in 48ms:
diff --git a/packages/sources/src/connector.ts b/packages/sources/src/connector.ts
index b8f3b13..f2234bb 100644
--- a/packages/sources/src/connector.ts
+++ b/packages/sources/src/connector.ts
@@ -1,4 +1,4 @@
-import type { CompanySlug, Job, Source, SourceConnector } from "@jobsmith/core"
+import type { CompanySlug, FetchResult, Job, Source, SourceConnector } from "@jobsmith/core"
 import { decodeHTML } from "entities"
 
 type Row = Record<string, unknown>
@@ -61,26 +61,30 @@ function normalizeJob(board: CompanySlug, posting: Posting): Job {
   return { ...board, ...posting, skills: [...skills.values()] }
 }
 
+function connectorFailure(failure: { response: Response } | { cause: unknown }): Extract<FetchResult, { ok: false }> {
+  if ("response" in failure) {
+    const { status, headers } = failure.response
+    return { ok: false, error: "HTTP " + status, status, retryAfter: headers.get("retry-after") ?? undefined }
+  }
+  const { cause } = failure
+  if (!(cause instanceof Error)) return { ok: false, error: String(cause) }
+  const detail = cause.cause instanceof Error ? " (" + cause.cause.message + ")" : ""
+  return { ok: false, error: cause.message + detail }
+}
+
 export function connector(api: BoardApi, request: typeof fetch): SourceConnector {
   return {
     source: api.source,
     async fetchJobs(board) {
       if (board.source !== api.source || !/^[\w.-]+$/.test(board.slug) || /^\.+$/.test(board.slug)) {
-        return { ok: false, error: "Invalid board source or slug" }
+        return connectorFailure({ cause: "Invalid board source or slug" })
       }
       try {
         const rows: unknown[] = []
         const signal = AbortSignal.timeout(15_000)
         while (true) {
           const response = await request(api.url(board.slug, rows.length), { signal, redirect: "error" })
-          if (!response.ok) {
-            return {
-              ok: false,
-              error: "HTTP " + response.status,
-              status: response.status,
-              retryAfter: response.headers.get("retry-after") ?? undefined,
-            }
-          }
+          if (!response.ok) return connectorFailure({ response })
           const body = await response.json()
           const page = api.rows(body)
           if (!Array.isArray(page)) throw new Error("Expected a jobs array")
@@ -95,15 +99,12 @@ export function connector(api: BoardApi, request: typeof fetch): SourceConnector
             const posting = api.normalize(record(row), board.slug)
             if (posting) jobs.push(normalizeJob(board, posting))
           } catch (cause) {
-            throw new Error("Posting " + (index + 1) + ": " + String(cause))
+            return connectorFailure({ cause: "Posting " + (index + 1) + ": " + String(cause) })
           }
         }
         return { ok: true, before: rows.length, after: jobs.length, jobs }
       } catch (cause) {
-        const error = cause instanceof Error ? cause.message : String(cause)
-        const detail = cause instanceof Error && cause.cause instanceof Error
-          ? " (" + cause.cause.message + ")" : ""
-        return { ok: false, error: error + detail }
+        return connectorFailure({ cause })
       }
     },
   }
diff --git a/packages/sources/src/workable.ts b/packages/sources/src/workable.ts
index 5817e9f..4b0f6e7 100644
--- a/packages/sources/src/workable.ts
+++ b/packages/sources/src/workable.ts
@@ -3,7 +3,8 @@ import { connector, locations, plainText, record, required } from "./connector.t
 export function workable(request: typeof fetch = fetch) {
   return connector({
     source: "workable",
-    url: slug => "https://www.workable.com/api/accounts/" + slug + "?details=true",
+    // The www accounts route redirects here. Keep automatic redirects disabled.
+    url: slug => "https://apply.workable.com/api/v1/widget/accounts/" + slug + "?details=true",
     rows: body => record(body).jobs,
     normalize(row) {
       const place = typeof row.location === "string" ? { city: row.location } : record(row.location ?? {})
diff --git a/packages/sources/test/connectors.test.ts b/packages/sources/test/connectors.test.ts
index 91ac400..6b934f5 100644
--- a/packages/sources/test/connectors.test.ts
+++ b/packages/sources/test/connectors.test.ts
@@ -70,7 +70,7 @@ test("Ashby counts unlisted exclusions and preserves India eligibility and offic
 
 test("Workable uses the shortcode, details and direct application URL", async () => {
   const applyUrl = "https://apply.workable.com/example/j/ABC/apply/"
-  const result = await success(workable(fixture("https://www.workable.com/api/accounts/example?details=true", {
+  const result = await success(workable(fixture("https://apply.workable.com/api/v1/widget/accounts/example?details=true", {
     jobs: [{
       shortcode: "ABC", title: "Developer", location: { city: "Pune", countryCode: "IN" },
       description: "<p>React</p>", requirements: "SQL", application_url: applyUrl,
@@ -82,6 +82,25 @@ test("Workable uses the shortcode, details and direct application URL", async ()
   }])
 })
 
+test("Workable fetches Fioneer directly from the widget API with redirects blocked", async () => {
+  const applyUrl = "https://apply.workable.com/j/TEST/apply/"
+  const widget = fixture("https://apply.workable.com/api/v1/widget/accounts/fioneer?details=true", {
+    jobs: [{ shortcode: "TEST", title: "Developer", location: "Pune", application_url: applyUrl }],
+  })
+  const api = workable(async (input, init) => {
+    assert.equal(init?.redirect, "error")
+    if (input === "https://www.workable.com/api/accounts/fioneer?details=true") {
+      throw new TypeError("fetch failed", { cause: new Error("unexpected redirect") })
+    }
+    return widget(input, init)
+  })
+  const result = await api.fetchJobs({ source: "workable", slug: "fioneer", company: "SAP Fioneer" })
+  if (!result.ok) assert.fail(result.error)
+  assert.equal(result.before, 1)
+  assert.equal(result.after, 1)
+  assert.equal(result.jobs[0]?.applyUrl, applyUrl)
+})
+
 test("SmartRecruiters advances by returned rows and links to public postings", async () => {
   let offset = 0
   const result = await success(smartrecruiters(async input => {
@@ -146,6 +165,25 @@ test("all connectors surface HTTP errors and Retry-After", async () => {
   }
 })
 
+test("invalid boards fail before fetching and malformed postings keep their row number", async () => {
+  let requests = 0
+  const api = greenhouse(async () => {
+    requests++
+    return Response.json({ jobs: [
+      { id: 1, title: "Developer", absolute_url: "https://careers.example.com/jobs/1" },
+      { title: "Missing id" },
+    ] })
+  })
+  assert.deepEqual(await api.fetchJobs({ ...board, source: api.source, slug: "../other" }), {
+    ok: false, error: "Invalid board source or slug",
+  })
+  assert.equal(requests, 0)
+  assert.deepEqual(await api.fetchJobs({ ...board, source: api.source }), {
+    ok: false, error: "Posting 2: Error: Invalid id",
+  })
+  assert.equal(requests, 1)
+})
+
 test("network, JSON, shape and unsafe URL errors cannot look like empty boards", async () => {
   const failures: (typeof fetch)[] = [
     async () => { throw new Error("offline") },
 M bridge/RESULT.md
 M packages/sources/src/connector.ts
 M packages/sources/src/workable.ts
 M packages/sources/test/connectors.test.ts

 exited 1 in 24402ms:
/var/folders/pr/r9jpzx6d6y953w05ljpzmd9m0000gn/T/jobsmith-ci.USxyWQ4w
add @img/colour 1.1.0
add @emnapi/runtime 1.11.3
add @alloc/quick-lru 5.2.0

added 111 packages in 2s
npm error code ENOTCACHED
npm error request to https://registry.npmjs.org/playwright-core/-/playwright-core-1.57.0.tgz failed: cache mode is 'only-if-cached' but no cached response is available.
npm error Log files were not written due to an error writing to the directory: /Users/mj/.npm/_logs
npm error You can rerun the command with `--loglevel=verbose` to see the logs in your terminal

codex
All 18 connector and worker tests now pass after the refactor, including checks for HTTP retry details and the exact posting number on malformed data. I’ll configure CI to install Chromium before running the full suite. The local browser download failed because DNS couldn’t resolve the download hosts.
apply patch
patch: completed
/Users/mj/Desktop/jobsmith/.github/workflows/ci.yml
/Users/mj/Desktop/jobsmith/README.md
diff --git a/.github/workflows/ci.yml b/.github/workflows/ci.yml
new file mode 100644
index 0000000000000000000000000000000000000000..3b654ec206d30f04f6d668192e67abb775849ed8
--- /dev/null
+++ b/.github/workflows/ci.yml
@@ -0,0 +1,21 @@
+name: CI
+
+on: [push]
+
+permissions:
+  contents: read
+
+jobs:
+  verify:
+    runs-on: ubuntu-24.04
+    steps:
+      - uses: actions/checkout@v6
+      - uses: actions/setup-node@v6
+        with:
+          node-version: 24
+          cache: npm
+      - run: npm ci
+      - run: npm run typecheck
+      - run: npx playwright install --with-deps --only-shell chromium
+      - run: npm test
+      - run: npm run build
diff --git a/README.md b/README.md
index 76b0c7990ce0297572c0ac740d703816edff0116..009336202b928c317c231f580dec773a5478df15
--- a/README.md
+++ b/README.md
@@ -42,6 +42,18 @@
 - Playwright (apply agent, one browser context per user)
 - Gemini / OpenRouter (resume parsing, unknown-question help)
 
+## Refresh jobs
+
+Use Node.js 24 or newer. From the repository root, install dependencies
+with `npm ci`, then run `npm run worker` for a single refresh.
+
+The worker reads six public company boards over the network without
+credentials. It reports raw and listed counts per board, fetched jobs
+and failures per source, then totals before filtering, after filtering
+and after deduplication. If any board fails, the worker finishes the
+others and exits 1. The results stay in memory. The web demo keeps its
+labelled sample data and the worker submits no applications.
+
 ## Status
 
 In active development for the GeeksforGeeks x OpenAI Build with Codex
diff --git a/packages/sources/src/connector.ts b/packages/sources/src/connector.ts
index b8f3b13e43e7f0523d9ee4dfab2671707dfb6804..f2234bb5a3c410c034f8457545561c22e1123df5
--- a/packages/sources/src/connector.ts
+++ b/packages/sources/src/connector.ts
@@ -1,4 +1,4 @@
-import type { CompanySlug, Job, Source, SourceConnector } from "@jobsmith/core"
+import type { CompanySlug, FetchResult, Job, Source, SourceConnector } from "@jobsmith/core"
 import { decodeHTML } from "entities"
 
 type Row = Record<string, unknown>
@@ -61,26 +61,30 @@
   return { ...board, ...posting, skills: [...skills.values()] }
 }
 
+function connectorFailure(failure: { response: Response } | { cause: unknown }): Extract<FetchResult, { ok: false }> {
+  if ("response" in failure) {
+    const { status, headers } = failure.response
+    return { ok: false, error: "HTTP " + status, status, retryAfter: headers.get("retry-after") ?? undefined }
+  }
+  const { cause } = failure
+  if (!(cause instanceof Error)) return { ok: false, error: String(cause) }
+  const detail = cause.cause instanceof Error ? " (" + cause.cause.message + ")" : ""
+  return { ok: false, error: cause.message + detail }
+}
+
 export function connector(api: BoardApi, request: typeof fetch): SourceConnector {
   return {
     source: api.source,
     async fetchJobs(board) {
       if (board.source !== api.source || !/^[\w.-]+$/.test(board.slug) || /^\.+$/.test(board.slug)) {
-        return { ok: false, error: "Invalid board source or slug" }
+        return connectorFailure({ cause: "Invalid board source or slug" })
       }
       try {
         const rows: unknown[] = []
         const signal = AbortSignal.timeout(15_000)
         while (true) {
           const response = await request(api.url(board.slug, rows.length), { signal, redirect: "error" })
-          if (!response.ok) {
-            return {
-              ok: false,
-              error: "HTTP " + response.status,
-              status: response.status,
-              retryAfter: response.headers.get("retry-after") ?? undefined,
-            }
-          }
+          if (!response.ok) return connectorFailure({ response })
           const body = await response.json()
           const page = api.rows(body)
           if (!Array.isArray(page)) throw new Error("Expected a jobs array")
@@ -95,15 +99,12 @@
             const posting = api.normalize(record(row), board.slug)
             if (posting) jobs.push(normalizeJob(board, posting))
           } catch (cause) {
-            throw new Error("Posting " + (index + 1) + ": " + String(cause))
+            return connectorFailure({ cause: "Posting " + (index + 1) + ": " + String(cause) })
           }
         }
         return { ok: true, before: rows.length, after: jobs.length, jobs }
       } catch (cause) {
-        const error = cause instanceof Error ? cause.message : String(cause)
-        const detail = cause instanceof Error && cause.cause instanceof Error
-          ? " (" + cause.cause.message + ")" : ""
-        return { ok: false, error: error + detail }
+        return connectorFailure({ cause })
       }
     },
   }
diff --git a/packages/sources/src/workable.ts b/packages/sources/src/workable.ts
index 5817e9fbadb70590681c87216d856e44c474680d..4b0f6e72a10c94faa6106a1cac62629a00238dfc
--- a/packages/sources/src/workable.ts
+++ b/packages/sources/src/workable.ts
@@ -3,7 +3,8 @@
 export function workable(request: typeof fetch = fetch) {
   return connector({
     source: "workable",
-    url: slug => "https://www.workable.com/api/accounts/" + slug + "?details=true",
+    // The www accounts route redirects here. Keep automatic redirects disabled.
+    url: slug => "https://apply.workable.com/api/v1/widget/accounts/" + slug + "?details=true",
     rows: body => record(body).jobs,
     normalize(row) {
       const place = typeof row.location === "string" ? { city: row.location } : record(row.location ?? {})
diff --git a/packages/sources/test/connectors.test.ts b/packages/sources/test/connectors.test.ts
index 91ac400caa56dce6d9bd52ad67f72016da3e9372..6b934f5b47944a621b299404547f14a835e45526
--- a/packages/sources/test/connectors.test.ts
+++ b/packages/sources/test/connectors.test.ts
@@ -70,7 +70,7 @@
 
 test("Workable uses the shortcode, details and direct application URL", async () => {
   const applyUrl = "https://apply.workable.com/example/j/ABC/apply/"
-  const result = await success(workable(fixture("https://www.workable.com/api/accounts/example?details=true", {
+  const result = await success(workable(fixture("https://apply.workable.com/api/v1/widget/accounts/example?details=true", {
     jobs: [{
       shortcode: "ABC", title: "Developer", location: { city: "Pune", countryCode: "IN" },
       description: "<p>React</p>", requirements: "SQL", application_url: applyUrl,
@@ -82,6 +82,25 @@
   }])
 })
 
+test("Workable fetches Fioneer directly from the widget API with redirects blocked", async () => {
+  const applyUrl = "https://apply.workable.com/j/TEST/apply/"
+  const widget = fixture("https://apply.workable.com/api/v1/widget/accounts/fioneer?details=true", {
+    jobs: [{ shortcode: "TEST", title: "Developer", location: "Pune", application_url: applyUrl }],
+  })
+  const api = workable(async (input, init) => {
+    assert.equal(init?.redirect, "error")
+    if (input === "https://www.workable.com/api/accounts/fioneer?details=true") {
+      throw new TypeError("fetch failed", { cause: new Error("unexpected redirect") })
+    }
+    return widget(input, init)
+  })
+  const result = await api.fetchJobs({ source: "workable", slug: "fioneer", company: "SAP Fioneer" })
+  if (!result.ok) assert.fail(result.error)
+  assert.equal(result.before, 1)
+  assert.equal(result.after, 1)
+  assert.equal(result.jobs[0]?.applyUrl, applyUrl)
+})
+
 test("SmartRecruiters advances by returned rows and links to public postings", async () => {
   let offset = 0
   const result = await success(smartrecruiters(async input => {
@@ -146,6 +165,25 @@
   }
 })
 
+test("invalid boards fail before fetching and malformed postings keep their row number", async () => {
+  let requests = 0
+  const api = greenhouse(async () => {
+    requests++
+    return Response.json({ jobs: [
+      { id: 1, title: "Developer", absolute_url: "https://careers.example.com/jobs/1" },
+      { title: "Missing id" },
+    ] })
+  })
+  assert.deepEqual(await api.fetchJobs({ ...board, source: api.source, slug: "../other" }), {
+    ok: false, error: "Invalid board source or slug",
+  })
+  assert.equal(requests, 0)
+  assert.deepEqual(await api.fetchJobs({ ...board, source: api.source }), {
+    ok: false, error: "Posting 2: Error: Invalid id",
+  })
+  assert.equal(requests, 1)
+})
+
 test("network, JSON, shape and unsafe URL errors cannot look like empty boards", async () => {
   const failures: (typeof fetch)[] = [
     async () => { throw new Error("offline") },

exec
/bin/bash -lc 'npm run typecheck; tc=$?; npm test; tests=$?; npm run build; build=$?; echo "typecheck=$tc tests=$tests build=$build"; exit $((tc || tests || build))' in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc "node node_modules/playwright/cli.js install --help; node -e 'for (const tool of [\"yaml\",\"js-yaml\",\"next/dist/compiled/js-yaml\",\"next/dist/compiled/yaml\"]) {try { console.log(require.resolve(tool)) } catch {} }'; ls -la .github/workflows; git check-ignore .github/workflows/ci.yml || true; git diff --check -- ':"'!bridge'"'; git status --short; cat apps/agent/src/index.ts | head -150" in /Users/mj/Desktop/jobsmith
 succeeded in 1150ms:
Usage: npx playwright install [options] [browser...]

ensure browsers necessary for this version of Playwright are installed

Options:
  --with-deps   install system dependencies for browsers
  --dry-run     do not execute installation, only print information
  --list        prints list of browsers from all playwright installations
  --force       force reinstall of stable browser channels
  --only-shell  only install headless shell when installing chromium
  --no-shell    do not install chromium headless shell
  -h, --help    display help for command


Examples:
  - $ install
    Install default browsers.

  - $ install chrome firefox
    Install custom browsers, supports chromium, chromium-headless-shell, chromium-tip-of-tree-headless-shell, chrome, chrome-beta, msedge, msedge-beta, msedge-dev, bidi-chromium, firefox, webkit, webkit-wsl.
total 8
drwxr-xr-x  3 mj  staff   96 Dec 21 15:38 .
drwxr-xr-x  3 mj  staff   96 Dec 21 15:38 ..
-rw-r--r--  1 mj  staff  408 Dec 21 15:38 ci.yml
 M README.md
 M bridge/RESULT.md
 M packages/sources/src/connector.ts
 M packages/sources/src/workable.ts
 M packages/sources/test/connectors.test.ts
?? .github/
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

exec
/bin/bash -lc "ruby -ryaml -e 'doc = YAML.safe_load(File.read(\".github/workflows/ci.yml\"))
raise unless (doc[\"on\"] || doc[true]) == [\"push\"]
steps = doc.fetch(\"jobs\").fetch(\"verify\").fetch(\"steps\")
raise unless steps[1][\"with\"][\"node-version\"] == 24 && steps.map { |s| s[\"run\"] }.compact == [\"npm ci\", \"npm run typecheck\", \"npx playwright install --with-deps --only-shell chromium\", \"npm test\", \"npm run build\"]
puts \"Workflow YAML verified, #{steps.size} steps, Node 24, push only\"'
node node_modules/playwright/cli.js install --with-deps --only-shell chromium --dry-run | head -20
cd /var/folders/pr/r9jpzx6d6y953w05ljpzmd9m0000gn/T/jobsmith-ci.USxyWQ4w && npm ci --no-audit --no-fund --fetch-retries=0 --prefer-offline --loglevel=error" in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc "node --input-type=module <<'NODE'
import { chromium } from \"playwright\"
try {
  const browser = await chromium.launch({channel:\"chrome\",timeout:8000})
  console.log(\"Local Chrome launched\",browser.version())
  await browser.close()
} catch (error) {
  console.log(error.message.split(\"\\n\").filter(line => /exitCode|signal=|"'^browserType|FATAL/.test(line)).slice(0,5))
  process.exitCode = 1
}
NODE' in /Users/mj/Desktop/jobsmith
 exited 1 in 1576ms:
[
  'browserType.launch: Target page, context or browser has been closed',
  '\x1B[2m  - [pid=85055] <process did exit: exitCode=null, signal=SIGABRT>\x1B[22m'
]

 exited 1 in 25545ms:
Workflow YAML verified, 7 steps, Node 24, push only
browser: chromium-headless-shell version 143.0.7499.4
  Install location:    /Users/mj/Library/Caches/ms-playwright/chromium_headless_shell-1200
  Download url:        https://cdn.playwright.dev/dbazure/download/playwright/builds/chromium/1200/chromium-headless-shell-mac.zip
  Download fallback 1: https://playwright.download.prss.microsoft.com/dbazure/download/playwright/builds/chromium/1200/chromium-headless-shell-mac.zip
  Download fallback 2: https://cdn.playwright.dev/builds/chromium/1200/chromium-headless-shell-mac.zip

browser: ffmpeg
  Install location:    /Users/mj/Library/Caches/ms-playwright/ffmpeg_mac12_special-1010
  Download url:        https://cdn.playwright.dev/dbazure/download/playwright/builds/ffmpeg/1010/ffmpeg-mac.zip
  Download fallback 1: https://playwright.download.prss.microsoft.com/dbazure/download/playwright/builds/ffmpeg/1010/ffmpeg-mac.zip
  Download fallback 2: https://cdn.playwright.dev/builds/ffmpeg/1010/ffmpeg-mac.zip

npm error code ENOTFOUND
npm error syscall getaddrinfo
npm error errno ENOTFOUND
npm error network request to https://registry.npmjs.org/playwright-core/-/playwright-core-1.57.0.tgz failed, reason: getaddrinfo ENOTFOUND registry.npmjs.org
npm error network This is a problem related to network connectivity.
npm error network In most cases you are behind a proxy or have bad network settings.
npm error network
npm error network If you are behind a proxy, please make sure that the
npm error network 'proxy' config is set properly.  See: 'npm help config'
npm error Log files were not written due to an error writing to the directory: /Users/mj/.npm/_logs
npm error You can rerun the command with `--loglevel=verbose` to see the logs in your terminal

 succeeded in 50362ms:

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web


> typecheck
> tsc --noEmit


> test
> node --test "packages/*/test/*.test.ts" "apps/*/test/*.test.ts"

(node:84963) ExperimentalWarning: SQLite is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ Free and unknown entitlements record failures without starting a browser (17.67724ms)
✔ rejects unrelated hosts, credentials, other boards and insecure URLs before launch (2.387656ms)
✔ duplicate attempts never open a context or replace the original record (1.957569ms)
✔ browser startup failure leaves a safe reason and a retryable claim (6.833583ms)
﹣ offline form fills, uploads, confirms, closes and blocks another run (39.549019ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for an unknown question (0.640848ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for a CAPTCHA widget (0.389481ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for a login wall (0.114719ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for an OTP input (0.102447ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for an accessible verification prompt (0.194691ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for an off-site action (0.09486ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for a CAPTCHA revealed during fill (0.068677ms) # Chromium is missing. Run npx playwright install chromium.
﹣ ambiguous response locks out a second submission (0.205103ms) # Chromium is missing. Run npx playwright install chromium.
﹣ pre-existing confirmation cannot become proof (0.265445ms) # Chromium is missing. Run npx playwright install chromium.
﹣ a new question between fields stops filling before the next control (0.244126ms) # Chromium is missing. Run npx playwright install chromium.
✔ demo jobs have distinct IDs and explain partial and complete matches (3.348642ms)
✔ statuses can be replaced and undone without changing other jobs (0.836794ms)
✔ filter counts junior and unlevelled developer roles with positive India signals (5.916744ms)
✔ dedupe uses all three normalized fields and retains original source links (0.564609ms)
✔ empty input reports zero counts (0.225787ms)
✔ the pipeline prints every count and returns usable jobs across a partial outage (52.922848ms)
✔ all six built-in boards run with injected offline responses (6.106544ms)
✔ only exact, unambiguous profile and saved answers have a source (3.395927ms)
✔ unknown, other-user, conflicting, unsupported and sensitive answers request input (0.882442ms)
✔ match explains a rounded percentage without double-counting skills (3.571701ms)
✔ unknown requirements give no evidence for a match (0.381125ms)
✔ only paid plans allow auto-apply and only Advance allows tailoring (0.523975ms)
✔ unknown and inactive entitlements grant no capabilities (0.537248ms)
(node:84968) ExperimentalWarning: SQLite is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ claims exclude other workers and retain confirmation across restart (51.442249ms)
✔ only paused and pre-submit failures allow retry (4.486313ms)
✔ Basic returns only the authenticated user's usable upload (4.384441ms)
✔ Greenhouse keeps the post ID, official company URL and decoded description (38.254765ms)
✔ Lever uses the application form, extra locations and requirements list (1.223541ms)
✔ Ashby counts unlisted exclusions and preserves India eligibility and official form (1.151287ms)
✔ Workable uses the shortcode, details and direct application URL (0.923608ms)
✔ Workable fetches Fioneer directly from the widget API with redirects blocked (0.808905ms)
✔ SmartRecruiters advances by returned rows and links to public postings (1.613191ms)
✔ an incomplete SmartRecruiters board fails instead of returning partial results (0.902198ms)
✔ Recruitee retains secondary locations, requirements and the form link (1.395516ms)
✔ a valid empty board is a successful fetch (1.020965ms)
✔ a nested transport error identifies the failed lookup (0.733517ms)
✔ all connectors surface HTTP errors and Retry-After (1.995451ms)
✔ invalid boards fail before fetching and malformed postings keep their row number (0.683783ms)
✔ network, JSON, shape and unsafe URL errors cannot look like empty boards (3.172512ms)
ℹ tests 44
ℹ suites 0
ℹ pass 33
ℹ fail 0
ℹ cancelled 0
ℹ skipped 11
ℹ todo 0
ℹ duration_ms 1355.047667

> build
> npm run build -w @jobsmith/web


> build
> next build --webpack

▲ Next.js 16.3.0 (webpack)
✓ Running next.config.ts took 168ms

  Creating an optimized production build ...
✓ Compiled successfully in 5.7s
  Running TypeScript ...
  Finished TypeScript in 4.5s ...
  Collecting page data using 3 workers ...
  Generating static pages using 3 workers (0/4) ...
  Generating static pages using 3 workers (1/4) 
  Generating static pages using 3 workers (2/4) 
  Generating static pages using 3 workers (3/4) 
✓ Generating static pages using 3 workers (4/4) in 1151ms
  Finalizing page optimization ...
  Collecting build traces ...

Route (app)
┌ ○ /
├ ○ /_not-found
└ ○ /demo


○  (Static)  prerendered as static content

typecheck=0 tests=0 build=0

exec
/bin/bash -lc "node --input-type=module <<'NODE'
import { execFileSync } from \"node:child_process\"
import { stripTypeScriptTypes } from \"node:module\"
import assert from \"node:assert/strict\"
import { connector } from \"./packages/sources/src/connector.ts\"
const original = execFileSync(\"git\", [\"show\",\"HEAD:packages/sources/src/connector.ts\"], {encoding:\"utf8\"})
const source = stripTypeScriptTypes(original).replace('\"entities\"',JSON.stringify(import.meta.resolve(\"entities\")))
const {connector: before} = await import(\"data:text/javascript,\"+encodeURIComponent(source))
const board = { source:\"greenhouse\", company:\"Example\", slug:\"example\" }
const api = {source: board.source, url:()=> \"https://example.test/\", rows: body=>body.jobs, normalize: row=>row}
const cases = [
  [\"invalid slug\", async()=>Response.json({jobs:[]}), {...board,slug:\".\"}],
  [\"wrong source\", async()=>Response.json({jobs:[]}), {...board,source:\"ashby\"}],
  [\"HTTP 503\", async()=>new Response(null,{status:503})],
  [\"HTTP 429\", async()=>new Response(null,{status:429,headers:{\"retry-after\":\"60\"}})],
  [\"plain exception\",async()=>{throw Error(\"offline\")}],
  [\"nested transport\",async()=>{throw new TypeError(\"fetch failed\",{cause:Error(\"offline\")})}],
  [\"non-error exception\",async()=>{throw \"offline\"}],
  [\"invalid JSON\",async()=>new Response(\"invalid\")],
  [\"malformed jobs\",async()=>Response.json({jobs:null})],
  [\"bad second row\",async()=>Response.json({jobs:[{title:\"Developer\",description:\"\",applyUrl:\"https://example.test/job\"},null]})],
  [\"unsafe link\",async()=>Response.json({jobs:[{applyUrl:\"http://example.test/\"}]})],
  [\"incomplete board\",async()=>Response.json({jobs:[]}), board, {...api,total:()=>1}],
]
for(const [label, request, b=board, fixture=api] of cases){
 const expected = await before(fixture,request).fetchJobs(b)
 assert.equal(expected.ok,false,label)
 assert.deepEqual(await connector(fixture,request).fetchJobs(b),expected,label)
}
console.log(cases.length+\" connector failures matched HEAD exactly\")
NODE
git status --short --untracked-files=all" in /Users/mj/Desktop/jobsmith
 succeeded in 573ms:
12 connector failures matched HEAD exactly
(node:85058) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
 M README.md
 M bridge/RESULT.md
 M packages/sources/src/connector.ts
 M packages/sources/src/workable.ts
 M packages/sources/test/connectors.test.ts
?? .github/workflows/ci.yml

codex
The full suite grew from 42 to 44 tests. Of those, 33 passed, 11 Chromium tests skipped, and none failed. The web build generated all 4 static pages. I also compared 12 failure cases against the original connector and got identical results. I’ll record those checks and each skipped test in `EVIDENCE.md`.
apply patch
patch: completed
/Users/mj/Desktop/jobsmith/EVIDENCE.md
diff --git a/.github/workflows/ci.yml b/.github/workflows/ci.yml
new file mode 100644
index 0000000000000000000000000000000000000000..3b654ec206d30f04f6d668192e67abb775849ed8
--- /dev/null
+++ b/.github/workflows/ci.yml
@@ -0,0 +1,21 @@
+name: CI
+
+on: [push]
+
+permissions:
+  contents: read
+
+jobs:
+  verify:
+    runs-on: ubuntu-24.04
+    steps:
+      - uses: actions/checkout@v6
+      - uses: actions/setup-node@v6
+        with:
+          node-version: 24
+          cache: npm
+      - run: npm ci
+      - run: npm run typecheck
+      - run: npx playwright install --with-deps --only-shell chromium
+      - run: npm test
+      - run: npm run build
diff --git a/EVIDENCE.md b/EVIDENCE.md
index c1308fb1af206c3065caf55cab752d18c75b5f21..6da491490ea6834bf39aecef34883fd2a454689f
--- a/EVIDENCE.md
+++ b/EVIDENCE.md
@@ -218,8 +218,89 @@
 
 ## Stage 5 — Debug
 
+### 2026-12-21 — Task 6, Workable redirect
+
+- Prompt summary — Diagnose the live `workable/fioneer` redirect failure,
+  correct the connector and reproduce it with an offline fixture.
+- Model and reasoning — Codex (GPT-6), high reasoning requested.
+- Root cause and fix — The [Workable accounts URL](https://help.workable.com/hc/en-us/articles/115012771647-Using-the-Workable-API-to-create-a-careers-page)
+  can redirect to the [public widget API](https://job-data-labs.github.io/guides/workable-recruitee-personio-feeds/).
+  Our shared fetcher sets `redirect: "error"`, so Node rejected the redirect
+  before reading any jobs. Workable now requests
+  `https://apply.workable.com/api/v1/widget/accounts/{slug}?details=true`
+  directly. All 6 connectors retain the redirect restriction.
+- Result and verification — The synthetic Fioneer fixture failed against
+  the old URL with `fetch failed (unexpected redirect)`. Of 17 source and
+  worker tests, 16 passed and 1 failed before the change. After the fix,
+  17 passed, 0 failed and 0 skipped. The fixture returned 1 posting and
+  listed 1 with its application URL intact. `npm run typecheck` exited 0
+  with 0 diagnostics.
+- Live limitation — Local DNS could not resolve either Workable host.
+  The actual Fioneer redirect headers and live job count remain unverified.
+
 ## Stage 6 — Refactor
 
+### 2026-12-21 — Task 6, shared connector failures
+
+- Prompt summary — Consolidate error handling in `packages/sources` while
+  preserving connector behavior and test coverage.
+- Model and reasoning — Codex (GPT-6), high reasoning requested.
+- What was wrong and how it was fixed — The 6 connectors already shared
+  one fetch loop, but it built failures in several places and rethrew
+  posting errors. One `connectorFailure` helper now returns board validation,
+  HTTP, posting and transport errors with the original messages, HTTP
+  status and Retry-After values.
+- Result and verification — `npm run typecheck` exited 0 with 0 diagnostics.
+  All 18 source and worker tests passed, up from 17 after Stage 5, with
+  0 failures and 0 skips. The new test verified 0 requests for an invalid
+  slug and an explicit error on posting 2 for a malformed second row.
+  A separate in-memory comparison against the original connector in Git
+  matched 12 of 12 failure results exactly, including malformed JSON,
+  incomplete pagination, nested errors, unsafe links and HTTP 429 and 503.
+
 ## Stage 7 — Deploy
 
 ## Stage 8 — Automate
+
+### 2026-12-21 — Task 6, push CI and worker refresh
+
+- Prompt summary — Run install, typecheck, tests and the web build on push.
+  Make the worker refresh command available and document the results.
+- Model and reasoning — Codex (GPT-6), high reasoning requested.
+- Result — Added `.github/workflows/ci.yml` with read-only repository
+  access, Node 24, `npm ci`, typecheck, Playwright Chromium headless shell
+  and system dependencies, the full suite and the web build. The root
+  `worker` script already ran `node apps/worker/src/cli.ts`. Documented
+  `npm run worker`, counts, failure behavior and the separate demo in README.
+- Verification — Parsed the workflow YAML and checked its push trigger,
+  Node version and 7 steps. On Node v24.11.0, `npm run typecheck` exited 0
+  with 0 diagnostics. `npm test` exited 0 with 44 tests, 0 suites,
+  33 passed, 0 failed, 0 cancelled, 11 skipped and 0 todo. The baseline
+  was 42 tests, 31 passed, 0 failed and 11 skipped. `npm run build`
+  exited 0 with 4/4 static pages generated. No push or hosted CI run.
+- What went wrong and how it was handled — An isolated `npm ci` dry run
+  resolved 111 packages. The real install lacked the cached Playwright
+  Core 1.57.0 tarball and registry DNS failed. Local checks used the
+  existing Playwright Core 1.57.0 link. Chromium was missing, its download
+  failed with DNS ENOTFOUND and a local Chrome launch exited with SIGABRT.
+  CI explicitly installs the browser before testing. A clean install and
+  real browser results remain unverified here.
+- Worker verification — Both live refresh attempts reported 6 failed
+  boards due to DNS ENOTFOUND, with 0 fetched, 0 after filtering and
+  0 after deduplication. The CLI returned exit code 1. The offline
+  six-board fixture had 0 failures, 6 fetched, 6 after filtering and
+  6 after deduplication. The partial outage fixture counted 3, 2 and 1.
+
+The 11 skipped Chromium tests in `apps/agent/test/agent.test.ts` were
+
+1. offline form fills, uploads, confirms, closes and blocks another run
+2. offline form pauses before submit for an unknown question
+3. offline form pauses before submit for a CAPTCHA widget
+4. offline form pauses before submit for a login wall
+5. offline form pauses before submit for an OTP input
+6. offline form pauses before submit for an accessible verification prompt
+7. offline form pauses before submit for an off-site action
+8. offline form pauses before submit for a CAPTCHA revealed during fill
+9. ambiguous response locks out a second submission
+10. pre-existing confirmation cannot become proof
+11. a new question between fields stops filling before the next control
diff --git a/README.md b/README.md
index 76b0c7990ce0297572c0ac740d703816edff0116..009336202b928c317c231f580dec773a5478df15
--- a/README.md
+++ b/README.md
@@ -42,6 +42,18 @@
 - Playwright (apply agent, one browser context per user)
 - Gemini / OpenRouter (resume parsing, unknown-question help)
 
+## Refresh jobs
+
+Use Node.js 24 or newer. From the repository root, install dependencies
+with `npm ci`, then run `npm run worker` for a single refresh.
+
+The worker reads six public company boards over the network without
+credentials. It reports raw and listed counts per board, fetched jobs
+and failures per source, then totals before filtering, after filtering
+and after deduplication. If any board fails, the worker finishes the
+others and exits 1. The results stay in memory. The web demo keeps its
+labelled sample data and the worker submits no applications.
+
 ## Status
 
 In active development for the GeeksforGeeks x OpenAI Build with Codex
diff --git a/packages/sources/src/connector.ts b/packages/sources/src/connector.ts
index b8f3b13e43e7f0523d9ee4dfab2671707dfb6804..f2234bb5a3c410c034f8457545561c22e1123df5
--- a/packages/sources/src/connector.ts
+++ b/packages/sources/src/connector.ts
@@ -1,4 +1,4 @@
-import type { CompanySlug, Job, Source, SourceConnector } from "@jobsmith/core"
+import type { CompanySlug, FetchResult, Job, Source, SourceConnector } from "@jobsmith/core"
 import { decodeHTML } from "entities"
 
 type Row = Record<string, unknown>
@@ -61,26 +61,30 @@
   return { ...board, ...posting, skills: [...skills.values()] }
 }
 
+function connectorFailure(failure: { response: Response } | { cause: unknown }): Extract<FetchResult, { ok: false }> {
+  if ("response" in failure) {
+    const { status, headers } = failure.response
+    return { ok: false, error: "HTTP " + status, status, retryAfter: headers.get("retry-after") ?? undefined }
+  }
+  const { cause } = failure
+  if (!(cause instanceof Error)) return { ok: false, error: String(cause) }
+  const detail = cause.cause instanceof Error ? " (" + cause.cause.message + ")" : ""
+  return { ok: false, error: cause.message + detail }
+}
+
 export function connector(api: BoardApi, request: typeof fetch): SourceConnector {
   return {
     source: api.source,
     async fetchJobs(board) {
       if (board.source !== api.source || !/^[\w.-]+$/.test(board.slug) || /^\.+$/.test(board.slug)) {
-        return { ok: false, error: "Invalid board source or slug" }
+        return connectorFailure({ cause: "Invalid board source or slug" })
       }
       try {
         const rows: unknown[] = []
         const signal = AbortSignal.timeout(15_000)
         while (true) {
           const response = await request(api.url(board.slug, rows.length), { signal, redirect: "error" })
-          if (!response.ok) {
-            return {
-              ok: false,
-              error: "HTTP " + response.status,
-              status: response.status,
-              retryAfter: response.headers.get("retry-after") ?? undefined,
-            }
-          }
+          if (!response.ok) return connectorFailure({ response })
           const body = await response.json()
           const page = api.rows(body)
           if (!Array.isArray(page)) throw new Error("Expected a jobs array")
@@ -95,15 +99,12 @@
             const posting = api.normalize(record(row), board.slug)
             if (posting) jobs.push(normalizeJob(board, posting))
           } catch (cause) {
-            throw new Error("Posting " + (index + 1) + ": " + String(cause))
+            return connectorFailure({ cause: "Posting " + (index + 1) + ": " + String(cause) })
           }
         }
         return { ok: true, before: rows.length, after: jobs.length, jobs }
       } catch (cause) {
-        const error = cause instanceof Error ? cause.message : String(cause)
-        const detail = cause instanceof Error && cause.cause instanceof Error
-          ? " (" + cause.cause.message + ")" : ""
-        return { ok: false, error: error + detail }
+        return connectorFailure({ cause })
       }
     },
   }
diff --git a/packages/sources/src/workable.ts b/packages/sources/src/workable.ts
index 5817e9fbadb70590681c87216d856e44c474680d..4b0f6e72a10c94faa6106a1cac62629a00238dfc
--- a/packages/sources/src/workable.ts
+++ b/packages/sources/src/workable.ts
@@ -3,7 +3,8 @@
 export function workable(request: typeof fetch = fetch) {
   return connector({
     source: "workable",
-    url: slug => "https://www.workable.com/api/accounts/" + slug + "?details=true",
+    // The www accounts route redirects here. Keep automatic redirects disabled.
+    url: slug => "https://apply.workable.com/api/v1/widget/accounts/" + slug + "?details=true",
     rows: body => record(body).jobs,
     normalize(row) {
       const place = typeof row.location === "string" ? { city: row.location } : record(row.location ?? {})
diff --git a/packages/sources/test/connectors.test.ts b/packages/sources/test/connectors.test.ts
index 91ac400caa56dce6d9bd52ad67f72016da3e9372..6b934f5b47944a621b299404547f14a835e45526
--- a/packages/sources/test/connectors.test.ts
+++ b/packages/sources/test/connectors.test.ts
@@ -70,7 +70,7 @@
 
 test("Workable uses the shortcode, details and direct application URL", async () => {
   const applyUrl = "https://apply.workable.com/example/j/ABC/apply/"
-  const result = await success(workable(fixture("https://www.workable.com/api/accounts/example?details=true", {
+  const result = await success(workable(fixture("https://apply.workable.com/api/v1/widget/accounts/example?details=true", {
     jobs: [{
       shortcode: "ABC", title: "Developer", location: { city: "Pune", countryCode: "IN" },
       description: "<p>React</p>", requirements: "SQL", application_url: applyUrl,
@@ -82,6 +82,25 @@
   }])
 })
 
+test("Workable fetches Fioneer directly from the widget API with redirects blocked", async () => {
+  const applyUrl = "https://apply.workable.com/j/TEST/apply/"
+  const widget = fixture("https://apply.workable.com/api/v1/widget/accounts/fioneer?details=true", {
+    jobs: [{ shortcode: "TEST", title: "Developer", location: "Pune", application_url: applyUrl }],
+  })
+  const api = workable(async (input, init) => {
+    assert.equal(init?.redirect, "error")
+    if (input === "https://www.workable.com/api/accounts/fioneer?details=true") {
+      throw new TypeError("fetch failed", { cause: new Error("unexpected redirect") })
+    }
+    return widget(input, init)
+  })
+  const result = await api.fetchJobs({ source: "workable", slug: "fioneer", company: "SAP Fioneer" })
+  if (!result.ok) assert.fail(result.error)
+  assert.equal(result.before, 1)
+  assert.equal(result.after, 1)
+  assert.equal(result.jobs[0]?.applyUrl, applyUrl)
+})
+
 test("SmartRecruiters advances by returned rows and links to public postings", async () => {
   let offset = 0
   const result = await success(smartrecruiters(async input => {
@@ -146,6 +165,25 @@
   }
 })
 
+test("invalid boards fail before fetching and malformed postings keep their row number", async () => {
+  let requests = 0
+  const api = greenhouse(async () => {
+    requests++
+    return Response.json({ jobs: [
+      { id: 1, title: "Developer", absolute_url: "https://careers.example.com/jobs/1" },
+      { title: "Missing id" },
+    ] })
+  })
+  assert.deepEqual(await api.fetchJobs({ ...board, source: api.source, slug: "../other" }), {
+    ok: false, error: "Invalid board source or slug",
+  })
+  assert.equal(requests, 0)
+  assert.deepEqual(await api.fetchJobs({ ...board, source: api.source }), {
+    ok: false, error: "Posting 2: Error: Invalid id",
+  })
+  assert.equal(requests, 1)
+})
+
 test("network, JSON, shape and unsafe URL errors cannot look like empty boards", async () => {
   const failures: (typeof fetch)[] = [
     async () => { throw new Error("offline") },

exec
/bin/bash -lc 'npm run typecheck; tc=$?; npm test; tests=$?; npm run build; build=$?; echo "typecheck=$tc tests=$tests build=$build"; exit $((tc || tests || build))' in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc "git diff --check -- EVIDENCE.md README.md packages/sources; git diff --stat -- ':"'!bridge'"'; git status --short --untracked-files=all; cat .github/workflows/ci.yml; node --input-type=module <<'NODE'
import assert from \"node:assert/strict\"
import {readFileSync} from \"node:fs\"
import {execFileSync} from \"node:child_process\"
const evidence = readFileSync(\"EVIDENCE.md\",\"utf8\")
const original = execFileSync(\"git\",[\"show\",\"HEAD:EVIDENCE.md\"],{encoding:\"utf8\"})
assert.equal(evidence.split(\"## Stage 5\")[0],original.split(\"## Stage 5\")[0])
assert.equal(evidence.split(\"## Stage 7\")[1].split(\"## Stage 8\")[0],original.split(\"## Stage 7\")[1].split(\"## Stage 8\")[0])
const tests = readFileSync(\"apps/agent/test/agent.test.ts\",\"utf8\")
const skipped = evidence.split(\"\\n\").filter(line=>/"'^'"\\d+\\. /.test(line)).map(line=>line.slice(line.indexOf(\" \")+1))
assert.equal(skipped.length,11)
for (const title of skipped) assert.ok(tests.includes(title.replace(\"offline form pauses before submit for \",\"\")),title)
assert.equal(JSON.parse(readFileSync(\"package.json\",\"utf8\")).scripts.worker,\"node apps/worker/src/cli.ts\")
assert.doesNotMatch(readFileSync(\".github/workflows/ci.yml\",\"utf8\"),/[ \\t]+"'$/m)
console.log("Stage 7 unchanged, 11 browser names matched, worker script and workflow whitespace checked")
NODE
rg -n '"'"'^## Stage [5678]|''^The 11 skipped'"' EVIDENCE.md; git diff -- README.md" in /Users/mj/Desktop/jobsmith
 succeeded in 174ms:
 EVIDENCE.md                              | 81 ++++++++++++++++++++++++++++++++
 README.md                                | 12 +++++
 packages/sources/src/connector.ts        | 31 ++++++------
 packages/sources/src/workable.ts         |  3 +-
 packages/sources/test/connectors.test.ts | 40 +++++++++++++++-
 5 files changed, 150 insertions(+), 17 deletions(-)
 M EVIDENCE.md
 M README.md
 M bridge/RESULT.md
 M packages/sources/src/connector.ts
 M packages/sources/src/workable.ts
 M packages/sources/test/connectors.test.ts
?? .github/workflows/ci.yml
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
          node-version: 24
          cache: npm
      - run: npm ci
      - run: npm run typecheck
      - run: npx playwright install --with-deps --only-shell chromium
      - run: npm test
      - run: npm run build
Stage 7 unchanged, 11 browser names matched, worker script and workflow whitespace checked
219:## Stage 5 — Debug
241:## Stage 6 — Refactor
261:## Stage 7 — Deploy
263:## Stage 8 — Automate
294:The 11 skipped Chromium tests in `apps/agent/test/agent.test.ts` were
diff --git a/README.md b/README.md
index 76b0c79..0093362 100644
--- a/README.md
+++ b/README.md
@@ -42,6 +42,18 @@ Jobsmith takes the opposite approach:
 - Playwright (apply agent, one browser context per user)
 - Gemini / OpenRouter (resume parsing, unknown-question help)
 
+## Refresh jobs
+
+Use Node.js 24 or newer. From the repository root, install dependencies
+with `npm ci`, then run `npm run worker` for a single refresh.
+
+The worker reads six public company boards over the network without
+credentials. It reports raw and listed counts per board, fetched jobs
+and failures per source, then totals before filtering, after filtering
+and after deduplication. If any board fails, the worker finishes the
+others and exits 1. The results stay in memory. The web demo keeps its
+labelled sample data and the worker submits no applications.
+
 ## Status
 
 In active development for the GeeksforGeeks x OpenAI Build with Codex

 succeeded in 38044ms:

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web


> typecheck
> tsc --noEmit


> test
> node --test "packages/*/test/*.test.ts" "apps/*/test/*.test.ts"

(node:85154) ExperimentalWarning: SQLite is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ Free and unknown entitlements record failures without starting a browser (5.170888ms)
✔ rejects unrelated hosts, credentials, other boards and insecure URLs before launch (3.063233ms)
✔ duplicate attempts never open a context or replace the original record (2.769792ms)
✔ browser startup failure leaves a safe reason and a retryable claim (2.028454ms)
﹣ offline form fills, uploads, confirms, closes and blocks another run (27.606467ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for an unknown question (1.041336ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for a CAPTCHA widget (0.370817ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for a login wall (0.138831ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for an OTP input (0.11627ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for an accessible verification prompt (0.164179ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for an off-site action (0.096092ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for a CAPTCHA revealed during fill (0.09634ms) # Chromium is missing. Run npx playwright install chromium.
﹣ ambiguous response locks out a second submission (0.180623ms) # Chromium is missing. Run npx playwright install chromium.
﹣ pre-existing confirmation cannot become proof (0.147522ms) # Chromium is missing. Run npx playwright install chromium.
﹣ a new question between fields stops filling before the next control (0.22223ms) # Chromium is missing. Run npx playwright install chromium.
✔ demo jobs have distinct IDs and explain partial and complete matches (3.6129ms)
✔ statuses can be replaced and undone without changing other jobs (0.42456ms)
✔ filter counts junior and unlevelled developer roles with positive India signals (22.67281ms)
✔ dedupe uses all three normalized fields and retains original source links (0.902663ms)
✔ empty input reports zero counts (1.111398ms)
✔ the pipeline prints every count and returns usable jobs across a partial outage (77.949161ms)
✔ all six built-in boards run with injected offline responses (12.428663ms)
✔ only exact, unambiguous profile and saved answers have a source (3.314182ms)
✔ unknown, other-user, conflicting, unsupported and sensitive answers request input (1.039338ms)
✔ match explains a rounded percentage without double-counting skills (2.228573ms)
✔ unknown requirements give no evidence for a match (0.2993ms)
✔ only paid plans allow auto-apply and only Advance allows tailoring (0.759314ms)
✔ unknown and inactive entitlements grant no capabilities (0.543116ms)
(node:85159) ExperimentalWarning: SQLite is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ claims exclude other workers and retain confirmation across restart (35.695245ms)
✔ only paused and pre-submit failures allow retry (1.701278ms)
✔ Basic returns only the authenticated user's usable upload (4.288995ms)
✔ Greenhouse keeps the post ID, official company URL and decoded description (51.968433ms)
✔ Lever uses the application form, extra locations and requirements list (1.513609ms)
✔ Ashby counts unlisted exclusions and preserves India eligibility and official form (2.481211ms)
✔ Workable uses the shortcode, details and direct application URL (2.696683ms)
✔ Workable fetches Fioneer directly from the widget API with redirects blocked (1.995225ms)
✔ SmartRecruiters advances by returned rows and links to public postings (2.929193ms)
✔ an incomplete SmartRecruiters board fails instead of returning partial results (2.793969ms)
✔ Recruitee retains secondary locations, requirements and the form link (2.354959ms)
✔ a valid empty board is a successful fetch (1.577958ms)
✔ a nested transport error identifies the failed lookup (0.717406ms)
✔ all connectors surface HTTP errors and Retry-After (2.017473ms)
✔ invalid boards fail before fetching and malformed postings keep their row number (0.797184ms)
✔ network, JSON, shape and unsafe URL errors cannot look like empty boards (1.71979ms)
ℹ tests 44
ℹ suites 0
ℹ pass 33
ℹ fail 0
ℹ cancelled 0
ℹ skipped 11
ℹ todo 0
ℹ duration_ms 1486.749753

> build
> npm run build -w @jobsmith/web


> build
> next build --webpack

▲ Next.js 16.3.0 (webpack)
✓ Running next.config.ts took 74ms

  Creating an optimized production build ...
✓ Compiled successfully in 2.6s
  Running TypeScript ...
  Finished TypeScript in 3.2s ...
  Collecting page data using 3 workers ...
  Generating static pages using 3 workers (0/4) ...
  Generating static pages using 3 workers (1/4) 
  Generating static pages using 3 workers (2/4) 
  Generating static pages using 3 workers (3/4) 
✓ Generating static pages using 3 workers (4/4) in 936ms
  Finalizing page optimization ...
  Collecting build traces ...

Route (app)
┌ ○ /
├ ○ /_not-found
└ ○ /demo


○  (Static)  prerendered as static content

typecheck=0 tests=0 build=0

exec
/bin/bash -lc "git status --short --untracked-files=all; git diff --check -- ':"'!bridge'"'" in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
 M EVIDENCE.md
 M README.md
 M bridge/RESULT.md
 M packages/sources/src/connector.ts
 M packages/sources/src/workable.ts
 M packages/sources/test/connectors.test.ts
?? .github/workflows/ci.yml

codex
Implemented Task 6 across Stages 5, 6 and 8. Stage 7 remains untouched. Nothing was pushed.

- **Debug:** Fixed Workable by calling its widget API directly, preserving redirect protection. The regression fixture reproduced the original failure and passed after the fix.
- **Refactor:** Centralized connector error handling. All 12 comparison cases matched the original behavior.
- **Automate:** Added [GitHub Actions CI](.github/workflows/ci.yml) on push, including Chromium installation. Verified and documented the existing `npm run worker` script.
- **Evidence:** Completed [EVIDENCE.md](EVIDENCE.md#stage-5--debug) with results and limitations.

### Verification

| Check | Result |
|---|---|
| Typecheck | Passed, 0 diagnostics |
| Full tests | 44 total, 33 passed, 0 failed, 11 skipped |
| Connector and worker tests | 18/18 passed |
| Web build | Passed, 4/4 static pages |
| Live worker | DNS failure on all 6 boards |

### Skipped browser tests

Chromium was unavailable, its download failed, and local Chrome exited with SIGABRT.

1. Form completion, upload, confirmation and duplicate blocking
2. Unknown screening question
3. CAPTCHA widget
4. Login wall
5. OTP input
6. Accessible verification prompt
7. Off-site form action
8. CAPTCHA revealed during filling
9. Ambiguous submission response
10. Pre-existing confirmation
11. New question appearing between fields

All 11 exact test names are recorded in [Stage 8](EVIDENCE.md#stage-8--automate).

**Remaining verification:** Live Workable fetching, clean dependency installation and hosted CI execution remain unverified due to network restrictions and the no-push instruction.
tokens used
65,336
Implemented Task 6 across Stages 5, 6 and 8. Stage 7 remains untouched. Nothing was pushed.

- **Debug:** Fixed Workable by calling its widget API directly, preserving redirect protection. The regression fixture reproduced the original failure and passed after the fix.
- **Refactor:** Centralized connector error handling. All 12 comparison cases matched the original behavior.
- **Automate:** Added [GitHub Actions CI](.github/workflows/ci.yml) on push, including Chromium installation. Verified and documented the existing `npm run worker` script.
- **Evidence:** Completed [EVIDENCE.md](EVIDENCE.md#stage-5--debug) with results and limitations.

### Verification

| Check | Result |
|---|---|
| Typecheck | Passed, 0 diagnostics |
| Full tests | 44 total, 33 passed, 0 failed, 11 skipped |
| Connector and worker tests | 18/18 passed |
| Web build | Passed, 4/4 static pages |
| Live worker | DNS failure on all 6 boards |

### Skipped browser tests

Chromium was unavailable, its download failed, and local Chrome exited with SIGABRT.

1. Form completion, upload, confirmation and duplicate blocking
2. Unknown screening question
3. CAPTCHA widget
4. Login wall
5. OTP input
6. Accessible verification prompt
7. Off-site form action
8. CAPTCHA revealed during filling
9. Ambiguous submission response
10. Pre-existing confirmation
11. New question appearing between fields

All 11 exact test names are recorded in [Stage 8](EVIDENCE.md#stage-8--automate).

**Remaining verification:** Live Workable fetching, clean dependency installation and hosted CI execution remain unverified due to network restrictions and the no-push instruction.
