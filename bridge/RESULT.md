OpenAI Codex v0.175.0
--------
workdir: /Users/mj/Desktop/jobsmith
model: gpt-6.3-astra
provider: openai
approval: never
sandbox: workspace-write [workdir, /tmp, $TMPDIR]
reasoning effort: medium
reasoning summaries: none
session id: 01a2931c-18ec-76d2-840b-0c22aa3c43f4
--------
user
# Task 3 — Remaining ATS connectors and live worker run
Reasoning-Effort: medium

Read AGENTS.md, docs/PLAN.md and EVIDENCE.md first. Follow AGENTS.md exactly.
Stage: Build + Test. One large task; make all changes in this run.

1. Add Workable, SmartRecruiters and Recruitee connectors in
   packages/sources, same SourceConnector contract and error handling as
   Greenhouse/Lever/Ashby. Public board JSON only, no key, no scraping.
2. Add fixture tests for the three new connectors (no network in tests),
   including one error case each.
3. Extend the worker slug sample to cover all six sources with real
   India-relevant company slugs, and make the worker CLI print per-source
   counts plus total fetched / after filter / after dedupe.
4. Run typecheck and the full test suite. Then run the worker live once
   if network allows; record the exact counts. If network is blocked,
   say so plainly in EVIDENCE.md, do not invent numbers.
5. Update EVIDENCE.md Stage 3 and Stage 4 with this task: date, prompt
   summary, model, reasoning level (medium), result, verification with
   exact numbers, what went wrong and the fix.

Rules: free tiers only, no secrets, no portal scraping or passwords,
no silent filtering (counts before/after), do not touch apps/web or
apps/agent. Do not push; the bridge pushes for review.
codex
I’ll read the project instructions, plan, and evidence log first, then check how the existing connectors and worker handle counts and errors.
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

## Stage 5 — Debug

## Stage 6 — Refactor

## Stage 7 — Deploy

## Stage 8 — Automate

exec
/bin/bash -lc 'git status --short; ls -R packages/sources apps/worker; cat package.json packages/sources/src/*.ts apps/worker/src/*.ts; rg -in "workable|smartrecruiters|recruitee" packages/core docs | head -40' in /Users/mj/Desktop/jobsmith
 succeeded in 544ms:
 M bridge/RESULT.md
apps/worker:
README.md
package.json
src
test

apps/worker/src:
cli.ts
jobs.ts
pipeline.ts

apps/worker/test:
worker.test.ts

packages/sources:
README.md
package.json
src
test

packages/sources/src:
ashby.ts
connector.ts
greenhouse.ts
index.ts
lever.ts

packages/sources/test:
connectors.test.ts
{
  "name": "jobsmith",
  "private": true,
  "engines": {
    "node": ">=24"
  },
  "scripts": {
    "typecheck": "tsc --noEmit",
    "test": "node --test \"packages/*/test/*.test.ts\" \"apps/worker/test/*.test.ts\"",
    "worker": "node apps/worker/src/cli.ts"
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
  url(slug: string): string
  rows(body: unknown): unknown
  normalize(row: Row): Posting | null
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
        const response = await request(api.url(board.slug), {
          signal: AbortSignal.timeout(15_000),
          redirect: "error",
        })
        if (!response.ok) {
          return {
            ok: false,
            error: "HTTP " + response.status,
            status: response.status,
            retryAfter: response.headers.get("retry-after") ?? undefined,
          }
        }
        const rows = api.rows(await response.json())
        if (!Array.isArray(rows)) throw new Error("Expected a jobs array")
        const jobs: Job[] = []
        for (const [index, row] of rows.entries()) {
          try {
            const posting = api.normalize(record(row))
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
import { runPipeline } from "./pipeline.ts"

const result = await runPipeline()
if (result.errors.length) process.exitCode = 1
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

function juniorDeveloper(title: string) {
  const role = title.replace(/\b(sde|swe)([1-9])\b/gi, "$1 $2").replace(/\s+/g, " ")
  if (!developer.test(role) && !specialty.test(role)) return false
  if (unrelated.test(role) || senior.test(role) || higherLevel.test(role)) return false
  const years = role.match(/\b(\d+)(?:\s*[-–]\s*\d+)?\s*\+?\s*(?:years?|yrs?)\b/i)
  return !years || Number(years[1]) < 3
}

export function filterJobs(input: readonly Job[]): JobList {
  const jobs = input.filter(job => inIndia(job) && juniorDeveloper(job.title))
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
import type { CompanySlug, Job, Source, SourceConnector } from "@jobsmith/core"
import { ashby, greenhouse, lever } from "@jobsmith/sources"
import { dedupeJobs, filterJobs } from "./jobs.ts"

export const sampleBoards: readonly CompanySlug[] = [
  { source: "greenhouse", slug: "razorpaysoftwareprivatelimited", company: "Razorpay" },
  { source: "lever", slug: "meesho", company: "Meesho" },
  { source: "ashby", slug: "aiprise", company: "AiPrise" },
]

export async function runPipeline(
  boards: readonly CompanySlug[] = sampleBoards,
  connectors: Record<Source, SourceConnector> = {
    greenhouse: greenhouse(), lever: lever(), ashby: ashby(),
  },
  log: (line: string) => void = console.log,
) {
  const fetched: Job[] = []
  const errors: string[] = []
  for (const board of boards) {
    const label = board.source + "/" + board.slug
    const result = await connectors[board.source].fetchJobs(board)
    if (!result.ok) {
      const retry = result.retryAfter ? " (Retry-After: " + result.retryAfter + ")" : ""
      const message = label + " failed: " + result.error + retry
      errors.push(message)
      log(message)
      continue
    }
    log(label + " returned " + result.before + ", listed " + result.after)
    fetched.push(...result.jobs)
  }

  const filtered = filterJobs(fetched)
  const unique = dedupeJobs(filtered.jobs)
  const counts = { fetched: fetched.length, afterFilter: filtered.after, afterDedupe: unique.after }
  log("Fetched: " + counts.fetched)
  log("After filter: " + counts.afterFilter)
  log("After dedupe: " + counts.afterDedupe)
  return { jobs: unique.jobs, counts, errors }
}
docs/PLAN.md:13:- The six official ATS sources are Greenhouse, Lever, Ashby, Workable,
docs/PLAN.md:14:  SmartRecruiters and Recruitee. Stage 1 also identifies Headcount Labs

exec
/bin/bash -lc 'cat packages/core/src/index.ts packages/sources/test/* apps/worker/test/*; cat packages/sources/README.md apps/worker/README.md; node -v; ls node_modules/.bin' in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
export type Source = "greenhouse" | "lever" | "ashby"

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
import type { SourceConnector } from "@jobsmith/core"
import { ashby, greenhouse, lever } from "../src/index.ts"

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
  for (const create of [greenhouse, lever, ashby]) {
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
import assert from "node:assert/strict"
import test from "node:test"
import type { CompanySlug, Job } from "@jobsmith/core"
import { match } from "@jobsmith/core"
import { ashby, greenhouse, lever } from "@jobsmith/sources"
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
  }, line => lines.push(line))
  assert.deepEqual(result.counts, { fetched: 3, afterFilter: 2, afterDedupe: 1 })
  assert.deepEqual(result.errors, ["ashby/other failed: HTTP 503"])
  assert.deepEqual(lines, [
    "greenhouse/example returned 2, listed 2", "lever/example-inc returned 1, listed 1",
    "ashby/other failed: HTTP 503", "Fetched: 3", "After filter: 2", "After dedupe: 1",
  ])
  const [first] = result.jobs
  assert.ok(first)
  assert.equal(first.alternatives[0]?.source, "lever")
  assert.deepEqual(match({ userId: "test", skills: ["java"] }, first), {
    matchedSkills: ["Java"], missingSkills: ["SQL"], score: 50,
  })
})

test("all three built-in boards run with injected offline responses", async () => {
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
  }, () => {})
  assert.deepEqual(result.counts, { fetched: 3, afterFilter: 3, afterDedupe: 3 })
  assert.deepEqual(result.errors, [])
  assert.deepEqual(result.jobs.map(row => row.source), ["greenhouse", "lever", "ashby"])
})
# Jobsmith sources

