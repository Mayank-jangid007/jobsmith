# Jobsmith worker

From the repository root, use Node.js 24 or newer and run `npm ci`, then
`npm run worker`. The sample reads public listings from Razorpay, Meesho,
AiPrise, SAP Fioneer, Freshworks and TransPerfect. It needs network access
and sends no credentials. Run
`npm run typecheck` and `npm test` for offline verification after install.

`runPipeline(boards)` accepts a list of source, slug and company records.
It reports each board's raw and listed totals, fetched jobs and failed
boards per source, then counts listed jobs
fetched, jobs after filtering and jobs after deduplication. A failed board
produces an error. The CLI finishes the other boards and exits 1 if any
failed. Ashby direct-link-only postings stay out of public results.

The filter looks for India in the location or country fields, including
common Indian cities. Remote alone is insufficient. It accepts junior and
unlevelled developer titles and excludes senior titles, level III or higher
and titles with a minimum of three or more years. It does not infer years
from descriptions. Company, title and location are compared ignoring case
and repeated whitespace. Each group keeps its other postings in
`alternatives` for review before any application decision.

Connectors recognize a limited set of skills in titles and descriptions.
Call `match(profile, job)` from `@jobsmith/core` for matched and missing
skills. The score is the rounded percentage of distinct job skills covered
by the profile, or zero when the job has no recognized skills.
