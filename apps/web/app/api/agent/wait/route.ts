import { NextResponse } from "next/server"
import { and, eq, inArray } from "drizzle-orm"
import { secretMatches, validateTakeoverAction, validateWorkerOutcome } from "../../../../lib/paid/logic"
import { applicationRuns } from "../../../../lib/paid/server"
import { getDb } from "../../../../lib/db"
import { appendActivity, ensureWaitingColumns } from "../../../../lib/paid/activity"
import { emailKindForOutcome, ensurePauseNotifiedColumn, notifyAgentEmail } from "../../../../lib/paid/notify"
export const runtime = "nodejs"

// True resume-from-question (Mayank, 30 Dec 2026): the agent does NOT
// restart the form after a question. It holds the same page open, posts
// the questions here (action "ask"), the tracker shows them on the live
// run, the user's answers land in waitingAnswers, and the supervisor
// polls (action "poll") and delivers them to the waiting page, which
// fills only those fields and continues to submit. The wait is bounded:
// after WAIT_MS with no answer the agent falls back to the old paused
// outcome (answers save, re-queue restarts) - only then, never by default.
const WAIT_MS = 10 * 60_000

export async function POST(request: Request) {
  if (!secretMatches(request.headers.get("x-agent-secret"), process.env.AGENT_WORKER_SECRET)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  await ensurePauseNotifiedColumn(db)
  await ensureWaitingColumns(db)
  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  const runId = String(body.runId ?? ""), workerId = String(body.workerId ?? "")
  if (!runId || !workerId) return NextResponse.json({ error: "Valid runId and workerId are required" }, { status: 400 })

  // Captcha takeover: agent holds the filled page open. captcha-start
  // registers the live window on the claimed run (10 min, same bound as
  // question wait); captcha-poll delivers one validated user action.
  if (body.action === "captcha-start") {
    const [updated] = await db.update(applicationRuns).set({
      takeoverUntil: new Date(Date.now() + WAIT_MS), takeoverActions: [],
      stopReason: "captcha", pendingQuestion: "Solve the CAPTCHA on the filled form in the tracker, then press Submit now.",
      updatedAt: new Date(),
    }).where(and(eq(applicationRuns.id, runId), eq(applicationRuns.claimedBy, workerId),
      inArray(applicationRuns.status, ["claimed", "submitting"]))).returning()
    if (!updated) return NextResponse.json({ error: "Run is not claimed by this worker" }, { status: 409 })
    await appendActivity(db, runId, {
      at: new Date().toISOString(), step: "waiting",
      label: "CAPTCHA — solve it on the filled form",
      detail: "Your details are already filled. Click the CAPTCHA in the live view in the tracker, then press Submit now. The form will not restart.",
    }, workerId).catch(() => {})
    const emailKind = emailKindForOutcome("paused", "captcha", Boolean(updated.pauseNotifiedAt))
    if (emailKind) {
      const sent = await notifyAgentEmail({
        userId: updated.userId, company: updated.company, title: updated.title,
        kind: emailKind, applyUrl: updated.applyUrl,
        detail: "A CAPTCHA appeared on the filled form. Open the tracker, solve it on the live filled form, then press Submit now.",
      })
      if (sent) await db.update(applicationRuns).set({ pauseNotifiedAt: new Date() })
        .where(eq(applicationRuns.id, runId)).catch(() => {})
    }
    return NextResponse.json({ ok: true, takeoverUntil: updated.takeoverUntil })
  }
  if (body.action === "captcha-poll") {
    const [run] = await db.select().from(applicationRuns)
      .where(and(eq(applicationRuns.id, runId), eq(applicationRuns.claimedBy, workerId))).limit(1)
    if (!run) return NextResponse.json({ error: "Run is not claimed by this worker" }, { status: 409 })
    const queued = Array.isArray(run.takeoverActions) ? run.takeoverActions : []
    if (queued.length) {
      const [next, ...rest] = queued
      await db.update(applicationRuns).set({ takeoverActions: rest, updatedAt: new Date() })
        .where(and(eq(applicationRuns.id, runId), eq(applicationRuns.claimedBy, workerId)))
      const action = validateTakeoverAction(next)
      if (action?.type === "submit" || action?.type === "cancel")
        await db.update(applicationRuns).set({
          takeoverUntil: null, takeoverActions: null, takeoverShot: null,
          stopReason: null, pendingQuestion: null, updatedAt: new Date(),
        }).where(and(eq(applicationRuns.id, runId), eq(applicationRuns.claimedBy, workerId))).catch(() => {})
      return NextResponse.json({ action })
    }
    if (!run.takeoverUntil || run.takeoverUntil.getTime() <= Date.now())
      return NextResponse.json({ timeout: true })
    return NextResponse.json({ waiting: true })
  }

  if (body.action === "poll") {
    const [run] = await db.select().from(applicationRuns)
      .where(and(eq(applicationRuns.id, runId), eq(applicationRuns.claimedBy, workerId))).limit(1)
    if (!run) return NextResponse.json({ error: "Run is not claimed by this worker" }, { status: 409 })
    if (run.waitingAnswers?.length) {
      const answers = run.waitingAnswers
      await db.update(applicationRuns).set({
        waitingQuestion: null, waitingAnswers: null, waitingUntil: null,
        stopReason: null, pendingQuestion: null, proof: null, updatedAt: new Date(),
      }).where(and(eq(applicationRuns.id, runId), eq(applicationRuns.claimedBy, workerId)))
      return NextResponse.json({ answers })
    }
    if (!run.waitingUntil || run.waitingUntil.getTime() <= Date.now())
      return NextResponse.json({ timeout: true })
    return NextResponse.json({ waiting: true })
  }

  // action "ask": register the questions on the live claimed run.
  const outcome = validateWorkerOutcome({ state: "paused", pending: {
    kind: "question",
    text: Array.isArray(body.questions) ? (body.questions[0] as { text?: string })?.text : undefined,
    questions: body.questions,
  } })
  if (!outcome || outcome.state !== "paused" || !outcome.pending.questions?.length)
    return NextResponse.json({ error: "Valid questions are required" }, { status: 400 })
  const questions = outcome.pending.questions
  const [updated] = await db.update(applicationRuns).set({
    waitingQuestion: questions, waitingAnswers: null,
    waitingUntil: new Date(Date.now() + WAIT_MS),
    stopReason: "question", pendingQuestion: questions[0]!.text,
    proof: outcome as unknown as Record<string, unknown>, updatedAt: new Date(),
  }).where(and(eq(applicationRuns.id, runId), eq(applicationRuns.claimedBy, workerId),
    inArray(applicationRuns.status, ["claimed", "submitting"]))).returning()
  if (!updated) return NextResponse.json({ error: "Run is not claimed by this worker" }, { status: 409 })
  await appendActivity(db, runId, {
    at: new Date().toISOString(), step: "waiting",
    label: "Waiting for your answer — the form is open on this page",
    detail: questions.map(q => q.text).join(" · ") +
      "\nOnce you answer, the agent will fill only this field and submit from here. The form will not restart and the resume will not be uploaded again.",
  }, workerId).catch(() => {})
  // Same two-email rule: first question wait emails once, later waits
  // in the same application do not.
  const emailKind = emailKindForOutcome("paused", "question", Boolean(updated.pauseNotifiedAt))
  if (emailKind) {
    const sent = await notifyAgentEmail({
      userId: updated.userId, company: updated.company, title: updated.title,
      kind: emailKind, applyUrl: updated.applyUrl,
      detail: questions.map(q => q.text).join("\n"),
    })
    if (sent) await db.update(applicationRuns).set({ pauseNotifiedAt: new Date() })
      .where(eq(applicationRuns.id, runId)).catch(() => {})
  }
  return NextResponse.json({ ok: true, waitingUntil: updated.waitingUntil })
}
