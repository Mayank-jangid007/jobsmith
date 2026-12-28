# Web dependencies

2026-12-20 — Use Next.js with React for the requested App Router website
and Tailwind with PostCSS for styling. Both routes can be prerendered.
The dashboard and job board need client state. The existing Node test runner covers product logic and tracker behavior without a browser testing dependency.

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

## Authentication and database (2026-12-22)

Auth.js (next-auth v5) for Google, GitHub and email/password sign-in, with
Drizzle ORM on Neon Postgres (free tier). Chosen because both fit Next.js
without a paid auth service; passwords are bcrypt-hashed and OAuth secrets
live only in environment variables.

## Paid plan

Razorpay Checkout is used for a one-time ₹299, 30-day Paid entitlement; no automatic renewal is created. Webhook and checkout signatures are verified server-side before activation. The apply agent is a separate queue worker so browser automation never runs inside a web request.

### 2026-12-28 — Oracle bootstrap

Use Bash only for Ubuntu provisioning before Node exists. All worker
logic remains TypeScript. User systemd services isolate each browser
tree under cgroup limits without granting the worker root privileges.

### 2026-12-25 — Free and Paid only

Free (₹0) includes matches, tracker and daily digest. Paid adds up to 10 approved
official applications per day using the uploaded resume. Preserve the
30-day nonrenewing access period at ₹299/month. Preserve status and expiry
during migration. Only the two known historical product keys map to Paid.
The agent pauses and asks on unknown questions, CAPTCHA, OTP or login
and saves proof in the tracker. Payment activation awaits Razorpay KYC. Agent queueing awaits the Oracle host. Enforce readiness on order creation, payment verification and webhooks. Recheck Paid access before resuming a paused application.
