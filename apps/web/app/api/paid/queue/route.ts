import { NextResponse } from "next/server"
import { and, desc, eq, sql } from "drizzle-orm"
import { applicationRuns, currentJobs, currentUser, enqueueJobs, entitlementFor } from "../../../../lib/paid/server"
import { isOfficialBoardJob, screeningAnswer, pausedResume } from "../../../../lib/paid/logic"
import { queueApproval } from "../../../../lib/paid/queue"
import { getDb } from "../../../../lib/db"
import { checkoutMode, queueReady } from "../../../../lib/paid/readiness"
import { ensureActivityColumn } from "../../../../lib/paid/activity"
export const runtime = "nodejs"
export async function GET(request: Request) {
  try { return await loadQueue(request) }
  catch { return NextResponse.json({ error: "Tracker unavailable. Check again before approving jobs." }, { status: 503 }) }
}
async function loadQueue(request: Request) {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  const entitlement = await entitlementFor(user.id), db = getDb()
  if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  if (entitlement.migrationPending) return NextResponse.json({ error: "Could not verify your Paid plan. Try again later." }, { status: 503 })
  await ensureActivityColumn(db)
  const runs = await db.select().from(applicationRuns).where(eq(applicationRuns.userId, user.id)).orderBy(desc(applicationRuns.updatedAt))
  if (new URL(request.url).searchParams.has("tracker")) return NextResponse.json({ runs, entitlement, queueReady: queueReady(), checkoutMode: checkoutMode() })
  const { jobs } = await currentJobs()
  return NextResponse.json({ entitlement, queueReady: queueReady(), checkoutMode: checkoutMode(), runs, totalJobs: jobs.length, jobs: jobs.filter(isOfficialBoardJob) })
}
export function POST(request: Request) {
  return queueApproval(request, { currentUser, enqueueJobs })
}
export async function PATCH(request: Request) {
  try { return await resumeApplication(request) }
  catch { return NextResponse.json({ error: "Could not confirm the answer was saved. Check your tracker before retrying." }, { status: 503 }) }
}
async function resumeApplication(request: Request) {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  if (!queueReady()) return NextResponse.json({ error: "The agent queue is disabled" }, { status: 503 })
  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  if (!(await entitlementFor(user.id)).active) return NextResponse.json({ error: "Paid plan is not active" }, { status: 403 })
  const runId = String(body?.runId ?? "")
  if (body.action === "remove") {
    const removed = await db.execute(sql`
      DELETE FROM application_run WHERE id = ${runId} AND "userId" = ${user.id}
        AND status IN ('paused', 'unconfirmed', 'failed') RETURNING id`)
    if (!removed.rows.length) return NextResponse.json({ error: "Only paused, unconfirmed or failed applications can be removed." }, { status: 409 })
    return NextResponse.json({ ok: true, removed: true })
  }
  if (body.action === "retry") {
    const retried = await db.execute(sql`
      UPDATE application_run SET status='queued', "stopReason"=NULL, "pendingQuestion"=NULL, "claimedBy"=NULL, proof=NULL, "updatedAt"=now()
      WHERE id=${runId} AND "userId"=${user.id} AND status IN ('failed','paused') RETURNING id`)
    if (!retried.rows.length) return NextResponse.json({ error: "Only failed or paused applications can be retried." }, { status: 409 })
    return NextResponse.json({ ok: true, retried: true })
  }
  const [run] = await db.select().from(applicationRuns).where(and(eq(applicationRuns.id, runId), eq(applicationRuns.userId, user.id))).limit(1)
  if (body.action === "captcha-done" || body.action === "resume-done") {
    if (!run || !pausedResume(run)) return NextResponse.json({ error: "This run is not waiting for you to resume it." }, { status: 409 })
    const resumed = await db.execute(sql`
      UPDATE application_run SET status = 'queued', "stopReason" = NULL, "pendingQuestion" = NULL,
        "claimedBy" = NULL, proof = NULL, "updatedAt" = now()
      WHERE id = ${runId} AND "userId" = ${user.id} AND status = 'paused' AND "stopReason" = ${run.stopReason}
        AND proof = ${JSON.stringify(run.proof)}::jsonb RETURNING id`)
    if (!resumed.rows.length) return NextResponse.json({ error: "This pause has already changed." }, { status: 409 })
    return NextResponse.json({ ok: true })
  }
  const answer = run && screeningAnswer(run, body.question, body.answer)
  if (!run || !answer) return NextResponse.json({ error: "Check the current question and allowed answers." }, { status: 409 })

  // Save only if we still own this exact pause. A lost response or stale
  // browser must never reset a claimed, submitted or unconfirmed run.
  const result = await db.execute(sql`
    WITH resumed AS (
      UPDATE application_run SET status = 'queued', "stopReason" = NULL, "pendingQuestion" = NULL,
        "claimedBy" = NULL, proof = NULL, "updatedAt" = now()
      WHERE id = ${runId} AND "userId" = ${user.id} AND status = 'paused'
        AND "stopReason" = ${run.stopReason} AND "pendingQuestion" = ${run.pendingQuestion}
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
