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

Root TypeScript passed. Web typecheck failed with 37 diagnostics from missing dependencies and their types. The web build failed with 5 unresolved drizzle-orm imports and generated 0 routes. Full suite ran 99 tests, 87 passed, 0 failed and 12 skipped because Chromium is absent.

The profile matches still used snapshot-only data. They now use current listings and share the jobs board and detail view’s midnight rollover. Snapshot dates are discarded at import. The existing firstSeenAt insert default and refresh conflict handling remain unchanged. All 13 jobs tests passed separately in UTC, America/Los_Angeles and Asia/Kolkata, including the year boundary.

## Task 12 · Jobsmith subscription compatibility · 28 December 2026

Full suite ran 99 tests, 87 passed, 0 failed and 12 skipped for missing Chromium. Root typecheck passed with 0 errors. Web typecheck reported 37 diagnostics with dependencies missing. Web build failed on 5 unresolved drizzle-orm imports and generated 0 routes. Automatic approval rejected installation and staging. Commits use a local clone of 6e004e2.

Case-insensitive whole-word git grep across tracked files excluding only bridge/RESULT.md found 0 retired tier names or former prices. Migration 0005 preserves status and expiry for both historical IDs. Five rows passed two simulated migration runs in SQLite. PostgreSQL deployment, Razorpay KYC and the Oracle host remain pending.

## Task 13 · Jobsmith arrivals in India · 28 December 2026

Full suite ran 102 tests, 90 passed, 0 failed and 12 skipped for missing Chromium. Jobs tests passed 16/16 in each of UTC, America/Los_Angeles and Asia/Kolkata. Root typecheck passed with 0 errors. Web typecheck reported the same 37 diagnostics as Task 12. Web build failed on 5 unresolved drizzle-orm imports and generated 0 routes.

The existing firstSeenAt default and conflict handling require no backfill. Tests cover IST rollover, offset ordering, renamed snapshot duplicates, detail and list agreement, filters and matched jobs. Browser verification remains pending.

## Task 13 · Jobsmith New badges and filtered arrivals · 28 December 2026

The jobs header counts visible New badges. Stored listings take priority over matching snapshot entries. Refreshed lists, profile matches and details use the latest server or client time and expire badges at Kolkata midnight. No migration was required.

- Full suite — 104 tests, 92 passed, 0 failed, 12 skipped because Chromium was unavailable.
- Web suite — 36 tests, 36 passed, 0 failed, 0 skipped.
- Jobs suite — 18 of 18 passed independently in UTC, Asia/Kolkata and America/Los_Angeles.
- Typecheck — root passed with 0 errors. Web failed with 37 diagnostics involving missing dependencies and their types, 0 in changed files.
- Web build — failed with 5 unresolved drizzle-orm imports and 0 routes generated.
- Automatic approval rejected dependency installation, Chromium installation and Git staging in the checkout. The separate commit is packaged in a local bundle. Browser and live database verification remain pending.
