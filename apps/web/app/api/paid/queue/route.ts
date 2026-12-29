import { NextResponse } from "next/server"
import { and, desc, eq, sql } from "drizzle-orm"
import { applicationRuns, currentJobs, currentUser, enqueueJobs, entitlementFor } from "../../../../lib/paid/server"
import { isOfficialBoardJob, QueueError, screeningAnswer } from "../../../../lib/paid/logic"
import { getDb } from "../../../../lib/db"
import { checkoutMode, queueReady } from "../../../../lib/paid/readiness"
export const runtime = "nodejs"
export async function GET(request: Request) {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  const entitlement = await entitlementFor(user.id), db = getDb()
  if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  let runs
  try {
    runs = await db.select().from(applicationRuns).where(eq(applicationRuns.userId, user.id)).orderBy(desc(applicationRuns.updatedAt))
  } catch {
    return NextResponse.json({ error: "Tracker unavailable. Check again before approving jobs." }, { status: 503 })
  }
  if (new URL(request.url).searchParams.has("tracker")) return NextResponse.json({ runs, entitlement, queueReady: queueReady(), checkoutMode: checkoutMode() })
  const { jobs } = await currentJobs()
  return NextResponse.json({ entitlement, queueReady: queueReady(), checkoutMode: checkoutMode(), runs, totalJobs: jobs.length, jobs: jobs.filter(isOfficialBoardJob) })
}
export async function POST(request: Request) {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  if (!queueReady()) return NextResponse.json({ error: "The agent queue is disabled" }, { status: 503 })
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return NextResponse.json({ error: "Send the approved jobs as JSON" }, { status: 415 })
  }
  const body = await request.json().catch(() => ({})) as { jobIds?: unknown }
  const jobIds = body?.jobIds
  if (!Array.isArray(jobIds) || !jobIds.every(id => typeof id === "string" && id)) {
    return NextResponse.json({ error: "Select valid jobs" }, { status: 400 })
  }
  try { return NextResponse.json({ ok: true, ...(await enqueueJobs(user.id, jobIds)) }) }
  catch (error) { return NextResponse.json({ error: error instanceof QueueError ? error.message : "Could not queue applications" }, { status: 400 }) }
}
export async function PATCH(request: Request) {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  if (!queueReady()) return NextResponse.json({ error: "The agent queue is disabled" }, { status: 503 })
  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  if (!(await entitlementFor(user.id)).active) return NextResponse.json({ error: "Paid plan is not active" }, { status: 403 })
  const runId = String(body?.runId ?? "")
  const [run] = await db.select().from(applicationRuns).where(and(eq(applicationRuns.id, runId), eq(applicationRuns.userId, user.id))).limit(1)
  const answer = run && screeningAnswer(run, body.question, body.answer)
  if (!run || !answer) return NextResponse.json({ error: "Check the current question and allowed answers." }, { status: 409 })

  // Save only if we still own this exact pause. A lost response or stale
  // browser must never reset a claimed, submitted or unconfirmed run.
  const result = await db.execute(sql`
    WITH resumed AS (
      UPDATE application_run SET status = 'queued', "stopReason" = NULL, "pendingQuestion" = NULL,
        "claimedBy" = NULL, proof = NULL, "updatedAt" = now()
      WHERE id = ${runId} AND "userId" = ${user.id} AND status = 'paused'
        AND "stopReason" = 'question' AND "pendingQuestion" = ${run.pendingQuestion}
        AND proof = ${JSON.stringify(run.proof)}::jsonb
      RETURNING "userId"
    )
    INSERT INTO saved_answer (id, "userId", question, value)
    SELECT ${crypto.randomUUID()}, "userId", ${run.pendingQuestion}, ${answer} FROM resumed
    ON CONFLICT ("userId", question) DO UPDATE SET value = excluded.value, "updatedAt" = now()
    RETURNING id
  `)
  if (!result.rows.length) return NextResponse.json({ error: "This question has already changed." }, { status: 409 })
  return NextResponse.json({ ok: true })
}
