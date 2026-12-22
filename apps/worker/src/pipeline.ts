import type { CompanySlug, Job, JobsSnapshot, Source, SourceConnector } from "@jobsmith/core"
import { ashby, greenhouse, lever, recruitee, smartrecruiters, workable } from "@jobsmith/sources"
import { boards as curatedBoards } from "./boards.ts"
import { dedupeJobs, filterStages } from "./jobs.ts"

export async function runPipeline(
  boards: readonly CompanySlug[] = curatedBoards,
  connectors: Record<Source, SourceConnector> = {
    greenhouse: greenhouse(), lever: lever(), ashby: ashby(),
    workable: workable(), smartrecruiters: smartrecruiters(), recruitee: recruitee(),
  },
  log: (line: string) => void = console.log,
) {
  const fetched: Job[] = []
  const errors: string[] = []
  const failedBoards: string[] = []
  const sources = new Map<Source, { fetched: number, failed: number }>()
  const successful = new Set<Source>()
  let returned = 0
  for (const board of boards) {
    const source = sources.get(board.source) ?? { fetched: 0, failed: 0 }
    sources.set(board.source, source)
    const label = board.source + "/" + board.slug
    const result = await connectors[board.source].fetchJobs(board)
    if (!result.ok) {
      source.failed++
      failedBoards.push(label)
      const retry = result.retryAfter ? " (Retry-After: " + result.retryAfter + ")" : ""
      const message = label + " failed: " + result.error + retry
      errors.push(message)
      log(message)
      continue
    }
    successful.add(board.source)
    returned += result.before
    log(label + " returned " + result.before + ", listed " + result.after)
    source.fetched += result.after
    fetched.push(...result.jobs)
  }

  for (const [name, source] of sources) {
    log(name + " fetched: " + source.fetched + ", failed boards: " + source.failed)
  }
  const filtered = filterStages(fetched)
  // Keep the newest posting as the displayed representative of each group.
  filtered.jobs.sort((a, b) => (b.postedAt ?? "").localeCompare(a.postedAt ?? ""))
  const unique = dedupeJobs(filtered.jobs)
  const counts: JobsSnapshot["counts"] = {
    boardsAttempted: boards.length, boardsFetched: boards.length - errors.length,
    sourcesFetched: successful.size, returned, fetched: fetched.length,
    india: filtered.india, developers: filtered.developers,
    afterFilter: filtered.jobs.length, afterDedupe: unique.after,
  }
  log(`Boards fetched: ${counts.boardsFetched}/${counts.boardsAttempted}, sources: ${counts.sourcesFetched}/${sources.size}`)
  log(`Returned: ${returned}, listed: ${counts.fetched}, India: ${counts.india}, developer: ${counts.developers}`)
  log("After filter: " + counts.afterFilter)
  log("After dedupe: " + counts.afterDedupe)
  return { jobs: unique.jobs, counts, failedBoards, errors }
}
