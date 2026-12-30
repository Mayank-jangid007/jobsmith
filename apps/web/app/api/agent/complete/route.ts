import { NextResponse } from "next/server"
import { and, eq } from "drizzle-orm"
import { secretMatches, validateWorkerOutcome } from "../../../../lib/paid/logic"
import { applicationRuns } from "../../../../lib/paid/server"
import { getDb } from "../../../../lib/db"
import { notifyAgentStopped } from "../../../../lib/paid/notify"
import { appendActivity } from "../../../../lib/paid/activity"
export const runtime = "nodejs"
export async function POST(request: Request) {
  if (!secretMatches(request.headers.get("x-agent-secret"), process.env.AGENT_WORKER_SECRET)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  const runId = String(body.runId ?? ""), workerId = String(body.workerId ?? "")
  const outcome = validateWorkerOutcome(body.outcome)
  if (!runId || !workerId || !outcome) return NextResponse.json({ error: "Valid runId, workerId and outcome with proof are required" }, { status: 400 })
  const status = outcome.state === "submitted" ? "submitted" : outcome.state
  const [updated] = await db.update(applicationRuns).set({
    status, claimedBy: null,
    proof: outcome as unknown as Record<string, unknown>,
    stopReason: outcome.state === "paused" ? outcome.pending.kind : outcome.state === "submitted" ? null : outcome.reason,
    pendingQuestion: outcome.state === "paused" ? outcome.pending.text : null,
    submittedAt: outcome.state === "submitted" ? new Date() : null,
    updatedAt: new Date(),
  }).where(and(eq(applicationRuns.id, runId), eq(applicationRuns.claimedBy, workerId), eq(applicationRuns.status, "claimed"))).returning()
  if (!updated) return NextResponse.json({ error: "Run is not claimed by this worker" }, { status: 409 })
  await appendActivity(db, runId, {
    at: new Date().toISOString(), step: outcome.state,
    label: outcome.state === "submitted" ? "Submitted — application sent"
      : outcome.state === "paused" ? "Paused — waiting for your answer"
      : outcome.state === "failed" ? "Failed" : "Unconfirmed — agent interrupted",
    detail: outcome.state === "submitted" ? outcome.confirmation
      : outcome.state === "paused"
        ? (outcome.pending.questions?.map(q => q.text).join(" · ") ?? outcome.pending.text)
        : outcome.reason,
  }).catch(() => {})
  // The claimed -> paused/failed/unconfirmed transition above happens once
  // per pause, so this email is sent once per pause. Never blocks the reply.
  if (outcome.state === "paused" || outcome.state === "failed" || outcome.state === "unconfirmed") {
    await notifyAgentStopped({
      userId: updated.userId, company: updated.company, title: updated.title,
      kind: outcome.state === "paused" ? (outcome.pending.kind === "captcha" ? "captcha" : "question") : outcome.state,
      detail: outcome.state === "paused"
        ? (outcome.pending.questions?.map(q => q.text).join("\n") ?? outcome.pending.text)
        : outcome.reason,
    })
  }
  return NextResponse.json({ ok: true, run: updated })
}
