import { desc } from "drizzle-orm"
import { NextResponse } from "next/server"
import type { BoardSource, CompanySlug, Listing, SourceConnector } from "@jobsmith/core"
import { filterGlobalStages, jobRegion } from "@jobsmith/core/eligibility"
import { ashby, fetchRemoteJobs, greenhouse, headcount, lever, recruitee, smartrecruiters, workable } from "@jobsmith/sources"
import type { HeadcountWindow } from "@jobsmith/sources"
import { listingFromJob, mergeListings, secretMatches } from "../../../../lib/basic/logic"
import { refreshRuns, storeJobs } from "../../../../lib/basic/server"
import { getDb } from "../../../../lib/db"
export const runtime = "nodejs"; export const maxDuration = 60

const boards: CompanySlug[] = [
  { source: "greenhouse", slug: "razorpaysoftwareprivatelimited", company: "Razorpay" },
  { source: "lever", slug: "meesho", company: "Meesho" },
  { source: "ashby", slug: "aiprise", company: "AiPrise" },
  { source: "workable", slug: "fioneer", company: "SAP Fioneer" },
  { source: "smartrecruiters", slug: "Freshworks", company: "Freshworks" },
  { source: "recruitee", slug: "transperfect", company: "TransPerfect" },
  { source: "greenhouse", slug: "doordashindia", company: "DoorDash India" },
  { source: "greenhouse", slug: "nice", company: "NICE" },
  { source: "lever", slug: "hevodata", company: "Hevo Data" },
  { source: "lever", slug: "zimperium", company: "Zimperium" },
  { source: "smartrecruiters", slug: "blueoptima", company: "BlueOptima" },
]
const connectors: Record<BoardSource, SourceConnector> = { greenhouse: greenhouse(), lever: lever(), ashby: ashby(), workable: workable(), smartrecruiters: smartrecruiters(), recruitee: recruitee() }

// One refresh run spends at most this many Headcount records, then resumes
// from the saved cursor next run instead of walking a whole month at once.
const HEADCOUNT_PAGE = 100
const HEADCOUNT_BUDGET = 200

function withTimeout<T>(work: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    work,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms)),
  ])
}

interface RefreshState {
  summary?: string
  headcount?: { since: string; until: string; cursor?: string }
}

async function previousState(db: NonNullable<ReturnType<typeof getDb>>): Promise<RefreshState> {
  try {
    const [last] = await db.select({ detail: refreshRuns.detail }).from(refreshRuns)
      .orderBy(desc(refreshRuns.createdAt)).limit(1)
    if (!last?.detail) return {}
    const parsed = JSON.parse(last.detail) as RefreshState
    return parsed && typeof parsed === "object" ? parsed : {}
  } catch {
    return {}
  }
}

