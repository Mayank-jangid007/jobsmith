import { NextResponse } from "next/server"
import { and, desc, eq } from "drizzle-orm"
import { applicationRuns, currentJobs, currentUser, enqueueJobs, entitlementFor, savedAnswers } from "../../../../lib/paid/server"
import { isOfficialBoardJob } from "../../../../lib/paid/logic"
import { getDb } from "../../../../lib/db"
import { checkoutReady, queueReady } from "../../../../lib/paid/readiness"
export const runtime = "nodejs"
export async function GET() {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  const entitlement = await entitlementFor(user.id), db = getDb()
  let runs: unknown[] = []
  if (db) { try { runs = await db.select().from(applicationRuns).where(eq(applicationRuns.userId, user.id)).orderBy(desc(applicationRuns.createdAt)).limit(50) } catch { /* migration pending */ } }
  const { jobs } = await currentJobs()
  return NextResponse.json({ entitlement, queueReady: queueReady(), checkoutConfigured: checkoutReady(), runs, jobs: jobs.filter(isOfficialBoardJob) })
}
export async function POST(request: Request) {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  if (!queueReady()) return NextResponse.json({ error: "Queueing awaits the Oracle host" }, { status: 503 })
  const body = await request.json().catch(() => ({})) as { jobIds?: unknown }
  const jobIds = Array.isArray(body.jobIds) ? body.jobIds.filter((id): id is string => typeof id === "string").slice(0, 10) : []
  try { return NextResponse.json({ ok: true, ...(await enqueueJobs(user.id, jobIds)) }) }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Could not queue applications" }, { status: 400 }) }
}
export async function PATCH(request: Request) {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  if (!queueReady()) return NextResponse.json({ error: "Queueing awaits the Oracle host" }, { status: 503 })
  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  if (!(await entitlementFor(user.id)).active) return NextResponse.json({ error: "Paid plan is not active" }, { status: 403 })
  const runId = String(body.runId ?? ""), answer = String(body.answer ?? "").trim()
  if (!runId || !answer) return NextResponse.json({ error: "Answer is required" }, { status: 400 })
  const [run] = await db.select().from(applicationRuns).where(and(eq(applicationRuns.id, runId), eq(applicationRuns.userId, user.id))).limit(1)
  if (!run || run.status !== "paused" || run.stopReason !== "question" || !run.pendingQuestion) return NextResponse.json({ error: "This run is not waiting for an answer" }, { status: 409 })
  await db.insert(savedAnswers).values({ userId: user.id, question: run.pendingQuestion, value: answer, updatedAt: new Date() })
    .onConflictDoUpdate({ target: [savedAnswers.userId, savedAnswers.question], set: { value: answer, updatedAt: new Date() } })
  await db.update(applicationRuns).set({ status: "queued", stopReason: null, pendingQuestion: null, claimedBy: null, claimedAt: null, updatedAt: new Date() }).where(eq(applicationRuns.id, run.id))
  return NextResponse.json({ ok: true })
}
