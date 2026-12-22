import type { CompanySlug, Job, JobsSnapshot, BoardSource, SourceConnector } from "@jobsmith/core"
import { ashby, greenhouse, lever, recruitee, smartrecruiters, workable } from "@jobsmith/sources"
import type { Feed } from "./headcount.ts"
import { boards as curatedBoards } from "./boards.ts"
import { dedupeJobs, filterStages } from "./jobs.ts"

export async function runPipeline(
  boards: readonly CompanySlug[] = curatedBoards,
  connectors: Record<BoardSource, SourceConnector> = {
    greenhouse: greenhouse(), lever: lever(), ashby: ashby(),
    workable: workable(), smartrecruiters: smartrecruiters(), recruitee: recruitee(),
  },
  log: (line: string) => void = console.log,
  feed?: Feed,
) {
  const fetched: Job[] = []
  const errors: string[] = []
  const failedBoards: string[] = []
  const sources = new Map<BoardSource, { fetched: number, failed: number }>()
  const successful = new Set<BoardSource>()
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
  const combined = [...filtered.jobs, ...(feed?.jobs ?? [])]
  // Keep the newest posting as the displayed representative of each group.
  combined.sort((a, b) => (b.postedAt ?? "").localeCompare(a.postedAt ?? ""))
  const unique = dedupeJobs(combined)
  const counts: JobsSnapshot["counts"] = {
    boardsAttempted: boards.length, boardsFetched: boards.length - errors.length,
    sourcesFetched: successful.size, returned, fetched: fetched.length,
    india: filtered.india, developers: filtered.developers,
    afterFilter: filtered.jobs.length, afterDedupe: unique.after,
  }
  let sourceCount = sources.size
  if (feed) {
    sourceCount++
    const { result, addedBoards, expired } = feed
    const { usage } = result
    const { records, invalid, loginWalls, directAts, companySites } = usage
    const eligible = result.ok ? result.after : 0
    const cached = feed.retained
    const status = !result.ok ? "failed" : result.stopped ? "capped" : "complete"
    counts.headcount = { status, returned: records, invalid, loginWalls, directAts, companySites,
      eligible, cached, expired, addedBoards, merged: combined.length }
    log(`Headcount ${status}: ${records} records, monthly used ${usage.monthlyUsed}, cap ${usage.cap}`)
    log(`Headcount links: ${directAts} direct ATS, ${companySites} company, ${loginWalls} login walls, ${invalid} unavailable`)
    log(`Headcount India: ${usage.india}, developer: ${usage.developers}, eligible: ${eligible}, cached: ${cached}, expired: ${expired}`)
    log(`Headcount boards: ${usage.discovered} discovered, ${addedBoards} added for next refresh`)
    if (result.ok) {
      counts.sourcesFetched++
      counts.returned += records
      counts.fetched += directAts + companySites
      counts.india += usage.india
      counts.developers += usage.developers
      counts.afterFilter += eligible
    } else {
      const message = result.error + (result.retryAfter ? " (Retry-After: " + result.retryAfter + ")" : "")
      errors.push(message)
      log(message)
    }
    log(`Headcount repeated IDs: ${eligible + cached - feed.jobs.length}`)
    log(`Merge: ${filtered.jobs.length} ATS + ${feed.jobs.length} Headcount = ${combined.length}, duplicates: ${combined.length - unique.after}`)
  }
  log(`Boards fetched: ${counts.boardsFetched}/${counts.boardsAttempted}, sources: ${counts.sourcesFetched}/${sourceCount}`)
  log(`Returned: ${counts.returned}, listed: ${counts.fetched}, India: ${counts.india}, developer: ${counts.developers}`)
  log("After filter: " + counts.afterFilter)
  log("After dedupe: " + counts.afterDedupe)
  return { jobs: unique.jobs, counts, failedBoards, errors }
}
