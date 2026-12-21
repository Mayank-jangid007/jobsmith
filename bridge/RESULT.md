OpenAI Codex v0.175.0
--------
workdir: /Users/mj/Desktop/jobsmith
model: gpt-6.3-astra
provider: openai
approval: never
sandbox: workspace-write [workdir, /tmp, $TMPDIR]
reasoning effort: high
reasoning summaries: none
session id: 01a29719-a105-7920-a98c-8735f972c6aa
--------
user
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
codex
I’ll read the repo instructions, plan, and evidence log first, then check how the existing core types and test setup fit the apply engine. I’ll leave `apps/web` untouched.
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

## Stage 5 — Debug

## Stage 6 — Refactor

## Stage 7 — Deploy

## Stage 8 — Automate

exec
/bin/bash -lc 'git status --short; cat package.json tsconfig.json docs/decisions.md apps/agent/README.md packages/{resume,answers}/README.md; ls -la; rg --files packages/core packages/sources apps/worker; cat packages/core/package.json packages/core/src/*.ts; node -v; npm -v; which node; ls -la ~/Library/Caches/ms-playwright/; ls node_modules | grep playwright; npm cache ls playwright; ls /Applications | grep -Ei "chrom|brave|edge"; date' in /Users/mj/Desktop/jobsmith
 succeeded in 5783ms:
 M bridge/RESULT.md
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
  "include": ["packages/core/**/*.ts", "packages/sources/**/*.ts", "apps/worker/**/*.ts"]
}
# Web dependencies

2026-12-20 — Use Next.js with React for the requested App Router website
and Tailwind with PostCSS for styling. Both routes can be prerendered.
Only the demo needs client state. The existing Node test runner covers
the demo data and tracker without a browser testing dependency.
# Jobsmith apply agent

The TypeScript Playwright engine applies on authorized official forms in
one isolated browser context per user. Use the resume and answer providers.
Pause for unknown questions, CAPTCHA, OTP or login, and record the tracker
entry and confirmation state for each application.
# Jobsmith resume

ResumeProvider supplies an uploadable file through one TypeScript contract.
Basic returns the uploaded resume. Future Advance can supply a tailored PDF.
Keep that choice outside the apply engine.
# Jobsmith answers

AnswerProvider resolves questions from the user's profile and saved answers.
Return a request for user input when the answer is unknown. Future Advance
can add cover-letter retrieval behind the same TypeScript contract.
total 184
drwxr-xr-x  15 mj  staff    480 Dec 20 16:17 .
drwx------+ 44 mj  staff   1408 Dec 20 14:21 ..
drwxr-xr-x  15 mj  staff    480 Dec 21 11:06 .git
-rw-r--r--   1 mj  staff    135 Dec 20 14:21 .gitignore
-rw-r--r--   1 mj  staff   2673 Dec 20 14:21 AGENTS.md
-rw-r--r--   1 mj  staff  10174 Dec 20 16:58 EVIDENCE.md
-rw-r--r--   1 mj  staff   2065 Dec 20 14:21 README.md
drwxr-xr-x   5 mj  staff    160 Dec 20 16:07 apps
drwxr-xr-x   6 mj  staff    192 Dec 21 11:06 bridge
drwxr-xr-x   4 mj  staff    128 Dec 20 16:57 docs
drwxr-xr-x  41 mj  staff   1312 Dec 20 16:57 node_modules
-rw-r--r--   1 mj  staff  57604 Dec 20 16:57 package-lock.json
-rw-r--r--   1 mj  staff    529 Dec 20 16:57 package.json
drwxr-xr-x   6 mj  staff    192 Dec 20 16:07 packages
-rw-r--r--   1 mj  staff    378 Dec 20 16:17 tsconfig.json
packages/core/src/index.ts
packages/core/package.json
packages/core/README.md
apps/worker/src/jobs.ts
apps/worker/src/cli.ts
apps/worker/src/pipeline.ts
apps/worker/package.json
apps/worker/README.md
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
packages/core/test/core.test.ts
apps/worker/test/worker.test.ts
packages/sources/test/connectors.test.ts
{
  "name": "@jobsmith/core",
  "private": true,
  "type": "module",
  "exports": "./src/index.ts"
}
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
v24.11.0
11.6.1
/Users/mj/.nvm/versions/node/v24.11.0/bin/node
ls: /Users/mj/Library/Caches/ms-playwright/: No such file or directory
make-fetch-happen:request-cache:https://registry.npmjs.org/playwright
Google Chrome.app
Mon Dec 21 11:06:33 IST 2026

exec
/bin/bash -lc "cat apps/worker/package.json packages/sources/src/{greenhouse,lever,ashby,workable,smartrecruiters,recruitee}.ts; cat .gitignore; head -70 package-lock.json; npm cache ls | grep -Ei \"playwright|chromium\"; find /Users/mj/.{codex,npm,cache} /private/tmp /Users/mj/.nvm -name 'playwright*' -maxdepth 11 2>/dev/null | head -100; ls -l \"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome\"; cat apps/web/package.json; npm config get cache; node -e \"require('node:http').createServer().listen(0,'127.0.0.1',function(){console.log(this.address());this.close()})\"" in /Users/mj/Desktop/jobsmith
 exited 1 in 6144ms:
{
  "name": "@jobsmith/worker",
  "private": true,
  "type": "module",
  "dependencies": {
    "@jobsmith/core": "*",
    "@jobsmith/sources": "*"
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
        "@types/react": "19.3.3",
        "@types/react-dom": "19.3.0",
        "postcss": "8.5.34",
        "tailwindcss": "4.3.3"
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
make-fetch-happen:request-cache:https://registry.npmjs.org/@playwright%2ftest
make-fetch-happen:request-cache:https://registry.npmjs.org/@vitest%2fbrowser-playwright
make-fetch-happen:request-cache:https://registry.npmjs.org/chromium-bidi
make-fetch-happen:request-cache:https://registry.npmjs.org/chromium-bidi/-/chromium-bidi-14.0.0.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/chromium-edge-launcher
make-fetch-happen:request-cache:https://registry.npmjs.org/chromium-edge-launcher/-/chromium-edge-launcher-0.2.0.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/chromium-edge-launcher/-/chromium-edge-launcher-0.3.0.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/electron-to-chromium
make-fetch-happen:request-cache:https://registry.npmjs.org/electron-to-chromium/-/electron-to-chromium-1.5.154.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/electron-to-chromium/-/electron-to-chromium-1.5.282.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/electron-to-chromium/-/electron-to-chromium-1.5.283.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/electron-to-chromium/-/electron-to-chromium-1.5.313.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/electron-to-chromium/-/electron-to-chromium-1.5.331.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/electron-to-chromium/-/electron-to-chromium-1.5.335.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/electron-to-chromium/-/electron-to-chromium-1.5.34.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/electron-to-chromium/-/electron-to-chromium-1.5.361.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/electron-to-chromium/-/electron-to-chromium-1.5.376.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/electron-to-chromium/-/electron-to-chromium-1.5.377.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/electron-to-chromium/-/electron-to-chromium-1.5.396.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/electron-to-chromium/-/electron-to-chromium-1.5.401.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/electron-to-chromium/-/electron-to-chromium-1.5.405.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/electron-to-chromium/-/electron-to-chromium-1.5.502.tgz
make-fetch-happen:request-cache:https://registry.npmjs.org/playwright
security-advisory:chromium-bidi:sA/4fND67izkuHR3l3w5pdxMmBnnksqia4OOltVnl6GuRA4r8iecUkdpJJBQe3EOXKQbXKpyvpaMaVHz18ZdPg==
/Users/mj/.codex/.tmp/plugins/plugins/build-web-data-visualization/assets/templates/playwright-starters.test.ts
/Users/mj/.codex/.tmp/plugins/plugins/build-web-data-visualization/assets/templates/playwright-visual-regression-starter.ts
/Users/mj/.codex/.tmp/plugins/plugins/build-web-data-visualization/assets/templates/playwright-pdf-starter.ts
/Users/mj/.codex/.tmp/plugins/plugins/product-design/templates/mobile-app/playwright.config.ts
-rwxrwxr-x  2 mj  admin  367696 Jul 17 13:26 /Applications/Google Chrome.app/Contents/MacOS/Google Chrome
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
/Users/mj/.npm
node:events:486
      throw er; // Unhandled 'error' event
      ^

Error: listen EPERM: operation not permitted 127.0.0.1
    at Server.setupListenHandle [as _listen2] (node:net:1918:21)
    at listenInCluster (node:net:1997:12)
    at node:net:2206:7
    at process.processTicksAndRejections (node:internal/process/task_queues:90:21)
Emitted 'error' event on Server instance at:
    at emitErrorNT (node:net:1976:8)
    at process.processTicksAndRejections (node:internal/process/task_queues:90:21) {
  code: 'EPERM',
  errno: -1,
  syscall: 'listen',
  address: '127.0.0.1'
}

Node.js v24.11.0

exec
/bin/bash -lc "find /Users/mj /Applications /opt /usr/local -name 'playwright-core' -o -name 'playwright' -o -name 'playwright*.tgz' -o -name 'playwright*.whl' 2>/dev/null | head -100; curl --connect-timeout 5 -I https://registry.npmjs.org/playwright; npm view --offline playwright version; ls /private/tmp | head -70" in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc 'curl --connect-timeout 4 -I https://registry.npmjs.org/playwright; npm view --offline playwright version; ls -la /private/tmp/ | grep -E "npm|playwright|jobsmith"; ls node_modules/@jobsmith; cat apps/web/tsconfig.json; cat packages/core/README.md; rg --files -g AGENTS.md' in /Users/mj/Desktop/jobsmith
 succeeded in 1341ms:
  % Total    % Received % Xferd  Average Speed   Time    Time     Time  Current
                                 Dload  Upload   Total   Spent    Left  Speed
  0     0    0     0    0     0      0      0 --:--:-- --:--:-- --:--:--     0curl: (6) Could not resolve host: registry.npmjs.org
npm error code ENOTCACHED
npm error request to https://registry.npmjs.org/playwright failed: cache mode is 'only-if-cached' but no cached response is available.
npm error Log files were not written due to an error writing to the directory: /Users/mj/.npm/_logs
npm error You can rerun the command with `--loglevel=verbose` to see the logs in your terminal
ls: codex-daemon-501: Operation not permitted
ls: fts_read: Operation not permitted
drwx------   6 mj      wheel   192 Dec 20 16:15 jobsmith-npm.SVmKJ85T
drwx------   5 mj      wheel   160 Dec 20 16:58 jobsmith.LJAHVV
core
sources
web
worker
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
# Jobsmith core

Shared TypeScript profile types, PlanGate, application tracker and safety
rules belong here. Enforce entitlements, prevent duplicate submissions and
distinguish confirmed applications from attempts that need review.
AGENTS.md

exec
/bin/bash -lc "ls -la /private/tmp/jobsmith.LJAHVV; ls -la /private/tmp/jobsmith-npm.SVmKJ85T; ls -la /Users/mj/.npm/_cacache; ls -la /Applications | head -80; ls -la ~/Library/Caches | grep -Ei \"playwright|npm|pnpm|yarn|chrom|puppeteer\"; ls -la ~/.cache; node -e \"console.log(require('node:sqlite').DatabaseSync)\"" in /Users/mj/Desktop/jobsmith
 succeeded in 335ms:
total 168
drwx------   5 mj    wheel    160 Dec 20 16:58 .
drwxrwxrwt  33 root  wheel   1056 Dec 20 16:58 ..
drwxr-xr-x  87 mj    wheel   2784 Dec 20 16:58 node_modules
-rw-r--r--   1 mj    wheel  80744 Dec 20 16:57 package-lock.json
-rw-r--r--   1 mj    wheel    285 Dec 20 16:57 package.json
total 0
drwx------   6 mj    wheel   192 Dec 20 16:15 .
drwxrwxrwt  33 root  wheel  1056 Dec 20 16:58 ..
drwxr-xr-x   5 mj    wheel   160 Dec 20 16:15 _cacache
drwxr-xr-x   5 mj    wheel   160 Dec 20 16:21 _logs
-rw-r--r--   1 mj    wheel     0 Dec 20 16:15 _update-notifier-last-checked
drwxr-xr-x   8 mj    wheel   256 Dec 20 16:15 node_modules
total 0
drwxr-xr-x    5 mj  staff   160 Jan 30  2026 .
drwxr-xr-x    7 mj  staff   224 Jan 30  2026 ..
drwxr-xr-x    3 mj  staff    96 Jan 30  2026 content-v2
drwxr-xr-x  258 mj  staff  8256 Jan 30  2026 index-v5
drwxr-xr-x    4 mj  staff   128 Dec 17 16:21 tmp
total 32
drwxrwxr-x  20 root  admin    640 Dec 19 20:53 .
drwxr-xr-x  20 root  wheel    640 Jul 17  2024 ..
-rw-r--r--@  1 mj    admin  12292 Dec 13 15:51 .DS_Store
-rw-r--r--   1 root  wheel      0 Jul 17  2024 .localized
drwxr-xr-x@  3 mj    admin     96 Jun 18  2026 Antigravity IDE.app
drwxr-xr-x@  3 mj    admin     96 Feb  3  2025 Bluetility.app
drwxr-xr-x   3 mj    staff     96 Jan  1  1980 Claude.app
drwxr-xr-x   3 mj    staff     96 Dec 18 02:05 Cursor.app
drwxrwxr-x@  3 mj    admin     96 Jul 19  2022 Google Chrome.app
drwxr-xr-x@  3 mj    admin     96 Oct 27 05:54 Kiro.app
drwxrwxr-x@ 20 mj    admin    640 May 28  2018 MAMP
drwxrwxr-x@  5 root  admin    160 May 28  2018 MAMP PRO
drwxr-xr-x@  3 mj    admin     96 Mar 11  2026 MongoDB Compass.app
drwxr-xr-x@  3 mj    admin     96 Oct  3 00:44 Muse.app
drwxr-xr-x   3 mj    staff     96 Aug  7 14:41 Postman.app
drwxr-xr-x@  3 root  wheel     96 Mar 17  2026 Safari.app
drwxr-xr-x   3 root  wheel     96 Jul 17  2024 Utilities
drwxr-xr-x@  3 mj    admin     96 Jun  6  2024 VLC.app
drwxrwxr-x   3 mj    admin     96 Aug 19 16:04 WhatsApp.app
drwxr-xr-x@  3 mj    admin     96 Mar 24  2025 uTorrent Web.app
drwxr-xr-x    6 mj  staff      192 Dec 25  2025 chrome_crashpad_handler
drwxr-xr-x    4 mj  staff      128 May 22  2026 ms-playwright-go
drwxr-xr-x    4 mj  staff      128 Mar 19  2026 pnpm
total 0
drwxr-xr-x   7 mj  staff   224 Dec  3 02:24 .
drwxr-xr-x+ 76 mj  staff  2432 Dec 15 13:00 ..
drwxr-xr-x   3 mj  staff    96 May 22  2026 chrome-devtools-mcp
drwxr-xr-x   4 mj  staff   128 Dec  9 11:45 opencode
drwxr-xr-x   3 mj  staff    96 Dec  3 02:24 pkg
drwxr-xr-x   3 mj  staff    96 Nov  6  2025 prisma
drwxr-xr-x   4 mj  staff   128 Aug 14 08:52 puppeteer
[Function: DatabaseSync]
(node:80718) ExperimentalWarning: SQLite is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)

exec
/bin/bash -lc "ls -laR ~/Library/Caches/ms-playwright-go | head -65; find ~/.cache/puppeteer -name 'Google Chrome*' -o -name chrome-headless-shell; ls /private/tmp/jobsmith.LJAHVV/node_modules | grep jsdom; ls -la ~/Library/pnpm/store; du -sh ~/.npm/_cacache" in /Users/mj/Desktop/jobsmith
 succeeded in 2573ms:
total 0
drwxr-xr-x    4 mj  staff   128 May 22  2026 .
drwx------+ 107 mj  staff  3424 Dec 20 16:50 ..
drwxr-xr-x    5 mj  staff   160 Jan 15  2026 1.50.1
drwxr-xr-x    5 mj  staff   160 May 22  2026 1.57.0

/Users/mj/Library/Caches/ms-playwright-go/1.50.1:
total 222928
drwxr-xr-x   5 mj  staff        160 Jan 15  2026 .
drwxr-xr-x   4 mj  staff        128 May 22  2026 ..
-rw-r--r--   1 mj  staff     140397 Jan 15  2026 LICENSE
-rwxr--r--   1 mj  staff  113991760 Jan 15  2026 node
drwxr-xr-x  15 mj  staff        480 Jan 15  2026 package

/Users/mj/Library/Caches/ms-playwright-go/1.50.1/package:
total 5864
drwxr-xr-x  15 mj  staff      480 Jan 15  2026 .
drwxr-xr-x   5 mj  staff      160 Jan 15  2026 ..
-rw-r--r--   1 mj  staff      120 Jan 15  2026 README.md
-rw-r--r--   1 mj  staff    76072 Jan 15  2026 ThirdPartyNotices.txt
-rw-r--r--   1 mj  staff  2820167 Jan 15  2026 api.json
drwxr-xr-x  18 mj  staff      576 Jan 15  2026 bin
-rw-r--r--   1 mj  staff     1485 Jan 15  2026 browsers.json
-rwxr--r--   1 mj  staff      713 Jan 15  2026 cli.js
-rw-r--r--   1 mj  staff      634 Jan 15  2026 index.d.ts
-rw-r--r--   1 mj  staff     1136 Jan 15  2026 index.js
-rw-r--r--   1 mj  staff     1063 Jan 15  2026 index.mjs
drwxr-xr-x  22 mj  staff      704 Jan 15  2026 lib
-rw-r--r--   1 mj  staff     1452 Jan 15  2026 package.json
-rw-r--r--   1 mj  staff    69803 Jan 15  2026 protocol.yml
drwxr-xr-x   5 mj  staff      160 Jan 15  2026 types

/Users/mj/Library/Caches/ms-playwright-go/1.50.1/package/bin:
total 128
drwxr-xr-x  18 mj  staff   576 Jan 15  2026 .
drwxr-xr-x  15 mj  staff   480 Jan 15  2026 ..
-rw-r--r--   1 mj  staff   174 Jan 15  2026 install_media_pack.ps1
-rwxr--r--   1 mj  staff  1214 Jan 15  2026 reinstall_chrome_beta_linux.sh
-rwxr--r--   1 mj  staff   553 Jan 15  2026 reinstall_chrome_beta_mac.sh
-rw-r--r--   1 mj  staff   957 Jan 15  2026 reinstall_chrome_beta_win.ps1
-rwxr--r--   1 mj  staff  1209 Jan 15  2026 reinstall_chrome_stable_linux.sh
-rwxr--r--   1 mj  staff   509 Jan 15  2026 reinstall_chrome_stable_mac.sh
-rw-r--r--   1 mj  staff   923 Jan 15  2026 reinstall_chrome_stable_win.ps1
-rwxr--r--   1 mj  staff  1491 Jan 15  2026 reinstall_msedge_beta_linux.sh
-rwxr--r--   1 mj  staff   367 Jan 15  2026 reinstall_msedge_beta_mac.sh
-rw-r--r--   1 mj  staff   874 Jan 15  2026 reinstall_msedge_beta_win.ps1
-rwxr--r--   1 mj  staff  1486 Jan 15  2026 reinstall_msedge_dev_linux.sh
-rwxr--r--   1 mj  staff   362 Jan 15  2026 reinstall_msedge_dev_mac.sh
-rw-r--r--   1 mj  staff   869 Jan 15  2026 reinstall_msedge_dev_win.ps1
-rwxr--r--   1 mj  staff  1504 Jan 15  2026 reinstall_msedge_stable_linux.sh
-rwxr--r--   1 mj  staff   361 Jan 15  2026 reinstall_msedge_stable_mac.sh
-rw-r--r--   1 mj  staff   856 Jan 15  2026 reinstall_msedge_stable_win.ps1

/Users/mj/Library/Caches/ms-playwright-go/1.50.1/package/lib:
total 168
drwxr-xr-x  22 mj  staff    704 Jan 15  2026 .
drwxr-xr-x  15 mj  staff    480 Jan 15  2026 ..
-rw-r--r--   1 mj  staff   2621 Jan 15  2026 androidServerImpl.js
-rw-r--r--   1 mj  staff   4073 Jan 15  2026 browserServerImpl.js
drwxr-xr-x   5 mj  staff    160 Jan 15  2026 cli
drwxr-xr-x  45 mj  staff   1440 Jan 15  2026 client
drwxr-xr-x   5 mj  staff    160 Jan 15  2026 common
drwxr-xr-x   8 mj  staff    256 Jan 15  2026 generated
drwxr-xr-x   6 mj  staff    192 Jan 15  2026 image_tools
-rw-r--r--   1 mj  staff   2855 Jan 15  2026 inProcessFactory.js
/Users/mj/.cache/puppeteer/chrome-headless-shell
/Users/mj/.cache/puppeteer/chrome-headless-shell/mac-148.0.7778.97/chrome-headless-shell-mac-x64/chrome-headless-shell
/Users/mj/.cache/puppeteer/chrome/mac-148.0.7778.97/chrome-mac-x64/Google Chrome for Testing.app
/Users/mj/.cache/puppeteer/chrome/mac-148.0.7778.97/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing
/Users/mj/.cache/puppeteer/chrome/mac-148.0.7778.97/chrome-mac-x64/Google Chrome for Testing.app/Contents/Frameworks/Google Chrome for Testing Framework.framework
/Users/mj/.cache/puppeteer/chrome/mac-148.0.7778.97/chrome-mac-x64/Google Chrome for Testing.app/Contents/Frameworks/Google Chrome for Testing Framework.framework/Versions/148.0.7778.97/Google Chrome for Testing Framework
/Users/mj/.cache/puppeteer/chrome/mac-148.0.7778.97/chrome-mac-x64/Google Chrome for Testing.app/Contents/Frameworks/Google Chrome for Testing Framework.framework/Versions/148.0.7778.97/Helpers/Google Chrome for Testing Helper (Alerts).app
/Users/mj/.cache/puppeteer/chrome/mac-148.0.7778.97/chrome-mac-x64/Google Chrome for Testing.app/Contents/Frameworks/Google Chrome for Testing Framework.framework/Versions/148.0.7778.97/Helpers/Google Chrome for Testing Helper (Alerts).app/Contents/MacOS/Google Chrome for Testing Helper (Alerts)
/Users/mj/.cache/puppeteer/chrome/mac-148.0.7778.97/chrome-mac-x64/Google Chrome for Testing.app/Contents/Frameworks/Google Chrome for Testing Framework.framework/Versions/148.0.7778.97/Helpers/Google Chrome for Testing Helper.app
/Users/mj/.cache/puppeteer/chrome/mac-148.0.7778.97/chrome-mac-x64/Google Chrome for Testing.app/Contents/Frameworks/Google Chrome for Testing Framework.framework/Versions/148.0.7778.97/Helpers/Google Chrome for Testing Helper.app/Contents/MacOS/Google Chrome for Testing Helper
/Users/mj/.cache/puppeteer/chrome/mac-148.0.7778.97/chrome-mac-x64/Google Chrome for Testing.app/Contents/Frameworks/Google Chrome for Testing Framework.framework/Versions/148.0.7778.97/Helpers/Google Chrome for Testing Helper (GPU).app
/Users/mj/.cache/puppeteer/chrome/mac-148.0.7778.97/chrome-mac-x64/Google Chrome for Testing.app/Contents/Frameworks/Google Chrome for Testing Framework.framework/Versions/148.0.7778.97/Helpers/Google Chrome for Testing Helper (GPU).app/Contents/MacOS/Google Chrome for Testing Helper (GPU)
/Users/mj/.cache/puppeteer/chrome/mac-148.0.7778.97/chrome-mac-x64/Google Chrome for Testing.app/Contents/Frameworks/Google Chrome for Testing Framework.framework/Versions/148.0.7778.97/Helpers/Google Chrome for Testing Helper (Renderer).app
/Users/mj/.cache/puppeteer/chrome/mac-148.0.7778.97/chrome-mac-x64/Google Chrome for Testing.app/Contents/Frameworks/Google Chrome for Testing Framework.framework/Versions/148.0.7778.97/Helpers/Google Chrome for Testing Helper (Renderer).app/Contents/MacOS/Google Chrome for Testing Helper (Renderer)
/Users/mj/.cache/puppeteer/chrome/mac-148.0.7778.97/chrome-mac-x64/Google Chrome for Testing.app/Contents/Frameworks/Google Chrome for Testing Framework.framework/Google Chrome for Testing Framework
jsdom
total 0
drwxr-xr-x  3 mj  staff   96 Mar 19  2026 .
drwxr-xr-x  3 mj  staff   96 Mar 19  2026 ..
drwxr-xr-x  5 mj  staff  160 Mar 19  2026 v10
8.4G	/Users/mj/.npm/_cacache

exec
/bin/bash -lc "cat ~/Library/Caches/ms-playwright-go/1.57.0/package/package.json; node - <<'NODE'
const {chromium}=require(process.env.HOME+'/Library/Caches/ms-playwright-go/1.57.0/package')
const executablePath=process.env.HOME+'/.cache/puppeteer/chrome-headless-shell/mac-148.0.7778.97/chrome-headless-shell-mac-x64/chrome-headless-shell'
chromium.launch({executablePath}).then(async b=>{console.log(b.version()); await b.close()}).catch(e=>console.log(e.message.slice(0,3300)))
NODE
find ~/Library/pnpm/store/v10/index -iname '*playwright*' | head; rg -l -F 'registry.npmjs.org/playwright/-/playwright-' -g package-lock.json --max-depth 5 ~/Desktop ~/Documents /private/tmp 2>/dev/null | head" in /Users/mj/Desktop/jobsmith
 succeeded in 5321ms:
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
    "./lib/cli/program": "./lib/cli/program.js",
    "./lib/remote/playwrightServer": "./lib/remote/playwrightServer.js",
    "./lib/server": "./lib/server/index.js",
    "./lib/server/utils/image_tools/stats": "./lib/server/utils/image_tools/stats.js",
    "./lib/server/utils/image_tools/compare": "./lib/server/utils/image_tools/compare.js",
    "./lib/server/utils/image_tools/imageChannel": "./lib/server/utils/image_tools/imageChannel.js",
    "./lib/server/utils/image_tools/colorUtils": "./lib/server/utils/image_tools/colorUtils.js",
    "./lib/server/registry/index": "./lib/server/registry/index.js",
    "./lib/utils": "./lib/utils.js",
    "./lib/utilsBundle": "./lib/utilsBundle.js",
    "./lib/zipBundle": "./lib/zipBundle.js"
  },
  "bin": {
    "playwright-core": "cli.js"
  },
  "types": "types/types.d.ts"
}
browserType.launch: Target page, context or browser has been closed
Browser logs:

