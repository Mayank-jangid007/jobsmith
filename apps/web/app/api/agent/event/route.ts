import { NextResponse } from "next/server"
import { secretMatches } from "../../../../lib/paid/logic"
import { getDb } from "../../../../lib/db"
import { appendActivity, cleanActivityEvent, ensureWaitingColumns } from "../../../../lib/paid/activity"
import { applicationRuns } from "../../../../lib/paid/server"
import { and, eq, inArray } from "drizzle-orm"
export const runtime = "nodejs"
// Agent emits one timestamped activity event per step (form opened, resume
// uploaded, questions filled, submitting, screenshot proof) for the tracker
// thread. Only the worker that claimed the run may append.
export async function POST(request: Request) {
  if (!secretMatches(request.headers.get("x-agent-secret"), process.env.AGENT_WORKER_SECRET)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  const runId = String(body.runId ?? ""), workerId = String(body.workerId ?? "")
  const event = cleanActivityEvent(body)
  if (!runId || !workerId || !event) return NextResponse.json({ error: "Valid runId, workerId and step are required" }, { status: 400 })
  // Live takeover viewport: latest frame only in its own column, never
  // the activity thread (a frame every few seconds would flood it).
  if (event.step === "takeover") {
    await ensureWaitingColumns(db)
    if (event.screenshot) await db.update(applicationRuns)
      .set({ takeoverShot: event.screenshot, updatedAt: new Date() })
      .where(and(eq(applicationRuns.id, runId), eq(applicationRuns.claimedBy, workerId),
        inArray(applicationRuns.status, ["claimed", "submitting"]))).catch(() => {})
    return NextResponse.json({ ok: true })
  }
  await appendActivity(db, runId, event, workerId)
  // "Submitting" must be a real run status, not only an activity line:
  // the tracker step bar reads status, so step 3 never showed while the
  // run stayed "claimed" through the whole submit + receipt wait.
  if (event.step === "submitting") {
    await db.update(applicationRuns).set({ status: "submitting", updatedAt: new Date() })
      .where(and(eq(applicationRuns.id, runId), eq(applicationRuns.claimedBy, workerId),
        inArray(applicationRuns.status, ["claimed", "submitting"]))).catch(() => {})
  }
  return NextResponse.json({ ok: true })
}
