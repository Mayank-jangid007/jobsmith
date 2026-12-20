import type { CompanySlug, Job, Source, SourceConnector } from "@jobsmith/core"
import { ashby, greenhouse, lever, recruitee, smartrecruiters, workable } from "@jobsmith/sources"
import { dedupeJobs, filterJobs } from "./jobs.ts"

export const sampleBoards: readonly CompanySlug[] = [
  { source: "greenhouse", slug: "razorpaysoftwareprivatelimited", company: "Razorpay" },
  { source: "lever", slug: "meesho", company: "Meesho" },
  { source: "ashby", slug: "aiprise", company: "AiPrise" },
  { source: "workable", slug: "fioneer", company: "SAP Fioneer" },
  { source: "smartrecruiters", slug: "Freshworks", company: "Freshworks" },
  { source: "recruitee", slug: "transperfect", company: "TransPerfect" },
]

export async function runPipeline(
  boards: readonly CompanySlug[] = sampleBoards,
  connectors: Record<Source, SourceConnector> = {
    greenhouse: greenhouse(), lever: lever(), ashby: ashby(),
    workable: workable(), smartrecruiters: smartrecruiters(), recruitee: recruitee(),
  },
  log: (line: string) => void = console.log,
) {
  const fetched: Job[] = []
  const errors: string[] = []
  const sources = new Map<Source, { fetched: number, failed: number }>()
  for (const board of boards) {
    const source = sources.get(board.source) ?? { fetched: 0, failed: 0 }
    sources.set(board.source, source)
    const label = board.source + "/" + board.slug
    const result = await connectors[board.source].fetchJobs(board)
    if (!result.ok) {
      source.failed++
      const retry = result.retryAfter ? " (Retry-After: " + result.retryAfter + ")" : ""
      const message = label + " failed: " + result.error + retry
      errors.push(message)
      log(message)
      continue
    }
    log(label + " returned " + result.before + ", listed " + result.after)
    source.fetched += result.after
    fetched.push(...result.jobs)
  }

  for (const [name, source] of sources) {
    log(name + " fetched: " + source.fetched + ", failed boards: " + source.failed)
  }
  const filtered = filterJobs(fetched)
  const unique = dedupeJobs(filtered.jobs)
  const counts = { fetched: fetched.length, afterFilter: filtered.after, afterDedupe: unique.after }
  log("Fetched: " + counts.fetched)
  log("After filter: " + counts.afterFilter)
  log("After dedupe: " + counts.afterDedupe)
  return { jobs: unique.jobs, counts, errors }
}
