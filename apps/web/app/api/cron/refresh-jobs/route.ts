import { NextResponse } from "next/server"
import type { BoardSource, CompanySlug, Listing, SourceConnector } from "@jobsmith/core"
import { filterGlobalStages } from "@jobsmith/core/eligibility"
import { ashby, fetchRemoteJobs, greenhouse, headcount, lever, recruitee, smartrecruiters, workable } from "@jobsmith/sources"
import { listingFromJob, mergeListings, secretMatches } from "../../../../lib/basic/logic"
import { currentJobs, refreshRuns, storeJobs } from "../../../../lib/basic/server"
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
async function refresh(request: Request) {
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null
  if (!secretMatches(bearer, process.env.CRON_SECRET) && !secretMatches(request.headers.get("x-cron-secret"), process.env.CRON_SECRET)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  const atsJobs: Listing[] = []; let atsReturned = 0, atsFailed = 0
  for (const board of boards) {
    const result = await connectors[board.source].fetchJobs(board)
    if (!result.ok) { atsFailed++; continue }
    atsReturned += result.before; atsJobs.push(...filterGlobalStages(result.jobs).jobs.map(listingFromJob))
  }
  const remote = await fetchRemoteJobs(); const remoteJobs = remote.jobs.map(listingFromJob)
  let headcountJobs: Listing[] = [], headcountDetail = "HEADCOUNT_API_KEY absent", headcountReturned = 0
  if (process.env.HEADCOUNT_API_KEY) {
    const until = new Date(), since = new Date(until.getTime() - 30 * 86_400_000)
    const result = await headcount().fetchJobs({ since: since.toISOString(), until: until.toISOString(), limit: 250 })
    if (result.ok) { headcountJobs = result.jobs.map(listingFromJob); headcountReturned = result.before; headcountDetail = `usage ${result.usage.monthlyUsed}/${result.usage.cap}` }
    else headcountDetail = result.error
  }
  const { jobs: existing } = await currentJobs()
  const merged = mergeListings(existing, [...atsJobs, ...remoteJobs, ...headcountJobs])
  const stored = await storeJobs(merged)
  const detail = `ATS ${atsJobs.length}/${atsReturned} failedBoards ${atsFailed}; remote ${remoteJobs.length}/${remote.returned}; headcount ${headcountJobs.length}/${headcountReturned} ${headcountDetail}`
  await db.insert(refreshRuns).values({ source: "ats+remote+headcount", status: atsFailed ? "partial" : "complete", returned: atsReturned + remote.returned + headcountReturned, eligible: atsJobs.length + remoteJobs.length + headcountJobs.length, stored, detail })
  return NextResponse.json({ ok: true, stored, ats: { returned: atsReturned, eligible: atsJobs.length, failedBoards: atsFailed }, remote: { returned: remote.returned, eligible: remoteJobs.length, feeds: remote.feeds }, headcount: { returned: headcountReturned, eligible: headcountJobs.length, detail: headcountDetail } })
}
export const GET = refresh; export const POST = refresh
