# Jobsmith worker

From the repository root, use Node.js 24 or newer and run `npm ci`, then
`npm run worker`. The worker reads the public APIs in [boards.ts](src/boards.ts)
without credentials. The file starts with 11 companies across six sources.
The 646-board figure is the historical research total. Add verified India
boards with their source, slug and company name. Each source and slug pair
must be unique. Run `npm run typecheck` and `npm test` for offline checks.

`runPipeline(boards)` accepts a list of source, slug and company records.
It reports each board's raw and listed totals, fetched jobs and failed
boards per source, then totals for public, India, developer, non-senior
and deduplicated listings. A failed board
produces an error. The CLI finishes the other boards and exits 1 if any
failed. Ashby direct-link-only postings stay out of public results.

The filter looks for India in the location or country fields, including
common Indian cities. Remote alone is insufficient. It accepts junior and
unlevelled developer titles and excludes senior titles, level III or higher
and explicit experience minimums of three or more years in titles or
available descriptions. The worker groups company, title and city without
regard to case or repeated whitespace. It accounts for state and country
suffixes and Bangalore/Bengaluru and Gurgaon/Gurugram. Each stored job
keeps the other postings in `alternatives`. The website shows the newest representative.

The worker replaces `apps/web/data/jobs.json` atomically. Jobs with no
posting date come last. Board and source counts include successful reads,
even when a board has no matches. A partial refresh with jobs identifies
failed boards. A total failure or partial run without matches preserves the
previous file. A complete run without matches publishes an empty list.
Web builds read the bundled file. Refresh it separately before building.

For offline testing only, `node apps/worker/test/fixtures.ts` overwrites
the snapshot with synthetic responses marked `fixture`. Public pages
exclude them. Run `npm run worker` with network access for real listings.

Connectors recognize a limited set of skills in titles and descriptions.
Call `match(profile, job)` from `@jobsmith/core` for matched and missing
skills. The score is the rounded percentage of distinct job skills covered
by the profile, or zero when the job has no recognized skills.

## Headcount Labs

Set the worker environment using the names in [the example](../../.env.example).
With a private root `.env` file, Node 24 can load it explicitly with
`node --env-file=.env apps/worker/src/cli.ts`. Never expose these values
to a client bundle. An absent `HEADCOUNT_API_KEY` skips the API.

- `HEADCOUNT_MONTHLY_CAP` defaults to 50,000 records per UTC calendar
  month. Use an integer from 0 to 100000. Keep paid usage off. The
  connector only makes authenticated GET requests to the jobs and count
  endpoints. A [free count and the usage headers](https://headcountlabs.com/docs/rate-limits/)
  bound the first page and each subsequent page. Missing usage fails
  closed. Filtered records still count. The API binds page size to the
  [cursor](https://headcountlabs.com/docs/pagination/), so a refresh
  can stop with fewer than one page left in the budget.
- Run one worker on persistent disk. The private `.jobsmith/headcount.sqlite`
  file locks competing local refreshes and stores the first-seen window,
  cursor, cache and additional board slugs. Other machines and independent
  API consumers can spend the shared allowance between responses. Use one
  consumer for a strict custom account cap. This file stays local even
  when Postgres is configured.
- The first request covers the last 30 days. A completed window advances
  the next [first-seen filter](https://headcountlabs.com/docs/filters/).
  Capped walks keep their cursor. Failed reads leave the checkpoint
  unchanged. Retried pages may cost records again. Cached matches expire
  30 days after receipt. A job may close sooner, so check the source.
- The CLI counts direct ATS, company, apparent login and unusable links.
  Classification uses URL patterns without visiting the destination.
  Only public links enter matching. Headcount listings are manual only.
  New supported ATS slugs join the next board refresh.
- The public snapshot excludes usage, credentials, cursors and full
  descriptions. Headcount data follows the [Headcount Labs licence](https://headcountlabs.com/license/).
  Keep attribution on public pages and share a published derivative
  database under ODbL 1.0.

## Storage

`@jobsmith/core/storage` provides an in-memory SQLite store for tests.
The worker defaults to `.jobsmith/jobsmith.sqlite`. It upserts displayed
jobs and their alternative postings before replacing the web JSON.
The jobs table retains previous records for application references.
The snapshot defines the current public list.

For a later Postgres or Neon deployment, apply the
[initial migration](../../packages/core/migrations/001_initial.sql)
separately, then provide `DATABASE_URL` to the worker. It never runs
schema changes on Postgres. The new storage contract also covers users,
profiles, applications and tracker outcomes. The existing agent claim
database and the browser's personal tracker remain separate.