<launching> /Users/mj/.cache/puppeteer/chrome-headless-shell/mac-148.0.7778.97/chrome-headless-shell-mac-x64/chrome-headless-shell --disable-field-trial-config --disable-background-networking --disable-background-timer-throttling --disable-backgrounding-occluded-windows --disable-back-forward-cache --disable-breakpad --disable-client-side-phishing-detection --disable-component-extensions-with-background-pages --disable-component-update --no-default-browser-check --disable-default-apps --disable-dev-shm-usage --disable-extensions --disable-features=AcceptCHFrame,AvoidUnnecessaryBeforeUnloadCheckSync,DestroyProfileOnBrowserClose,DialMediaRouteProvider,GlobalMediaControls,HttpsUpgrades,LensOverlay,MediaRouter,PaintHolding,ThirdPartyStoragePartitioning,Translate,AutoDeElevate,RenderDocument,OptimizationHints --enable-features=CDPScreenshotNewSurface --allow-pre-commit-input --disable-hang-monitor --disable-ipc-flooding-protection --disable-popup-blocking --disable-prompt-on-repost --disable-renderer-backgrounding --force-color-profile=srgb --metrics-recording-only --no-first-run --password-store=basic --use-mock-keychain --no-service-autorun --export-tagged-pdf --disable-search-engine-choice-screen --unsafely-disable-devtools-self-xss-warnings --edge-skip-compat-layer-relaunch --enable-automation --disable-infobars --disable-search-engine-choice-screen --disable-sync --enable-unsafe-swiftshader --headless --hide-scrollbars --mute-audio --blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4 --no-sandbox --user-data-dir=/var/folders/pr/r9jpzx6d6y953w05ljpzmd9m0000gn/T/playwright_chromiumdev_profile-qrdTTe --remote-debugging-pipe --no-startup-window
<launched> pid=80812
[pid=80812][err] [1221/110751.237018:ERROR:base/power_monitor/thermal_state_observer_mac.mm:140] ThermalStateObserverMac unable to register to power notifications. Result: 9
Call log:
[2m  - <launching> /Users/mj/.cache/puppeteer/chrome-headless-shell/mac-148.0.7778.97/chrome-headless-shell-mac-x64/chrome-headless-shell --disable-field-trial-config --disable-background-networking --disable-background-timer-throttling --disable-backgrounding-occluded-windows --disable-back-forward-cache --disable-breakpad --disable-client-side-phishing-detection --disable-component-extensions-with-background-pages --disable-component-update --no-default-browser-check --disable-default-apps --disable-dev-shm-usage --disable-extensions --disable-features=AcceptCHFrame,AvoidUnnecessaryBeforeUnloadCheckSync,DestroyProfileOnBrowserClose,DialMediaRouteProvider,GlobalMediaControls,HttpsUpgrades,LensOverlay,MediaRouter,PaintHolding,ThirdPartyStoragePartitioning,Translate,AutoDeElevate,RenderDocument,OptimizationHints --enable-features=CDPScreenshotNewSurface --allow-pre-commit-input --disable-hang-monitor --disable-ipc-flooding-protection --disable-popup-blocking --disable-prompt-on-repost --disable-renderer-backgrounding --force-color-profile=srgb --metrics-recording-only --no-first-run --password-store=basic --use-mock-keychain --no-service-autorun --export-tagged-pdf --disable-search-engine-choice-screen --unsafely-disable-devtools-self-xss-warnings --edge-skip-compat-layer-

codex
The sandbox blocks local HTTP listeners and npm registry access. I found a cached Playwright runtime, and I’ll use Playwright’s request routing to serve fixture HTML entirely offline. I’ll also check whether the installed browsers can launch here.
exec
/bin/bash -lc "node - <<'NODE'
const {chromium}=require(process.env.HOME+'/Library/Caches/ms-playwright-go/1.57.0/package')
const paths=[process.env.HOME+'/.cache/puppeteer/chrome-headless-shell/mac-148.0.7778.97/chrome-headless-shell-mac-x64/chrome-headless-shell',process.env.HOME+'/.cache/puppeteer/chrome/mac-148.0.7778.97/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
;(async()=>{for (const executablePath of paths) try{const b=await chromium.launch({executablePath,timeout:6000});console.log(b.version());await b.close()}catch(e){console.log(executablePath, e.message.split('\\n').filter(l=>l.includes('err]')||l.includes('signal=')).slice(-8))}})()
NODE
ls -la ~/Library/pnpm/store/v10/index | head; find /Users/mj/.{vscode,cursor,antigravity} -iname '*playwright*' 2>/dev/null | head -40; ls -l /private/tmp/jobsmith.LJAHVV/node_modules/jsdom" in /Users/mj/Desktop/jobsmith
 succeeded in 7954ms:
/Users/mj/.cache/puppeteer/chrome-headless-shell/mac-148.0.7778.97/chrome-headless-shell-mac-x64/chrome-headless-shell [
  '[pid=80837][err] [1221/110809.403544:ERROR:base/power_monitor/thermal_state_observer_mac.mm:140] ThermalStateObserverMac unable to register to power notifications. Result: 9',
  '\x1B[2m  - [pid=80837][err] [1221/110809.403544:ERROR:base/power_monitor/thermal_state_observer_mac.mm:140] ThermalStateObserverMac unable to register to power notifications. Result: 9\x1B[22m',
  '\x1B[2m  - [pid=80837] <process did exit: exitCode=null, signal=SIGTRAP>\x1B[22m'
]
/Users/mj/.cache/puppeteer/chrome/mac-148.0.7778.97/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing []
/Applications/Google Chrome.app/Contents/MacOS/Google Chrome [
  '[pid=80839] <process did exit: exitCode=null, signal=SIGABRT>',
  '\x1B[2m  - [pid=80839] <process did exit: exitCode=null, signal=SIGABRT>\x1B[22m'
]
total 0
drwxr-xr-x  258 mj  staff  8256 Mar 19  2026 .
drwxr-xr-x    5 mj  staff   160 Mar 19  2026 ..
drwxr-xr-x    8 mj  staff   256 Mar 19  2026 00
drwxr-xr-x   10 mj  staff   320 Mar 19  2026 01
drwxr-xr-x   10 mj  staff   320 Mar 19  2026 02
drwxr-xr-x    4 mj  staff   128 Mar 19  2026 03
drwxr-xr-x    7 mj  staff   224 Mar 19  2026 04
drwxr-xr-x   12 mj  staff   384 Mar 19  2026 05
drwxr-xr-x   10 mj  staff   320 Mar 19  2026 06
total 88
-rw-r--r--  1 mj  wheel   1056 Dec 20 16:57 LICENSE.txt
-rw-r--r--  1 mj  wheel  32877 Dec 20 16:57 README.md
drwxr-xr-x  4 mj  wheel    128 Dec 20 16:57 lib
-rw-r--r--  1 mj  wheel   2962 Dec 20 16:57 package.json

exec
/bin/bash -lc "node - <<'NODE'
const cc=require(process.env.HOME+'/.nvm/versions/node/v24.11.0/lib/node_modules/npm/node_modules/cacache')
cc.get(process.env.HOME+'/.npm/_cacache','make-fetch-happen:request-cache:https://registry.npmjs.org/playwright').then(({data})=>{const p=JSON.parse(data);console.log(p['dist-tags'].latest,p.versions[\"1.57.0\"])}).catch(console.log)
NODE
rg -l -F 'playwright-core@1.57.0' ~/Desktop ~/Documents ~/.codex/.tmp -g pnpm-lock.yaml -g yarn.lock --max-depth 6 2>/dev/null | head; find /Applications -iname '*playwright*' 2>/dev/null | head -45" in /Users/mj/Desktop/jobsmith
web search: 
web search: https://registry.npmjs.org/playwright-core/1.57.0
web search: 
 succeeded in 12555ms:
1.65.2 {
  name: 'playwright',
  version: '1.57.0',
  author: { name: 'Microsoft Corporation' },
  license: 'Apache-2.0',
  _id: 'playwright@1.57.0',
  maintainers: [
    { name: 'pavelfeldman', email: 'pavel.feldman@gmail.com' },
    { name: 'yurys', email: 'yury.semikhatsky@gmail.com' },
    { name: 'dgozman-ms', email: 'dgozman@microsoft.com' },
    {
      name: 'playwright-bot',
      email: 'playwright-npm-bot@microsoft.com'
    }
  ],
  homepage: 'https://playwright.dev',
  bugs: { url: 'https://github.com/microsoft/playwright/issues' },
  bin: { playwright: 'cli.js' },
  dist: {
    shasum: '74d1dacff5048dc40bf4676940b1901e18ad0f46',
    tarball: 'https://registry.npmjs.org/playwright/-/playwright-1.57.0.tgz',
    fileCount: 176,
    integrity: 'sha512-ilYQj1s8sr2ppEJ2YVadYBN0Mb3mdo9J0wQ+UuDhzYqURwSoW4n1Xs5vs7ORwgDGmyEh33tRMeS8KhdkMoLXQw==',
    signatures: [ [Object] ],
    attestations: {
      url: 'https://registry.npmjs.org/-/npm/v1/attestations/playwright@1.57.0',
      provenance: [Object]
    },
    unpackedSize: 3888413
  },
  main: 'index.js',
  types: './index.d.ts',
  engines: { node: '>=18' },
  exports: {
    '.': {
      types: './index.d.ts',
      import: './index.mjs',
      default: './index.js',
      require: './index.js'
    },
    './test': {
      types: './test.d.ts',
      import: './test.mjs',
      default: './test.js',
      require: './test.js'
    },
    './lib/util': './lib/util.js',
    './types/test': { types: './types/test.d.ts' },
    './jsx-runtime': {
      import: './jsx-runtime.mjs',
      default: './jsx-runtime.js',
      require: './jsx-runtime.js'
    },
    './lib/plugins': './lib/plugins/index.js',
    './lib/program': './lib/program.js',
    './package.json': './package.json',
    './lib/fsWatcher': './lib/fsWatcher.js',
    './lib/mcp/index': './lib/mcp/index.js',
    './lib/mcp/program': './lib/mcp/program.js',
    './lib/utilsBundle': './lib/utilsBundle.js',
    './lib/mcp/sdk/bundle': './lib/mcp/sdk/bundle.js',
    './lib/reporters/base': './lib/reporters/base.js',
    './lib/reporters/list': './lib/reporters/list.js',
    './types/testReporter': { types: './types/testReporter.d.ts' },
    './lib/mcp/sdk/exports': './lib/mcp/sdk/exports.js',
    './lib/internalsForTest': './lib/internalsForTest.js',
    './lib/mcp/browser/tools': './lib/mcp/browser/tools.js',
    './lib/runner/testRunner': './lib/runner/testRunner.js',
    './lib/common/configLoader': './lib/common/configLoader.js',
    './lib/transform/esmLoader': './lib/transform/esmLoader.js',
    './lib/transform/transform': './lib/transform/transform.js',
    './lib/transform/babelBundle': './lib/transform/babelBundle.js',
    './lib/transform/compilationCache': './lib/transform/compilationCache.js'
  },
  gitHead: '80581972582c9565e141c5fedd3c5fa10cc0e38b',
  _npmUser: {
    name: 'GitHub Actions',
    email: 'npm-oidc-no-reply@github.com',
    trustedPublisher: {
      id: 'github',
      oidcConfigId: 'oidc:25d220ca-8964-4aa1-bc3a-5145be51ca7a'
    }
  },
  repository: {
    url: 'git+https://github.com/microsoft/playwright.git',
    type: 'git'
  },
  _npmVersion: '11.6.3',
  description: 'A high-level API to automate web browsers',
  directories: {},
  _nodeVersion: '20.19.5',
  dependencies: { 'playwright-core': '1.57.0' },
  _hasShrinkwrap: false,
  optionalDependencies: { fsevents: '2.3.2' },
  _npmOperationalInternal: {
    tmp: 'tmp/playwright_1.57.0_1764069428001_0.73239290311731',
    host: 's3://npm-registry-packages-npm-production'
  }
}
/Applications/Cursor.app/Contents/Resources/app/out/vs/workbench/services/ai/browser/media/playwright.svg
/Applications/Antigravity IDE.app/Contents/Resources/app/node_modules/cytoscape/playwright-page
/Applications/Antigravity IDE.app/Contents/Resources/app/node_modules/cytoscape/playwright-tests
/Applications/Antigravity IDE.app/Contents/Resources/app/node_modules/cytoscape/playwright.config.js

web search: https://registry.npmjs.org/playwright-core/1.57.0
web search: 
web search: "playwright-core@1.57.0" "integrity" "sha512" pnpm-lock.yaml playwright-core 1.57.0
exec
/bin/bash -lc "rg 'fsevents|playwright' package-lock.json; ls -la ~/Library/Caches/ms-playwright-go/1.57.0/package; ls -l /Users/mj/.cache/puppeteer/chrome/mac-*/chrome*/\"Google Chrome for Testing.app/Contents/MacOS/\"" in /Users/mj/Desktop/jobsmith
 succeeded in 71ms:
        "@playwright/test": "^1.51.1",
        "@playwright/test": {
total 5968
drwxr-xr-x  17 mj  staff      544 May 22  2026 .
drwxr-xr-x   5 mj  staff      160 May 22  2026 ..
-rw-r--r--   1 mj  staff    11601 May 22  2026 LICENSE
-rw-r--r--   1 mj  staff      254 May 22  2026 NOTICE
-rw-r--r--   1 mj  staff      120 May 22  2026 README.md
-rw-r--r--   1 mj  staff    60446 May 22  2026 ThirdPartyNotices.txt
-rw-r--r--   1 mj  staff  2860763 May 22  2026 api.json
drwxr-xr-x  19 mj  staff      608 May 22  2026 bin
-rw-r--r--   1 mj  staff     1858 May 22  2026 browsers.json
-rwxr--r--   1 mj  staff      713 May 22  2026 cli.js
-rw-r--r--   1 mj  staff      634 May 22  2026 index.d.ts
-rw-r--r--   1 mj  staff     1095 May 22  2026 index.js
-rw-r--r--   1 mj  staff     1063 May 22  2026 index.mjs
drwxr-xr-x  21 mj  staff      672 May 22  2026 lib
-rw-r--r--   1 mj  staff     1454 May 22  2026 package.json
-rw-r--r--   1 mj  staff    83215 May 22  2026 protocol.yml
drwxr-xr-x   5 mj  staff      160 May 22  2026 types
total 56
-rwxr-xr-x  1 mj  staff  26964 Aug 14 08:53 Google Chrome for Testing

 succeeded in 134214ms:
/Users/mj/Desktop/mstrymessage/node_modules/next/experimental/testmode/playwright
/Users/mj/Desktop/mstrymessage/node_modules/next/dist/experimental/testmode/playwright
/Users/mj/Desktop/Virtual-Meet-Ai/node_modules/next/experimental/testmode/playwright
/Users/mj/Desktop/Virtual-Meet-Ai/node_modules/next/dist/experimental/testmode/playwright
/Users/mj/Desktop/jobsmith/node_modules/next/experimental/testmode/playwright
/Users/mj/Desktop/jobsmith/node_modules/next/dist/experimental/testmode/playwright
/Users/mj/Desktop/TodoApp2/node_modules/next/experimental/testmode/playwright
/Users/mj/Desktop/TodoApp2/node_modules/next/dist/experimental/testmode/playwright
/Users/mj/Desktop/Splitza/frontend/node_modules/next/experimental/testmode/playwright
/Users/mj/Desktop/Splitza/frontend/node_modules/next/dist/experimental/testmode/playwright
/Users/mj/Desktop/pixel splitza/frontend/node_modules/next/experimental/testmode/playwright
/Users/mj/Desktop/pixel splitza/frontend/node_modules/next/dist/experimental/testmode/playwright
/Users/mj/Desktop/Splitza copy 3/frontend/node_modules/next/experimental/testmode/playwright
/Users/mj/Desktop/Splitza copy 3/frontend/node_modules/next/dist/experimental/testmode/playwright
/Users/mj/Desktop/Splitza copy 2/frontend/node_modules/next/experimental/testmode/playwright
/Users/mj/Desktop/Splitza copy 2/frontend/node_modules/next/dist/experimental/testmode/playwright
/Users/mj/Desktop/Backend-code-main/agents-dash/node_modules/next/experimental/testmode/playwright
/Users/mj/Desktop/Backend-code-main/agents-dash/node_modules/next/dist/experimental/testmode/playwright
/Users/mj/Desktop/Backend-code-main/Virtual-Meet-Ai-Advance/node_modules/next/experimental/testmode/playwright
/Users/mj/Desktop/Backend-code-main/Virtual-Meet-Ai-Advance/node_modules/next/dist/experimental/testmode/playwright
/Users/mj/Desktop/Backend-code-main/Virtual-Meet-Ai-Advance-Testing/node_modules/next/experimental/testmode/playwright
/Users/mj/Desktop/Backend-code-main/Virtual-Meet-Ai-Advance-Testing/node_modules/next/dist/experimental/testmode/playwright
  % Total    % Received % Xferd  Average Speed   Time    Time     Time  Current
                                 Dload  Upload   Total   Spent    Left  Speed
  0     0    0     0    0     0      0      0 --:--:-- --:--:-- --:--:--     0curl: (6) Could not resolve host: registry.npmjs.org
npm error code ENOTCACHED
npm error request to https://registry.npmjs.org/playwright failed: cache mode is 'only-if-cached' but no cached response is available.
npm error Log files were not written due to an error writing to the directory: /Users/mj/.npm/_logs
npm error You can rerun the command with `--loglevel=verbose` to see the logs in your terminal
codex-daemon-501
com.apple.launchd.kLH4CfvH7c
jobsmith-npm.SVmKJ85T
jobsmith.LJAHVV
mysql.sock
mysqlx.sock
powerlog
sandbox-proxy-http-1092.sock
sandbox-proxy-http-762.sock
sandbox-proxy-http-82980.sock
sandbox-proxy-http-83962.sock
sandbox-proxy-http-83963.sock
sandbox-proxy-http-97550.sock
sandbox-proxy-http-98527.sock
sandbox-proxy-http-99375.sock
sandbox-proxy-http-99408.sock
sandbox-proxy-http-99459.sock
sandbox-proxy-http-99489.sock
sandbox-proxy-http-99490.sock
sandbox-proxy-socks-1092.sock
sandbox-proxy-socks-762.sock
sandbox-proxy-socks-82980.sock
sandbox-proxy-socks-83962.sock
sandbox-proxy-socks-83963.sock
sandbox-proxy-socks-97550.sock
sandbox-proxy-socks-98527.sock
sandbox-proxy-socks-99375.sock
sandbox-proxy-socks-99408.sock
sandbox-proxy-socks-99459.sock
sandbox-proxy-socks-99489.sock
sandbox-proxy-socks-99490.sock

codex
I’ll use a SQLite tracker in `packages/core` so simultaneous runs can’t both claim the same user and job. A blocked retry will get its own record and leave the original proof intact. The installed Chrome binaries exited during startup, so I’ll verify the guard and provider behavior independently of browser launch.
exec
/bin/bash -lc "cat >> docs/decisions.md <<'EOF'

# Apply agent

2026-12-21 — Add Playwright 1.57.0 only to apps/agent. Its isolated
contexts, DOM controls, file upload and request interception support
real form behavior and offline fixtures. After npm install, run
"'`npx playwright install chromium` once on a machine with download access
unless the matching Chromium is already cached. Tests serve fixture HTML
through offline browser routes and never require live board access.

Use Node'"'s built-in SQLite for the local tracker. All workers must use the
same private database file. A partial unique index reserves each user and
canonical job before browser launch and retains the reservation on uncertain
outcomes or a crash. Review those records manually before any retry.
EOF
mkdir -p packages/{answers,resume}/{src,test} apps/agent/{src,test}
for pkg in answers resume; do
cat > packages/"'$pkg/package.json <<EOF
{
  "name": "@jobsmith/$pkg",
  "private": true,
  "type": "module",
  "exports": "./src/index.ts",
  "dependencies": {
    "@jobsmith/core": "*"
  }
}
EOF
done
cat > apps/agent/package.json <<'"'EOF'
{
  \"name\": \"@jobsmith/agent\",
  \"private\": true,
  \"type\": \"module\",
  \"exports\": \"./src/index.ts\",
  \"dependencies\": {
    \"@jobsmith/answers\": \"*\",
    \"@jobsmith/core\": \"*\",
    \"@jobsmith/resume\": \"*\",
    \"playwright\": \"1.57.0\"
  }
}
EOF
node <<'NODE'
const fs=require('node:fs')
const save=(file,obj)=>fs.writeFileSync(file,JSON.stringify(obj,null,2)+'\\n')
const core=require('./packages/core/package.json')
core.exports={'.':core.exports,'./tracker':'./src/tracker.ts'}
save('packages/core/package.json',core)
const ts=require('./tsconfig.json')
ts.include.push('packages/answers/**/*.ts','packages/resume/**/*.ts','apps/agent/**/*.ts')
save('tsconfig.json',ts)
const lock=require('./package-lock.json')
const p=lock.packages
for(const dir of ['packages/answers','packages/resume','apps/agent']){
 const {name,dependencies}=require('./'+dir+'/package.json')
 p[dir]={name,dependencies}
 p['node_modules/'+name]={resolved:dir,link:true}
 fs.symlinkSync('../../'+dir,'node_modules/'+name)
}
for(const [name,hash] of [['playwright','ilYQj1s8sr2ppEJ2YVadYBN0Mb3mdo9J0wQ+UuDhzYqURwSoW4n1Xs5vs7ORwgDGmyEh33tRMeS8KhdkMoLXQw=='],['playwright-core','agTcKlMw/mjBWOnD6kFZttAAGHgi/Nw0CZ2o6JqWSbMlI219lAFLZZCyqByTsvVAJq5XA5H8cA6PrvBRpBWEuQ==']]){
 p['node_modules/'+name]={version:'1.57.0',resolved:'https://registry.npmjs.org/'+name+'/-/'+name+'-1.57.0.tgz',integrity:'sha512-'+hash,license:'Apache-2.0',...(name==='playwright'?{dependencies:{'playwright-core':'1.57.0'}}:{}),bin:{[name]:'cli.js'},engines:{node:'>=18'}}
}
p['node_modules/playwright'].optionalDependencies={fsevents:'2.3.2'}
p['node_modules/fsevents']={version:'2.3.2',resolved:'https://registry.npmjs.org/fsevents/-/fsevents-2.3.2.tgz',integrity:'sha512-xiqMQR4xAeHTuB9uWm+fFRcIOgKBMiOBP+eXiyT7jsgVCq1bkVygt00oASowB7EdtpOHaaPgKt812P9ab+DDKA==',hasInstallScript:true,license:'MIT',optional:true,os:['darwin'],engines:{node:'"'^8.16.0 || ''^10.6.0 || >=11.0.0'"'}}
lock.packages=Object.fromEntries(Object.keys(p).sort().map(key=>[key,p[key]]))
save('package-lock.json',lock)
NODE
ln -s \""'$HOME/Library/Caches/ms-playwright-go/1.57.0/package" node_modules/playwright
npm install --package-lock-only --ignore-scripts --offline --no-fund --no-audit --cache=/private/tmp/jobsmith-npm.SVmKJ85T
git diff --stat
npm run typecheck; echo "Typecheck exit $?"; npm test; echo "Test exit $?"; git status --short' in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc 'git diff package-lock.json | head -160; git diff tsconfig.json' in /Users/mj/Desktop/jobsmith
 succeeded in 13ms:
diff --git a/package-lock.json b/package-lock.json
index 84aed35..f7f3321 100644
--- a/package-lock.json
+++ b/package-lock.json
@@ -17,6 +17,15 @@
         "node": ">=24"
       }
     },
+    "apps/agent": {
+      "name": "@jobsmith/agent",
+      "dependencies": {
+        "@jobsmith/answers": "*",
+        "@jobsmith/core": "*",
+        "@jobsmith/resume": "*",
+        "playwright": "1.57.0"
+      }
+    },
     "apps/web": {
       "name": "@jobsmith/web",
       "dependencies": {
@@ -564,10 +573,22 @@
         "url": "https://opencollective.com/libvips"
       }
     },
+    "node_modules/@jobsmith/agent": {
+      "resolved": "apps/agent",
+      "link": true
+    },
+    "node_modules/@jobsmith/answers": {
+      "resolved": "packages/answers",
+      "link": true
+    },
     "node_modules/@jobsmith/core": {
       "resolved": "packages/core",
       "link": true
     },
+    "node_modules/@jobsmith/resume": {
+      "resolved": "packages/resume",
+      "link": true
+    },
     "node_modules/@jobsmith/sources": {
       "resolved": "packages/sources",
       "link": true
@@ -1156,6 +1177,20 @@
         "url": "https://github.com/fb55/entities?sponsor=1"
       }
     },
+    "node_modules/fsevents": {
+      "version": "2.3.2",
+      "resolved": "https://registry.npmjs.org/fsevents/-/fsevents-2.3.2.tgz",
+      "integrity": "sha512-xiqMQR4xAeHTuB9uWm+fFRcIOgKBMiOBP+eXiyT7jsgVCq1bkVygt00oASowB7EdtpOHaaPgKt812P9ab+DDKA==",
+      "hasInstallScript": true,
+      "license": "MIT",
+      "optional": true,
+      "os": [
+        "darwin"
+      ],
+      "engines": {
+        "node": "^8.16.0 || ^10.6.0 || >=11.0.0"
+      }
+    },
     "node_modules/graceful-fs": {
       "version": "4.2.12",
       "resolved": "https://registry.npmjs.org/graceful-fs/-/graceful-fs-4.2.12.tgz",
@@ -1549,6 +1584,36 @@
       "integrity": "sha512-xceH2snhtb5M9liqDsmEw56le376mTZkEX/jEb/RxNFyegNul7eNslCXP9FDj/Lcu0X8KEyMceP2ntpaHrDEVA==",
       "license": "ISC"
     },
+    "node_modules/playwright": {
+      "version": "1.57.0",
+      "resolved": "https://registry.npmjs.org/playwright/-/playwright-1.57.0.tgz",
+      "integrity": "sha512-ilYQj1s8sr2ppEJ2YVadYBN0Mb3mdo9J0wQ+UuDhzYqURwSoW4n1Xs5vs7ORwgDGmyEh33tRMeS8KhdkMoLXQw==",
+      "license": "Apache-2.0",
+      "dependencies": {
+        "playwright-core": "1.57.0"
+      },
+      "bin": {
+        "playwright": "cli.js"
+      },
+      "engines": {
+        "node": ">=18"
+      },
+      "optionalDependencies": {
+        "fsevents": "2.3.2"
+      }
+    },
+    "node_modules/playwright-core": {
+      "version": "1.57.0",
+      "resolved": "https://registry.npmjs.org/playwright-core/-/playwright-core-1.57.0.tgz",
+      "integrity": "sha512-agTcKlMw/mjBWOnD6kFZttAAGHgi/Nw0CZ2o6JqWSbMlI219lAFLZZCyqByTsvVAJq5XA5H8cA6PrvBRpBWEuQ==",
+      "license": "Apache-2.0",
+      "bin": {
+        "playwright-core": "cli.js"
+      },
+      "engines": {
+        "node": ">=18"
+      }
+    },
     "node_modules/postcss": {
       "version": "8.5.34",
       "resolved": "https://registry.npmjs.org/postcss/-/postcss-8.5.34.tgz",
@@ -1750,9 +1815,21 @@
       "dev": true,
       "license": "MIT"
     },
+    "packages/answers": {
+      "name": "@jobsmith/answers",
+      "dependencies": {
+        "@jobsmith/core": "*"
+      }
+    },
     "packages/core": {
       "name": "@jobsmith/core"
     },
+    "packages/resume": {
+      "name": "@jobsmith/resume",
+      "dependencies": {
+        "@jobsmith/core": "*"
+      }
+    },
     "packages/sources": {
       "name": "@jobsmith/sources",
       "dependencies": {
diff --git a/tsconfig.json b/tsconfig.json
index 1fb5d09..65129f5 100644
--- a/tsconfig.json
+++ b/tsconfig.json
@@ -8,7 +8,16 @@
     "erasableSyntaxOnly": true,
     "allowImportingTsExtensions": true,
     "noEmit": true,
-    "types": ["node"]
+    "types": [
+      "node"
+    ]
   },
-  "include": ["packages/core/**/*.ts", "packages/sources/**/*.ts", "apps/worker/**/*.ts"]
+  "include": [
+    "packages/core/**/*.ts",
+    "packages/sources/**/*.ts",
+    "apps/worker/**/*.ts",
+    "packages/answers/**/*.ts",
+    "packages/resume/**/*.ts",
+    "apps/agent/**/*.ts"
+  ]
 }

 succeeded in 19701ms:

up to date in 989ms
 bridge/RESULT.md           | 1889 ++++++++++++++++++++++----------------------
 docs/decisions.md          |   14 +
 package-lock.json          |   77 ++
 packages/core/package.json |    5 +-
 tsconfig.json              |   13 +-
 5 files changed, 1069 insertions(+), 929 deletions(-)

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web


> typecheck
> tsc --noEmit

Typecheck exit 0

> test
> node --test "packages/*/test/*.test.ts" "apps/*/test/*.test.ts"

✔ demo jobs have distinct IDs and explain partial and complete matches (10.597783ms)
✔ statuses can be replaced and undone without changing other jobs (0.6398ms)
✔ filter counts junior and unlevelled developer roles with positive India signals (28.17829ms)
✔ dedupe uses all three normalized fields and retains original source links (1.452713ms)
✔ empty input reports zero counts (0.54017ms)
✔ the pipeline prints every count and returns usable jobs across a partial outage (239.204311ms)
✔ all six built-in boards run with injected offline responses (9.232308ms)
✔ match explains a rounded percentage without double-counting skills (34.119895ms)
✔ unknown requirements give no evidence for a match (0.798652ms)
✔ only paid plans allow auto-apply and only Advance allows tailoring (0.740245ms)
✔ unknown and inactive entitlements grant no capabilities (1.071785ms)
✔ Greenhouse keeps the post ID, official company URL and decoded description (251.712072ms)
✔ Lever uses the application form, extra locations and requirements list (6.185663ms)
✔ Ashby counts unlisted exclusions and preserves India eligibility and official form (4.853315ms)
✔ Workable uses the shortcode, details and direct application URL (1.186905ms)
✔ SmartRecruiters advances by returned rows and links to public postings (3.783984ms)
✔ an incomplete SmartRecruiters board fails instead of returning partial results (3.061674ms)
✔ Recruitee retains secondary locations, requirements and the form link (3.638745ms)
✔ a valid empty board is a successful fetch (10.350702ms)
✔ a nested transport error identifies the failed lookup (1.584368ms)
✔ all connectors surface HTTP errors and Retry-After (8.008479ms)
✔ network, JSON, shape and unsafe URL errors cannot look like empty boards (13.88256ms)
ℹ tests 22
ℹ suites 0
ℹ pass 22
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 1731.459785
Test exit 0
 M bridge/RESULT.md
 M docs/decisions.md
 M package-lock.json
 M packages/core/package.json
 M tsconfig.json
?? apps/agent/package.json
?? packages/answers/package.json
?? packages/resume/package.json

exec
/bin/bash -lc "cat > packages/resume/src/index.ts <<'EOF'
import type { Job } from \"@jobsmith/core\"

export type ResumeFile = { name: string; mediaType: string } & (
  | { path: string }
  | { bytes: Uint8Array }
)

export type ResumeProvider = (userId: string, job: Job) => Promise<
  | { ok: true; file: ResumeFile }
  | { ok: false; reason: string }
>

// The composition layer supplies the authorized upload from private storage.
export function basicResumeProvider(upload: { userId: string; file: ResumeFile } | null): ResumeProvider {
  return async userId => {
    if ("'!upload || !userId || upload.userId !== userId) {
      return { ok: false, reason: "Upload your resume before applying." }
    }
    const { file } = upload
    if (!file.name.trim() || /[/'"\\\\]/.test(file.name) || "'!file.mediaType.trim() ||
        !("path" in file ? file.path.trim() : file.bytes.length)) {
      return { ok: false, reason: "Replace the invalid resume upload." }
    }
    return { ok: true, file }
  }
}
EOF
cat > packages/answers/src/index.ts <<'"'EOF'
import type { Job, Profile } from \"@jobsmith/core\"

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
  | { kind: \"answer\"; value: string; source: \"profile\" | \"saved\" }
  | { kind: \"input\"; question: FormQuestion }
>

function key(text: string) {
  return text.trim().replace(/\\s+/g, \" \").replace(/\\s*\\*"'$/, "").toLowerCase()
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

export const basicAnswerProvider: AnswerProvider = async (profile, saved, _job, question) => {
  const input = { kind: "input", question } as const
  const label = key(question.text)
  if (!label || /password|passcode|'"\\botp\\b|one[- ]time|verification code|captcha/.test(label)) return input
  const known = fromProfile(profile, label)?.trim()
  const values = new Set(saved
    .filter(item => item.userId === profile.userId && key(item.question) === label)
    .map(item => item.value.trim()))
  if (known) values.add(known)
  const [value] = values
  if (values.size "'!== 1 || !value) return input
  if (question.options && question.options.filter(option => option === value).length !== 1) return input
  return { kind: "answer", value, source: known ? "profile" : "saved" }
}
EOF
cat > packages/core/src/tracker.ts <<'"'EOF'
import { randomUUID } from \"node:crypto\"
import type { DatabaseSync } from \"node:sqlite\"

export type Pending =
  | { kind: \"question\"; text: string; options?: readonly string[] }
  | { kind: \"captcha\" | \"login\" | \"otp\" | \"resume\" | \"review\"; text: string }

export type Outcome =
  | { state: \"submitted\"; confirmation: string }
  | { state: \"unconfirmed\"; reason: string }
  | { state: \"paused\"; pending: Pending }
  | { state: \"failed\"; reason: string }

export interface ApplicationKey {
  userId: string
  jobId: string // Canonical ID shared by all source references.
}

export type Proof = ApplicationKey & { runId: string } & Outcome

export class ApplicationTracker {
  private readonly db: DatabaseSync

  constructor(db: DatabaseSync) {
    this.db = db
    db.exec("'`
      CREATE TABLE IF NOT EXISTS application_runs (
        runId TEXT PRIMARY KEY, userId TEXT NOT NULL, jobId TEXT NOT NULL,
        startedAt TEXT DEFAULT CURRENT_TIMESTAMP, finishedAt TEXT,
        state TEXT NOT NULL, outcome TEXT
      );
      CREATE UNIQUE INDEX IF NOT EXISTS one_submission
        ON application_runs(userId, jobId)
        WHERE state IN ('"'submitting', 'submitted', 'unconfirmed');
    "'`)
  }

  // A single insert arbitrates between workers, including after a restart.
  claim(key: ApplicationKey): string | null {
    const id = randomUUID()
    const result = this.db.prepare(`
      INSERT INTO application_runs(runId, userId, jobId, state)
      VALUES (?, ?, ?, '"'submitting') ON CONFLICT DO NOTHING
    "'`).run(id, key.userId, key.jobId)
    return result.changes ? id : null
  }

  reject(key: ApplicationKey, reason: string): Proof {
    const runId = randomUUID()
    const outcome = { state: "failed", reason } as const
    this.db.prepare(`
      INSERT INTO application_runs(runId, userId, jobId, state, outcome, finishedAt)
      VALUES (?, ?, ?, '"'failed', ?, CURRENT_TIMESTAMP)
    "'`).run(runId, key.userId, key.jobId, JSON.stringify(outcome))
    return { ...key, runId, ...outcome }
  }

  finish(runId: string, outcome: Outcome): Proof {
    if (outcome.state === "submitted" && !outcome.confirmation.trim()) {
      throw new Error("Missing confirmation")
    }
    const row = this.db.prepare(`
      UPDATE application_runs SET state = ?, outcome = ?, finishedAt = CURRENT_TIMESTAMP
      WHERE runId = ? AND state = '"'submitting' RETURNING userId, jobId
    "'`).get(outcome.state, JSON.stringify(outcome), runId)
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
EOF
cat > packages/core/test/tracker.test.ts <<'"'EOF'
import assert from \"node:assert/strict\"
import { test } from \"node:test\"
import { DatabaseSync } from \"node:sqlite\"
import { mkdtempSync, rmSync } from \"node:fs\"
import { tmpdir } from \"node:os\"
import { join } from \"node:path\"
import { ApplicationTracker } from \"../src/tracker.ts\"

const key = { userId: \"a\", jobId: \"j\" }

test(\"claims exclude other workers and retain confirmation across restart\", t => {
  const dir = mkdtempSync(join(tmpdir(), \"jobsmith-\"))
  const open = () => new DatabaseSync(join(dir, \"tracker.db\"))
  const db = open()
  const other = open()
  t.after(() => { other.close(); rmSync(dir, { recursive: true }) })
  const tracker = new ApplicationTracker(db)
  const second = new ApplicationTracker(other)
  const id = tracker.claim(key)"'!
  assert.ok(id)
  assert.equal(second.claim(key), null)
  assert.ok(second.claim({ ...key, userId: "b" }))
  assert.ok(second.claim({ ...key, jobId: "k" }))
  assert.throws(() => tracker.finish(id, { state: "submitted", confirmation: " " }))
  const proof = tracker.finish(id, { state: "submitted", confirmation: "Application received" })
  assert.throws(() => tracker.finish(id, { state: "failed", reason: "late" }))
  db.close()
  const reopened = open()
  t.after(() => reopened.close())
  const next = new ApplicationTracker(reopened)
  assert.equal(next.claim(key), null)
  assert.deepEqual(next.history(key), [proof])
})

test("only paused and pre-submit failures allow retry", () => {
  const db = new DatabaseSync(":memory:")
  const tracker = new ApplicationTracker(db)
  tracker.finish(tracker.claim(key)!, { state: "paused", pending: { kind: "login", text: "Sign in" } })
  tracker.finish(tracker.claim(key)!, { state: "failed", reason: "Launch failed" })
  tracker.finish(tracker.claim(key)!, { state: "unconfirmed", reason: "No receipt" })
  assert.equal(tracker.claim(key), null)
  assert.deepEqual(tracker.history(key).map(item => item.state), ["paused", "failed", "unconfirmed"])
  db.close()
})
EOF
cat > packages/answers/test/answers.test.ts <<'"'EOF'
import assert from \"node:assert/strict\"
import { test } from \"node:test\"
import { basicAnswerProvider as answer } from \"../src/index.ts\"
import type { Job } from \"@jobsmith/core\"

const job: Job = { source: \"lever\", slug: \"sample\", company: \"Sample\", title: \"Dev\",
  location: \"India\", description: \"\", skills: [], externalId: \"1\", applyUrl: \"https://jobs.lever.co/sample/1/apply\" }
const profile = { userId: \"a\", skills: [\"TS\"], yearsExperience: 0, email: \"a@example.test\" }
const saved = { userId: \"a\", question: \"Can you relocate?\", value: \"Yes\" }

test(\"only exact, unambiguous profile and saved answers have a source\", async () => {
  assert.deepEqual(await answer(profile, [], job, { text: \"Years of experience *\" }),
    { kind: \"answer\", value: \"0\", source: \"profile\" })
  assert.deepEqual(await answer(profile, [saved], job, { text: saved.question, options: [\"Yes\", \"No\"] }),
    { kind: \"answer\", value: \"Yes\", source: \"saved\" })
})

test(\"unknown, other-user, conflicting, unsupported and sensitive answers request input\", async () => {
  for (const question of [
    { text: \"Years of experience with TS\" }, { text: \"Manager email\" },
    { text: saved.question, options: [\"No\"] }, { text: saved.question, options: [\"Yes\", \"Yes\"] },
    { text: \"Password\" }, { text: \"OTP\" },
  ]) {
    assert.deepEqual(await answer(profile, [saved, { ...saved, question: \"Password\" }], job, question),
      { kind: \"input\", question })
  }
  for (const answers of [[{ ...saved, userId: \"b\" }], [saved, { ...saved, value: \"No\" }]]) {
    assert.equal((await answer(profile, answers, job, { text: saved.question })).kind, \"input\")
  }
})
EOF
cat > packages/resume/test/resume.test.ts <<'EOF'
import assert from \"node:assert/strict\"
import { test } from \"node:test\"
import { basicResumeProvider } from \"../src/index.ts\"
import type { Job } from \"@jobsmith/core\"

const job: Job = { source: \"lever\", slug: \"sample\", company: \"Sample\", title: \"Dev\",
  location: \"India\", description: \"\", skills: [], externalId: \"1\", applyUrl: \"https://jobs.lever.co/sample/1/apply\" }

test(\"Basic returns only the authenticated user's usable upload\", async () => {
  const file = { name: \"cv.pdf\", mediaType: \"application/pdf\", path: \"/private/upload\" }
  const provide = basicResumeProvider({ userId: \"a\", file })
  assert.deepEqual(await provide(\"a\", job), { ok: true, file })
  assert.equal((await provide(\"b\", job)).ok, false)
  assert.equal((await basicResumeProvider(null)(\"a\", job)).ok, false)
  assert.equal((await basicResumeProvider({ userId: \"a\", file: { ...file, path: \"\" } })(\"a\", job)).ok, false)
})
EOF
npm run typecheck; echo \"Typecheck exit "'$?"; npm test; echo "Test exit $?"; git status --short' in /Users/mj/Desktop/jobsmith
 succeeded in 8765ms:

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web


> typecheck
> tsc --noEmit

Typecheck exit 0

> test
> node --test "packages/*/test/*.test.ts" "apps/*/test/*.test.ts"

✔ demo jobs have distinct IDs and explain partial and complete matches (5.713334ms)
✔ statuses can be replaced and undone without changing other jobs (0.607526ms)
✔ filter counts junior and unlevelled developer roles with positive India signals (11.646726ms)
✔ dedupe uses all three normalized fields and retains original source links (0.729955ms)
✔ empty input reports zero counts (0.353488ms)
✔ the pipeline prints every count and returns usable jobs across a partial outage (70.55508ms)
✔ all six built-in boards run with injected offline responses (8.752825ms)
✔ only exact, unambiguous profile and saved answers have a source (3.766347ms)
✔ unknown, other-user, conflicting, unsupported and sensitive answers request input (2.08401ms)
✔ match explains a rounded percentage without double-counting skills (3.689198ms)
✔ unknown requirements give no evidence for a match (0.446165ms)
✔ only paid plans allow auto-apply and only Advance allows tailoring (0.934964ms)
✔ unknown and inactive entitlements grant no capabilities (1.010485ms)
(node:81173) ExperimentalWarning: SQLite is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ claims exclude other workers and retain confirmation across restart (70.724313ms)
✔ only paused and pre-submit failures allow retry (1.855243ms)
✔ Basic returns only the authenticated user's usable upload (3.79419ms)
✔ Greenhouse keeps the post ID, official company URL and decoded description (33.675474ms)
✔ Lever uses the application form, extra locations and requirements list (1.143114ms)
✔ Ashby counts unlisted exclusions and preserves India eligibility and official form (1.050105ms)
✔ Workable uses the shortcode, details and direct application URL (0.986077ms)
✔ SmartRecruiters advances by returned rows and links to public postings (1.386274ms)
✔ an incomplete SmartRecruiters board fails instead of returning partial results (1.238777ms)
✔ Recruitee retains secondary locations, requirements and the form link (2.356959ms)
✔ a valid empty board is a successful fetch (0.894892ms)
✔ a nested transport error identifies the failed lookup (0.47537ms)
✔ all connectors surface HTTP errors and Retry-After (1.78487ms)
✔ network, JSON, shape and unsafe URL errors cannot look like empty boards (1.717263ms)
ℹ tests 27
ℹ suites 0
ℹ pass 27
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 931.442076
Test exit 0
 M bridge/RESULT.md
 M docs/decisions.md
 M package-lock.json
 M packages/core/package.json
 M tsconfig.json
?? apps/agent/package.json
?? packages/answers/package.json
?? packages/answers/src/
?? packages/answers/test/
?? packages/core/src/tracker.ts
?? packages/core/test/tracker.test.ts
?? packages/resume/package.json
?? packages/resume/src/
?? packages/resume/test/

codex
Typecheck and all 27 tests so far passed. The new tests cover conflicting answers, resume ownership, competing workers, and duplicate blocking after a database restart. Next I’ll connect the providers and tracker to the form reader and submission checks.
exec
/bin/bash -lc 'cat packages/sources/src/connector.ts | head -100; cat ~/Library/Caches/ms-playwright-go/1.57.0/package/index.mjs; date; cat /private/tmp/jobsmith.LJAHVV/package.json' in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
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
/**
 * Copyright (c) Microsoft Corporation.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import playwright from './index.js';

export const chromium = playwright.chromium;
export const firefox = playwright.firefox;
export const webkit = playwright.webkit;
export const selectors = playwright.selectors;
export const devices = playwright.devices;
export const errors = playwright.errors;
export const request = playwright.request;
export const _electron = playwright._electron;
export const _android = playwright._android;
export default playwright;
Mon Dec 21 11:11:23 IST 2026
{
  "dependencies": {
    "@tailwindcss/postcss": "^4.3.3",
    "@types/react": "^19.3.3",
    "@types/react-dom": "^19.3.0",
    "jsdom": "^25.0.1",
    "next": "^16.3.0",
    "postcss": "^8.5.34",
    "react": "^19.3.1",
    "react-dom": "^19.3.1",
    "tailwindcss": "^4.3.3"
  }
}

exec
/bin/bash -lc "ls ~/Library/Logs/DiagnosticReports | grep -E 'Chrome|chrome' | tail -10; node --input-type=module -e \"import {chromium} from 'playwright'; console.log(chromium.executablePath())\"" in /Users/mj/Desktop/jobsmith
 succeeded in 550ms:
Google Chrome for Testing-2026-12-21-110915.ips
Google Chrome-2026-12-21-110915.0003.ips
chrome-headless-shell-2026-12-21-110915.000.ips
chrome-headless-shell-2026-12-21-110915.0002.ips
/Users/mj/Library/Caches/ms-playwright/chromium-1200/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing

codex
I’m keeping the first version conservative. It will handle clearly labeled native fields and exact option matches, then recheck the form immediately before clicking. If filling reveals another question or a challenge, the tracker will record what the user needs to do.
exec
/bin/bash -lc "cat > apps/agent/src/form.ts <<'EOF'
import type { FormQuestion } from \"@jobsmith/answers\"
import type { Pending } from \"@jobsmith/core/tracker\"

interface Field extends FormQuestion {
  index: number
  type: string
}

export interface Form {
  action: string
  fields: Field[]
}

type Inspection =
  | { kind: \"ready\"; form: Form }
  | { kind: \"paused\"; pending: Pending }
  | { kind: \"clicked\" }

// Serialized by Playwright. Keep the final DOM check and click in one browser task.
export function inspect(expected: { url: string; form?: Form; values?: string[] }): Inspection {
  const pause = (pending: Pending): Inspection => ({ kind: \"paused\", pending })
  const review = (text: string) => pause({ kind: \"review\", text })
  const text = document.body.innerText
  if (/captcha|verify (?:that )?you(?:'re| are) human|not a robot/i.test(text) ||
      document.querySelector('[data-sitekey], [class*=\"captcha\" i], [id*=\"captcha\" i], iframe[src*=\"captcha\" i], iframe[title*=\"captcha\" i], [name*=\"captcha\" i], .cf-turnstile')) {
    return pause({ kind: \"captcha\", text: \"Complete the CAPTCHA on the company board.\" })
  }
  if (/\\botp\\b|one[- ]time (?:code|pass\\w*)|verification code|authentication code/i.test(text) ||
      document.querySelector('input[autocomplete=\"one-time-code\"], input[name*=\"otp\" i], input[id*=\"otp\" i]')) {
    return pause({ kind: \"otp\", text: \"Complete one-time verification directly on the company board.\" })
  }
  if (/\\b(?:sign[ -]?in|log[ -]?in|password)\\b/i.test(text) ||
      document.querySelector('input[type=\"password\"], input[autocomplete*=\"password\"], input[name*=\"password\" i]')) {
    return pause({ kind: \"login\", text: \"Sign in directly on the company board.\" })
  }

  const form = document.forms[0]
  if (location.href "'!== expected.url || !form || document.forms.length !== 1) {
    return review("Review the application page. A single application form is required.")
  }
  if (document.querySelector('"'iframe, [contenteditable=\"true\"], [role=\"combobox\"]:not(select), [role=\"radio\"], [role=\"checkbox\"], [role=\"textbox\"]:not(input, textarea)')) {
    return review(\"Review embedded or custom application controls on the company board.\")
  }
  const submitters = Array.from(form.elements).filter(
    (el): el is HTMLButtonElement | HTMLInputElement =>
      (el instanceof HTMLButtonElement || el instanceof HTMLInputElement) && el.type === \"submit\",
  )
  const [submit] = submitters
  if (submitters.length "'!== 1 || !submit ||
      !/''^(?:submit(?: application)?|apply(?: now)?)$/i.test((submit.innerText || submit.value).trim())) {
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
    const labelledBy = control.getAttribute("aria-labelledby")?.split(/'"\\s+/)
      .map(id => document.getElementById(id)?.textContent).join(\" \")
    const label = (labels.join(\" \") || labelledBy || control.getAttribute(\"aria-label\") || \"\")
      .replace(/\\s+/g, \" \").trim()
    if ("'!label || control.form !== form) {
      return review("Identify application field " + (index + 1) + (control.name ? " (" + control.name + ")" : "") + ".")
    }
    const field: Field = { index, type, text: label }
    if (control instanceof HTMLSelectElement) {
      field.options = Array.from(control.options).filter(option => !option.matches(":disabled") && option.value)
        .map(option => option.label)
    }
    if (!["text", "email", "tel", "url", "number", "textarea", "select-one", "file"].includes(type) ||
        control.matches(":disabled, [readonly]") || (control instanceof HTMLInputElement && control.list)) {
      return review("Complete this field on the company board: " + label)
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
    return added ? pause({ kind: "question", text: added.text, options: added.options }) :
      review("Review the changed application fields and options.")
  }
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
  return document.body?.innerText.split(/'"\\n/).map(line => line.trim()).find(line =>
    /"'^(?:(?:your )?application (?:has been )?(?:successfully )?(?:submitted|received)(?: successfully)?|we (?:have )?received your application|thank you for applying)[.!]?$/i.test(line))
}
EOF
cat > apps/agent/src/index.ts <<'"'EOF'
import { readFile } from \"node:fs/promises\"
import { chromium, type Browser, type BrowserContext, type Page } from \"playwright\"
import { planGate, type Job, type PlanGate } from \"@jobsmith/core\"
import type { ApplicationTracker, Outcome, Proof } from \"@jobsmith/core/tracker\"
import type { AnswerProvider, ApplicationProfile, SavedAnswer } from \"@jobsmith/answers\"
import type { ResumeProvider } from \"@jobsmith/resume\"
import { inspect, receipt } from \"./form.ts\"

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
  // A worker can supply a fresh isolated context from a shared browser.
  openContext?: () => Promise<BrowserContext>
}

function officialUrl(job: Job) {
  const url = URL.parse(job.applyUrl)
  if ("'!url || url.protocol !== "https:" || url.username || url.password || url.port ||
      !/''^['"\\w.-]+"'$/.test(job.slug)) return null
  const hosts: Record<Job["source"], string[]> = {
    greenhouse: ["boards.greenhouse.io", "job-boards.greenhouse.io"],
    lever: ["jobs.lever.co", "jobs.eu.lever.co"],
    ashby: ["jobs.ashbyhq.com"],
    workable: ["apply.workable.com"],
    smartrecruiters: ["jobs.smartrecruiters.com"],
    recruitee: [job.slug.toLowerCase() + ".recruitee.com"],
  }
  return hosts[job.source]?.includes(url.hostname) &&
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
  const values: string[] = []
  let upload: { name: string; mimeType: string; buffer: Buffer } | undefined
  for (const field of initial.form.fields) {
    const question = { text: field.text, options: field.options }
    if (field.type === "file") {
      if (upload || !/''^(?:upload (?:your )?)?(?:résumé|resume|cv)'"\\s*\\*?"'$/i.test(field.text)) {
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
      const answer = await deps.answer(profile, saved, job, question)
      if (answer.kind === "input" || !answer.value.trim() ||
          (field.options && field.options.filter(option => option === answer.value).length !== 1)) {
        return { state: "paused", pending: { kind: "question", ...question } } as const
      }
      values.push(answer.value)
    }
  }

  for (const [i, field] of initial.form.fields.entries()) {
    const control = page.locator("input, textarea, select").nth(field.index)
    if (field.type === "file") await control.setInputFiles(upload!)
    else if (field.options) await control.selectOption({ label: values[i]! })
    else await control.fill(values[i]!)
  }
  return { state: "ready", form: initial.form, values } as const
}

async function run(request: Application, deps: Dependencies, url: URL): Promise<Outcome> {
  let browser: Browser | undefined
  let context: BrowserContext | undefined
  let attempted = false
  const uncertain = { state: "unconfirmed", reason: "Submission attempted without a verified receipt." } as const
  let stage = "opening an isolated browser context"
  try {
    if (deps.openContext) context = await deps.openContext()
    else {
      browser = await chromium.launch()
      context = await browser.newContext({ serviceWorkers: "block" })
      // Playwright'"'s continue() follows redirects without routing each hop.
      await context.route(\"**/*\", async route => {
        try {
          const response = await route.fetch({ maxRedirects: 0, timeout: 15_000 })
          if (response.status() >= 300 && response.status() < 400) await route.abort()
          else await route.fulfill({ response })
        } catch {
          await route.abort().catch(() => {})
        }
      })
    }
    context.setDefaultTimeout(10_000)
    await context.routeWebSocket(\"**/*\", socket => socket.close())
    await context.route(\"**/*\", async route => {
      const req = route.request()
      if (new URL(req.url()).origin "'!== url.origin || (!attempted && req.method() !== "GET")) {
        return route.abort()
      }
      await route.fallback()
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
    await browser?.close().catch(() => {})
  }
}

export async function apply(request: Application, deps: Dependencies): Promise<Proof> {
  const key = { userId: request.profile.userId, jobId: request.jobId }
  const { tracker } = deps
  if (!key.userId.trim() || !key.jobId.trim()) return tracker.reject(key, "Missing user or canonical job ID.")
  const entitlement = await deps.entitlement(key.userId).catch(() => null)
  const decision = planGate(entitlement, "autoApply")
  if (!decision.allowed) return tracker.reject(key, decision.reason)
  const url = officialUrl(request.job)
  if (!url) return tracker.reject(key, "Unapproved application URL.")
  const id = tracker.claim(key)
  if (!id) return tracker.reject(key, "Duplicate application blocked.")
  return tracker.finish(id, await run(request, deps, url))
}
EOF
npm run typecheck; echo "Typecheck exit $?"; npm test; echo "Test exit $?"; git status --short' in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc "node <<'NODE'
const fs=require('fs')
const dir=process.env.HOME+'/Library/Logs/DiagnosticReports/'
for(const file of fs.readdirSync(dir).filter(f=>/"'^(Google Chrome|chrome-headless).*110915.*ips$/.test(f))){
const data=JSON.parse(fs.readFileSync(dir+file,'"'utf8').split('\\n').slice(1).join('\\n'))
console.log(file,data.termination?.indicator,data.threads.find(t=>t.triggered)?.frames.slice(0,8).map(f=>f.symbol))
}
NODE" in /Users/mj/Desktop/jobsmith
 succeeded in 197ms:
Google Chrome for Testing-2026-12-21-110915.ips undefined [
  '__pthread_kill',
  'pthread_kill',
  'abort',
  '_RegisterApplication',
  'TransformProcessType',
  'ChromeMain',
  'ChromeMain',
  'ChromeMain'
]
Google Chrome-2026-12-21-110915.0003.ips undefined [
  '__pthread_kill',
  'pthread_kill',
  'abort',
  '_RegisterApplication',
  'TransformProcessType',
  'ChromeMain',
  'ChromeMain',
  'ChromeMain'
]
chrome-headless-shell-2026-12-21-110915.000.ips Trace/BPT trap: 5 [
  'rust_png$cxxbridge1$194$ResultOfWriter$unwrap',
  'rust_png$cxxbridge1$194$ResultOfWriter$unwrap',
  'rust_png$cxxbridge1$194$ResultOfWriter$unwrap',
  'media$cxxbridge1$194$init_symphonia_decoder',
  'cxxbridge1$box$xml_ffi$XmlReadState$drop',
  'media$cxxbridge1$194$init_symphonia_decoder',
  'media$cxxbridge1$194$init_symphonia_decoder',
  'start'
]
chrome-headless-shell-2026-12-21-110915.0002.ips Trace/BPT trap: 5 [
  'rust_png$cxxbridge1$194$ResultOfWriter$unwrap',
  'rust_png$cxxbridge1$194$ResultOfWriter$unwrap',
  'rust_png$cxxbridge1$194$ResultOfWriter$unwrap',
  'media$cxxbridge1$194$init_symphonia_decoder',
  'cxxbridge1$box$xml_ffi$XmlReadState$drop',
  'media$cxxbridge1$194$init_symphonia_decoder',
  'media$cxxbridge1$194$init_symphonia_decoder',
  'start'
]

exec
/bin/bash -lc "node --input-type=module - <<'NODE'
import { chromium } from 'playwright'
const executablePath=process.env.HOME+'/.cache/puppeteer/chrome-headless-shell/mac-148.0.7778.97/chrome-headless-shell-mac-x64/chrome-headless-shell'
try {
 const b=await chromium.launch({executablePath, args:['--disable-gpu','--disable-dev-shm-usage','--single-process','--no-zygote','--enable-logging=stderr','--v=1'],timeout:8000})
 const p=await b.newPage({offline:true}); await p.setContent('<form></form>'); console.log(await p.locator('form').count()); await b.close()
} catch(e) {console.log(e.message.split('\\n').filter(l=>l.includes('[err]')||l.includes('signal=')).slice(-12))}
NODE" in /Users/mj/Desktop/jobsmith
 succeeded in 34426ms:

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web


> typecheck
> tsc --noEmit

Typecheck exit 0

> test
> node --test "packages/*/test/*.test.ts" "apps/*/test/*.test.ts"

✔ demo jobs have distinct IDs and explain partial and complete matches (5.06808ms)
✔ statuses can be replaced and undone without changing other jobs (7.29496ms)
✔ filter counts junior and unlevelled developer roles with positive India signals (12.486936ms)
✔ dedupe uses all three normalized fields and retains original source links (0.781943ms)
✔ empty input reports zero counts (0.61357ms)
✔ the pipeline prints every count and returns usable jobs across a partial outage (711.159404ms)
✔ all six built-in boards run with injected offline responses (249.715309ms)
✔ only exact, unambiguous profile and saved answers have a source (70.953485ms)
✔ unknown, other-user, conflicting, unsupported and sensitive answers request input (1.249112ms)
✔ match explains a rounded percentage without double-counting skills (3.826443ms)
✔ unknown requirements give no evidence for a match (0.384277ms)
✔ only paid plans allow auto-apply and only Advance allows tailoring (0.540105ms)
✔ unknown and inactive entitlements grant no capabilities (0.520717ms)
(node:81467) ExperimentalWarning: SQLite is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ claims exclude other workers and retain confirmation across restart (160.356678ms)
✔ only paused and pre-submit failures allow retry (1.643333ms)
✔ Basic returns only the authenticated user's usable upload (8.095333ms)
✔ Greenhouse keeps the post ID, official company URL and decoded description (133.862345ms)
✔ Lever uses the application form, extra locations and requirements list (11.19584ms)
✔ Ashby counts unlisted exclusions and preserves India eligibility and official form (2.545109ms)
✔ Workable uses the shortcode, details and direct application URL (4.151831ms)
✔ SmartRecruiters advances by returned rows and links to public postings (5.584507ms)
✔ an incomplete SmartRecruiters board fails instead of returning partial results (1.165491ms)
✔ Recruitee retains secondary locations, requirements and the form link (7.510503ms)
✔ a valid empty board is a successful fetch (23.970812ms)
✔ a nested transport error identifies the failed lookup (0.77857ms)
✔ all connectors surface HTTP errors and Retry-After (2.443714ms)
✔ network, JSON, shape and unsafe URL errors cannot look like empty boards (8.221802ms)
ℹ tests 27
ℹ suites 0
ℹ pass 27
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 3720.765079
Test exit 0
 M bridge/RESULT.md
 M docs/decisions.md
 M package-lock.json
 M packages/core/package.json
 M tsconfig.json
?? apps/agent/package.json
?? apps/agent/src/
?? packages/answers/package.json
?? packages/answers/src/
?? packages/answers/test/
?? packages/core/src/tracker.ts
?? packages/core/test/tracker.test.ts
?? packages/resume/package.json
?? packages/resume/src/
?? packages/resume/test/

 succeeded in 6497ms:
[
  '[pid=81469][err] [1221/111329.451644:ERROR:base/power_monitor/thermal_state_observer_mac.mm:140] ThermalStateObserverMac unable to register to power notifications. Result: 9',
  '\x1B[2m  - [pid=81469][err] [1221/111329.451644:ERROR:base/power_monitor/thermal_state_observer_mac.mm:140] ThermalStateObserverMac unable to register to power notifications. Result: 9\x1B[22m',
  '\x1B[2m  - [pid=81469] <process did exit: exitCode=null, signal=SIGTRAP>\x1B[22m'
]

codex
The engine typechecks, and the 27 tests still pass. Chrome and Chrome for Testing aborted during macOS startup, and the cached headless shell also crashed. I’ll keep the Playwright fixtures in the suite and run a separate DOM simulation here so the form logic gets exercised even if Chromium remains unavailable.
exec
/bin/bash -lc "cat > apps/agent/test/agent.test.ts <<'EOF'
import assert from \"node:assert/strict\"
import { after, before, test, type TestContext } from \"node:test\"
import { DatabaseSync } from \"node:sqlite\"
import { chromium, type Browser } from \"playwright\"
import { ApplicationTracker } from \"@jobsmith/core/tracker\"
import { basicAnswerProvider } from \"@jobsmith/answers\"
import { basicResumeProvider } from \"@jobsmith/resume\"
import { apply, type Application, type Dependencies } from \"../src/index.ts\"

const key = { userId: \"candidate\", jobId: \"canonical\" }
const request: Application = {
  profile: { userId: key.userId, skills: [], fullName: \"Sam Example\", email: \"sam@example.test\" },
  jobId: key.jobId,
  job: {
    source: \"lever\", company: \"Fixture\", slug: \"fixture\", externalId: \"123\",
    title: \"Developer\", location: \"India\", skills: [], description: \"\",
    applyUrl: \"https://jobs.lever.co/fixture/123/apply\",
  },
  saved: [{ userId: key.userId, question: \"Can you relocate?\", value: \"Yes\" }],
}

function setup(t: TestContext) {
  const db = new DatabaseSync(\":memory:\")
  t.after(() => db.close())
  const tracker = new ApplicationTracker(db)
  let starts = 0
  const deps: Dependencies = {
    tracker, entitlement: async () => ({ plan: \"basic\", active: true }),
    answer: basicAnswerProvider,
    resume: basicResumeProvider({
      userId: key.userId,
      file: { name: \"resume.pdf\", mediaType: \"application/pdf\", bytes: Buffer.from(\"fixture\") },
    }),
    openContext: async () => { starts++; throw new Error(\"private details\") },
  }
  return { deps, tracker, starts: () => starts }
}

test(\"Free and unknown entitlements record failures without starting a browser\", async t => {
  const { deps, tracker, starts } = setup(t)
  for (const entitlement of [null, { plan: \"free\", active: true } as const]) {
    const proof = await apply(request, { ...deps, entitlement: async () => entitlement })
    assert.equal(proof.state, \"failed\")
    assert.deepEqual(tracker.history(key).at(-1), proof)
  }
  assert.equal(starts(), 0)
})

test(\"rejects unrelated hosts, credentials, other boards and insecure URLs before launch\", async t => {
  const { deps, starts } = setup(t)
  for (const applyUrl of [
    \"https://jobs.lever.co.example.test/fixture/123\", \"https://example.test@jobs.lever.co/fixture/123\",
    \"https://jobs.lever.co/other/123\", \"http://jobs.lever.co/fixture/123\",
  ]) {
    const proof = await apply({ ...request, job: { ...request.job, applyUrl } }, deps)
    assert.equal(proof.state, \"failed\")
  }
  assert.equal(starts(), 0)
})

test(\"duplicate attempts never open a context or replace the original record\", async t => {
  const { deps, tracker, starts } = setup(t)
  const id = tracker.claim(key)"'!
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
before(async () => {
  try {
    browser = await chromium.launch()
  } catch (error) {
    if (!(error instanceof Error) || !error.message.includes("Executable doesn'"'t exist\")) throw error
    unavailable = \"Chromium is missing. Run npx playwright install chromium.\"
  }
})
after(async () => { await browser?.close() })

const standard = "'`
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
  deps.openContext = async () => {
    const context = await browser.newContext({ offline: true, serviceWorkers: "block" })
    context.on("console", event => { if (event.type() === "log") submissions.push(event.text()) })
    await context.route("**/*", route => {
      const req = route.request()
      if (req.url() !== request.job.applyUrl || req.method() !== "GET") return route.abort()
      visits++
      return route.fulfill({ contentType: "text/html", body })
    })
    return context
  }
  return { deps, tracker, submissions, visits: () => visits }
}

test("offline form fills, uploads, confirms, closes and blocks another run", async t => {
  if (unavailable) return t.skip(unavailable)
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

for (const [kind, extra] of [
  ["question", "<label>Preferred shift?<select><option>Day</option><option>Night</option></select></label>"],
  ["captcha", '"'<div class=\"g-recaptcha\"></div>'],
  [\"login\", '<input type=\"password\">'],
  [\"otp\", '<input autocomplete=\"one-time-code\">'],
  [\"captcha\", '<script>document.querySelector(\"#email\").oninput = () => document.body.append(\"CAPTCHA\")</script>'],
] as const) {
  test(\"offline form pauses before submit for \" + kind + (extra.startsWith(\"<script>\") ? \" revealed during fill\" : \"\"), async t => {
    if (unavailable) return t.skip(unavailable)
    const { deps, tracker, submissions } = fixture(t, extra)
    const proof = await apply(request, deps)
    assert.equal(proof.state, \"paused\")
    assert.equal(proof.pending.kind, kind)
    if (kind === \"question\") assert.deepEqual(proof.pending, {
      kind: \"question\", text: \"Preferred shift?\", options: [\"Day\", \"Night\"],
    })
    assert.deepEqual(tracker.history(key), [proof])
    assert.deepEqual(submissions, [])
    assert.equal(browser.contexts().length, 0)
  })
}

test(\"ambiguous response locks out a second submission\", async t => {
  if (unavailable) return t.skip(unavailable)
  const { deps, tracker, submissions, visits } = fixture(t, \"\", \"Thanks. Application not submitted.\")
  const proof = await apply(request, deps)
  assert.equal(proof.state, \"unconfirmed\")
  assert.equal((await apply(request, deps)).state, \"failed\")
  assert.deepEqual(tracker.history(key)[0], proof)
  assert.equal(submissions.length, 1)
  assert.equal(visits(), 1)
})

test(\"pre-existing confirmation cannot become proof\", async t => {
  if (unavailable) return t.skip(unavailable)
  const { deps, submissions } = fixture(t, \"<p>Application received"'!</p>")
  assert.equal((await apply(request, deps)).state, "failed")
  assert.deepEqual(submissions, [])
})
EOF
npm run typecheck; echo "Typecheck exit $?"; npm test; echo "Test exit $?"; git status --short' in /Users/mj/Desktop/jobsmith
 succeeded in 15647ms:

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web


> typecheck
> tsc --noEmit

Typecheck exit 0

> test
> node --test "packages/*/test/*.test.ts" "apps/*/test/*.test.ts"

(node:81602) ExperimentalWarning: SQLite is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ Free and unknown entitlements record failures without starting a browser (20.577442ms)
✔ rejects unrelated hosts, credentials, other boards and insecure URLs before launch (2.00641ms)
✔ duplicate attempts never open a context or replace the original record (2.383971ms)
✔ browser startup failure leaves a safe reason and a retryable claim (1.718972ms)
﹣ offline form fills, uploads, confirms, closes and blocks another run (0.351673ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for question (0.433876ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for captcha (0.13285ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for login (0.092079ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for otp (0.159583ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for captcha revealed during fill (0.279234ms) # Chromium is missing. Run npx playwright install chromium.
﹣ ambiguous response locks out a second submission (0.220918ms) # Chromium is missing. Run npx playwright install chromium.
﹣ pre-existing confirmation cannot become proof (0.210293ms) # Chromium is missing. Run npx playwright install chromium.
✔ demo jobs have distinct IDs and explain partial and complete matches (3.268715ms)
✔ statuses can be replaced and undone without changing other jobs (0.558355ms)
✔ filter counts junior and unlevelled developer roles with positive India signals (11.723995ms)
✔ dedupe uses all three normalized fields and retains original source links (1.089424ms)
✔ empty input reports zero counts (0.348115ms)
✔ the pipeline prints every count and returns usable jobs across a partial outage (76.159948ms)
✔ all six built-in boards run with injected offline responses (11.021611ms)
✔ only exact, unambiguous profile and saved answers have a source (8.922984ms)
✔ unknown, other-user, conflicting, unsupported and sensitive answers request input (20.488127ms)
✔ match explains a rounded percentage without double-counting skills (3.636604ms)
✔ unknown requirements give no evidence for a match (0.361138ms)
✔ only paid plans allow auto-apply and only Advance allows tailoring (0.864076ms)
✔ unknown and inactive entitlements grant no capabilities (1.572844ms)
(node:81608) ExperimentalWarning: SQLite is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ claims exclude other workers and retain confirmation across restart (53.597736ms)
✔ only paused and pre-submit failures allow retry (2.197473ms)
✔ Basic returns only the authenticated user's usable upload (2.688026ms)
✔ Greenhouse keeps the post ID, official company URL and decoded description (46.274419ms)
✔ Lever uses the application form, extra locations and requirements list (1.568344ms)
✔ Ashby counts unlisted exclusions and preserves India eligibility and official form (1.528843ms)
✔ Workable uses the shortcode, details and direct application URL (1.246936ms)
✔ SmartRecruiters advances by returned rows and links to public postings (3.140649ms)
✔ an incomplete SmartRecruiters board fails instead of returning partial results (2.157031ms)
✔ Recruitee retains secondary locations, requirements and the form link (2.275634ms)
✔ a valid empty board is a successful fetch (1.972013ms)
✔ a nested transport error identifies the failed lookup (0.777545ms)
✔ all connectors surface HTTP errors and Retry-After (3.198129ms)
✔ network, JSON, shape and unsafe URL errors cannot look like empty boards (4.296258ms)
ℹ tests 39
ℹ suites 0
ℹ pass 31
ℹ fail 0
ℹ cancelled 0
ℹ skipped 8
ℹ todo 0
ℹ duration_ms 1806.859897
Test exit 0
 M bridge/RESULT.md
 M docs/decisions.md
 M package-lock.json
 M packages/core/package.json
 M tsconfig.json
?? apps/agent/package.json
?? apps/agent/src/
?? apps/agent/test/
?? packages/answers/package.json
?? packages/answers/src/
?? packages/answers/test/
?? packages/core/src/tracker.ts
?? packages/core/test/tracker.test.ts
?? packages/resume/package.json
?? packages/resume/src/
?? packages/resume/test/

exec
/bin/bash -lc 'mktemp -d /private/tmp/jobsmith-agent.XXXXXXXX; git status --short; rg -n "chromium|playwright" docs/decisions.md; cat packages/core/src/tracker.ts' in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
/private/tmp/jobsmith-agent.RlsgikjN
 M bridge/RESULT.md
 M docs/decisions.md
 M package-lock.json
 M packages/core/package.json
 M tsconfig.json
?? apps/agent/package.json
?? apps/agent/src/
?? apps/agent/test/
?? packages/answers/package.json
?? packages/answers/src/
?? packages/answers/test/
?? packages/core/src/tracker.ts
?? packages/core/test/tracker.test.ts
?? packages/resume/package.json
?? packages/resume/src/
?? packages/resume/test/
13:`npx playwright install chromium` once on a machine with download access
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

codex
The full suite reported 31 passes and 8 skips because Playwright’s Chromium executable is missing. I’ll now run those same fixture scenarios through a temporary jsdom harness and check for any gaps in how the engine handles changes during filling.
exec
/bin/bash -lc 'DIR=/private/tmp/jobsmith-agent.RlsgikjN
ln -s "$PWD/node_modules" "$DIR/node_modules"
cat > "$DIR/dom.ts" <<'"'EOF'
import { JSDOM, VirtualConsole } from \"/private/tmp/jobsmith.LJAHVV/node_modules/jsdom/lib/api.js\"
import assert from 'node:assert/strict'
export const chromium = { async launch() {
 const active = new Set()
 return {contexts:()=>[...active], close() {}, async newContext({offline}) {
  assert.ok(offline)
  const routes = []
  let log, win
  const context = {
   on(event, cb) { log=cb },
   route(pattern, fn) { routes.unshift(fn) },
   routeWebSocket() {}, setDefaultTimeout(){},
   async close(){win?.close(); active.delete(context)},
   async newPage(){return {
    async goto(url) {
     let i=0
     const route={request:()=>({method:()=>'GET',url:()=>url}),fallback:()=>routes[i++](route),
       abort(){throw Error('aborted')},
       fulfill({body}) {
        const console = new VirtualConsole().on('log', msg=>log({type:()=>'log',text:()=>msg}))
        win=new JSDOM(body,{url,runScripts:'dangerously',virtualConsole:console}).window
        Object.defineProperty(win.HTMLElement.prototype,'innerText',{get(){
          const copy=this.cloneNode(true)
          copy.querySelectorAll('script, style').forEach(node=>node.remove())
          copy.querySelectorAll('p, div, form').forEach(node=>{node.before('\\n');node.after('\\n')})
          return copy.textContent
        }})
       }}
     await route.fallback()
     return {ok:()=>"'!!win}
    },
    async evaluate(fn, arg) {
      try {return structuredClone(win.eval('"'('+fn.toString()+')')(arg))}
      catch (e) {console.error(e);throw e}
    },
    locator(selector) {return {nth(index) {
     const el=win.document.querySelectorAll(selector)[index]
     return {
       async fill(value) {el.value=value; el.dispatchEvent(new win.Event('input'))},
       async selectOption({label}) {el.value=Array.from(el.options).find(o=>o.label===label).value},
       async setInputFiles({name,mimeType,buffer}) {
         const f=new win.File([buffer], name, {type:mimeType})
         const files=el.files
         const impl=Object.getOwnPropertySymbols(files).find(s=>s.description==='impl')
         files[impl].push(f[impl])
       }
     }
    }}},
    async waitForFunction(fn, arg) {
     const result=await this.evaluate(fn,arg)
     if ("'!result) throw Error('"'timeout')
     return {jsonValue:async()=>result}
    }
   }}
  }
  active.add(context)
  return context
 }}
}}
EOF
cat > \""'$DIR/run.sh" <<'"'EOF'
DIR=/private/tmp/jobsmith-agent.RlsgikjN
sed -e 's|from \"playwright\"|from \"./dom.ts\"|' -e \"s|from \\\"../src/index.ts\\\"|from \\\""'$PWD/apps/agent/src/index.ts'"\\\"|\" apps/agent/test/agent.test.ts > \""'$DIR/simulation.test.ts"
node --test "$DIR/simulation.test.ts"
EOF
bash "$DIR/run.sh"' in /Users/mj/Desktop/jobsmith
 exited 1 in 217ms:
node:internal/modules/cjs/loader:1420
  const err = new Error(message);
              ^

Error: Cannot find module 'tldts'
Require stack:
- /private/tmp/jobsmith.LJAHVV/node_modules/tough-cookie/dist/getPublicSuffix.js
- /private/tmp/jobsmith.LJAHVV/node_modules/tough-cookie/dist/permuteDomain.js
- /private/tmp/jobsmith.LJAHVV/node_modules/tough-cookie/dist/memstore.js
- /private/tmp/jobsmith.LJAHVV/node_modules/tough-cookie/dist/cookie/index.js
- /private/tmp/jobsmith.LJAHVV/node_modules/jsdom/lib/api.js
    at Module._resolveFilename (node:internal/modules/cjs/loader:1420:15)
    at defaultResolveImpl (node:internal/modules/cjs/loader:1058:19)
    at resolveForCJSWithHooks (node:internal/modules/cjs/loader:1063:22)
    at Module._load (node:internal/modules/cjs/loader:1226:37)
    at TracingChannel.traceSync (node:diagnostics_channel:328:14)
    at wrapModuleLoad (node:internal/modules/cjs/loader:244:24)
    at Module.require (node:internal/modules/cjs/loader:1503:12)
    at require (node:internal/modules/helpers:152:16)
    at Object.<anonymous> (/private/tmp/jobsmith.LJAHVV/node_modules/tough-cookie/dist/getPublicSuffix.js:4:17)
    at Module._compile (node:internal/modules/cjs/loader:1760:14) {
  code: 'MODULE_NOT_FOUND',
  requireStack: [
    '/private/tmp/jobsmith.LJAHVV/node_modules/tough-cookie/dist/getPublicSuffix.js',
    '/private/tmp/jobsmith.LJAHVV/node_modules/tough-cookie/dist/permuteDomain.js',
    '/private/tmp/jobsmith.LJAHVV/node_modules/tough-cookie/dist/memstore.js',
    '/private/tmp/jobsmith.LJAHVV/node_modules/tough-cookie/dist/cookie/index.js',
    '/private/tmp/jobsmith.LJAHVV/node_modules/jsdom/lib/api.js'
  ]
}

Node.js v24.11.0
✖ /private/tmp/jobsmith-agent.RlsgikjN/simulation.test.ts (216.073982ms)
ℹ tests 1
ℹ suites 0
ℹ pass 0
ℹ fail 1
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 228.967462

✖ failing tests:

test at ../../../../private/tmp/jobsmith-agent.RlsgikjN/simulation.test.ts:1:1
✖ /private/tmp/jobsmith-agent.RlsgikjN/simulation.test.ts (216.073982ms)
  'test failed'

exec
/bin/bash -lc 'ls /private/tmp/jobsmith.LJAHVV/node_modules | grep -E "tld|cookie"; ls /private/tmp/jobsmith.LJAHVV/node_modules/tough-cookie/node_modules; find /Users/mj/Desktop /private/tmp /Users/mj/.npm -path "*/node_modules/tldts/package.json" 2>/dev/null | head -10; npm cache ls tldts' in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc "npm cache ls tldts; npm cache ls --cache /private/tmp/jobsmith-npm.SVmKJ85T tldts; rg -A10 '\"node_modules/tldts\"' /private/tmp/jobsmith.LJAHVV/package-lock.json; ls -la /private/tmp/jobsmith.LJAHVV/node_modules | grep tldts; ls -la /private/tmp/jobsmith.LJAHVV/node_modules/.bin/ | head" in /Users/mj/Desktop/jobsmith
 succeeded in 4392ms:
make-fetch-happen:request-cache:https://registry.npmjs.org/tldts
make-fetch-happen:request-cache:https://registry.npmjs.org/tldts/-/tldts-6.1.86.tgz
    "node_modules/tldts": {
      "version": "6.1.86",
      "resolved": "https://registry.npmjs.org/tldts/-/tldts-6.1.86.tgz",
      "integrity": "sha512-WMi/OQ2axVTf/ykqCQgXiIct+mSQDFdH2fkwhPwgEwvJ1kSzZRiinb0zF2Xb8u4+OqPChmyI6MEu4EezNJz+FQ==",
      "license": "MIT",
      "dependencies": {
        "tldts-core": "^6.1.86"
      },
      "bin": {
        "tldts": "bin/cli.js"
      }
drwxr-xr-x   8 mj  wheel    256 Dec 20 16:57 tldts-core
total 0
drwxr-xr-x   8 mj  wheel   256 Dec 20 16:57 .
drwxr-xr-x  87 mj  wheel  2784 Dec 20 16:58 ..
lrwxr-xr-x   1 mj  wheel    40 Dec 20 16:55 baseline-browser-mapping -> ../baseline-browser-mapping/dist/cli.cjs
lrwxr-xr-x   1 mj  wheel    24 Dec 20 16:55 jiti -> ../jiti/lib/jiti-cli.mjs
lrwxr-xr-x   1 mj  wheel    24 Dec 20 16:55 nanoid -> ../nanoid/bin/nanoid.cjs
lrwxr-xr-x   1 mj  wheel    21 Dec 20 16:55 next -> ../next/dist/bin/next
lrwxr-xr-x   1 mj  wheel    23 Dec 20 16:55 semver -> ../semver/bin/semver.js
lrwxr-xr-x   1 mj  wheel    19 Dec 20 16:57 tldts -> ../tldts/bin/cli.js

exec
/bin/bash -lc 'DIR=/private/tmp/jobsmith-agent.RlsgikjN
mkdir -p "$DIR/extra/tldts"
node - <<'"'NODE' | tar xz -C \""'$DIR/extra/tldts" --strip-components=1
const cc=require(process.env.HOME+'"'/.nvm/versions/node/v24.11.0/lib/node_modules/npm/node_modules/cacache')
cc.get.byDigest(process.env.HOME+'/.npm/_cacache','sha512-WMi/OQ2axVTf/ykqCQgXiIct+mSQDFdH2fkwhPwgEwvJ1kSzZRiinb0zF2Xb8u4+OqPChmyI6MEu4EezNJz+FQ==').then(data=>process.stdout.write(data))
NODE
NODE_PATH="'$DIR/extra:/private/tmp/jobsmith.LJAHVV/node_modules bash "$DIR/run.sh"' in /Users/mj/Desktop/jobsmith
 succeeded in 2389ms:
tar: Failed to set default locale
(node:81692) ExperimentalWarning: SQLite is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ Free and unknown entitlements record failures without starting a browser (4.946081ms)
✔ rejects unrelated hosts, credentials, other boards and insecure URLs before launch (1.921072ms)
✔ duplicate attempts never open a context or replace the original record (2.265892ms)
✔ browser startup failure leaves a safe reason and a retryable claim (2.310042ms)
✔ offline form fills, uploads, confirms, closes and blocks another run (198.852298ms)
✔ offline form pauses before submit for question (42.719424ms)
✔ offline form pauses before submit for captcha (22.451132ms)
✔ offline form pauses before submit for login (20.561982ms)
✔ offline form pauses before submit for otp (19.614777ms)
✔ offline form pauses before submit for captcha revealed during fill (45.03063ms)
✔ ambiguous response locks out a second submission (60.073428ms)
✔ pre-existing confirmation cannot become proof (30.583521ms)
ℹ tests 12
ℹ suites 0
ℹ pass 12
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 2212.642908

exec
/bin/bash -lc "git diff --check -- . ':"'!bridge'"'; git status --short; cat apps/agent/src/index.ts" in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
 M bridge/RESULT.md
 M docs/decisions.md
 M package-lock.json
 M packages/core/package.json
 M tsconfig.json
?? apps/agent/package.json
?? apps/agent/src/
?? apps/agent/test/
?? packages/answers/package.json
?? packages/answers/src/
?? packages/answers/test/
?? packages/core/src/tracker.ts
?? packages/core/test/tracker.test.ts
?? packages/resume/package.json
?? packages/resume/src/
?? packages/resume/test/
import { readFile } from "node:fs/promises"
import { chromium, type Browser, type BrowserContext, type Page } from "playwright"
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
  // A worker can supply a fresh isolated context from a shared browser.
  openContext?: () => Promise<BrowserContext>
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
  return hosts[job.source]?.includes(url.hostname) &&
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
  const values: string[] = []
  let upload: { name: string; mimeType: string; buffer: Buffer } | undefined
  for (const field of initial.form.fields) {
    const question = { text: field.text, options: field.options }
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
      const answer = await deps.answer(profile, saved, job, question)
      if (answer.kind === "input" || !answer.value.trim() ||
          (field.options && field.options.filter(option => option === answer.value).length !== 1)) {
        return { state: "paused", pending: { kind: "question", ...question } } as const
      }
      values.push(answer.value)
    }
  }

  for (const [i, field] of initial.form.fields.entries()) {
    const control = page.locator("input, textarea, select").nth(field.index)
    if (field.type === "file") await control.setInputFiles(upload!)
    else if (field.options) await control.selectOption({ label: values[i]! })
    else await control.fill(values[i]!)
  }
  return { state: "ready", form: initial.form, values } as const
}

async function run(request: Application, deps: Dependencies, url: URL): Promise<Outcome> {
  let browser: Browser | undefined
  let context: BrowserContext | undefined
  let attempted = false
  const uncertain = { state: "unconfirmed", reason: "Submission attempted without a verified receipt." } as const
  let stage = "opening an isolated browser context"
  try {
    if (deps.openContext) context = await deps.openContext()
    else {
      browser = await chromium.launch()
      context = await browser.newContext({ serviceWorkers: "block" })
      // Playwright's continue() follows redirects without routing each hop.
      await context.route("**/*", async route => {
        try {
          const response = await route.fetch({ maxRedirects: 0, timeout: 15_000 })
          if (response.status() >= 300 && response.status() < 400) await route.abort()
          else await route.fulfill({ response })
        } catch {
          await route.abort().catch(() => {})
        }
      })
    }
    context.setDefaultTimeout(10_000)
    await context.routeWebSocket("**/*", socket => socket.close())
    await context.route("**/*", async route => {
      const req = route.request()
      if (new URL(req.url()).origin !== url.origin || (!attempted && req.method() !== "GET")) {
        return route.abort()
      }
      await route.fallback()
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
    await browser?.close().catch(() => {})
  }
}

export async function apply(request: Application, deps: Dependencies): Promise<Proof> {
  const key = { userId: request.profile.userId, jobId: request.jobId }
  const { tracker } = deps
  if (!key.userId.trim() || !key.jobId.trim()) return tracker.reject(key, "Missing user or canonical job ID.")
  const entitlement = await deps.entitlement(key.userId).catch(() => null)
  const decision = planGate(entitlement, "autoApply")
  if (!decision.allowed) return tracker.reject(key, decision.reason)
  const url = officialUrl(request.job)
  if (!url) return tracker.reject(key, "Unapproved application URL.")
  const id = tracker.claim(key)
  if (!id) return tracker.reject(key, "Duplicate application blocked.")
  return tracker.finish(id, await run(request, deps, url))
}

 succeeded in 33532ms:
tldts-core
tough-cookie
ls: /private/tmp/jobsmith.LJAHVV/node_modules/tough-cookie/node_modules: No such file or directory
make-fetch-happen:request-cache:https://registry.npmjs.org/tldts
make-fetch-happen:request-cache:https://registry.npmjs.org/tldts/-/tldts-6.1.86.tgz

codex
All 12 agent checks passed in the temporary jsdom simulation, including the eight browser scenarios. That verifies the DOM logic only. I also found a gap where a form could insert a field during filling and shift the next target, so I’ll recheck the form before each fill and add a regression case.
apply patch
patch: completed
/Users/mj/Desktop/jobsmith/apps/agent/src/form.ts
/Users/mj/Desktop/jobsmith/apps/agent/src/index.ts
/Users/mj/Desktop/jobsmith/apps/agent/test/agent.test.ts
diff --git a/apps/agent/src/form.ts b/apps/agent/src/form.ts
index 29ae11645faf42ee5899a93a1b5281edccec31dc..1e2c0b0408d55823ad4866aad3abfaee54134c04
--- a/apps/agent/src/form.ts
+++ b/apps/agent/src/form.ts
@@ -38,7 +38,8 @@
   if (location.href !== expected.url || !form || document.forms.length !== 1) {
     return review("Review the application page. A single application form is required.")
   }
-  if (document.querySelector('iframe, [contenteditable="true"], [role="combobox"]:not(select), [role="radio"], [role="checkbox"], [role="textbox"]:not(input, textarea)')) {
+  if (Array.from(document.querySelectorAll("*")).some(element => element.shadowRoot) ||
+      document.querySelector('iframe, [contenteditable]:not([contenteditable=false]), [role="combobox"]:not(select), [role="radio"], [role="checkbox"], [role="textbox"]:not(input, textarea)')) {
     return review("Review embedded or custom application controls on the company board.")
   }
   const submitters = Array.from(form.elements).filter(
@@ -46,7 +47,8 @@
       (el instanceof HTMLButtonElement || el instanceof HTMLInputElement) && el.type === "submit",
   )
   const [submit] = submitters
-  if (submitters.length !== 1 || !submit ||
+  if (submitters.length !== 1 || !submit || submit.closest("[hidden]") ||
+      getComputedStyle(submit).display === "none" || getComputedStyle(submit).visibility !== "visible" ||
       !/^(?:submit(?: application)?|apply(?: now)?)$/i.test((submit.innerText || submit.value).trim())) {
     return review("Identify the application submit button on the company board.")
   }
@@ -70,19 +72,25 @@
     })
     const labelledBy = control.getAttribute("aria-labelledby")?.split(/\s+/)
       .map(id => document.getElementById(id)?.textContent).join(" ")
-    const label = (labels.join(" ") || labelledBy || control.getAttribute("aria-label") || "")
-      .replace(/\s+/g, " ").trim()
+    const names = [labels.join(" "), labelledBy, control.getAttribute("aria-label")]
+      .map(value => value?.replace(/\s+/g, " ").trim()).filter(Boolean)
+    const label = names[0]
+    if (new Set(names).size > 1) return review("Clarify conflicting field labels: " + names.join(" / "))
+    if (label && /password|passcode/i.test(label)) {
+      return pause({ kind: "login", text: "Sign in directly on the company board." })
+    }
     if (!label || control.form !== form) {
       return review("Identify application field " + (index + 1) + (control.name ? " (" + control.name + ")" : "") + ".")
     }
-    const field: Field = { index, type, text: label }
+    const legend = control.closest("fieldset")?.querySelector("legend")?.textContent?.trim()
+    const field: Field = { index, type, text: legend ? legend + " — " + label : label }
     if (control instanceof HTMLSelectElement) {
       field.options = Array.from(control.options).filter(option => !option.matches(":disabled") && option.value)
         .map(option => option.label)
     }
     if (!["text", "email", "tel", "url", "number", "textarea", "select-one", "file"].includes(type) ||
         control.matches(":disabled, [readonly]") || (control instanceof HTMLInputElement && control.list)) {
-      return review("Complete this field on the company board: " + label)
+      return review("Complete this field on the company board: " + field.text)
     }
     fields.push(field)
     values.push(control instanceof HTMLInputElement && type === "file" ? control.files?.[0]?.name ?? "" :
@@ -93,9 +101,10 @@
   if (!expected.form) return { kind: "ready", form: current }
   if (JSON.stringify(current) !== JSON.stringify(expected.form)) {
     const added = fields.find(field => !expected.form?.fields.some(old => old.text === field.text))
-    return added ? pause({ kind: "question", text: added.text, options: added.options }) :
+    return added ? pause({ kind: "question", text: added.text, ...(added.options && { options: added.options }) }) :
       review("Review the changed application fields and options.")
   }
+  if (!expected.values) return { kind: "ready", form: current }
   if (JSON.stringify(values) !== JSON.stringify(expected.values) ||
       submit.matches(":disabled") || !form.matches(":valid")) {
     return review("Review the completed application and correct any invalid fields.")
diff --git a/apps/agent/src/index.ts b/apps/agent/src/index.ts
index 212f21c53179d714494f85edcdcabe3b3fae6b12..ca2286c3781741268845e5a97b69b799b3de370d
--- a/apps/agent/src/index.ts
+++ b/apps/agent/src/index.ts
@@ -1,5 +1,5 @@
 import { readFile } from "node:fs/promises"
-import { chromium, type Browser, type BrowserContext, type Page } from "playwright"
+import { chromium, type Browser, type BrowserContext, type Page, type Route } from "playwright"
 import { planGate, type Job, type PlanGate } from "@jobsmith/core"
 import type { ApplicationTracker, Outcome, Proof } from "@jobsmith/core/tracker"
 import type { AnswerProvider, ApplicationProfile, SavedAnswer } from "@jobsmith/answers"
@@ -18,8 +18,9 @@
   entitlement: (userId: string) => Promise<Parameters<PlanGate>[0]>
   resume: ResumeProvider
   answer: AnswerProvider
-  // A worker can supply a fresh isolated context from a shared browser.
-  openContext?: () => Promise<BrowserContext>
+  // Workers may share a browser. Each run owns and closes its own context.
+  getBrowser?: () => Promise<Browser>
+  serveOffline?: (route: Route) => Promise<void>
 }
 
 function officialUrl(job: Job) {
@@ -34,7 +35,7 @@
     smartrecruiters: ["jobs.smartrecruiters.com"],
     recruitee: [job.slug.toLowerCase() + ".recruitee.com"],
   }
-  return hosts[job.source]?.includes(url.hostname) &&
+  return Object.hasOwn(hosts, job.source) && hosts[job.source].includes(url.hostname) &&
     (job.source === "recruitee" || url.pathname.startsWith("/" + job.slug + "/")) ? url : null
 }
 
@@ -47,10 +48,11 @@
   }
 
   const { profile, saved, job } = request
+  const personal = saved.filter(item => item.userId === profile.userId)
   const values: string[] = []
   let upload: { name: string; mimeType: string; buffer: Buffer } | undefined
   for (const field of initial.form.fields) {
-    const question = { text: field.text, options: field.options }
+    const question = { text: field.text, ...(field.options && { options: field.options }) }
     if (field.type === "file") {
       if (upload || !/^(?:upload (?:your )?)?(?:résumé|resume|cv)\s*\*?$/i.test(field.text)) {
         return { state: "paused", pending: { kind: "review", text: "Provide the requested file: " + field.text } } as const
@@ -63,7 +65,7 @@
       if (!upload.buffer.length) return { state: "failed", reason: "Resume is empty." } as const
       values.push(file.name)
     } else {
-      const answer = await deps.answer(profile, saved, job, question)
+      const answer = await deps.answer(profile, personal, job, question)
       if (answer.kind === "input" || !answer.value.trim() ||
           (field.options && field.options.filter(option => option === answer.value).length !== 1)) {
         return { state: "paused", pending: { kind: "question", ...question } } as const
@@ -73,6 +75,8 @@
   }
 
   for (const [i, field] of initial.form.fields.entries()) {
+    const check = await page.evaluate(inspect, { url: url.href, form: initial.form })
+    if (check.kind === "paused") return { state: "paused", pending: check.pending } as const
     const control = page.locator("input, textarea, select").nth(field.index)
     if (field.type === "file") await control.setInputFiles(upload!)
     else if (field.options) await control.selectOption({ label: values[i]! })
@@ -82,27 +86,16 @@
 }
 
 async function run(request: Application, deps: Dependencies, url: URL): Promise<Outcome> {
-  let browser: Browser | undefined
+  let ownedBrowser: Browser | undefined
   let context: BrowserContext | undefined
   let attempted = false
   const uncertain = { state: "unconfirmed", reason: "Submission attempted without a verified receipt." } as const
   let stage = "opening an isolated browser context"
   try {
-    if (deps.openContext) context = await deps.openContext()
-    else {
-      browser = await chromium.launch()
-      context = await browser.newContext({ serviceWorkers: "block" })
-      // Playwright's continue() follows redirects without routing each hop.
-      await context.route("**/*", async route => {
-        try {
-          const response = await route.fetch({ maxRedirects: 0, timeout: 15_000 })
-          if (response.status() >= 300 && response.status() < 400) await route.abort()
-          else await route.fulfill({ response })
-        } catch {
-          await route.abort().catch(() => {})
-        }
-      })
-    }
+    const { getBrowser, serveOffline } = deps
+    if (!getBrowser) ownedBrowser = await chromium.launch()
+    const browser = ownedBrowser ?? await getBrowser!()
+    context = await browser.newContext({ serviceWorkers: "block", offline: !!serveOffline })
     context.setDefaultTimeout(10_000)
     await context.routeWebSocket("**/*", socket => socket.close())
     await context.route("**/*", async route => {
@@ -110,7 +103,15 @@
       if (new URL(req.url()).origin !== url.origin || (!attempted && req.method() !== "GET")) {
         return route.abort()
       }
-      await route.fallback()
+      if (serveOffline) return serveOffline(route)
+      // Playwright's continue() follows redirects without routing each hop.
+      try {
+        const response = await route.fetch({ maxRedirects: 0, timeout: 15_000 })
+        if (response.status() >= 300 && response.status() < 400) await route.abort()
+        else await route.fulfill({ response })
+      } catch {
+        await route.abort().catch(() => {})
+      }
     })
     stage = "loading or filling the application form"
     const page = await context.newPage()
@@ -133,7 +134,7 @@
     return attempted ? uncertain : { state: "failed", reason: "Error " + stage + "." }
   } finally {
     await context?.close().catch(() => {})
-    await browser?.close().catch(() => {})
+    await ownedBrowser?.close().catch(() => {})
   }
 }
 
@@ -141,7 +142,12 @@
   const key = { userId: request.profile.userId, jobId: request.jobId }
   const { tracker } = deps
   if (!key.userId.trim() || !key.jobId.trim()) return tracker.reject(key, "Missing user or canonical job ID.")
-  const entitlement = await deps.entitlement(key.userId).catch(() => null)
+  let entitlement: Parameters<PlanGate>[0]
+  try {
+    entitlement = await deps.entitlement(key.userId)
+  } catch {
+    entitlement = null
+  }
   const decision = planGate(entitlement, "autoApply")
   if (!decision.allowed) return tracker.reject(key, decision.reason)
   const url = officialUrl(request.job)
diff --git a/apps/agent/test/agent.test.ts b/apps/agent/test/agent.test.ts
index 43dff508be6e0e20b6b7616a0b03f1cea64feb42..60f66d604ad35e1f6a94fcbea312fe3bd47d309c
--- a/apps/agent/test/agent.test.ts
+++ b/apps/agent/test/agent.test.ts
@@ -31,7 +31,7 @@
       userId: key.userId,
       file: { name: "resume.pdf", mediaType: "application/pdf", bytes: Buffer.from("fixture") },
     }),
-    openContext: async () => { starts++; throw new Error("private details") },
+    getBrowser: async () => { starts++; throw new Error("private details") },
   }
   return { deps, tracker, starts: () => starts }
 }
@@ -116,16 +116,13 @@
         document.body.textContent = ${JSON.stringify(message)}
       })
     </script>`
-  deps.openContext = async () => {
-    const context = await browser.newContext({ offline: true, serviceWorkers: "block" })
-    context.on("console", event => { if (event.type() === "log") submissions.push(event.text()) })
-    await context.route("**/*", route => {
-      const req = route.request()
-      if (req.url() !== request.job.applyUrl || req.method() !== "GET") return route.abort()
-      visits++
-      return route.fulfill({ contentType: "text/html", body })
-    })
-    return context
+  deps.getBrowser = async () => browser
+  deps.serveOffline = async route => {
+    const req = route.request()
+    if (req.url() !== request.job.applyUrl || req.method() !== "GET") return route.abort()
+    req.frame().page().on("console", event => { if (event.type() === "log") submissions.push(event.text()) })
+    visits++
+    await route.fulfill({ contentType: "text/html", body })
   }
   return { deps, tracker, submissions, visits: () => visits }
 }
@@ -182,3 +179,21 @@
   assert.equal((await apply(request, deps)).state, "failed")
   assert.deepEqual(submissions, [])
 })
+
+test("a new question between fields stops filling before the next control", async t => {
+  if (unavailable) return t.skip(unavailable)
+  const { deps, submissions } = fixture(t, `<script>
+    document.querySelector("#name").oninput = () => {
+      const label = document.createElement("label")
+      label.textContent = "Notice period?"
+      const input = document.createElement("input")
+      input.oninput = () => console.log("unexpected fill")
+      label.append(input)
+      document.querySelector("#name").after(label)
+    }
+  </script>`)
+  const proof = await apply(request, deps)
+  assert.equal(proof.state, "paused")
+  assert.deepEqual(proof.pending, { kind: "question", text: "Notice period?" })
+  assert.deepEqual(submissions, [])
+})

exec
/bin/bash -lc 'npm run typecheck; echo "Typecheck exit $?"; npm test; echo "Test exit $?"; git status --short' in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc "sed -i '' \"s/method:()=>'GET',url:()=>url/method:()=>'GET',url:()=>url,frame:()=>({page:()=>context})/\" /private/tmp/jobsmith-agent.RlsgikjN/dom.ts
DIR=/private/tmp/jobsmith-agent.RlsgikjN; NODE_PATH="'$DIR/extra:/private/tmp/jobsmith.LJAHVV/node_modules bash "$DIR/run.sh"' in /Users/mj/Desktop/jobsmith
 succeeded in 9013ms:

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web


> typecheck
> tsc --noEmit

Typecheck exit 0

> test
> node --test "packages/*/test/*.test.ts" "apps/*/test/*.test.ts"

(node:81810) ExperimentalWarning: SQLite is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ Free and unknown entitlements record failures without starting a browser (34.328639ms)
✔ rejects unrelated hosts, credentials, other boards and insecure URLs before launch (2.85553ms)
✔ duplicate attempts never open a context or replace the original record (2.527513ms)
✔ browser startup failure leaves a safe reason and a retryable claim (2.620621ms)
﹣ offline form fills, uploads, confirms, closes and blocks another run (0.410767ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for question (0.295086ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for captcha (0.130086ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for login (0.09405ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for otp (0.157013ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for captcha revealed during fill (0.29468ms) # Chromium is missing. Run npx playwright install chromium.
﹣ ambiguous response locks out a second submission (0.193565ms) # Chromium is missing. Run npx playwright install chromium.
﹣ pre-existing confirmation cannot become proof (0.256443ms) # Chromium is missing. Run npx playwright install chromium.
﹣ a new question between fields stops filling before the next control (0.166791ms) # Chromium is missing. Run npx playwright install chromium.
✔ demo jobs have distinct IDs and explain partial and complete matches (3.150365ms)
✔ statuses can be replaced and undone without changing other jobs (0.576362ms)
✔ filter counts junior and unlevelled developer roles with positive India signals (25.069307ms)
✔ dedupe uses all three normalized fields and retains original source links (0.982552ms)
✔ empty input reports zero counts (0.386273ms)
✔ the pipeline prints every count and returns usable jobs across a partial outage (82.809826ms)
✔ all six built-in boards run with injected offline responses (21.076035ms)
✔ only exact, unambiguous profile and saved answers have a source (7.201414ms)
✔ unknown, other-user, conflicting, unsupported and sensitive answers request input (1.768136ms)
✔ match explains a rounded percentage without double-counting skills (3.032694ms)
✔ unknown requirements give no evidence for a match (0.367639ms)
✔ only paid plans allow auto-apply and only Advance allows tailoring (0.525499ms)
✔ unknown and inactive entitlements grant no capabilities (0.51439ms)
(node:81815) ExperimentalWarning: SQLite is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ claims exclude other workers and retain confirmation across restart (22.770123ms)
✔ only paused and pre-submit failures allow retry (4.347582ms)
✔ Basic returns only the authenticated user's usable upload (3.217879ms)
✔ Greenhouse keeps the post ID, official company URL and decoded description (142.294408ms)
✔ Lever uses the application form, extra locations and requirements list (1.812341ms)
✔ Ashby counts unlisted exclusions and preserves India eligibility and official form (16.012141ms)
✔ Workable uses the shortcode, details and direct application URL (1.966968ms)
✔ SmartRecruiters advances by returned rows and links to public postings (3.482292ms)
✔ an incomplete SmartRecruiters board fails instead of returning partial results (1.446181ms)
✔ Recruitee retains secondary locations, requirements and the form link (8.132359ms)
✔ a valid empty board is a successful fetch (1.229218ms)
✔ a nested transport error identifies the failed lookup (0.673967ms)
✔ all connectors surface HTTP errors and Retry-After (2.852305ms)
✔ network, JSON, shape and unsafe URL errors cannot look like empty boards (2.933476ms)
ℹ tests 40
ℹ suites 0
ℹ pass 31
ℹ fail 0
ℹ cancelled 0
ℹ skipped 9
ℹ todo 0
ℹ duration_ms 1662.127165
Test exit 0
 M bridge/RESULT.md
 M docs/decisions.md
 M package-lock.json
 M packages/core/package.json
 M tsconfig.json
?? apps/agent/package.json
?? apps/agent/src/
?? apps/agent/test/
?? packages/answers/package.json
?? packages/answers/src/
?? packages/answers/test/
?? packages/core/src/tracker.ts
?? packages/core/test/tracker.test.ts
?? packages/resume/package.json
?? packages/resume/src/
?? packages/resume/test/

 succeeded in 2742ms:
(node:81792) ExperimentalWarning: SQLite is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ Free and unknown entitlements record failures without starting a browser (4.222687ms)
✔ rejects unrelated hosts, credentials, other boards and insecure URLs before launch (1.674367ms)
✔ duplicate attempts never open a context or replace the original record (1.659919ms)
✔ browser startup failure leaves a safe reason and a retryable claim (2.093821ms)
✔ offline form fills, uploads, confirms, closes and blocks another run (244.340065ms)
✔ offline form pauses before submit for question (51.845991ms)
✔ offline form pauses before submit for captcha (23.304957ms)
✔ offline form pauses before submit for login (13.568463ms)
✔ offline form pauses before submit for otp (14.116852ms)
✔ offline form pauses before submit for captcha revealed during fill (56.792937ms)
✔ ambiguous response locks out a second submission (69.943176ms)
✔ pre-existing confirmation cannot become proof (26.681136ms)
✔ a new question between fields stops filling before the next control (49.822037ms)
ℹ tests 13
ℹ suites 0
ℹ pass 13
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 2726.594382

exec
/bin/bash -lc "git status --short; ls -la node_modules/playwright; git diff --stat -- . ':"'!bridge'"'; wc -l apps/agent/src/*.ts packages/{resume,answers}/src/index.ts packages/core/src/tracker.ts; cat apps/agent/src/form.ts" in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
 M bridge/RESULT.md
 M docs/decisions.md
 M package-lock.json
 M packages/core/package.json
 M tsconfig.json
?? apps/agent/package.json
?? apps/agent/src/
?? apps/agent/test/
?? packages/answers/package.json
?? packages/answers/src/
?? packages/answers/test/
?? packages/core/src/tracker.ts
?? packages/core/test/tracker.test.ts
?? packages/resume/package.json
?? packages/resume/src/
?? packages/resume/test/
lrwxr-xr-x  1 mj  staff  56 Dec 21 11:09 node_modules/playwright -> /Users/mj/Library/Caches/ms-playwright-go/1.57.0/package
 docs/decisions.md          | 14 +++++++++
 package-lock.json          | 77 ++++++++++++++++++++++++++++++++++++++++++++++
 packages/core/package.json |  5 ++-
 tsconfig.json              | 13 ++++++--
 4 files changed, 106 insertions(+), 3 deletions(-)
     121 apps/agent/src/form.ts
     158 apps/agent/src/index.ts
      26 packages/resume/src/index.ts
      61 packages/answers/src/index.ts
      78 packages/core/src/tracker.ts
     444 total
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
  const text = document.body.innerText
  if (/captcha|verify (?:that )?you(?:'re| are) human|not a robot/i.test(text) ||
      document.querySelector('[data-sitekey], [class*="captcha" i], [id*="captcha" i], iframe[src*="captcha" i], iframe[title*="captcha" i], [name*="captcha" i], .cf-turnstile')) {
    return pause({ kind: "captcha", text: "Complete the CAPTCHA on the company board." })
  }
  if (/\botp\b|one[- ]time (?:code|pass\w*)|verification code|authentication code/i.test(text) ||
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
    if (label && /password|passcode/i.test(label)) {
      return pause({ kind: "login", text: "Sign in directly on the company board." })
    }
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

exec
/bin/bash -lc 'node node_modules/playwright/cli.js install --only-shell chromium 2>&1 | tail -28; exit ${PIPESTATUS[0]}' in /Users/mj/Desktop/jobsmith
 exited 1 in 322ms:
Failed to install browsers
Error: EPERM: operation not permitted, mkdir '/Users/mj/Library/Caches/ms-playwright'

exec
/bin/bash -lc 'PLAYWRIGHT_BROWSERS_PATH=/private/tmp/jobsmith-agent.RlsgikjN/browsers node node_modules/playwright/cli.js install --only-shell chromium 2>&1 | tail -22; exit ${PIPESTATUS[0]}' in /Users/mj/Desktop/jobsmith
 exited 1 in 1260ms:
    at GetAddrInfoReqWrap.onlookupall [as oncomplete] (node:internal/dns/promises:101:17) {
  errno: -3008,
  code: 'ENOTFOUND',
  syscall: 'getaddrinfo',
  hostname: 'cdn.playwright.dev'
}
Downloading Chromium Headless Shell 143.0.7499.4 (playwright build v1200)[2m from https://playwright.download.prss.microsoft.com/dbazure/download/playwright/builds/chromium/1200/chromium-headless-shell-mac.zip[22m
(node:81855) [DEP0169] DeprecationWarning: `url.parse()` behavior is not standardized and prone to errors that have security implications. Use the WHATWG URL API instead. CVEs are not issued for `url.parse()` vulnerabilities.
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

codex
The new regression passed in simulation. I also tried installing Chromium into a writable temporary directory, but DNS blocked both download hosts. I’ll record that limitation in the evidence log and make sure the final results distinguish browser skips from simulated passes.
apply patch
patch: completed
/Users/mj/Desktop/jobsmith/apps/agent/src/form.ts
/Users/mj/Desktop/jobsmith/apps/agent/src/index.ts
/Users/mj/Desktop/jobsmith/apps/agent/test/agent.test.ts
/Users/mj/Desktop/jobsmith/tsconfig.json
diff --git a/apps/agent/src/form.ts b/apps/agent/src/form.ts
index 29ae11645faf42ee5899a93a1b5281edccec31dc..bec34a0e2ae40f39dc5ce2f68a5a113411283ae5
--- a/apps/agent/src/form.ts
+++ b/apps/agent/src/form.ts
@@ -20,12 +20,14 @@
 export function inspect(expected: { url: string; form?: Form; values?: string[] }): Inspection {
   const pause = (pending: Pending): Inspection => ({ kind: "paused", pending })
   const review = (text: string) => pause({ kind: "review", text })
-  const text = document.body.innerText
+  const hints = Array.from(document.querySelectorAll("input, textarea, select")).map(control =>
+    ["aria-label", "placeholder", "autocomplete"].map(name => control.getAttribute(name)).join(" "))
+  const text = [document.body.innerText, ...hints].join("\n")
   if (/captcha|verify (?:that )?you(?:'re| are) human|not a robot/i.test(text) ||
       document.querySelector('[data-sitekey], [class*="captcha" i], [id*="captcha" i], iframe[src*="captcha" i], iframe[title*="captcha" i], [name*="captcha" i], .cf-turnstile')) {
     return pause({ kind: "captcha", text: "Complete the CAPTCHA on the company board." })
   }
-  if (/\botp\b|one[- ]time (?:code|pass\w*)|verification code|authentication code/i.test(text) ||
+  if (/\botp\b|one[- ]time[- ](?:code|pass\w*)|verification code|authentication code|passcode/i.test(text) ||
       document.querySelector('input[autocomplete="one-time-code"], input[name*="otp" i], input[id*="otp" i]')) {
     return pause({ kind: "otp", text: "Complete one-time verification directly on the company board." })
   }
@@ -38,7 +40,8 @@
   if (location.href !== expected.url || !form || document.forms.length !== 1) {
     return review("Review the application page. A single application form is required.")
   }
-  if (document.querySelector('iframe, [contenteditable="true"], [role="combobox"]:not(select), [role="radio"], [role="checkbox"], [role="textbox"]:not(input, textarea)')) {
+  if (Array.from(document.querySelectorAll("*")).some(element => element.shadowRoot) ||
+      document.querySelector('iframe, [contenteditable]:not([contenteditable=false]), [role="combobox"]:not(select), [role="radio"], [role="checkbox"], [role="textbox"]:not(input, textarea)')) {
     return review("Review embedded or custom application controls on the company board.")
   }
   const submitters = Array.from(form.elements).filter(
@@ -46,7 +49,8 @@
       (el instanceof HTMLButtonElement || el instanceof HTMLInputElement) && el.type === "submit",
   )
   const [submit] = submitters
-  if (submitters.length !== 1 || !submit ||
+  if (submitters.length !== 1 || !submit || submit.closest("[hidden]") ||
+      getComputedStyle(submit).display === "none" || getComputedStyle(submit).visibility !== "visible" ||
       !/^(?:submit(?: application)?|apply(?: now)?)$/i.test((submit.innerText || submit.value).trim())) {
     return review("Identify the application submit button on the company board.")
   }
@@ -70,19 +74,22 @@
     })
     const labelledBy = control.getAttribute("aria-labelledby")?.split(/\s+/)
       .map(id => document.getElementById(id)?.textContent).join(" ")
-    const label = (labels.join(" ") || labelledBy || control.getAttribute("aria-label") || "")
-      .replace(/\s+/g, " ").trim()
+    const names = [labels.join(" "), labelledBy, control.getAttribute("aria-label")]
+      .map(value => value?.replace(/\s+/g, " ").trim()).filter(Boolean)
+    const label = names[0]
+    if (new Set(names).size > 1) return review("Clarify conflicting field labels: " + names.join(" / "))
     if (!label || control.form !== form) {
       return review("Identify application field " + (index + 1) + (control.name ? " (" + control.name + ")" : "") + ".")
     }
-    const field: Field = { index, type, text: label }
+    const legend = control.closest("fieldset")?.querySelector("legend")?.textContent?.trim()
+    const field: Field = { index, type, text: legend ? legend + " — " + label : label }
     if (control instanceof HTMLSelectElement) {
       field.options = Array.from(control.options).filter(option => !option.matches(":disabled") && option.value)
         .map(option => option.label)
     }
     if (!["text", "email", "tel", "url", "number", "textarea", "select-one", "file"].includes(type) ||
         control.matches(":disabled, [readonly]") || (control instanceof HTMLInputElement && control.list)) {
-      return review("Complete this field on the company board: " + label)
+      return review("Complete this field on the company board: " + field.text)
     }
     fields.push(field)
     values.push(control instanceof HTMLInputElement && type === "file" ? control.files?.[0]?.name ?? "" :
@@ -93,9 +100,10 @@
   if (!expected.form) return { kind: "ready", form: current }
   if (JSON.stringify(current) !== JSON.stringify(expected.form)) {
     const added = fields.find(field => !expected.form?.fields.some(old => old.text === field.text))
-    return added ? pause({ kind: "question", text: added.text, options: added.options }) :
+    return added ? pause({ kind: "question", text: added.text, ...(added.options && { options: added.options }) }) :
       review("Review the changed application fields and options.")
   }
+  if (!expected.values) return { kind: "ready", form: current }
   if (JSON.stringify(values) !== JSON.stringify(expected.values) ||
       submit.matches(":disabled") || !form.matches(":valid")) {
     return review("Review the completed application and correct any invalid fields.")
diff --git a/apps/agent/src/index.ts b/apps/agent/src/index.ts
index 212f21c53179d714494f85edcdcabe3b3fae6b12..e568576dcc0d97f3f71e2a2f9d0081d2b5b06722
--- a/apps/agent/src/index.ts
+++ b/apps/agent/src/index.ts
@@ -1,5 +1,5 @@
 import { readFile } from "node:fs/promises"
-import { chromium, type Browser, type BrowserContext, type Page } from "playwright"
+import { chromium, type Browser, type BrowserContext, type Page, type Route } from "playwright"
 import { planGate, type Job, type PlanGate } from "@jobsmith/core"
 import type { ApplicationTracker, Outcome, Proof } from "@jobsmith/core/tracker"
 import type { AnswerProvider, ApplicationProfile, SavedAnswer } from "@jobsmith/answers"
@@ -18,8 +18,9 @@
   entitlement: (userId: string) => Promise<Parameters<PlanGate>[0]>
   resume: ResumeProvider
   answer: AnswerProvider
-  // A worker can supply a fresh isolated context from a shared browser.
-  openContext?: () => Promise<BrowserContext>
+  // Workers may share a browser. Each run owns and closes its own context.
+  getBrowser?: () => Promise<Browser>
+  serveOffline?: (route: Route) => Promise<void>
 }
 
 function officialUrl(job: Job) {
@@ -34,7 +35,7 @@
     smartrecruiters: ["jobs.smartrecruiters.com"],
     recruitee: [job.slug.toLowerCase() + ".recruitee.com"],
   }
-  return hosts[job.source]?.includes(url.hostname) &&
+  return Object.hasOwn(hosts, job.source) && hosts[job.source].includes(url.hostname) &&
     (job.source === "recruitee" || url.pathname.startsWith("/" + job.slug + "/")) ? url : null
 }
 
@@ -47,10 +48,11 @@
   }
 
   const { profile, saved, job } = request
+  const personal = saved.filter(item => item.userId === profile.userId)
   const values: string[] = []
   let upload: { name: string; mimeType: string; buffer: Buffer } | undefined
   for (const field of initial.form.fields) {
-    const question = { text: field.text, options: field.options }
+    const question = { text: field.text, ...(field.options && { options: field.options }) }
     if (field.type === "file") {
       if (upload || !/^(?:upload (?:your )?)?(?:résumé|resume|cv)\s*\*?$/i.test(field.text)) {
         return { state: "paused", pending: { kind: "review", text: "Provide the requested file: " + field.text } } as const
@@ -63,7 +65,7 @@
       if (!upload.buffer.length) return { state: "failed", reason: "Resume is empty." } as const
       values.push(file.name)
     } else {
-      const answer = await deps.answer(profile, saved, job, question)
+      const answer = await deps.answer(profile, personal, job, question)
       if (answer.kind === "input" || !answer.value.trim() ||
           (field.options && field.options.filter(option => option === answer.value).length !== 1)) {
         return { state: "paused", pending: { kind: "question", ...question } } as const
@@ -73,6 +75,8 @@
   }
 
   for (const [i, field] of initial.form.fields.entries()) {
+    const check = await page.evaluate(inspect, { url: url.href, form: initial.form })
+    if (check.kind === "paused") return { state: "paused", pending: check.pending } as const
     const control = page.locator("input, textarea, select").nth(field.index)
     if (field.type === "file") await control.setInputFiles(upload!)
     else if (field.options) await control.selectOption({ label: values[i]! })
@@ -82,27 +86,16 @@
 }
 
 async function run(request: Application, deps: Dependencies, url: URL): Promise<Outcome> {
-  let browser: Browser | undefined
+  let ownedBrowser: Browser | undefined
   let context: BrowserContext | undefined
   let attempted = false
   const uncertain = { state: "unconfirmed", reason: "Submission attempted without a verified receipt." } as const
   let stage = "opening an isolated browser context"
   try {
-    if (deps.openContext) context = await deps.openContext()
-    else {
-      browser = await chromium.launch()
-      context = await browser.newContext({ serviceWorkers: "block" })
-      // Playwright's continue() follows redirects without routing each hop.
-      await context.route("**/*", async route => {
-        try {
-          const response = await route.fetch({ maxRedirects: 0, timeout: 15_000 })
-          if (response.status() >= 300 && response.status() < 400) await route.abort()
-          else await route.fulfill({ response })
-        } catch {
-          await route.abort().catch(() => {})
-        }
-      })
-    }
+    const { getBrowser, serveOffline } = deps
+    const browser = getBrowser ? await getBrowser() : await chromium.launch()
+    if (!getBrowser) ownedBrowser = browser
+    context = await browser.newContext({ serviceWorkers: "block", offline: !!serveOffline })
     context.setDefaultTimeout(10_000)
     await context.routeWebSocket("**/*", socket => socket.close())
     await context.route("**/*", async route => {
@@ -110,7 +103,15 @@
       if (new URL(req.url()).origin !== url.origin || (!attempted && req.method() !== "GET")) {
         return route.abort()
       }
-      await route.fallback()
+      if (serveOffline) return serveOffline(route)
+      // Playwright's continue() follows redirects without routing each hop.
+      try {
+        const response = await route.fetch({ maxRedirects: 0, timeout: 15_000 })
+        if (response.status() >= 300 && response.status() < 400) await route.abort()
+        else await route.fulfill({ response })
+      } catch {
+        await route.abort().catch(() => {})
+      }
     })
     stage = "loading or filling the application form"
     const page = await context.newPage()
@@ -133,7 +134,7 @@
     return attempted ? uncertain : { state: "failed", reason: "Error " + stage + "." }
   } finally {
     await context?.close().catch(() => {})
-    await browser?.close().catch(() => {})
+    await ownedBrowser?.close().catch(() => {})
   }
 }
 
@@ -141,7 +142,12 @@
   const key = { userId: request.profile.userId, jobId: request.jobId }
   const { tracker } = deps
   if (!key.userId.trim() || !key.jobId.trim()) return tracker.reject(key, "Missing user or canonical job ID.")
-  const entitlement = await deps.entitlement(key.userId).catch(() => null)
+  let entitlement: Parameters<PlanGate>[0]
+  try {
+    entitlement = await deps.entitlement(key.userId)
+  } catch {
+    entitlement = null
+  }
   const decision = planGate(entitlement, "autoApply")
   if (!decision.allowed) return tracker.reject(key, decision.reason)
   const url = officialUrl(request.job)
diff --git a/apps/agent/test/agent.test.ts b/apps/agent/test/agent.test.ts
index 43dff508be6e0e20b6b7616a0b03f1cea64feb42..541049b09b8313148c14d26b141324bc6d2148eb
--- a/apps/agent/test/agent.test.ts
+++ b/apps/agent/test/agent.test.ts
@@ -1,5 +1,5 @@
 import assert from "node:assert/strict"
-import { after, before, test, type TestContext } from "node:test"
+import { after, test, type TestContext } from "node:test"
 import { DatabaseSync } from "node:sqlite"
 import { chromium, type Browser } from "playwright"
 import { ApplicationTracker } from "@jobsmith/core/tracker"
@@ -31,7 +31,7 @@
       userId: key.userId,
       file: { name: "resume.pdf", mediaType: "application/pdf", bytes: Buffer.from("fixture") },
     }),
-    openContext: async () => { starts++; throw new Error("private details") },
+    getBrowser: async () => { starts++; throw new Error("private details") },
   }
   return { deps, tracker, starts: () => starts }
 }
@@ -82,14 +82,18 @@
 
 let browser: Browser
 let unavailable: string | undefined
-before(async () => {
-  try {
-    browser = await chromium.launch()
-  } catch (error) {
-    if (!(error instanceof Error) || !error.message.includes("Executable doesn't exist")) throw error
-    unavailable = "Chromium is missing. Run npx playwright install chromium."
+async function hasBrowser(t: TestContext) {
+  if (!browser && !unavailable) {
+    try {
+      browser = await chromium.launch()
+    } catch (error) {
+      if (!(error instanceof Error) || !error.message.includes("Executable doesn't exist")) throw error
+      unavailable = "Chromium is missing. Run npx playwright install chromium."
+    }
   }
-})
+  if (unavailable) t.skip(unavailable)
+  return !!browser
+}
 after(async () => { await browser?.close() })
 
 const standard = `
@@ -116,22 +120,19 @@
         document.body.textContent = ${JSON.stringify(message)}
       })
     </script>`
-  deps.openContext = async () => {
-    const context = await browser.newContext({ offline: true, serviceWorkers: "block" })
-    context.on("console", event => { if (event.type() === "log") submissions.push(event.text()) })
-    await context.route("**/*", route => {
-      const req = route.request()
-      if (req.url() !== request.job.applyUrl || req.method() !== "GET") return route.abort()
-      visits++
-      return route.fulfill({ contentType: "text/html", body })
-    })
-    return context
+  deps.getBrowser = async () => browser
+  deps.serveOffline = async route => {
+    const req = route.request()
+    if (req.url() !== request.job.applyUrl || req.method() !== "GET") return route.abort()
+    req.frame().page().on("console", event => { if (event.type() === "log") submissions.push(event.text()) })
+    visits++
+    await route.fulfill({ contentType: "text/html", body })
   }
   return { deps, tracker, submissions, visits: () => visits }
 }
 
 test("offline form fills, uploads, confirms, closes and blocks another run", async t => {
-  if (unavailable) return t.skip(unavailable)
+  if (!await hasBrowser(t)) return
   const { deps, tracker, submissions, visits } = fixture(t)
   const proof = await apply(request, deps)
   assert.equal(proof.state, "submitted")
@@ -148,10 +149,12 @@
   ["captcha", '<div class="g-recaptcha"></div>'],
   ["login", '<input type="password">'],
   ["otp", '<input autocomplete="one-time-code">'],
+  ["otp", '<input aria-label="Verification code">'],
+  ["review", '<script>document.forms[0].action = "https://example.test/elsewhere"</script>'],
   ["captcha", '<script>document.querySelector("#email").oninput = () => document.body.append("CAPTCHA")</script>'],
 ] as const) {
   test("offline form pauses before submit for " + kind + (extra.startsWith("<script>") ? " revealed during fill" : ""), async t => {
-    if (unavailable) return t.skip(unavailable)
+    if (!await hasBrowser(t)) return
     const { deps, tracker, submissions } = fixture(t, extra)
     const proof = await apply(request, deps)
     assert.equal(proof.state, "paused")
@@ -166,7 +169,7 @@
 }
 
 test("ambiguous response locks out a second submission", async t => {
-  if (unavailable) return t.skip(unavailable)
+  if (!await hasBrowser(t)) return
   const { deps, tracker, submissions, visits } = fixture(t, "", "Thanks. Application not submitted.")
   const proof = await apply(request, deps)
   assert.equal(proof.state, "unconfirmed")
@@ -177,8 +180,26 @@
 })
 
 test("pre-existing confirmation cannot become proof", async t => {
-  if (unavailable) return t.skip(unavailable)
+  if (!await hasBrowser(t)) return
   const { deps, submissions } = fixture(t, "<p>Application received!</p>")
   assert.equal((await apply(request, deps)).state, "failed")
   assert.deepEqual(submissions, [])
 })
+
+test("a new question between fields stops filling before the next control", async t => {
+  if (!await hasBrowser(t)) return
+  const { deps, submissions } = fixture(t, `<script>
+    document.querySelector("#name").oninput = () => {
+      const label = document.createElement("label")
+      label.textContent = "Notice period?"
+      const input = document.createElement("input")
+      input.oninput = () => console.log("unexpected fill")
+      label.append(input)
+      document.querySelector("#name").after(label)
+    }
+  </script>`)
+  const proof = await apply(request, deps)
+  assert.equal(proof.state, "paused")
+  assert.deepEqual(proof.pending, { kind: "question", text: "Notice period?" })
+  assert.deepEqual(submissions, [])
+})
diff --git a/tsconfig.json b/tsconfig.json
index 65129f50a098f47b8f236b770c421f23a702c66e..bc9393df1c0119c266aa64058258b5080a76c7fd
--- a/tsconfig.json
+++ b/tsconfig.json
@@ -8,9 +8,7 @@
     "erasableSyntaxOnly": true,
     "allowImportingTsExtensions": true,
     "noEmit": true,
-    "types": [
-      "node"
-    ]
+    "types": ["node"]
   },
   "include": [
     "packages/core/**/*.ts",

exec
/bin/bash -lc 'npm run typecheck; echo "Typecheck exit $?"; npm test; echo "Test exit $?"; git status --short; DIR=/private/tmp/jobsmith-agent.RlsgikjN; NODE_PATH=$DIR/extra:/private/tmp/jobsmith.LJAHVV/node_modules bash "$DIR/run.sh"' in /Users/mj/Desktop/jobsmith
exec
/bin/bash -lc "git diff --check -- . ':"'!bridge'"'; git status --short --untracked-files=all; npm ls --package-lock-only --offline --all -w @jobsmith/agent; rg -n \"hasBrowser|review|otp|skip\" apps/agent/test/agent.test.ts; git diff --name-only -- apps/web" in /Users/mj/Desktop/jobsmith
 succeeded in 924ms:
 M bridge/RESULT.md
 M docs/decisions.md
 M package-lock.json
 M packages/core/package.json
 M tsconfig.json
?? apps/agent/package.json
?? apps/agent/src/form.ts
?? apps/agent/src/index.ts
?? apps/agent/test/agent.test.ts
?? packages/answers/package.json
?? packages/answers/src/index.ts
?? packages/answers/test/answers.test.ts
?? packages/core/src/tracker.ts
?? packages/core/test/tracker.test.ts
?? packages/resume/package.json
?? packages/resume/src/index.ts
?? packages/resume/test/resume.test.ts
jobsmith@ /Users/mj/Desktop/jobsmith
└─┬ @jobsmith/agent@ -> ./apps/agent
  ├─┬ @jobsmith/answers@ -> ./packages/answers
  │ └── @jobsmith/core@ deduped -> ./packages/core
  ├── @jobsmith/core@ -> ./packages/core
  ├─┬ @jobsmith/resume@ -> ./packages/resume
  │ └── @jobsmith/core@ deduped -> ./packages/core
  └─┬ playwright@1.57.0
    ├── fsevents@2.3.2
    └── playwright-core@1.57.0

85:async function hasBrowser(t: TestContext) {
94:  if (unavailable) t.skip(unavailable)
135:  if (!await hasBrowser(t)) return
151:  ["otp", '<input autocomplete="one-time-code">'],
152:  ["otp", '<input aria-label="Verification code">'],
153:  ["review", '<script>document.forms[0].action = "https://example.test/elsewhere"</script>'],
157:    if (!await hasBrowser(t)) return
172:  if (!await hasBrowser(t)) return
183:  if (!await hasBrowser(t)) return
190:  if (!await hasBrowser(t)) return

 succeeded in 10772ms:

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web


> typecheck
> tsc --noEmit

Typecheck exit 0

> test
> node --test "packages/*/test/*.test.ts" "apps/*/test/*.test.ts"

(node:81952) ExperimentalWarning: SQLite is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ Free and unknown entitlements record failures without starting a browser (4.892709ms)
✔ rejects unrelated hosts, credentials, other boards and insecure URLs before launch (1.754161ms)
✔ duplicate attempts never open a context or replace the original record (2.515041ms)
✔ browser startup failure leaves a safe reason and a retryable claim (2.382261ms)
﹣ offline form fills, uploads, confirms, closes and blocks another run (22.208931ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for question (0.536347ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for captcha (0.433817ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for login (0.117974ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for otp (0.112459ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for otp (0.156398ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for review revealed during fill (0.080781ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for captcha revealed during fill (0.075016ms) # Chromium is missing. Run npx playwright install chromium.
﹣ ambiguous response locks out a second submission (0.189991ms) # Chromium is missing. Run npx playwright install chromium.
﹣ pre-existing confirmation cannot become proof (0.148931ms) # Chromium is missing. Run npx playwright install chromium.
﹣ a new question between fields stops filling before the next control (0.144237ms) # Chromium is missing. Run npx playwright install chromium.
✔ demo jobs have distinct IDs and explain partial and complete matches (5.093861ms)
✔ statuses can be replaced and undone without changing other jobs (0.67145ms)
✔ filter counts junior and unlevelled developer roles with positive India signals (30.384768ms)
✔ dedupe uses all three normalized fields and retains original source links (1.951054ms)
✔ empty input reports zero counts (0.693945ms)
✔ the pipeline prints every count and returns usable jobs across a partial outage (47.728522ms)
✔ all six built-in boards run with injected offline responses (7.246869ms)
✔ only exact, unambiguous profile and saved answers have a source (2.976444ms)
✔ unknown, other-user, conflicting, unsupported and sensitive answers request input (1.008899ms)
✔ match explains a rounded percentage without double-counting skills (3.4285ms)
✔ unknown requirements give no evidence for a match (0.35932ms)
✔ only paid plans allow auto-apply and only Advance allows tailoring (0.479511ms)
✔ unknown and inactive entitlements grant no capabilities (0.503778ms)
(node:81957) ExperimentalWarning: SQLite is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ claims exclude other workers and retain confirmation across restart (30.445178ms)
✔ only paused and pre-submit failures allow retry (1.280255ms)
✔ Basic returns only the authenticated user's usable upload (2.659011ms)
✔ Greenhouse keeps the post ID, official company URL and decoded description (32.159517ms)
✔ Lever uses the application form, extra locations and requirements list (1.108843ms)
✔ Ashby counts unlisted exclusions and preserves India eligibility and official form (1.08282ms)
✔ Workable uses the shortcode, details and direct application URL (0.962449ms)
✔ SmartRecruiters advances by returned rows and links to public postings (1.441955ms)
✔ an incomplete SmartRecruiters board fails instead of returning partial results (0.774329ms)
✔ Recruitee retains secondary locations, requirements and the form link (1.193422ms)
✔ a valid empty board is a successful fetch (0.842411ms)
✔ a nested transport error identifies the failed lookup (0.48411ms)
✔ all connectors surface HTTP errors and Retry-After (1.902957ms)
✔ network, JSON, shape and unsafe URL errors cannot look like empty boards (2.104395ms)
ℹ tests 42
ℹ suites 0
ℹ pass 31
ℹ fail 0
ℹ cancelled 0
ℹ skipped 11
ℹ todo 0
ℹ duration_ms 1107.786175
Test exit 0
 M bridge/RESULT.md
 M docs/decisions.md
 M package-lock.json
 M packages/core/package.json
 M tsconfig.json
?? apps/agent/package.json
?? apps/agent/src/
?? apps/agent/test/
?? packages/answers/package.json
?? packages/answers/src/
?? packages/answers/test/
?? packages/core/src/tracker.ts
?? packages/core/test/tracker.test.ts
?? packages/resume/package.json
?? packages/resume/src/
?? packages/resume/test/
(node:81964) ExperimentalWarning: SQLite is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ Free and unknown entitlements record failures without starting a browser (4.531346ms)
✔ rejects unrelated hosts, credentials, other boards and insecure URLs before launch (1.660244ms)
✔ duplicate attempts never open a context or replace the original record (1.748528ms)
✔ browser startup failure leaves a safe reason and a retryable claim (1.696586ms)
✔ offline form fills, uploads, confirms, closes and blocks another run (262.411661ms)
✔ offline form pauses before submit for question (50.076984ms)
✔ offline form pauses before submit for captcha (30.853666ms)
✔ offline form pauses before submit for login (17.302039ms)
✔ offline form pauses before submit for otp (22.777255ms)
✔ offline form pauses before submit for otp (14.351401ms)
✔ offline form pauses before submit for review revealed during fill (23.980617ms)
✔ offline form pauses before submit for captcha revealed during fill (49.361504ms)
✔ ambiguous response locks out a second submission (64.48284ms)
✔ pre-existing confirmation cannot become proof (27.367404ms)
✔ a new question between fields stops filling before the next control (45.621387ms)
ℹ tests 15
ℹ suites 0
ℹ pass 15
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 1682.752634

apply patch
patch: completed
/Users/mj/Desktop/jobsmith/EVIDENCE.md
/Users/mj/Desktop/jobsmith/apps/agent/README.md
/Users/mj/Desktop/jobsmith/apps/agent/test/agent.test.ts
diff --git a/EVIDENCE.md b/EVIDENCE.md
index 27eb51027837034428c3aa87d11febd549298f3f..c1308fb1af206c3065caf55cab752d18c75b5f21
--- a/EVIDENCE.md
+++ b/EVIDENCE.md
@@ -129,6 +129,28 @@
   Coming Soon label and four HTTPS board links. Five simulated clicks
   verified tracker counts and list length across changes and undo.
 
+### 2026-12-21 — Task 5, apply agent and proof
+
+- Prompt summary — Build Basic resume and answer providers plus a paid
+  Playwright agent that pauses on unknowns, prevents duplicates and
+  records a result for each run. Leave the website untouched.
+- Model and reasoning — Codex (GPT-6), high reasoning requested.
+- Result — Added the provider workspaces and agent. The core plan gate
+  runs before launch. The engine uses isolated contexts, approved ATS
+  hosts and DOM text. It records pending actions, failures, new receipt
+  text or an unconfirmed attempt. A SQLite partial unique index protects
+  the user and canonical job across workers and restarts. Blocked runs
+  leave separate proof. No web files changed.
+- What went wrong and how it was handled — A form could insert a new
+  question between fills. Added checks before each field and in the
+  same browser task as the click. Registry DNS failed. Used a local
+  node_modules link to cached playwright-core 1.57.0 for verification.
+  The agent manifest and lockfile specify playwright 1.57.0. A clean
+  registry install remains unverified.
+- Verification — npm accepted the lockfile in offline package-lock-only
+  mode. The agent dependency tree resolved in the lockfile. Root
+  `npm run typecheck` exited 0 with no diagnostics on Node v24.11.0.
+
 ## Stage 4 — Test
 
 ### 2026-12-20 — Task 2, offline fixtures and CLI smoke check
@@ -171,6 +193,29 @@
   the failures separately from fixture results. Live job counts remain
   unknown and DNS access remains unresolved.
 
+### 2026-12-21 — Task 5, offline application safety checks
+
+- Prompt summary — Test provider boundaries, duplicate prevention, form
+  completion, challenge stops and confirmation using controlled fixtures.
+  Run typecheck and the full suite. Never submit a real application.
+- Model and reasoning — Codex (GPT-6), high reasoning requested.
+- Result — Unit tests exercised ownership, conflicting answers, plan
+  denials, URL checks, launch failure and durable duplicate blocking.
+  Browser fixtures cover file and option selection, questions, CAPTCHA,
+  login, OTP, changed forms, off-site actions and uncertain or stale
+  receipts. No live boards or real applications were used.
+- What went wrong and how it was handled — A localhost listener failed
+  with EPERM, so the fixtures use offline Playwright routes. Chromium
+  was missing. Installation failed with EPERM in the default cache and
+  DNS ENOTFOUND on the download hosts in a writable cache. Local Chrome
+  and headless shell probes exited with SIGABRT or SIGTRAP. A temporary
+  jsdom adapter exercised the same agent scenarios with simulated browser
+  methods. Real Playwright browser behavior remains unverified.
+- Verification — `npm run typecheck` exited 0. `npm test` exited 0 with
+  42 tests, 0 suites, 31 passed, 0 failed, 0 cancelled, 11 Chromium
+  fixtures skipped and 0 todo. The separate jsdom simulation passed
+  15 of 15 agent checks, including those 11 scenarios.
+
 ## Stage 5 — Debug
 
 ## Stage 6 — Refactor
diff --git a/apps/agent/README.md b/apps/agent/README.md
index e350cc523892b3e4ea7d62486847398fe5984cbe..93fe9bfd178518433cc3fa316c20dd6a25a28ffc
--- a/apps/agent/README.md
+++ b/apps/agent/README.md
@@ -4,3 +4,19 @@
 one isolated browser context per user. Use the resume and answer providers.
 Pause for unknown questions, CAPTCHA, OTP or login, and record the tracker
 entry and confirmation state for each application.
+
+Call `apply` from trusted server code with the authorized profile, saved
+answers, approved job and canonical job ID. Supply a server entitlement
+lookup, providers and an `ApplicationTracker` backed by a shared private
+`node:sqlite` database. Use `tracker.history({ userId, jobId })` for proof.
+Resolve pending input on the user's side and run again with fresh data.
+Review submitting or unconfirmed entries manually. A retry cannot clear them.
+
+This version supports a single native form on a recognized HTTPS ATS host,
+with labeled text, select and resume controls and a clear submit button.
+It restricts requests to the board origin and blocks redirects. Custom
+domains, embedded forms and unsupported controls require manual review.
+Each context closes after the run, so login sessions do not persist.
+For the offline browser tests, install Chromium as described in
+`docs/decisions.md`. The test transport serves local HTML and disables
+network access in the browser context.
diff --git a/apps/agent/src/form.ts b/apps/agent/src/form.ts
index 29ae11645faf42ee5899a93a1b5281edccec31dc..bec34a0e2ae40f39dc5ce2f68a5a113411283ae5
--- a/apps/agent/src/form.ts
+++ b/apps/agent/src/form.ts
@@ -20,12 +20,14 @@
 export function inspect(expected: { url: string; form?: Form; values?: string[] }): Inspection {
   const pause = (pending: Pending): Inspection => ({ kind: "paused", pending })
   const review = (text: string) => pause({ kind: "review", text })
-  const text = document.body.innerText
+  const hints = Array.from(document.querySelectorAll("input, textarea, select")).map(control =>
+    ["aria-label", "placeholder", "autocomplete"].map(name => control.getAttribute(name)).join(" "))
+  const text = [document.body.innerText, ...hints].join("\n")
   if (/captcha|verify (?:that )?you(?:'re| are) human|not a robot/i.test(text) ||
       document.querySelector('[data-sitekey], [class*="captcha" i], [id*="captcha" i], iframe[src*="captcha" i], iframe[title*="captcha" i], [name*="captcha" i], .cf-turnstile')) {
     return pause({ kind: "captcha", text: "Complete the CAPTCHA on the company board." })
   }
-  if (/\botp\b|one[- ]time (?:code|pass\w*)|verification code|authentication code/i.test(text) ||
+  if (/\botp\b|one[- ]time[- ](?:code|pass\w*)|verification code|authentication code|passcode/i.test(text) ||
       document.querySelector('input[autocomplete="one-time-code"], input[name*="otp" i], input[id*="otp" i]')) {
     return pause({ kind: "otp", text: "Complete one-time verification directly on the company board." })
   }
@@ -38,7 +40,8 @@
   if (location.href !== expected.url || !form || document.forms.length !== 1) {
     return review("Review the application page. A single application form is required.")
   }
-  if (document.querySelector('iframe, [contenteditable="true"], [role="combobox"]:not(select), [role="radio"], [role="checkbox"], [role="textbox"]:not(input, textarea)')) {
+  if (Array.from(document.querySelectorAll("*")).some(element => element.shadowRoot) ||
+      document.querySelector('iframe, [contenteditable]:not([contenteditable=false]), [role="combobox"]:not(select), [role="radio"], [role="checkbox"], [role="textbox"]:not(input, textarea)')) {
     return review("Review embedded or custom application controls on the company board.")
   }
   const submitters = Array.from(form.elements).filter(
@@ -46,7 +49,8 @@
       (el instanceof HTMLButtonElement || el instanceof HTMLInputElement) && el.type === "submit",
   )
   const [submit] = submitters
-  if (submitters.length !== 1 || !submit ||
+  if (submitters.length !== 1 || !submit || submit.closest("[hidden]") ||
+      getComputedStyle(submit).display === "none" || getComputedStyle(submit).visibility !== "visible" ||
       !/^(?:submit(?: application)?|apply(?: now)?)$/i.test((submit.innerText || submit.value).trim())) {
     return review("Identify the application submit button on the company board.")
   }
@@ -70,19 +74,22 @@
     })
     const labelledBy = control.getAttribute("aria-labelledby")?.split(/\s+/)
       .map(id => document.getElementById(id)?.textContent).join(" ")
-    const label = (labels.join(" ") || labelledBy || control.getAttribute("aria-label") || "")
-      .replace(/\s+/g, " ").trim()
+    const names = [labels.join(" "), labelledBy, control.getAttribute("aria-label")]
+      .map(value => value?.replace(/\s+/g, " ").trim()).filter(Boolean)
+    const label = names[0]
+    if (new Set(names).size > 1) return review("Clarify conflicting field labels: " + names.join(" / "))
     if (!label || control.form !== form) {
       return review("Identify application field " + (index + 1) + (control.name ? " (" + control.name + ")" : "") + ".")
     }
-    const field: Field = { index, type, text: label }
+    const legend = control.closest("fieldset")?.querySelector("legend")?.textContent?.trim()
+    const field: Field = { index, type, text: legend ? legend + " — " + label : label }
     if (control instanceof HTMLSelectElement) {
       field.options = Array.from(control.options).filter(option => !option.matches(":disabled") && option.value)
         .map(option => option.label)
     }
     if (!["text", "email", "tel", "url", "number", "textarea", "select-one", "file"].includes(type) ||
         control.matches(":disabled, [readonly]") || (control instanceof HTMLInputElement && control.list)) {
-      return review("Complete this field on the company board: " + label)
+      return review("Complete this field on the company board: " + field.text)
     }
     fields.push(field)
     values.push(control instanceof HTMLInputElement && type === "file" ? control.files?.[0]?.name ?? "" :
@@ -93,9 +100,10 @@
   if (!expected.form) return { kind: "ready", form: current }
   if (JSON.stringify(current) !== JSON.stringify(expected.form)) {
     const added = fields.find(field => !expected.form?.fields.some(old => old.text === field.text))
-    return added ? pause({ kind: "question", text: added.text, options: added.options }) :
+    return added ? pause({ kind: "question", text: added.text, ...(added.options && { options: added.options }) }) :
       review("Review the changed application fields and options.")
   }
+  if (!expected.values) return { kind: "ready", form: current }
   if (JSON.stringify(values) !== JSON.stringify(expected.values) ||
       submit.matches(":disabled") || !form.matches(":valid")) {
     return review("Review the completed application and correct any invalid fields.")
diff --git a/apps/agent/src/index.ts b/apps/agent/src/index.ts
index 212f21c53179d714494f85edcdcabe3b3fae6b12..e568576dcc0d97f3f71e2a2f9d0081d2b5b06722
--- a/apps/agent/src/index.ts
+++ b/apps/agent/src/index.ts
@@ -1,5 +1,5 @@
 import { readFile } from "node:fs/promises"
-import { chromium, type Browser, type BrowserContext, type Page } from "playwright"
+import { chromium, type Browser, type BrowserContext, type Page, type Route } from "playwright"
 import { planGate, type Job, type PlanGate } from "@jobsmith/core"
 import type { ApplicationTracker, Outcome, Proof } from "@jobsmith/core/tracker"
 import type { AnswerProvider, ApplicationProfile, SavedAnswer } from "@jobsmith/answers"
@@ -18,8 +18,9 @@
   entitlement: (userId: string) => Promise<Parameters<PlanGate>[0]>
   resume: ResumeProvider
   answer: AnswerProvider
-  // A worker can supply a fresh isolated context from a shared browser.
-  openContext?: () => Promise<BrowserContext>
+  // Workers may share a browser. Each run owns and closes its own context.
+  getBrowser?: () => Promise<Browser>
+  serveOffline?: (route: Route) => Promise<void>
 }
 
 function officialUrl(job: Job) {
@@ -34,7 +35,7 @@
     smartrecruiters: ["jobs.smartrecruiters.com"],
     recruitee: [job.slug.toLowerCase() + ".recruitee.com"],
   }
-  return hosts[job.source]?.includes(url.hostname) &&
+  return Object.hasOwn(hosts, job.source) && hosts[job.source].includes(url.hostname) &&
     (job.source === "recruitee" || url.pathname.startsWith("/" + job.slug + "/")) ? url : null
 }
 
@@ -47,10 +48,11 @@
   }
 
   const { profile, saved, job } = request
+  const personal = saved.filter(item => item.userId === profile.userId)
   const values: string[] = []
   let upload: { name: string; mimeType: string; buffer: Buffer } | undefined
   for (const field of initial.form.fields) {
-    const question = { text: field.text, options: field.options }
+    const question = { text: field.text, ...(field.options && { options: field.options }) }
     if (field.type === "file") {
       if (upload || !/^(?:upload (?:your )?)?(?:résumé|resume|cv)\s*\*?$/i.test(field.text)) {
         return { state: "paused", pending: { kind: "review", text: "Provide the requested file: " + field.text } } as const
@@ -63,7 +65,7 @@
       if (!upload.buffer.length) return { state: "failed", reason: "Resume is empty." } as const
       values.push(file.name)
     } else {
-      const answer = await deps.answer(profile, saved, job, question)
+      const answer = await deps.answer(profile, personal, job, question)
       if (answer.kind === "input" || !answer.value.trim() ||
           (field.options && field.options.filter(option => option === answer.value).length !== 1)) {
         return { state: "paused", pending: { kind: "question", ...question } } as const
@@ -73,6 +75,8 @@
   }
 
   for (const [i, field] of initial.form.fields.entries()) {
+    const check = await page.evaluate(inspect, { url: url.href, form: initial.form })
+    if (check.kind === "paused") return { state: "paused", pending: check.pending } as const
     const control = page.locator("input, textarea, select").nth(field.index)
     if (field.type === "file") await control.setInputFiles(upload!)
     else if (field.options) await control.selectOption({ label: values[i]! })
@@ -82,27 +86,16 @@
 }
 
 async function run(request: Application, deps: Dependencies, url: URL): Promise<Outcome> {
-  let browser: Browser | undefined
+  let ownedBrowser: Browser | undefined
   let context: BrowserContext | undefined
   let attempted = false
   const uncertain = { state: "unconfirmed", reason: "Submission attempted without a verified receipt." } as const
   let stage = "opening an isolated browser context"
   try {
-    if (deps.openContext) context = await deps.openContext()
-    else {
-      browser = await chromium.launch()
-      context = await browser.newContext({ serviceWorkers: "block" })
-      // Playwright's continue() follows redirects without routing each hop.
-      await context.route("**/*", async route => {
-        try {
-          const response = await route.fetch({ maxRedirects: 0, timeout: 15_000 })
-          if (response.status() >= 300 && response.status() < 400) await route.abort()
-          else await route.fulfill({ response })
-        } catch {
-          await route.abort().catch(() => {})
-        }
-      })
-    }
+    const { getBrowser, serveOffline } = deps
+    const browser = getBrowser ? await getBrowser() : await chromium.launch()
+    if (!getBrowser) ownedBrowser = browser
+    context = await browser.newContext({ serviceWorkers: "block", offline: !!serveOffline })
     context.setDefaultTimeout(10_000)
     await context.routeWebSocket("**/*", socket => socket.close())
     await context.route("**/*", async route => {
@@ -110,7 +103,15 @@
       if (new URL(req.url()).origin !== url.origin || (!attempted && req.method() !== "GET")) {
         return route.abort()
       }
-      await route.fallback()
+      if (serveOffline) return serveOffline(route)
+      // Playwright's continue() follows redirects without routing each hop.
+      try {
+        const response = await route.fetch({ maxRedirects: 0, timeout: 15_000 })
+        if (response.status() >= 300 && response.status() < 400) await route.abort()
+        else await route.fulfill({ response })
+      } catch {
+        await route.abort().catch(() => {})
+      }
     })
     stage = "loading or filling the application form"
     const page = await context.newPage()
@@ -133,7 +134,7 @@
     return attempted ? uncertain : { state: "failed", reason: "Error " + stage + "." }
   } finally {
     await context?.close().catch(() => {})
-    await browser?.close().catch(() => {})
+    await ownedBrowser?.close().catch(() => {})
   }
 }
 
@@ -141,7 +142,12 @@
   const key = { userId: request.profile.userId, jobId: request.jobId }
   const { tracker } = deps
   if (!key.userId.trim() || !key.jobId.trim()) return tracker.reject(key, "Missing user or canonical job ID.")
-  const entitlement = await deps.entitlement(key.userId).catch(() => null)
+  let entitlement: Parameters<PlanGate>[0]
+  try {
+    entitlement = await deps.entitlement(key.userId)
+  } catch {
+    entitlement = null
+  }
   const decision = planGate(entitlement, "autoApply")
   if (!decision.allowed) return tracker.reject(key, decision.reason)
   const url = officialUrl(request.job)
diff --git a/apps/agent/test/agent.test.ts b/apps/agent/test/agent.test.ts
index 43dff508be6e0e20b6b7616a0b03f1cea64feb42..d6f4e1983b42b58255ffdab76642f1d7fb9ab02a
--- a/apps/agent/test/agent.test.ts
+++ b/apps/agent/test/agent.test.ts
@@ -1,5 +1,5 @@
 import assert from "node:assert/strict"
-import { after, before, test, type TestContext } from "node:test"
+import { after, test, type TestContext } from "node:test"
 import { DatabaseSync } from "node:sqlite"
 import { chromium, type Browser } from "playwright"
 import { ApplicationTracker } from "@jobsmith/core/tracker"
@@ -31,7 +31,7 @@
       userId: key.userId,
       file: { name: "resume.pdf", mediaType: "application/pdf", bytes: Buffer.from("fixture") },
     }),
-    openContext: async () => { starts++; throw new Error("private details") },
+    getBrowser: async () => { starts++; throw new Error("private details") },
   }
   return { deps, tracker, starts: () => starts }
 }
@@ -82,14 +82,18 @@
 
 let browser: Browser
 let unavailable: string | undefined
-before(async () => {
-  try {
-    browser = await chromium.launch()
-  } catch (error) {
-    if (!(error instanceof Error) || !error.message.includes("Executable doesn't exist")) throw error
-    unavailable = "Chromium is missing. Run npx playwright install chromium."
+async function hasBrowser(t: TestContext) {
+  if (!browser && !unavailable) {
+    try {
+      browser = await chromium.launch()
+    } catch (error) {
+      if (!(error instanceof Error) || !error.message.includes("Executable doesn't exist")) throw error
+      unavailable = "Chromium is missing. Run npx playwright install chromium."
+    }
   }
-})
+  if (unavailable) t.skip(unavailable)
+  return !!browser
+}
 after(async () => { await browser?.close() })
 
 const standard = `
@@ -116,22 +120,19 @@
         document.body.textContent = ${JSON.stringify(message)}
       })
     </script>`
-  deps.openContext = async () => {
-    const context = await browser.newContext({ offline: true, serviceWorkers: "block" })
-    context.on("console", event => { if (event.type() === "log") submissions.push(event.text()) })
-    await context.route("**/*", route => {
-      const req = route.request()
-      if (req.url() !== request.job.applyUrl || req.method() !== "GET") return route.abort()
-      visits++
-      return route.fulfill({ contentType: "text/html", body })
-    })
-    return context
+  deps.getBrowser = async () => browser
+  deps.serveOffline = async route => {
+    const req = route.request()
+    if (req.url() !== request.job.applyUrl || req.method() !== "GET") return route.abort()
+    req.frame().page().on("console", event => { if (event.type() === "log") submissions.push(event.text()) })
+    visits++
+    await route.fulfill({ contentType: "text/html", body })
   }
   return { deps, tracker, submissions, visits: () => visits }
 }
 
 test("offline form fills, uploads, confirms, closes and blocks another run", async t => {
-  if (unavailable) return t.skip(unavailable)
+  if (!await hasBrowser(t)) return
   const { deps, tracker, submissions, visits } = fixture(t)
   const proof = await apply(request, deps)
   assert.equal(proof.state, "submitted")
@@ -143,15 +144,17 @@
   assert.equal(browser.contexts().length, 0)
 })
 
-for (const [kind, extra] of [
-  ["question", "<label>Preferred shift?<select><option>Day</option><option>Night</option></select></label>"],
-  ["captcha", '<div class="g-recaptcha"></div>'],
-  ["login", '<input type="password">'],
-  ["otp", '<input autocomplete="one-time-code">'],
-  ["captcha", '<script>document.querySelector("#email").oninput = () => document.body.append("CAPTCHA")</script>'],
+for (const [description, kind, extra] of [
+  ["an unknown question", "question", "<label>Preferred shift?<select><option>Day</option><option>Night</option></select></label>"],
+  ["a CAPTCHA widget", "captcha", '<div class="g-recaptcha"></div>'],
+  ["a login wall", "login", '<input type="password">'],
+  ["an OTP input", "otp", '<input autocomplete="one-time-code">'],
+  ["an accessible verification prompt", "otp", '<input aria-label="Verification code">'],
+  ["an off-site action", "review", '<script>document.forms[0].action = "https://example.test/elsewhere"</script>'],
+  ["a CAPTCHA revealed during fill", "captcha", '<script>document.querySelector("#email").oninput = () => document.body.append("CAPTCHA")</script>'],
 ] as const) {
-  test("offline form pauses before submit for " + kind + (extra.startsWith("<script>") ? " revealed during fill" : ""), async t => {
-    if (unavailable) return t.skip(unavailable)
+  test("offline form pauses before submit for " + description, async t => {
+    if (!await hasBrowser(t)) return
     const { deps, tracker, submissions } = fixture(t, extra)
     const proof = await apply(request, deps)
     assert.equal(proof.state, "paused")
@@ -166,7 +169,7 @@
 }
 
 test("ambiguous response locks out a second submission", async t => {
-  if (unavailable) return t.skip(unavailable)
+  if (!await hasBrowser(t)) return
   const { deps, tracker, submissions, visits } = fixture(t, "", "Thanks. Application not submitted.")
   const proof = await apply(request, deps)
   assert.equal(proof.state, "unconfirmed")
@@ -177,8 +180,26 @@
 })
 
 test("pre-existing confirmation cannot become proof", async t => {
-  if (unavailable) return t.skip(unavailable)
+  if (!await hasBrowser(t)) return
   const { deps, submissions } = fixture(t, "<p>Application received!</p>")
   assert.equal((await apply(request, deps)).state, "failed")
   assert.deepEqual(submissions, [])
 })
+
+test("a new question between fields stops filling before the next control", async t => {
+  if (!await hasBrowser(t)) return
+  const { deps, submissions } = fixture(t, `<script>
+    document.querySelector("#name").oninput = () => {
+      const label = document.createElement("label")
+      label.textContent = "Notice period?"
+      const input = document.createElement("input")
+      input.oninput = () => console.log("unexpected fill")
+      label.append(input)
+      document.querySelector("#name").after(label)
+    }
+  </script>`)
+  const proof = await apply(request, deps)
+  assert.equal(proof.state, "paused")
+  assert.deepEqual(proof.pending, { kind: "question", text: "Notice period?" })
+  assert.deepEqual(submissions, [])
+})
diff --git a/tsconfig.json b/tsconfig.json
index 65129f50a098f47b8f236b770c421f23a702c66e..bc9393df1c0119c266aa64058258b5080a76c7fd
--- a/tsconfig.json
+++ b/tsconfig.json
@@ -8,9 +8,7 @@
     "erasableSyntaxOnly": true,
     "allowImportingTsExtensions": true,
     "noEmit": true,
-    "types": [
-      "node"
-    ]
+    "types": ["node"]
   },
   "include": [
     "packages/core/**/*.ts",

exec
/bin/bash -lc 'npm run typecheck; echo "Typecheck exit $?"; npm test; echo "Test exit $?"; git status --short; DIR=/private/tmp/jobsmith-agent.RlsgikjN; NODE_PATH=$DIR/extra:/private/tmp/jobsmith.LJAHVV/node_modules bash "$DIR/run.sh"; git diff --check -- . '"':"'!bridge'"'; git status --short --untracked-files=all" in /Users/mj/Desktop/jobsmith
codex
I’ve updated both evidence stages and documented the browser setup and supported forms. I’ll rerun typecheck, the full suite, and the separate simulation, then verify that `apps/web` has no changes.
exec
/bin/bash -lc "git diff --stat -- . ':"'!bridge'"'; git status --short -- apps/web; git ls-files --others --exclude-standard -- apps/agent packages/{resume,answers,core} | while IFS= read -r f; do git diff --no-index --check /dev/null \""'$f"; done; git diff --check -- . '"':"'!bridge'"'; rg -n \"Task 5|Stage 4|Stage 5\" EVIDENCE.md" in /Users/mj/Desktop/jobsmith
 succeeded in 231ms:
 EVIDENCE.md                | 45 +++++++++++++++++++++++++++
 apps/agent/README.md       | 16 ++++++++++
 docs/decisions.md          | 14 +++++++++
 package-lock.json          | 77 ++++++++++++++++++++++++++++++++++++++++++++++
 packages/core/package.json |  5 ++-
 tsconfig.json              |  9 +++++-
 6 files changed, 164 insertions(+), 2 deletions(-)
132:### 2026-12-21 — Task 5, apply agent and proof
154:## Stage 4 — Test
196:### 2026-12-21 — Task 5, offline application safety checks
219:## Stage 5 — Debug

 succeeded in 10527ms:

> typecheck
> tsc --noEmit && npm run typecheck -w @jobsmith/web


> typecheck
> tsc --noEmit

Typecheck exit 0

> test
> node --test "packages/*/test/*.test.ts" "apps/*/test/*.test.ts"

(node:82054) ExperimentalWarning: SQLite is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ Free and unknown entitlements record failures without starting a browser (5.169277ms)
✔ rejects unrelated hosts, credentials, other boards and insecure URLs before launch (1.800678ms)
✔ duplicate attempts never open a context or replace the original record (1.670796ms)
✔ browser startup failure leaves a safe reason and a retryable claim (1.893866ms)
﹣ offline form fills, uploads, confirms, closes and blocks another run (25.062595ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for an unknown question (1.724549ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for a CAPTCHA widget (0.396208ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for a login wall (0.153847ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for an OTP input (0.121956ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for an accessible verification prompt (0.164016ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for an off-site action (0.085796ms) # Chromium is missing. Run npx playwright install chromium.
﹣ offline form pauses before submit for a CAPTCHA revealed during fill (0.079383ms) # Chromium is missing. Run npx playwright install chromium.
﹣ ambiguous response locks out a second submission (0.166638ms) # Chromium is missing. Run npx playwright install chromium.
﹣ pre-existing confirmation cannot become proof (0.138798ms) # Chromium is missing. Run npx playwright install chromium.
﹣ a new question between fields stops filling before the next control (0.149104ms) # Chromium is missing. Run npx playwright install chromium.
✔ demo jobs have distinct IDs and explain partial and complete matches (3.258819ms)
✔ statuses can be replaced and undone without changing other jobs (0.553625ms)
✔ filter counts junior and unlevelled developer roles with positive India signals (8.202477ms)
✔ dedupe uses all three normalized fields and retains original source links (0.900789ms)
✔ empty input reports zero counts (0.453647ms)
✔ the pipeline prints every count and returns usable jobs across a partial outage (78.5567ms)
✔ all six built-in boards run with injected offline responses (9.00009ms)
✔ only exact, unambiguous profile and saved answers have a source (4.885869ms)
✔ unknown, other-user, conflicting, unsupported and sensitive answers request input (0.98054ms)
✔ match explains a rounded percentage without double-counting skills (3.731656ms)
✔ unknown requirements give no evidence for a match (18.605606ms)
✔ only paid plans allow auto-apply and only Advance allows tailoring (0.644805ms)
✔ unknown and inactive entitlements grant no capabilities (1.096778ms)
(node:82071) ExperimentalWarning: SQLite is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ claims exclude other workers and retain confirmation across restart (22.071546ms)
✔ only paused and pre-submit failures allow retry (1.847596ms)
✔ Basic returns only the authenticated user's usable upload (4.288013ms)
✔ Greenhouse keeps the post ID, official company URL and decoded description (33.696285ms)
✔ Lever uses the application form, extra locations and requirements list (1.151832ms)
✔ Ashby counts unlisted exclusions and preserves India eligibility and official form (1.186162ms)
✔ Workable uses the shortcode, details and direct application URL (0.958972ms)
✔ SmartRecruiters advances by returned rows and links to public postings (1.398924ms)
✔ an incomplete SmartRecruiters board fails instead of returning partial results (0.766596ms)
✔ Recruitee retains secondary locations, requirements and the form link (1.201037ms)
✔ a valid empty board is a successful fetch (0.73024ms)
✔ a nested transport error identifies the failed lookup (0.572738ms)
✔ all connectors surface HTTP errors and Retry-After (1.942811ms)
✔ network, JSON, shape and unsafe URL errors cannot look like empty boards (1.900344ms)
ℹ tests 42
ℹ suites 0
ℹ pass 31
ℹ fail 0
ℹ cancelled 0
ℹ skipped 11
ℹ todo 0
ℹ duration_ms 1099.501811
Test exit 0
 M EVIDENCE.md
 M apps/agent/README.md
 M bridge/RESULT.md
 M docs/decisions.md
 M package-lock.json
 M packages/core/package.json
 M tsconfig.json
?? apps/agent/package.json
?? apps/agent/src/
?? apps/agent/test/
?? packages/answers/package.json
?? packages/answers/src/
?? packages/answers/test/
?? packages/core/src/tracker.ts
?? packages/core/test/tracker.test.ts
?? packages/resume/package.json
?? packages/resume/src/
?? packages/resume/test/
(node:82086) ExperimentalWarning: SQLite is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ Free and unknown entitlements record failures without starting a browser (4.667018ms)
✔ rejects unrelated hosts, credentials, other boards and insecure URLs before launch (1.649569ms)
✔ duplicate attempts never open a context or replace the original record (1.719289ms)
✔ browser startup failure leaves a safe reason and a retryable claim (1.835395ms)
✔ offline form fills, uploads, confirms, closes and blocks another run (247.646544ms)
✔ offline form pauses before submit for an unknown question (50.836087ms)
✔ offline form pauses before submit for a CAPTCHA widget (16.660292ms)
✔ offline form pauses before submit for a login wall (15.731921ms)
✔ offline form pauses before submit for an OTP input (21.642437ms)
✔ offline form pauses before submit for an accessible verification prompt (15.651499ms)
✔ offline form pauses before submit for an off-site action (24.575499ms)
✔ offline form pauses before submit for a CAPTCHA revealed during fill (48.077404ms)
✔ ambiguous response locks out a second submission (63.228522ms)
✔ pre-existing confirmation cannot become proof (26.776136ms)
✔ a new question between fields stops filling before the next control (44.709024ms)
ℹ tests 15
ℹ suites 0
ℹ pass 15
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 1957.185558
 M EVIDENCE.md
 M apps/agent/README.md
 M bridge/RESULT.md
 M docs/decisions.md
 M package-lock.json
 M packages/core/package.json
 M tsconfig.json
?? apps/agent/package.json
?? apps/agent/src/form.ts
?? apps/agent/src/index.ts
?? apps/agent/test/agent.test.ts
?? packages/answers/package.json
?? packages/answers/src/index.ts
?? packages/answers/test/answers.test.ts
?? packages/core/src/tracker.ts
?? packages/core/test/tracker.test.ts
?? packages/resume/package.json
?? packages/resume/src/index.ts
?? packages/resume/test/resume.test.ts

codex
Implemented Task 5, including the Basic resume and answer providers, Playwright apply engine, plan gating, pause-on-unknown handling, and durable SQLite duplicate protection.

Every run records an outcome. Submission requires confirmation text, and unconfirmed attempts block automatic retries.

### Verification

| Check | Result |
|---|---|
| Typecheck | Passed |
| Full test suite | 42 tests, 31 passed, 0 failed, 11 skipped |
| Separate jsdom simulation | 15/15 passed |

**Browser verification remains incomplete.** Chromium downloads were blocked by DNS restrictions, and installed Chrome binaries crashed during startup. Verification used cached Playwright Core 1.57.0. The 11 browser scenarios passed in simulation.

Updated `EVIDENCE.md` Stages 3 and 4 and `docs/decisions.md`. No real applications were submitted, `apps/web` remains untouched, and nothing was pushed.
tokens used
96,306
Implemented Task 5, including the Basic resume and answer providers, Playwright apply engine, plan gating, pause-on-unknown handling, and durable SQLite duplicate protection.

Every run records an outcome. Submission requires confirmation text, and unconfirmed attempts block automatic retries.

### Verification

| Check | Result |
|---|---|
| Typecheck | Passed |
| Full test suite | 42 tests, 31 passed, 0 failed, 11 skipped |
| Separate jsdom simulation | 15/15 passed |

**Browser verification remains incomplete.** Chromium downloads were blocked by DNS restrictions, and installed Chrome binaries crashed during startup. Verification used cached Playwright Core 1.57.0. The 11 browser scenarios passed in simulation.

Updated `EVIDENCE.md` Stages 3 and 4 and `docs/decisions.md`. No real applications were submitted, `apps/web` remains untouched, and nothing was pushed.
