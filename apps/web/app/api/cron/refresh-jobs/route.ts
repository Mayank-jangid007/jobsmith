import { NextResponse } from "next/server"
import { headcount } from "@jobsmith/sources"
import { listingFromJob, mergeListings, secretMatches } from "../../../../lib/basic/logic"
import { currentJobs, refreshRuns, storeJobs } from "../../../../lib/basic/server"
import { getDb } from "../../../../lib/db"
export const runtime = "nodejs"; export const maxDuration = 60
async function refresh(request: Request) {
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null
  if (!secretMatches(bearer, process.env.CRON_SECRET) && !secretMatches(request.headers.get("x-cron-secret"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  if (!process.env.HEADCOUNT_API_KEY) return NextResponse.json({ error: "HEADCOUNT_API_KEY is not configured" }, { status: 503 })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  const until = new Date(), since = new Date(until.getTime() - 30 * 86_400_000)
  const result = await headcount().fetchJobs({ since: since.toISOString(), until: until.toISOString(), limit: 250 })
  if (!result.ok) {
    await db.insert(refreshRuns).values({ source: "headcount", status: "failed", detail: result.error })
    return NextResponse.json({ error: result.error }, { status: 502 })
  }
  const incoming = result.jobs.map(listingFromJob)
  const { jobs: existing } = await currentJobs()
  const merged = mergeListings(existing, incoming)
  const stored = await storeJobs(merged)
  await db.insert(refreshRuns).values({ source: "headcount", status: result.stopped ? "capped" : "complete", returned: result.before, eligible: incoming.length, stored, detail: `usage ${result.usage.monthlyUsed}/${result.usage.cap}` })
  return NextResponse.json({ ok: true, returned: result.before, eligible: incoming.length, stored, stopped: result.stopped, usage: result.usage })
}
export const GET = refresh
export const POST = refresh