Provide one TypeScript SourceConnector per permitted source. Planned
sources include Greenhouse, Lever, Ashby, Workable, SmartRecruiters,
Recruitee, Headcount Labs and approved remote feeds. Normalize listings
and preserve source IDs and official apply links.
# Jobsmith worker

From the repository root, use Node.js 24 or newer and run `npm ci`, then
`npm run worker`. The sample reads public listings from Razorpay, Meesho
and AiPrise. It needs network access and no credentials. Run
`npm run typecheck` and `npm test` for offline verification after install.

`runPipeline(boards)` accepts a list of source, slug and company records.
It reports each board's raw and listed totals, then counts listed jobs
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
v24.11.0
tsc
tsserver

web search: 
web search: site:help.workable.com public api accounts jobs details true workable widget ...
web search: 
web search: 
web search: 
web search: 
web search: site:help.workable.com "details=true" accounts
web search: site:apply.workable.com India Chennai Chennai funding societe funding societies Rentokil initial india
web search: site:recruitee.com/o India developer Bangalore India India software engineer India
web search: site:developers.smartrecruiters.com postings totalFound limit offset SmartRecruiters
web search: 
web search: 
web search: 
web search: 
web search: 
web search: site:apply.workable.com India software developer Bengaluru cloudhire
web search: site:jobs.lever.co meesho India
web search: site:jobs.ashbyhq.com aiprise india
web search: site:job-boards.greenhouse.io Razorpay india
web search: site:jobs.smartrecruiters.com Freshworks Chennai engineer
web search: 
web search: 
codex
The existing worker already reports board counts and overall totals. I’ll add per-source totals that distinguish failed boards from empty ones, and handle SmartRecruiters pagination so the worker counts every page. Recruitee has [announced a token requirement for February 10, 2027](https://docs.recruitee.com/reference/authentication-1). I’ll keep the connector keyless and surface any access denial.
exec
/bin/bash -lc 'cat tsconfig.json; cat packages/sources/package.json; git status --short' in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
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
 M bridge/RESULT.md

web search: 
web search: https://www.workable.com/api/accounts/fioneer?details=true
codex
The connector changes are drafted. The offline fixtures cover normalization, HTTP 429 responses for all six sources, and an incomplete SmartRecruiters page that could otherwise produce a misleading total. I’ll run the full checks and then try the live worker once.
apply patch
patch: completed
/Users/mj/Desktop/jobsmith/apps/worker/README.md
/Users/mj/Desktop/jobsmith/apps/worker/src/pipeline.ts
/Users/mj/Desktop/jobsmith/apps/worker/test/worker.test.ts
/Users/mj/Desktop/jobsmith/packages/core/src/index.ts
/Users/mj/Desktop/jobsmith/packages/sources/src/connector.ts
/Users/mj/Desktop/jobsmith/packages/sources/src/index.ts
/Users/mj/Desktop/jobsmith/packages/sources/src/recruitee.ts
/Users/mj/Desktop/jobsmith/packages/sources/src/smartrecruiters.ts
/Users/mj/Desktop/jobsmith/packages/sources/src/workable.ts
/Users/mj/Desktop/jobsmith/packages/sources/test/connectors.test.ts
diff --git a/apps/worker/README.md b/apps/worker/README.md
index 35e64a8cf116fb689644df14f3d86b7238edf2c0..6aadb3fc6f826ac724329217efc0ecc89c1da835
--- a/apps/worker/README.md
+++ b/apps/worker/README.md
@@ -1,12 +1,14 @@
 # Jobsmith worker
 
 From the repository root, use Node.js 24 or newer and run `npm ci`, then
-`npm run worker`. The sample reads public listings from Razorpay, Meesho
-and AiPrise. It needs network access and no credentials. Run
+`npm run worker`. The sample reads public listings from Razorpay, Meesho,
+AiPrise, SAP Fioneer, Freshworks and TransPerfect. It needs network access
+and sends no credentials. Run
 `npm run typecheck` and `npm test` for offline verification after install.
 
 `runPipeline(boards)` accepts a list of source, slug and company records.
-It reports each board's raw and listed totals, then counts listed jobs
+It reports each board's raw and listed totals, fetched jobs and failed
+boards per source, then counts listed jobs
 fetched, jobs after filtering and jobs after deduplication. A failed board
 produces an error. The CLI finishes the other boards and exits 1 if any
 failed. Ashby direct-link-only postings stay out of public results.
diff --git a/apps/worker/src/pipeline.ts b/apps/worker/src/pipeline.ts
index a65faf079ded4eb3e980d928f55dd5ce1ab4030c..f2553dc08d519f0e31765a4fc67cda981e07e116
--- a/apps/worker/src/pipeline.ts
+++ b/apps/worker/src/pipeline.ts
@@ -1,26 +1,34 @@
 import type { CompanySlug, Job, Source, SourceConnector } from "@jobsmith/core"
-import { ashby, greenhouse, lever } from "@jobsmith/sources"
+import { ashby, greenhouse, lever, recruitee, smartrecruiters, workable } from "@jobsmith/sources"
 import { dedupeJobs, filterJobs } from "./jobs.ts"
 
 export const sampleBoards: readonly CompanySlug[] = [
   { source: "greenhouse", slug: "razorpaysoftwareprivatelimited", company: "Razorpay" },
   { source: "lever", slug: "meesho", company: "Meesho" },
   { source: "ashby", slug: "aiprise", company: "AiPrise" },
+  { source: "workable", slug: "fioneer", company: "SAP Fioneer" },
+  { source: "smartrecruiters", slug: "Freshworks", company: "Freshworks" },
+  { source: "recruitee", slug: "transperfect", company: "TransPerfect" },
 ]
 
 export async function runPipeline(
   boards: readonly CompanySlug[] = sampleBoards,
   connectors: Record<Source, SourceConnector> = {
     greenhouse: greenhouse(), lever: lever(), ashby: ashby(),
+    workable: workable(), smartrecruiters: smartrecruiters(), recruitee: recruitee(),
   },
   log: (line: string) => void = console.log,
 ) {
   const fetched: Job[] = []
   const errors: string[] = []
+  const sources = new Map<Source, { fetched: number, failed: number }>()
   for (const board of boards) {
+    const source = sources.get(board.source) ?? { fetched: 0, failed: 0 }
+    sources.set(board.source, source)
     const label = board.source + "/" + board.slug
     const result = await connectors[board.source].fetchJobs(board)
     if (!result.ok) {
+      source.failed++
       const retry = result.retryAfter ? " (Retry-After: " + result.retryAfter + ")" : ""
       const message = label + " failed: " + result.error + retry
       errors.push(message)
@@ -28,9 +36,13 @@
       continue
     }
     log(label + " returned " + result.before + ", listed " + result.after)
+    source.fetched += result.after
     fetched.push(...result.jobs)
   }
 
+  for (const [name, source] of sources) {
+    log(name + " fetched: " + source.fetched + ", failed boards: " + source.failed)
+  }
   const filtered = filterJobs(fetched)
   const unique = dedupeJobs(filtered.jobs)
   const counts = { fetched: fetched.length, afterFilter: filtered.after, afterDedupe: unique.after }
diff --git a/apps/worker/test/worker.test.ts b/apps/worker/test/worker.test.ts
index 70b717e8ce486d5ee65e5851800c37d1db58debe..000ac5b3ae7172f9e03da74e924132d3a479515b
--- a/apps/worker/test/worker.test.ts
+++ b/apps/worker/test/worker.test.ts
@@ -2,7 +2,7 @@
 import test from "node:test"
 import type { CompanySlug, Job } from "@jobsmith/core"
 import { match } from "@jobsmith/core"
-import { ashby, greenhouse, lever } from "@jobsmith/sources"
+import { ashby, greenhouse, lever, recruitee, smartrecruiters, workable } from "@jobsmith/sources"
 import { dedupeJobs, filterJobs } from "../src/jobs.ts"
 import { runPipeline } from "../src/pipeline.ts"
 
@@ -75,12 +75,15 @@
       applyUrl: "https://jobs.lever.co/example-inc/b/apply",
     }])),
     ashby: ashby(async () => new Response(null, { status: 503 })),
