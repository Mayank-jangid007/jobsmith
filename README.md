# Jobsmith

[Live demo](https://jobsmith-roan.vercel.app) · [Open the sample dashboard](https://jobsmith-roan.vercel.app/demo)

Jobsmith helps freshers and junior developers in India find jobs that match
their resume. Each match shows which skills overlap and which are missing.

The dashboard uses **labelled demo data**. Try changing a job's status or
undoing a change. Refreshing resets the tracker. Links open official company
boards, and the demo never submits an application.

## Plans

| Plan | How it works |
| --- | --- |
| Free | Review explained matches and apply yourself on the company board. |
| Basic (paid) | The agent uses your uploaded resume and saved answers to apply on official forms. It records the confirmation state and a tracker entry for each attempt. |
| Advance (planned) | Adds a resume tailored to each job. |

The Basic agent runs separately from the demo. It pauses for an unknown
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
The worker is a separate, one-time network check. You can start the web demo
even if the worker cannot reach a board.

The worker reads six public boards without credentials. It reports raw and
listed counts per board, jobs and failures per source, and totals before
filtering, after filtering and after deduplication. If a board fails, the
worker finishes the others and exits 1. Results stay in memory.

The last local run skipped 11 browser tests because Chromium was unavailable.
[Push CI](.github/workflows/ci.yml) installs the Chromium headless shell and
system dependencies before running the tests and building the web app.

## Architecture

| Workspace | Responsibility |
| --- | --- |
| `apps/web` | Next.js, TypeScript and Tailwind landing page and demo dashboard |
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
