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