+    workable: workable(unused), smartrecruiters: smartrecruiters(unused), recruitee: recruitee(unused),
   }, line => lines.push(line))
   assert.deepEqual(result.counts, { fetched: 3, afterFilter: 2, afterDedupe: 1 })
   assert.deepEqual(result.errors, ["ashby/other failed: HTTP 503"])
   assert.deepEqual(lines, [
     "greenhouse/example returned 2, listed 2", "lever/example-inc returned 1, listed 1",
-    "ashby/other failed: HTTP 503", "Fetched: 3", "After filter: 2", "After dedupe: 1",
+    "ashby/other failed: HTTP 503",
+    "greenhouse fetched: 2, failed boards: 0", "lever fetched: 1, failed boards: 0",
+    "ashby fetched: 0, failed boards: 1", "Fetched: 3", "After filter: 2", "After dedupe: 1",
   ])
   const [first] = result.jobs
   assert.ok(first)
@@ -90,7 +93,12 @@
   })
 })
 
-test("all three built-in boards run with injected offline responses", async () => {
+async function unused(): Promise<Response> {
+  assert.fail("Unexpected board request")
+}
+
+test("all six built-in boards run with injected offline responses", async () => {
+  const lines: string[] = []
   const result = await runPipeline(undefined, {
     greenhouse: greenhouse(async () => Response.json({ jobs: [
       { id: 1, title: "Software Developer", location: { name: "India" }, absolute_url: job.applyUrl },
@@ -106,8 +114,19 @@
         jobUrl: "https://jobs.ashbyhq.com/example/c", applyUrl: "https://jobs.ashbyhq.com/example/c/application",
       },
     ] })),
-  }, () => {})
-  assert.deepEqual(result.counts, { fetched: 3, afterFilter: 3, afterDedupe: 3 })
+    workable: workable(async () => Response.json({ jobs: [
+      { shortcode: "d", title: job.title, location: { city: "Pune" }, url: "https://apply.workable.com/example/j/d/" },
+    ] })),
+    smartrecruiters: smartrecruiters(async () => Response.json({
+      totalFound: 1, content: [{ id: "123", name: job.title, location: { country: "in" } }],
+    })),
+    recruitee: recruitee(async () => Response.json({ offers: [
+      { id: 6, title: job.title, country: "India", careers_url: "https://example.recruitee.com/o/dev" },
+    ] })),
+  }, line => lines.push(line))
+  assert.deepEqual(result.counts, { fetched: 6, afterFilter: 6, afterDedupe: 6 })
   assert.deepEqual(result.errors, [])
-  assert.deepEqual(result.jobs.map(row => row.source), ["greenhouse", "lever", "ashby"])
+  const sources = ["greenhouse", "lever", "ashby", "workable", "smartrecruiters", "recruitee"]
+  assert.deepEqual(result.jobs.map(row => row.source), sources)
+  for (const source of sources) assert.ok(lines.includes(source + " fetched: 1, failed boards: 0"))
 })
