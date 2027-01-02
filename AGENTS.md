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
6. No screenshot/vision AI calls for fields/confirmations. Two
   exceptions (Mayank, 1 Jan 2027): agent stuck for a non-question
   reason (cookie/popup/unknown button) sends screenshot + page text
   to Gemini with the stuck prompt and follows its one instruction;
   and a field the agent cannot understand (garbage/internal label,
   or no profile answer matched) sends screenshot + label + minimized
   profile/resume facts to Gemini, which says what the field asks and
   which fact belongs in it - the value must be copied from a fact
   (grounded check in code), never invented; a detail missing from
   profile/resume still pauses and asks the user. Email/phone go
   only to contact fields, gender/disability/veteran only when the
   label asks that.
   CAPTCHA/login/submit clicks stay code-forbidden. The emailed
   security code is entered by the user in the tracker field, filled
   once on the same page, never stored.
7. The apply agent never guesses an answer. Unknown screening question,
   CAPTCHA, OTP, or login wall = stop that application and ask the user.
   Full agent rules: `apps/agent/RULES.md` — code and rules change
   together, and every live agent failure becomes a regression test.
8. Never scrape Naukri. Jobs come from official company boards,
   approved APIs, the public Internshala/Cutshort listing pages
   Mayank approved on 31 Dec 2026, and LinkedIn public guest
   job-search pages he approved on 2 Jan 2027 (no login, no captcha
   bypass; blocked page returns empty with its reason). Never ask
   for or store portal passwords.
9. Every application leaves proof: confirmation state + tracker entry.
10. Matching must show its reason (matched skills, missing skills).
    No silent filtering: if a filter narrows a list, say the counts.
11. Keep Free and Paid behind PlanGate. Preserve ResumeProvider,
    AnswerProvider and SourceConnector boundaries.
12. Commit messages say what changed and why. No "update" / "fix" alone.
13. Log every stage in EVIDENCE.md: date, prompt, model, reasoning level,
    result, and what was wrong and how it was fixed. Truthful entries only.
