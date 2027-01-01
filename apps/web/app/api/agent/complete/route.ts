import { NextResponse } from "next/server"
import { and, eq, or } from "drizzle-orm"
import { secretMatches, validateWorkerOutcome } from "../../../../lib/paid/logic"
import { applicationRuns } from "../../../../lib/paid/server"
import { getDb } from "../../../../lib/db"
import { emailKindForOutcome, ensurePauseNotifiedColumn, notifyAgentEmail } from "../../../../lib/paid/notify"
import { appendActivity, ensureWaitingColumns } from "../../../../lib/paid/activity"
import { ensureTailoredResumeColumns, TAILORED_RESUME_VERSION } from "../../../../lib/paid/tailored-resume"
export const runtime = "nodejs"
export async function POST(request: Request) {
  if (!secretMatches(request.headers.get("x-agent-secret"), process.env.AGENT_WORKER_SECRET)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  await ensurePauseNotifiedColumn(db)
  await ensureWaitingColumns(db)
  await ensureTailoredResumeColumns(db)
  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  const runId = String(body.runId ?? ""), workerId = String(body.workerId ?? "")
  const outcome = validateWorkerOutcome(body.outcome)
  if (!runId || !workerId || !outcome) return NextResponse.json({ error: "Valid runId, workerId and outcome with proof are required" }, { status: 400 })
  const status = outcome.state === "submitted" ? "submitted" : outcome.state
  // First-attempt tailored PDF from the agent: store it on the run so
  // retries reuse it and never tailor again (1 Jan 2027).
  const tailoredData = typeof body.tailoredResumeData === "string"
    && body.tailoredResumeData.length < 8_000_000
    && Buffer.from(body.tailoredResumeData, "base64").subarray(0, 4).toString() === "%PDF"
    ? body.tailoredResumeData : null
  const [updated] = await db.update(applicationRuns).set({
    status, claimedBy: null, waitingQuestion: null, waitingAnswers: null, waitingUntil: null,
    proof: outcome as unknown as Record<string, unknown>,
    stopReason: outcome.state === "paused" ? outcome.pending.kind : outcome.state === "submitted" ? null : outcome.reason,
    pendingQuestion: outcome.state === "paused" ? outcome.pending.text : null,
    submittedAt: outcome.state === "submitted" ? new Date() : null,
    ...(tailoredData && { tailoredResumeData: tailoredData,
      tailoredResumeVersion: TAILORED_RESUME_VERSION,
      tailoredResumeFileName: String(body.tailoredResumeFileName ?? "Mayank_Jangid_Resume.pdf").slice(0, 120) }),
    updatedAt: new Date(),
  // A run the stale sweep marked unconfirmed keeps its claimedBy, so the
  // same worker can still deliver the real outcome (e.g. it was only
  // network-partitioned, or a redeploy drained slowly). A user retry or
  // remove clears claimedBy/the row, closing this window. Other
  // unconfirmed runs have claimedBy null, so they never match here.
  }).where(and(eq(applicationRuns.id, runId), eq(applicationRuns.claimedBy, workerId),
    or(eq(applicationRuns.status, "claimed"), eq(applicationRuns.status, "submitting"), eq(applicationRuns.status, "unconfirmed")))).returning()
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
  // Two emails per application at most (30 Dec 2026): the first question
  // pause, and submitted. Repeat pauses and failed/unconfirmed runs never
  // email; the tracker shows those. pauseNotifiedAt is set only after the
  // pause email actually sends, so a mail outage retries on the next pause
  // instead of silently swallowing the one allowed email.
  const emailKind = emailKindForOutcome(
    outcome.state,
    outcome.state === "paused" ? outcome.pending.kind : null,
    Boolean(updated.pauseNotifiedAt),
  )
  if (emailKind) {
    const sent = await notifyAgentEmail({
      userId: updated.userId, company: updated.company, title: updated.title,
      kind: emailKind, applyUrl: updated.applyUrl,
      detail: outcome.state === "paused"
        ? (outcome.pending.questions?.map(q => q.text).join("\n") ?? outcome.pending.text)
        : outcome.state === "submitted" ? outcome.confirmation : null,
    })
    if (sent && emailKind !== "submitted") {
      await db.update(applicationRuns).set({ pauseNotifiedAt: new Date() })
        .where(eq(applicationRuns.id, runId)).catch(() => {})
    }
  }
  return NextResponse.json({ ok: true, run: updated })
}