diff --git a/packages/core/src/index.ts b/packages/core/src/index.ts
index f8bdb924efb03494515a420d1fb6974b2ec41e73..81d894c53aeb7ae767857f4d86619ee844ac5eb1
--- a/packages/core/src/index.ts
+++ b/packages/core/src/index.ts
@@ -1,4 +1,4 @@
-export type Source = "greenhouse" | "lever" | "ashby"
+export type Source = "greenhouse" | "lever" | "ashby" | "workable" | "smartrecruiters" | "recruitee"
 
 export interface CompanySlug {
   source: Source
diff --git a/packages/sources/src/connector.ts b/packages/sources/src/connector.ts
index a4767042e02bf4ac07675556e487558ebc06d6ba..b8f3b13e43e7f0523d9ee4dfab2671707dfb6804
--- a/packages/sources/src/connector.ts
+++ b/packages/sources/src/connector.ts
@@ -6,9 +6,10 @@
 
 interface BoardApi {
   source: Source
-  url(slug: string): string
+  url(slug: string, offset: number): string
   rows(body: unknown): unknown
-  normalize(row: Row): Posting | null
+  total?(body: unknown, offset: number): number
+  normalize(row: Row, slug: string): Posting | null
 }
 
 export function record(value: unknown): Row {
@@ -68,24 +69,30 @@
         return { ok: false, error: "Invalid board source or slug" }
       }
       try {
-        const response = await request(api.url(board.slug), {
-          signal: AbortSignal.timeout(15_000),
-          redirect: "error",
-        })
-        if (!response.ok) {
-          return {
-            ok: false,
-            error: "HTTP " + response.status,
-            status: response.status,
-            retryAfter: response.headers.get("retry-after") ?? undefined,
+        const rows: unknown[] = []
+        const signal = AbortSignal.timeout(15_000)
+        while (true) {
+          const response = await request(api.url(board.slug, rows.length), { signal, redirect: "error" })
+          if (!response.ok) {
+            return {
+              ok: false,
+              error: "HTTP " + response.status,
+              status: response.status,
+              retryAfter: response.headers.get("retry-after") ?? undefined,
+            }
           }
+          const body = await response.json()
+          const page = api.rows(body)
+          if (!Array.isArray(page)) throw new Error("Expected a jobs array")
+          const total = api.total?.(body, rows.length)
+          for (const row of page) rows.push(row)
+          if (total === undefined || rows.length >= total) break
+          if (!page.length) throw new Error("Incomplete board: empty page before advertised total")
         }
-        const rows = api.rows(await response.json())
-        if (!Array.isArray(rows)) throw new Error("Expected a jobs array")
         const jobs: Job[] = []
         for (const [index, row] of rows.entries()) {
           try {
-            const posting = api.normalize(record(row))
+            const posting = api.normalize(record(row), board.slug)
             if (posting) jobs.push(normalizeJob(board, posting))
           } catch (cause) {
             throw new Error("Posting " + (index + 1) + ": " + String(cause))
diff --git a/packages/sources/src/index.ts b/packages/sources/src/index.ts
index b4f5d53d37f43284689cc5456fb983e72d5603d9..600e6749cb9c9ff43ddf79037ace8fcf968a04ad
--- a/packages/sources/src/index.ts
+++ b/packages/sources/src/index.ts
@@ -1,3 +1,6 @@
 export { greenhouse } from "./greenhouse.ts"
 export { lever } from "./lever.ts"
 export { ashby } from "./ashby.ts"
+export { workable } from "./workable.ts"
+export { smartrecruiters } from "./smartrecruiters.ts"
+export { recruitee } from "./recruitee.ts"
diff --git a/packages/sources/src/recruitee.ts b/packages/sources/src/recruitee.ts
new file mode 100644
index 0000000000000000000000000000000000000000..588556cffa5624496fe50192ef355681c4011a7d
--- /dev/null
+++ b/packages/sources/src/recruitee.ts
@@ -0,0 +1,25 @@
+import { connector, locations, plainText, record, required } from "./connector.ts"
+
+export function recruitee(request: typeof fetch = fetch) {
+  return connector({
+    source: "recruitee",
+    url(slug) {
+      if (!/^[a-z0-9-]+$/i.test(slug)) throw new Error("Invalid Recruitee subdomain")
+      return "https://" + slug + ".recruitee.com/api/offers"
+    },
+    rows: body => record(body).offers,
+    normalize(row) {
+      const other = row.locations ?? []
+      if (!Array.isArray(other)) throw new Error("Invalid offer locations")
+      const places = [row, ...other.map(record)]
+      return {
+        externalId: Number.isSafeInteger(row.id) ? String(row.id) : required(row.id, "id"),
+        title: required(row.title, "title"),
+        ...locations(places.map(place => place.city ?? place.location),
+          places.map(place => place.country_code ?? place.country)),
+        description: [row.description, row.requirements].map(plainText).filter(Boolean).join("\n"),
+        applyUrl: required(row.careers_apply_url ?? row.careers_url, "careers URL"),
+      }
+    },
+  }, request)
+}
diff --git a/packages/sources/src/smartrecruiters.ts b/packages/sources/src/smartrecruiters.ts
new file mode 100644
index 0000000000000000000000000000000000000000..cc321b793843c672f16663cbe76ff7d2be7bdfeb
--- /dev/null
+++ b/packages/sources/src/smartrecruiters.ts
@@ -0,0 +1,32 @@
+import { connector, locations, plainText, record, required } from "./connector.ts"
+
+export function smartrecruiters(request: typeof fetch = fetch) {
+  return connector({
+    source: "smartrecruiters",
+    url: (slug, offset) =>
+      "https://api.smartrecruiters.com/v1/companies/" + slug + "/postings?limit=100&offset=" + offset,
+    rows: body => record(body).content,
+    total(body, offset) {
+      const page = record(body)
+      const total = page.totalFound
+      if (typeof total !== "number" || !Number.isSafeInteger(total) || total < 0 ||
+          (page.offset !== undefined && page.offset !== offset)) {
+        throw new Error("Invalid SmartRecruiters pagination")
+      }
+      return total
+    },
+    normalize(row, slug) {
+      const id = required(row.id, "id")
+      const place = record(row.location ?? {})
+      // The list API's ref points to JSON, not the public posting.
+      const posting = "https://jobs.smartrecruiters.com/" + slug + "/" + encodeURIComponent(id)
+      return {
+        externalId: id,
+        title: required(row.name, "name"),
+        ...locations([place.city ?? place.fullLocation], [place.country]),
+        description: plainText(row.description),
+        applyUrl: required(row.applyUrl ?? row.postingUrl ?? posting, "posting URL"),
+      }
+    },
+  }, request)
+}
diff --git a/packages/sources/src/workable.ts b/packages/sources/src/workable.ts
new file mode 100644
index 0000000000000000000000000000000000000000..5817e9fbadb70590681c87216d856e44c474680d
--- /dev/null
+++ b/packages/sources/src/workable.ts
@@ -0,0 +1,19 @@
+import { connector, locations, plainText, record, required } from "./connector.ts"
+
+export function workable(request: typeof fetch = fetch) {
+  return connector({
+    source: "workable",
+    url: slug => "https://www.workable.com/api/accounts/" + slug + "?details=true",
+    rows: body => record(body).jobs,
+    normalize(row) {
+      const place = typeof row.location === "string" ? { city: row.location } : record(row.location ?? {})
+      return {
+        externalId: required(row.shortcode, "shortcode"),
+        title: required(row.title, "title"),
+        ...locations([place.city, place.region], [place.countryCode, place.country]),
+        description: [row.description, row.requirements, row.benefits].map(plainText).filter(Boolean).join("\n"),
+        applyUrl: required(row.application_url ?? row.url ?? row.shortlink, "application URL"),
+      }
+    },
+  }, request)
+}
diff --git a/packages/sources/test/connectors.test.ts b/packages/sources/test/connectors.test.ts
index 4c97e8f39fc53dde113f13096b787f054045c54f..91ac400caa56dce6d9bd52ad67f72016da3e9372
--- a/packages/sources/test/connectors.test.ts
+++ b/packages/sources/test/connectors.test.ts
@@ -1,7 +1,7 @@
 import assert from "node:assert/strict"
 import test from "node:test"
 import type { SourceConnector } from "@jobsmith/core"
-import { ashby, greenhouse, lever } from "../src/index.ts"
+import { ashby, greenhouse, lever, recruitee, smartrecruiters, workable } from "../src/index.ts"
 
 const board = { company: "Example", slug: "example" }
 
@@ -68,6 +68,60 @@
   })
 })
 
+test("Workable uses the shortcode, details and direct application URL", async () => {
+  const applyUrl = "https://apply.workable.com/example/j/ABC/apply/"
+  const result = await success(workable(fixture("https://www.workable.com/api/accounts/example?details=true", {
+    jobs: [{
+      shortcode: "ABC", title: "Developer", location: { city: "Pune", countryCode: "IN" },
+      description: "<p>React</p>", requirements: "SQL", application_url: applyUrl,
+    }],
+  })))
+  assert.deepEqual(result.jobs, [{
+    ...board, source: "workable", externalId: "ABC", title: "Developer", location: "Pune",
+    countries: ["IN"], description: "React\nSQL", skills: ["React", "SQL"], applyUrl,
+  }])
+})
+
+test("SmartRecruiters advances by returned rows and links to public postings", async () => {
+  let offset = 0
+  const result = await success(smartrecruiters(async input => {
+    assert.equal(input, "https://api.smartrecruiters.com/v1/companies/example/postings?limit=100&offset=" + offset)
+    return Response.json({ offset, totalFound: 2, content: [{
+      id: String(++offset), name: "Java Developer", location: { city: "Remote", country: "in" },
+      ref: "https://api.smartrecruiters.com/v1/companies/example/postings/" + offset,
+    }] })
+  }))
+  assert.equal(result.before, 2)
+  assert.equal(result.after, 2)
+  assert.deepEqual(result.jobs.map(job => job.externalId), ["1", "2"])
+  assert.deepEqual(result.jobs[1], {
+    ...board, source: "smartrecruiters", externalId: "2", title: "Java Developer", location: "Remote",
+    countries: ["in"], description: "", skills: ["Java"], applyUrl: "https://jobs.smartrecruiters.com/example/2",
+  })
+})
+
+test("an incomplete SmartRecruiters board fails instead of returning partial results", async () => {
+  const api = smartrecruiters(async () => Response.json({ totalFound: 1, content: [] }))
+  const result = await api.fetchJobs({ ...board, source: api.source })
+  if (result.ok) assert.fail("Expected an incomplete board error")
+  assert.match(result.error, /Incomplete board/)
+})
+
+test("Recruitee retains secondary locations, requirements and the form link", async () => {
+  const applyUrl = "https://example.recruitee.com/o/dev/c/new"
+  const result = await success(recruitee(fixture("https://example.recruitee.com/api/offers", {
+    offers: [{
+      id: 45, title: "Developer", city: "London", country_code: "GB",
+      locations: [{ city: "Pune", country_code: "IN" }], requirements: "<p>Python</p>",
+      careers_apply_url: applyUrl, careers_url: "https://example.recruitee.com/o/dev",
+    }],
+  })))
+  assert.deepEqual(result.jobs, [{
+    ...board, source: "recruitee", externalId: "45", title: "Developer", location: "London / Pune",
+    countries: ["GB", "IN"], description: "Python", skills: ["Python"], applyUrl,
+  }])
+})
+
 test("a valid empty board is a successful fetch", async () => {
   assert.deepEqual(await success(lever(async () => Response.json([]))), {
     ok: true, before: 0, after: 0, jobs: [],
@@ -84,7 +138,7 @@
 })
 
 test("all connectors surface HTTP errors and Retry-After", async () => {
-  for (const create of [greenhouse, lever, ashby]) {
+  for (const create of [greenhouse, lever, ashby, workable, smartrecruiters, recruitee]) {
     const api = create(async () => new Response(null, { status: 429, headers: { "Retry-After": "60" } }))
     assert.deepEqual(await api.fetchJobs({ ...board, source: api.source }), {
       ok: false, error: "HTTP 429", status: 429, retryAfter: "60",

exec
/bin/bash -lc 'npm run typecheck && npm test && npm run worker' in /Users/mj/Desktop/jobsmith
 exited 1 in 5634ms:

> typecheck
> tsc --noEmit


> test
> node --test "packages/*/test/*.test.ts" "apps/worker/test/*.test.ts"

✔ filter counts junior and unlevelled developer roles with positive India signals (7.347453ms)
✔ dedupe uses all three normalized fields and retains original source links (0.638081ms)
✔ empty input reports zero counts (0.272414ms)
✔ the pipeline prints every count and returns usable jobs across a partial outage (42.922968ms)
✔ all six built-in boards run with injected offline responses (5.896032ms)
✔ match explains a rounded percentage without double-counting skills (4.021637ms)
✔ unknown requirements give no evidence for a match (0.392995ms)
✔ only paid plans allow auto-apply and only Advance allows tailoring (0.540424ms)
✔ unknown and inactive entitlements grant no capabilities (0.652464ms)
✔ Greenhouse keeps the post ID, official company URL and decoded description (57.989824ms)
✔ Lever uses the application form, extra locations and requirements list (1.942806ms)
✔ Ashby counts unlisted exclusions and preserves India eligibility and official form (1.458067ms)
✔ Workable uses the shortcode, details and direct application URL (1.026789ms)
✔ SmartRecruiters advances by returned rows and links to public postings (1.781535ms)
✔ an incomplete SmartRecruiters board fails instead of returning partial results (1.06712ms)
✔ Recruitee retains secondary locations, requirements and the form link (1.261492ms)
✔ a valid empty board is a successful fetch (1.034939ms)
✔ a nested transport error identifies the failed lookup (0.794471ms)
✔ all connectors surface HTTP errors and Retry-After (3.216674ms)
✔ network, JSON, shape and unsafe URL errors cannot look like empty boards (5.06146ms)
ℹ tests 20
ℹ suites 0
ℹ pass 20
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 423.766601

> worker
> node apps/worker/src/cli.ts

greenhouse/razorpaysoftwareprivatelimited failed: fetch failed (getaddrinfo ENOTFOUND boards-api.greenhouse.io)
lever/meesho failed: fetch failed (getaddrinfo ENOTFOUND api.lever.co)
ashby/aiprise failed: fetch failed (getaddrinfo ENOTFOUND api.ashbyhq.com)
workable/fioneer failed: fetch failed (getaddrinfo ENOTFOUND www.workable.com)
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

exec
/bin/bash -lc 'git diff --stat; git status --short; git diff --check -- apps/worker packages' in /Users/mj/Desktop/jobsmith
 succeeded in 0ms:
 apps/worker/README.md                    |    8 +-
 apps/worker/src/pipeline.ts              |   14 +-
 apps/worker/test/worker.test.ts          |   31 +-
 bridge/RESULT.md                         | 5291 +++++++-----------------------
 packages/core/src/index.ts               |    2 +-
 packages/sources/src/connector.ts        |   37 +-
 packages/sources/src/index.ts            |    3 +
 packages/sources/test/connectors.test.ts |   58 +-
 8 files changed, 1255 insertions(+), 4189 deletions(-)
 M apps/worker/README.md
 M apps/worker/src/pipeline.ts
 M apps/worker/test/worker.test.ts
 M bridge/RESULT.md
 M packages/core/src/index.ts
 M packages/sources/src/connector.ts
 M packages/sources/src/index.ts
 M packages/sources/test/connectors.test.ts
?? packages/sources/src/recruitee.ts
?? packages/sources/src/smartrecruiters.ts
?? packages/sources/src/workable.ts

codex
Typecheck passed and all 20 tests passed. The live worker tried all six boards, but DNS resolution failed for every host. I’ll record the CLI’s zero counters as failed-fetch output and keep them separate from the offline fixture results.
apply patch
patch: completed
/Users/mj/Desktop/jobsmith/EVIDENCE.md
diff --git a/EVIDENCE.md b/EVIDENCE.md
index 16a5915f5f37dd4ecdce8e39d327cedcd3670d4b..b5d74aee8c046fc4d87723c043581c07ae422f92
--- a/EVIDENCE.md
+++ b/EVIDENCE.md
@@ -88,6 +88,24 @@
   `npm test` exited 0 with 16 tests, 16 passed, 0 failed, 0 cancelled,
   0 skipped and 0 todo.
 
+### 2026-12-20 — Task 3, six public ATS connectors
+
+- Prompt summary — Add keyless Workable, SmartRecruiters and Recruitee
+  connectors, extend the India sample and print per-source and total counts.
+- Model and reasoning — Codex (GPT-6), medium reasoning requested.
+- Result — Extended the shared Source type and registered all three
+  connectors. Added SAP Fioneer (fioneer), Freshworks (Freshworks) and
+  TransPerfect (transperfect). The CLI reports listed jobs fetched and
+  failed boards per source alongside board visibility and pipeline totals.
+- What was wrong and how it was fixed — The shared fetcher read one
+  response per board. SmartRecruiters paginates, so it now advances by
+  the number of rows received until totalFound is reached. An early empty
+  page fails the board. Public posting links replace JSON detail references.
+  SmartRecruiters list rows without descriptions yield title-only skills.
+- Verification — Typecheck exited 0 with 0 diagnostics. All 20 tests
+  passed. The two-page fixture returned 2 postings with 2 distinct IDs.
+  The six-board fixture fetched 1 listed job per source, 6 in total.
+
 ## Stage 4 — Test
 
 ### 2026-12-20 — Task 2, offline fixtures and CLI smoke check
@@ -110,6 +128,26 @@
   no diagnostics. `npm test` ran `node --test` and exited 0. The summary
   was 16 tests, 0 suites, 16 pass, 0 fail, 0 cancelled, 0 skipped, 0 todo.
 
+### 2026-12-20 — Task 3, offline fixtures and one live worker attempt
+
+- Prompt summary — Test each new connector offline, including failures,
+  run typecheck and the full suite, then run the worker once and record counts.
+- Model and reasoning — Codex (GPT-6), medium reasoning requested.
+- Result — Added normalization fixtures for all 3 new sources, tested HTTP
+  429 with Retry-After on all 6 and checked incomplete pagination. Offline
+  counts were 6 fetched, 6 after filter, 6 after dedupe for the sample and
+  3 fetched, 2 after filter, 1 after dedupe for the partial outage.
+- Verification — On Node v24.11.0, `npm run typecheck` exited 0 with no
+  diagnostics. `npm test` exited 0 with 20 tests, 0 suites, 20 passed,
+  0 failed, 0 cancelled, 0 skipped and 0 todo.
+- What went wrong and how it was handled — Network access was blocked.
+  The single `npm run worker` attempt exited 1 with DNS ENOTFOUND for all
+  6 hosts. Greenhouse, Lever, Ashby, Workable, SmartRecruiters and Recruitee
+  each printed 0 fetched and 1 failed board. The CLI printed 0 fetched,
+  0 after filter and 0 after dedupe because no board responded. Recorded
+  the failures separately from fixture results. Live job counts remain
+  unknown and DNS access remains unresolved.
+
 ## Stage 5 — Debug
 
 ## Stage 6 — Refactor
diff --git a/apps/worker/README.md b/apps/worker/README.md
index 35e64a8cf116fb689644df14f3d86b7238edf2c0..6aadb3fc6f826ac724329217efc0ecc89c1da835
--- a/apps/worker/README.md
+++ b/apps/worker/README.md
@@ -1,12 +1,14 @@
 # Jobsmith worker
 
 From the repository root, use Node.js 24 or newer and run `npm ci`, then
-`npm run worker`. The sample reads public listings from Razorpay, Meesho
-and AiPrise. It needs network access and no credentials. Run
+`npm run worker`. The sample reads public listings from Razorpay, Meesho,
+AiPrise, SAP Fioneer, Freshworks and TransPerfect. It needs network access
+and sends no credentials. Run
 `npm run typecheck` and `npm test` for offline verification after install.
 
 `runPipeline(boards)` accepts a list of source, slug and company records.
-It reports each board's raw and listed totals, then counts listed jobs
+It reports each board's raw and listed totals, fetched jobs and failed
+boards per source, then counts listed jobs
 fetched, jobs after filtering and jobs after deduplication. A failed board
 produces an error. The CLI finishes the other boards and exits 1 if any
 failed. Ashby direct-link-only postings stay out of public results.
diff --git a/apps/worker/src/pipeline.ts b/apps/worker/src/pipeline.ts
index a65faf079ded4eb3e980d928f55dd5ce1ab4030c..f2553dc08d519f0e31765a4fc67cda981e07e116
--- a/apps/worker/src/pipeline.ts
+++ b/apps/worker/src/pipeline.ts
@@ -1,26 +1,34 @@
 import type { CompanySlug, Job, Source, SourceConnector } from "@jobsmith/core"
-import { ashby, greenhouse, lever } from "@jobsmith/sources"
+import { ashby, greenhouse, lever, recruitee, smartrecruiters, workable } from "@jobsmith/sources"
 import { dedupeJobs, filterJobs } from "./jobs.ts"
 
 export const sampleBoards: readonly CompanySlug[] = [
   { source: "greenhouse", slug: "razorpaysoftwareprivatelimited", company: "Razorpay" },
   { source: "lever", slug: "meesho", company: "Meesho" },
   { source: "ashby", slug: "aiprise", company: "AiPrise" },
+  { source: "workable", slug: "fioneer", company: "SAP Fioneer" },
+  { source: "smartrecruiters", slug: "Freshworks", company: "Freshworks" },
+  { source: "recruitee", slug: "transperfect", company: "TransPerfect" },
 ]
 
 export async function runPipeline(
   boards: readonly CompanySlug[] = sampleBoards,
   connectors: Record<Source, SourceConnector> = {
     greenhouse: greenhouse(), lever: lever(), ashby: ashby(),
+    workable: workable(), smartrecruiters: smartrecruiters(), recruitee: recruitee(),
   },
   log: (line: string) => void = console.log,
 ) {
   const fetched: Job[] = []
   const errors: string[] = []
+  const sources = new Map<Source, { fetched: number, failed: number }>()
   for (const board of boards) {
+    const source = sources.get(board.source) ?? { fetched: 0, failed: 0 }
+    sources.set(board.source, source)
     const label = board.source + "/" + board.slug
     const result = await connectors[board.source].fetchJobs(board)
     if (!result.ok) {
+      source.failed++
       const retry = result.retryAfter ? " (Retry-After: " + result.retryAfter + ")" : ""
       const message = label + " failed: " + result.error + retry
       errors.push(message)
@@ -28,9 +36,13 @@
       continue
     }
     log(label + " returned " + result.before + ", listed " + result.after)
+    source.fetched += result.after
     fetched.push(...result.jobs)
   }
 
+  for (const [name, source] of sources) {
+    log(name + " fetched: " + source.fetched + ", failed boards: " + source.failed)
+  }
   const filtered = filterJobs(fetched)
   const unique = dedupeJobs(filtered.jobs)
   const counts = { fetched: fetched.length, afterFilter: filtered.after, afterDedupe: unique.after }
diff --git a/apps/worker/test/worker.test.ts b/apps/worker/test/worker.test.ts
index 70b717e8ce486d5ee65e5851800c37d1db58debe..000ac5b3ae7172f9e03da74e924132d3a479515b
--- a/apps/worker/test/worker.test.ts
+++ b/apps/worker/test/worker.test.ts
@@ -2,7 +2,7 @@
 import test from "node:test"
 import type { CompanySlug, Job } from "@jobsmith/core"
 import { match } from "@jobsmith/core"
-import { ashby, greenhouse, lever } from "@jobsmith/sources"
+import { ashby, greenhouse, lever, recruitee, smartrecruiters, workable } from "@jobsmith/sources"
 import { dedupeJobs, filterJobs } from "../src/jobs.ts"
 import { runPipeline } from "../src/pipeline.ts"
 
@@ -75,12 +75,15 @@
       applyUrl: "https://jobs.lever.co/example-inc/b/apply",
     }])),
     ashby: ashby(async () => new Response(null, { status: 503 })),
+    workable: workable(unused), smartrecruiters: smartrecruiters(unused), recruitee: recruitee(unused),
   }, line => lines.push(line))
   assert.deepEqual(result.counts, { fetched: 3, afterFilter: 2, afterDedupe: 1 })
   assert.deepEqual(result.errors, ["ashby/other failed: HTTP 503"])
   assert.deepEqual(lines, [
     "greenhouse/example returned 2, listed 2", "lever/example-inc returned 1, listed 1",
-    "ashby/other failed: HTTP 503", "Fetched: 3", "After filter: 2", "After dedupe: 1",
+    "ashby/other failed: HTTP 503",
+    "greenhouse fetched: 2, failed boards: 0", "lever fetched: 1, failed boards: 0",
+    "ashby fetched: 0, failed boards: 1", "Fetched: 3", "After filter: 2", "After dedupe: 1",
   ])
   const [first] = result.jobs
   assert.ok(first)
@@ -90,7 +93,12 @@
   })
 })
 
-test("all three built-in boards run with injected offline responses", async () => {
+async function unused(): Promise<Response> {
+  assert.fail("Unexpected board request")
+}
+
+test("all six built-in boards run with injected offline responses", async () => {
+  const lines: string[] = []
   const result = await runPipeline(undefined, {
     greenhouse: greenhouse(async () => Response.json({ jobs: [
       { id: 1, title: "Software Developer", location: { name: "India" }, absolute_url: job.applyUrl },
@@ -106,8 +114,19 @@
         jobUrl: "https://jobs.ashbyhq.com/example/c", applyUrl: "https://jobs.ashbyhq.com/example/c/application",
       },
     ] })),
-  }, () => {})
-  assert.deepEqual(result.counts, { fetched: 3, afterFilter: 3, afterDedupe: 3 })
+    workable: workable(async () => Response.json({ jobs: [
+      { shortcode: "d", title: job.title, location: { city: "Pune" }, url: "https://apply.workable.com/example/j/d/" },
+    ] })),
+    smartrecruiters: smartrecruiters(async () => Response.json({
+      totalFound: 1, content: [{ id: "123", name: job.title, location: { country: "in" } }],
+    })),
+    recruitee: recruitee(async () => Response.json({ offers: [
+      { id: 6, title: job.title, country: "India", careers_url: "https://example.recruitee.com/o/dev" },
+    ] })),
+  }, line => lines.push(line))
+  assert.deepEqual(result.counts, { fetched: 6, afterFilter: 6, afterDedupe: 6 })
   assert.deepEqual(result.errors, [])
-  assert.deepEqual(result.jobs.map(row => row.source), ["greenhouse", "lever", "ashby"])
+  const sources = ["greenhouse", "lever", "ashby", "workable", "smartrecruiters", "recruitee"]
+  assert.deepEqual(result.jobs.map(row => row.source), sources)
+  for (const source of sources) assert.ok(lines.includes(source + " fetched: 1, failed boards: 0"))
 })
