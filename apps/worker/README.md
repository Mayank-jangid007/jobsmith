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
available descriptions. Company, title and location are compared ignoring case
and repeated whitespace. Each group keeps its other postings in
`alternatives` in memory. The website shows the newest representative.

The worker replaces `apps/web/data/jobs.json` atomically. Jobs with no
posting date come last. Board and source counts include successful reads,
even when a board has no matches. A partial refresh with jobs identifies
failed boards. A total failure or partial run without matches preserves the
previous file. A complete run without matches publishes an empty list.
The Vercel prebuild logs board failures and continues with the available file.

For offline testing only, `node apps/worker/test/fixtures.ts` overwrites
the snapshot with synthetic responses marked `fixture`. Public pages
exclude them. Run `npm run worker` with network access for real listings.

Connectors recognize a limited set of skills in titles and descriptions.
Call `match(profile, job)` from `@jobsmith/core` for matched and missing
skills. The score is the rounded percentage of distinct job skills covered
by the profile, or zero when the job has no recognized skills.
