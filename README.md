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

- Razorpay KYC is pending. **Demo payment (test mode)** is the only checkout offered during this test window.
- The owner verified Railway polling on 29 December 2026. A heartbeat does not establish a successful browser submission. The agent supports a single native form with labeled inputs. It stops for custom controls, embedded forms and unsupported destinations.
- Per-job resume tailoring and priority apply are inside the same Paid plan. LinkedIn postings come from public guest job-search pages (no login); a blocked page returns empty with its reason. Real payment waits on Razorpay KYC; until then demo payment is labelled test mode. Agent rules RAG (Neon pgvector) seeds itself at worker startup when DATABASE_URL and GEMINI_API_KEY are set on the agent host, otherwise code rules are the fallback. The reliability scan/resolve modules are tested but not yet wired into the live apply flow.
- Foreign listings carry a work-authorization/sponsorship warning; remote
  listings say to check country eligibility. Jobsmith does not verify
  sponsorship for you.


## Railway agent

The root Railway config selects `apps/agent/Dockerfile` with Node 24, the locked
agent workspaces, Chromium headless shell and its Linux libraries. Set
`JOBSMITH_URL` to the HTTPS web origin and match `AGENT_WORKER_SECRET` on both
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
