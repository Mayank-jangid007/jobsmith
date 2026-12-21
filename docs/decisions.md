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