diff --git a/packages/core/src/index.ts b/packages/core/src/index.ts
index f8bdb924efb03494515a420d1fb6974b2ec41e73..81d894c53aeb7ae767857f4d86619ee844ac5eb1
--- a/packages/core/src/index.ts
+++ b/packages/core/src/index.ts
@@ -1,4 +1,4 @@
-export type Source = "greenhouse" | "lever" | "ashby"
+export type Source = "greenhouse" | "lever" | "ashby" | "workable" | "smartrecruiters" | "recruitee"
 
 export interface CompanySlug {
   source: Source
diff --git a/packages/sources/src/connector.ts b/packages/sources/src/connector.ts
index a4767042e02bf4ac07675556e487558ebc06d6ba..b8f3b13e43e7f0523d9ee4dfab2671707dfb6804
--- a/packages/sources/src/connector.ts
+++ b/packages/sources/src/connector.ts
@@ -6,9 +6,10 @@
 
 interface BoardApi {
   source: Source
-  url(slug: string): string
+  url(slug: string, offset: number): string
   rows(body: unknown): unknown
-  normalize(row: Row): Posting | null
+  total?(body: unknown, offset: number): number
+  normalize(row: Row, slug: string): Posting | null
 }
 
 export function record(value: unknown): Row {
@@ -68,24 +69,30 @@
         return { ok: false, error: "Invalid board source or slug" }
       }
       try {
-        const response = await request(api.url(board.slug), {
-          signal: AbortSignal.timeout(15_000),
-          redirect: "error",
-        })
-        if (!response.ok) {
-          return {
-            ok: false,
-            error: "HTTP " + response.status,
-            status: response.status,
-            retryAfter: response.headers.get("retry-after") ?? undefined,
+        const rows: unknown[] = []
+        const signal = AbortSignal.timeout(15_000)
+        while (true) {
+          const response = await request(api.url(board.slug, rows.length), { signal, redirect: "error" })
+          if (!response.ok) {
+            return {
+              ok: false,
+              error: "HTTP " + response.status,
+              status: response.status,
+              retryAfter: response.headers.get("retry-after") ?? undefined,
+            }
           }
+          const body = await response.json()
+          const page = api.rows(body)
+          if (!Array.isArray(page)) throw new Error("Expected a jobs array")
+          const total = api.total?.(body, rows.length)
+          for (const row of page) rows.push(row)
+          if (total === undefined || rows.length >= total) break
+          if (!page.length) throw new Error("Incomplete board: empty page before advertised total")
         }
-        const rows = api.rows(await response.json())
-        if (!Array.isArray(rows)) throw new Error("Expected a jobs array")
         const jobs: Job[] = []
         for (const [index, row] of rows.entries()) {
           try {
-            const posting = api.normalize(record(row))
+            const posting = api.normalize(record(row), board.slug)
             if (posting) jobs.push(normalizeJob(board, posting))
           } catch (cause) {
             throw new Error("Posting " + (index + 1) + ": " + String(cause))
diff --git a/packages/sources/src/index.ts b/packages/sources/src/index.ts
index b4f5d53d37f43284689cc5456fb983e72d5603d9..600e6749cb9c9ff43ddf79037ace8fcf968a04ad
--- a/packages/sources/src/index.ts
+++ b/packages/sources/src/index.ts
@@ -1,3 +1,6 @@
 export { greenhouse } from "./greenhouse.ts"
 export { lever } from "./lever.ts"
 export { ashby } from "./ashby.ts"
+export { workable } from "./workable.ts"
+export { smartrecruiters } from "./smartrecruiters.ts"
+export { recruitee } from "./recruitee.ts"
diff --git a/packages/sources/src/recruitee.ts b/packages/sources/src/recruitee.ts
new file mode 100644
index 0000000000000000000000000000000000000000..588556cffa5624496fe50192ef355681c4011a7d
--- /dev/null
+++ b/packages/sources/src/recruitee.ts
@@ -0,0 +1,25 @@
+import { connector, locations, plainText, record, required } from "./connector.ts"
+
+export function recruitee(request: typeof fetch = fetch) {
+  return connector({
+    source: "recruitee",
+    url(slug) {
+      if (!/^[a-z0-9-]+$/i.test(slug)) throw new Error("Invalid Recruitee subdomain")
+      return "https://" + slug + ".recruitee.com/api/offers"
+    },
+    rows: body => record(body).offers,
+    normalize(row) {
+      const other = row.locations ?? []
+      if (!Array.isArray(other)) throw new Error("Invalid offer locations")
+      const places = [row, ...other.map(record)]
+      return {
+        externalId: Number.isSafeInteger(row.id) ? String(row.id) : required(row.id, "id"),
+        title: required(row.title, "title"),
+        ...locations(places.map(place => place.city ?? place.location),
+          places.map(place => place.country_code ?? place.country)),
+        description: [row.description, row.requirements].map(plainText).filter(Boolean).join("\n"),
+        applyUrl: required(row.careers_apply_url ?? row.careers_url, "careers URL"),
+      }
+    },
+  }, request)
+}
diff --git a/packages/sources/src/smartrecruiters.ts b/packages/sources/src/smartrecruiters.ts
new file mode 100644
index 0000000000000000000000000000000000000000..cc321b793843c672f16663cbe76ff7d2be7bdfeb
--- /dev/null
+++ b/packages/sources/src/smartrecruiters.ts
@@ -0,0 +1,32 @@
+import { connector, locations, plainText, record, required } from "./connector.ts"
+
+export function smartrecruiters(request: typeof fetch = fetch) {
+  return connector({
+    source: "smartrecruiters",
+    url: (slug, offset) =>
+      "https://api.smartrecruiters.com/v1/companies/" + slug + "/postings?limit=100&offset=" + offset,
+    rows: body => record(body).content,
+    total(body, offset) {
+      const page = record(body)
+      const total = page.totalFound
+      if (typeof total !== "number" || !Number.isSafeInteger(total) || total < 0 ||
+          (page.offset !== undefined && page.offset !== offset)) {
+        throw new Error("Invalid SmartRecruiters pagination")
+      }
+      return total
+    },
+    normalize(row, slug) {
+      const id = required(row.id, "id")
+      const place = record(row.location ?? {})
+      // The list API's ref points to JSON, not the public posting.
+      const posting = "https://jobs.smartrecruiters.com/" + slug + "/" + encodeURIComponent(id)
+      return {
+        externalId: id,
+        title: required(row.name, "name"),
+        ...locations([place.city ?? place.fullLocation], [place.country]),
+        description: plainText(row.description),
+        applyUrl: required(row.applyUrl ?? row.postingUrl ?? posting, "posting URL"),
+      }
+    },
+  }, request)
+}
diff --git a/packages/sources/src/workable.ts b/packages/sources/src/workable.ts
new file mode 100644
index 0000000000000000000000000000000000000000..5817e9fbadb70590681c87216d856e44c474680d
--- /dev/null
+++ b/packages/sources/src/workable.ts
@@ -0,0 +1,19 @@
+import { connector, locations, plainText, record, required } from "./connector.ts"
+
+export function workable(request: typeof fetch = fetch) {
+  return connector({
+    source: "workable",
+    url: slug => "https://www.workable.com/api/accounts/" + slug + "?details=true",
+    rows: body => record(body).jobs,
+    normalize(row) {
+      const place = typeof row.location === "string" ? { city: row.location } : record(row.location ?? {})
+      return {
+        externalId: required(row.shortcode, "shortcode"),
+        title: required(row.title, "title"),
+        ...locations([place.city, place.region], [place.countryCode, place.country]),
+        description: [row.description, row.requirements, row.benefits].map(plainText).filter(Boolean).join("\n"),
+        applyUrl: required(row.application_url ?? row.url ?? row.shortlink, "application URL"),
+      }
+    },
+  }, request)
+}
diff --git a/packages/sources/test/connectors.test.ts b/packages/sources/test/connectors.test.ts
index 4c97e8f39fc53dde113f13096b787f054045c54f..91ac400caa56dce6d9bd52ad67f72016da3e9372
--- a/packages/sources/test/connectors.test.ts
+++ b/packages/sources/test/connectors.test.ts
@@ -1,7 +1,7 @@
 import assert from "node:assert/strict"
 import test from "node:test"
 import type { SourceConnector } from "@jobsmith/core"
-import { ashby, greenhouse, lever } from "../src/index.ts"
+import { ashby, greenhouse, lever, recruitee, smartrecruiters, workable } from "../src/index.ts"
 
 const board = { company: "Example", slug: "example" }
 
@@ -68,6 +68,60 @@
   })
 })
 
+test("Workable uses the shortcode, details and direct application URL", async () => {
+  const applyUrl = "https://apply.workable.com/example/j/ABC/apply/"
+  const result = await success(workable(fixture("https://www.workable.com/api/accounts/example?details=true", {
+    jobs: [{
+      shortcode: "ABC", title: "Developer", location: { city: "Pune", countryCode: "IN" },
+      description: "<p>React</p>", requirements: "SQL", application_url: applyUrl,
+    }],
+  })))
+  assert.deepEqual(result.jobs, [{
+    ...board, source: "workable", externalId: "ABC", title: "Developer", location: "Pune",
+    countries: ["IN"], description: "React\nSQL", skills: ["React", "SQL"], applyUrl,
+  }])
+})
+
+test("SmartRecruiters advances by returned rows and links to public postings", async () => {
+  let offset = 0
+  const result = await success(smartrecruiters(async input => {
+    assert.equal(input, "https://api.smartrecruiters.com/v1/companies/example/postings?limit=100&offset=" + offset)
+    return Response.json({ offset, totalFound: 2, content: [{
+      id: String(++offset), name: "Java Developer", location: { city: "Remote", country: "in" },
+      ref: "https://api.smartrecruiters.com/v1/companies/example/postings/" + offset,
+    }] })
+  }))
+  assert.equal(result.before, 2)
+  assert.equal(result.after, 2)
+  assert.deepEqual(result.jobs.map(job => job.externalId), ["1", "2"])
+  assert.deepEqual(result.jobs[1], {
+    ...board, source: "smartrecruiters", externalId: "2", title: "Java Developer", location: "Remote",
+    countries: ["in"], description: "", skills: ["Java"], applyUrl: "https://jobs.smartrecruiters.com/example/2",
+  })
+})
+
+test("an incomplete SmartRecruiters board fails instead of returning partial results", async () => {
+  const api = smartrecruiters(async () => Response.json({ totalFound: 1, content: [] }))
+  const result = await api.fetchJobs({ ...board, source: api.source })
+  if (result.ok) assert.fail("Expected an incomplete board error")
+  assert.match(result.error, /Incomplete board/)
+})
+
+test("Recruitee retains secondary locations, requirements and the form link", async () => {
+  const applyUrl = "https://example.recruitee.com/o/dev/c/new"
+  const result = await success(recruitee(fixture("https://example.recruitee.com/api/offers", {
+    offers: [{
+      id: 45, title: "Developer", city: "London", country_code: "GB",
+      locations: [{ city: "Pune", country_code: "IN" }], requirements: "<p>Python</p>",
+      careers_apply_url: applyUrl, careers_url: "https://example.recruitee.com/o/dev",
+    }],
+  })))
+  assert.deepEqual(result.jobs, [{
+    ...board, source: "recruitee", externalId: "45", title: "Developer", location: "London / Pune",
+    countries: ["GB", "IN"], description: "Python", skills: ["Python"], applyUrl,
+  }])
+})
+
 test("a valid empty board is a successful fetch", async () => {
   assert.deepEqual(await success(lever(async () => Response.json([]))), {
     ok: true, before: 0, after: 0, jobs: [],
@@ -84,7 +138,7 @@
 })
 
 test("all connectors surface HTTP errors and Retry-After", async () => {
-  for (const create of [greenhouse, lever, ashby]) {
+  for (const create of [greenhouse, lever, ashby, workable, smartrecruiters, recruitee]) {
     const api = create(async () => new Response(null, { status: 429, headers: { "Retry-After": "60" } }))
     assert.deepEqual(await api.fetchJobs({ ...board, source: api.source }), {
       ok: false, error: "HTTP 429", status: 429, retryAfter: "60",

exec
/bin/bash -lc 'npm run typecheck && npm test && git diff --check -- EVIDENCE.md packages apps/worker' in /Users/mj/Desktop/jobsmith
 succeeded in 5989ms:

> typecheck
> tsc --noEmit


> test
> node --test "packages/*/test/*.test.ts" "apps/worker/test/*.test.ts"

✔ filter counts junior and unlevelled developer roles with positive India signals (6.589227ms)
✔ dedupe uses all three normalized fields and retains original source links (0.519886ms)
✔ empty input reports zero counts (0.366138ms)
✔ the pipeline prints every count and returns usable jobs across a partial outage (46.802734ms)
✔ all six built-in boards run with injected offline responses (6.496854ms)
✔ match explains a rounded percentage without double-counting skills (4.34013ms)
✔ unknown requirements give no evidence for a match (0.40559ms)
✔ only paid plans allow auto-apply and only Advance allows tailoring (0.621217ms)
✔ unknown and inactive entitlements grant no capabilities (0.66255ms)
✔ Greenhouse keeps the post ID, official company URL and decoded description (49.322222ms)
✔ Lever uses the application form, extra locations and requirements list (1.304207ms)
✔ Ashby counts unlisted exclusions and preserves India eligibility and official form (1.28846ms)
✔ Workable uses the shortcode, details and direct application URL (0.985312ms)
✔ SmartRecruiters advances by returned rows and links to public postings (1.620617ms)
✔ an incomplete SmartRecruiters board fails instead of returning partial results (1.02344ms)
✔ Recruitee retains secondary locations, requirements and the form link (2.214992ms)
✔ a valid empty board is a successful fetch (1.059038ms)
✔ a nested transport error identifies the failed lookup (0.920678ms)
✔ all connectors surface HTTP errors and Retry-After (2.11201ms)
✔ network, JSON, shape and unsafe URL errors cannot look like empty boards (3.068865ms)
ℹ tests 20
ℹ suites 0
ℹ pass 20
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 482.048827

codex
Implemented Task 3 across all six ATS sources.

- Added Workable, SmartRecruiters and Recruitee connectors with offline fixtures and error handling.
- Extended the worker sample and per-source CLI counts.
- Updated `EVIDENCE.md` Stages 3 and 4.

| Verification | Result |
|---|---|
| Typecheck | Passed |
| Full test suite | 20 passed, 0 failed |
| Offline sample | 6 fetched → 6 filtered → 6 deduped |
| Live worker | Blocked by DNS errors on all six hosts |

**Live job counts remain unverified.** The worker reported zero because every request failed.

No changes to `apps/web` or `apps/agent`. Nothing pushed.
tokens used
35,906
Implemented Task 3 across all six ATS sources.

- Added Workable, SmartRecruiters and Recruitee connectors with offline fixtures and error handling.
- Extended the worker sample and per-source CLI counts.
- Updated `EVIDENCE.md` Stages 3 and 4.

| Verification | Result |
|---|---|
| Typecheck | Passed |
| Full test suite | 20 passed, 0 failed |
| Offline sample | 6 fetched → 6 filtered → 6 deduped |
| Live worker | Blocked by DNS errors on all six hosts |

**Live job counts remain unverified.** The worker reported zero because every request failed.

No changes to `apps/web` or `apps/agent`. Nothing pushed.
