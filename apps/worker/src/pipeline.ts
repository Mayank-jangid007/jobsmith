import type { CompanySlug, Job, Source, SourceConnector } from "@jobsmith/core"
import { ashby, greenhouse, lever } from "@jobsmith/sources"
import { dedupeJobs, filterJobs } from "./jobs.ts"

export const sampleBoards: readonly CompanySlug[] = [
  { source: "greenhouse", slug: "razorpaysoftwareprivatelimited", company: "Razorpay" },
  { source: "lever", slug: "meesho", company: "Meesho" },
  { source: "ashby", slug: "aiprise", company: "AiPrise" },
]

export async function runPipeline(
  boards: readonly CompanySlug[] = sampleBoards,
  connectors: Record<Source, SourceConnector> = {
    greenhouse: greenhouse(), lever: lever(), ashby: ashby(),
  },
  log: (line: string) => void = console.log,
) {
  const fetched: Job[] = []
  const errors: string[] = []
  for (const board of boards) {
    const label = board.source + "/" + board.slug
    const result = await connectors[board.source].fetchJobs(board)
    if (!result.ok) {
      const retry = result.retryAfter ? " (Retry-After: " + result.retryAfter + ")" : ""
      const message = label + " failed: " + result.error + retry
      errors.push(message)
      log(message)
      continue
    }
    log(label + " returned " + result.before + ", listed " + result.after)
    fetched.push(...result.jobs)
  }

  const filtered = filterJobs(fetched)
  const unique = dedupeJobs(filtered.jobs)
  const counts = { fetched: fetched.length, afterFilter: filtered.after, afterDedupe: unique.after }
  log("Fetched: " + counts.fetched)
  log("After filter: " + counts.afterFilter)
  log("After dedupe: " + counts.afterDedupe)
  return { jobs: unique.jobs, counts, errors }
}
