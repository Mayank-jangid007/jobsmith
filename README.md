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
| Free | Review explained matches and apply yourself on the company board. |
| Basic (₹299/30 days, payment pending KYC) | The agent uses your uploaded resume and saved answers to apply on official forms. It records the confirmation state and a tracker entry for each attempt. |
| Advance | Coming Soon — per-job tailored resume, broader sources, priority. Not built yet. |

Basic costs ₹299 for 30 days. Razorpay checkout code and signature tests are ready; payment activation is pending KYC and keys, so no live checkout or paid entitlement is offered yet. Signed-in Basic users approve up to 10 official ATS applications per day in the dashboard; the queue worker claims them, pauses for an unknown question, CAPTCHA, OTP or login wall, and records proof or the stop reason. It never guesses or asks for portal passwords. Run the worker with `JOBSMITH_URL` and `AGENT_WORKER_SECRET`: `node apps/agent/src/queue-worker.ts --loop`.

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
  through Basic so far.
- **Advance is Coming Soon** and not built.
- Foreign listings carry a work-authorization/sponsorship warning; remote
  listings say to check country eligibility. Jobsmith does not verify
  sponsorship for you.