async function refresh(request: Request) {
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null
  if (!secretMatches(bearer, process.env.CRON_SECRET) && !secretMatches(request.headers.get("x-cron-secret"), process.env.CRON_SECRET)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  const started = Date.now()
  const storedListings: Listing[] = []
  let stored = 0
  // Store each source group as soon as it lands, so a slow or failing
  // source never discards the progress the others already made.
  const save = async (jobs: Listing[]) => {
    const merged = mergeListings([], jobs)
    if (merged.length) stored += await storeJobs(merged)
    storedListings.push(...merged)
    return merged.length
  }

  const atsWork = Promise.all(boards.map(async board => {
    try {
      const result = await withTimeout(connectors[board.source].fetchJobs(board), 12_000, `${board.source}/${board.slug}`)
      if (!result.ok) return { returned: 0, jobs: [] as Listing[], failed: `${board.source}/${board.slug}: ${result.error}` }
      return { returned: result.before, jobs: filterGlobalStages(result.jobs).jobs.map(listingFromJob), failed: null }
    } catch (error) {
      return { returned: 0, jobs: [] as Listing[], failed: `${board.source}/${board.slug}: ${error instanceof Error ? error.message : "failed"}` }
    }
  })).then(async results => {
    const jobs = results.flatMap(result => result.jobs)
    return {
      returned: results.reduce((sum, result) => sum + result.returned, 0),
      eligible: jobs.length,
      failures: results.flatMap(result => result.failed ? [result.failed] : []),
      stored: await save(jobs),
    }
  })

  const remoteWork = withTimeout(fetchRemoteJobs(), 15_000, "remote feeds")
    .then(async remote => ({
      returned: remote.returned, eligible: remote.jobs.length, feeds: remote.feeds,
      stored: await save(remote.jobs.map(listingFromJob)), error: null as string | null,
    }))
    .catch(error => ({
      returned: 0, eligible: 0, feeds: [] as { name: string; returned: number; error?: string }[],
      stored: 0, error: error instanceof Error ? error.message : "remote feeds failed",
    }))

  const state = await previousState(db)
  const headcountWork = (async () => {
    if (!process.env.HEADCOUNT_API_KEY) {
      return { returned: 0, eligible: 0, stored: 0, detail: "HEADCOUNT_API_KEY absent", next: state.headcount }
    }
    const until = new Date()
    const window: HeadcountWindow = state.headcount?.cursor
      ? { since: state.headcount.since, until: state.headcount.until, cursor: state.headcount.cursor, limit: HEADCOUNT_PAGE, maxRecords: HEADCOUNT_BUDGET }
      : {
          since: state.headcount?.until ?? new Date(until.getTime() - 30 * 86_400_000).toISOString(),
          until: until.toISOString(), limit: HEADCOUNT_PAGE, maxRecords: HEADCOUNT_BUDGET,
        }
    try {
      const result = await withTimeout(headcount().fetchJobs(window), 35_000, "headcount")
      if (!result.ok) {
        return { returned: result.usage.records, eligible: 0, stored: 0, detail: result.error, next: state.headcount }
      }
      const jobs = result.jobs.map(listingFromJob)
      const next = result.resume
        ? { since: window.since, until: window.until, cursor: result.resume.cursor }
        : { since: window.since, until: window.until }
      return {
        returned: result.before, eligible: jobs.length, stored: await save(jobs),
        detail: `usage ${result.usage.monthlyUsed}/${result.usage.cap}${result.resume ? "; more pages next run" : ""}`,
        next,
      }
    } catch (error) {
      // Records may already be charged; keep the old cursor so nothing is
      // skipped, and let the next run re-read this slice.
      return {
        returned: 0, eligible: 0, stored: 0,
        detail: error instanceof Error ? error.message : "headcount failed", next: state.headcount,
      }
    }
  })()

  const [ats, remote, head] = await Promise.all([atsWork, remoteWork, headcountWork])
  const regions = { india: 0, remote: 0, foreign: 0 }
  for (const job of mergeListings([], storedListings)) regions[jobRegion(job)]++
  const partial = ats.failures.length > 0 || Boolean(remote.error)
    || /timed out|HTTP|invalid|absent/i.test(head.detail)
  const summary = `ATS ${ats.eligible}/${ats.returned} failedBoards ${ats.failures.length}; `
    + `remote ${remote.eligible}/${remote.returned}${remote.error ? ` (${remote.error})` : ""}; `
    + `headcount ${head.eligible}/${head.returned} ${head.detail}; `
    + `regions india ${regions.india} remote ${regions.remote} foreign ${regions.foreign}`
  await db.insert(refreshRuns).values({
    source: "ats+remote+headcount", status: partial ? "partial" : "complete",
    returned: ats.returned + remote.returned + head.returned,
    eligible: ats.eligible + remote.eligible + head.eligible,
    stored,
    detail: JSON.stringify({ summary, regions, headcount: head.next ?? null }),
  })
  return NextResponse.json({
    ok: true, stored, regions, durationMs: Date.now() - started,
    ats: { returned: ats.returned, eligible: ats.eligible, failedBoards: ats.failures.length, failures: ats.failures },
    remote: { returned: remote.returned, eligible: remote.eligible, feeds: remote.feeds, error: remote.error },
    headcount: { returned: head.returned, eligible: head.eligible, detail: head.detail, resume: Boolean(head.next?.cursor) },
  })
}
export const GET = refresh; export const POST = refresh
