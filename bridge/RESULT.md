# Jobsmith agent rules on Neon · 1 January 2027

**Local implementation only. Full verification is blocked. No live migration, seed or deployment has been performed.**

## What changed

- Migration `apps/web/drizzle/0011_agent_rule.sql` and the Drizzle schema
  define `agent_rule`. The authenticated claim route attempts the same
  setup after responding. A failed extension install cannot block a claim.
- `npm run seed:agent-rules` embeds only new or changed Markdown chunks
  in batches of up to 25. It saves progress, prunes obsolete IDs only
  after success and re-embeds on model changes.
- The worker searches by cosine distance for up to three matches per
  unknown required field, current-job instruction or post-submit reading.
  It uses the Markdown shipped in the worker image to resolve IDs. Stale
  IDs and altered database text cannot inject instructions. The tracker
  records source and section names. Missing configuration, unavailable
  pgvector, empty results, errors and a 3.5-second lookup timeout all
  leave the code path available.
- The existing instruction parser retains control. An optional Gemini
  classification can explain a matching request in the tracker. It cannot
  authorize Verify, retries, screenshots or submission. The agent still
  uses provided data first, asks unknown questions on the open form and
  requires board proof. The former tracker code input and emailed-code
  submission path were removed in all modes. Verification belongs on the
  official board. No existing production data was modified.

## Local checks

| Check | Result |
| --- | --- |
| Focused strict TypeScript for retrieval, agent entry point, tracker helpers and answer provider | Passed |
| Rule tests | 12 passed |
| Additional targeted mapping, receipt, login and protected-answer checks | 5 passed |
| Offline seed and repeat with mock embeddings and store | 169 changes in 7 batches, then 0 changes and 0 removals |
| Migration and self-heal DDL comparison | Matched |
| Full suite before edits | 258 total, 181 passed, 7 failed, 70 skipped |
| Full suite after edits | 272 total, 195 passed, same 7 failed, 70 skipped |
| Root typecheck | Failed on missing pdf-lib |
| Web typecheck | Missing Drizzle, Neon, authentication and PDF dependencies |
| Production build | Webpack could not resolve drizzle-orm |

The seven failures involve PDF imports, child startup and tracker events.
The required Playwright Chromium was missing. A cached headless browser
exited with SIGTRAP before the two OTP fixtures ran. The sandbox could
not resolve the npm registry. Approval requests failed for a clean
dependency install, running the browser outside the sandbox and staging
in the main checkout.

The working tree contains the changes. A separate single-commit delivery
based on `39a95f2` is in `.jobsmith/jobsmith-rules-39a95f2.bundle`.
Use it only if the bridge has not already committed the edits. From a
clean checkout of the base, run `git bundle verify /path/to/jobsmith-rules-39a95f2.bundle`,
`git fetch /path/to/jobsmith-rules-39a95f2.bundle HEAD` and
`git merge --ff-only FETCH_HEAD`.

## Remaining rollout and verification

1. From a clean checkout on Node 24, run `npm ci`,
   `npx playwright install chromium`, `npm run typecheck`, `npm test`
   and `npm run build`. Resolve failures before deploying.
2. In the intended Neon database, run all of
   `apps/web/drizzle/0011_agent_rule.sql` as a role allowed to create
   the extension and table. Like migrations 0008–0010, this SQL is
   outside the Drizzle journal, which ends at 0007. Check
   `SELECT extversion FROM pg_extension WHERE extname = 'vector';` and
   `SELECT to_regclass('public.agent_rule');`. Self-heal does not seed.
3. In a trusted seed environment, set `DATABASE_URL` to a TLS PostgreSQL
   connection for that database with SELECT, INSERT, UPDATE and DELETE
   on `agent_rule`. Set `GEMINI_API_KEY` for Gemini embeddings. The optional
   `GEMINI_EMBEDDING_MODEL` defaults to `gemini-embedding-2` at 768
   dimensions. Use the same embedding model in the worker.
   See Google's [embedding guide](https://ai.google.dev/gemini-api/docs/embeddings)
   and [free-tier pricing](https://ai.google.dev/gemini-api/docs/pricing#gemini-embedding-2).
4. From the repository root run `npm run seed:agent-rules`. Rerun after
   a quota interruption, Markdown edit or model change. A second unchanged
   run should report zero changes and removals. Check
   `SELECT source_file, embedding_model, count(*) FROM agent_rule GROUP BY 1, 2;`.
   This revision expects 136 main rules, 6 upgrade chunks, 14 tailored
   resume chunks and 13 AGENTS.md rules.
5. Deploy the web app and Railway worker from this same revision. Keep
   the web app on the same Neon database. In Railway set `DATABASE_URL`
   with read access to `agent_rule`, `GEMINI_API_KEY` and any matching
   `GEMINI_EMBEDDING_MODEL` override. Keep existing queue settings and
   `GEMINI_MODEL` for generation. Redeploy the worker to load the variables
   and the four Markdown files included in the Docker image.
6. Verify with a controlled application fixture. Check the tracker for
   retrieved sections at each of the three decision points, an unsupported
   question waiting on the same page and a genuine receipt before Submitted.
   Repeat with retrieval disabled in staging and confirm the original
   decisions still run. No real employer submission is needed for this check.
