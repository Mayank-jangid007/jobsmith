import { NextResponse } from "next/server"
import { protectedInstruction } from "@jobsmith/core"
import { and, desc, eq, sql } from "drizzle-orm"
import { applicationRuns, currentJobs, currentUser, enqueueJobs, enqueueLink, entitlementFor, profiles, savedAnswers } from "../../../../lib/paid/server"
import { isLiveWaiting, screeningAnswer, screeningAnswers, pausedResume } from "../../../../lib/paid/logic"
import { queueApproval } from "../../../../lib/paid/queue"
import { getDb } from "../../../../lib/db"
import { checkoutMode, queueReady } from "../../../../lib/paid/readiness"
import { ensureActivityColumn, ensureWaitingColumns } from "../../../../lib/paid/activity"
import { ensurePauseNotifiedColumn } from "../../../../lib/paid/notify"
import { autofillScript, prefilledApplyUrl } from "../../../../lib/paid/prefill"
import { ensureTailoredResumeColumns } from "../../../../lib/paid/tailored-resume"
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
  // Plan check stays light: the jobs board only needs plan + run
  // statuses. Loading full runs (activity screenshots), profile,
  // saved answers and column checks here made "Checking your
  // plan…" hang for seconds on every visit.
  if (new URL(request.url).searchParams.has("plan")) {
    const runs = await db.select({ id: applicationRuns.id,
      jobId: applicationRuns.jobId, status: applicationRuns.status })
      .from(applicationRuns).where(eq(applicationRuns.userId, user.id))
    return NextResponse.json({ runs, entitlement,
      queueReady: queueReady(), checkoutMode: checkoutMode() })
  }
  await Promise.all([ensureActivityColumn(db), ensurePauseNotifiedColumn(db),
    ensureWaitingColumns(db), ensureTailoredResumeColumns(db)])
  const rows = await db.select().from(applicationRuns).where(eq(applicationRuns.userId, user.id)).orderBy(desc(applicationRuns.updatedAt))
  // Filled-form autofill per run: owner's own profile + saved answers
  // as a bookmarklet for the official form (boards ignore URL
  // parameters - Lever opened empty live). Resume cannot travel in a
  // link - tracker says so and offers the download.
  const [profile] = await db.select({ name: profiles.name, email: profiles.email,
    phone: profiles.phone, location: profiles.location, links: profiles.links,
    resumeFileName: profiles.resumeFileName })
    .from(profiles).where(eq(profiles.userId, user.id)).limit(1)
  const saved = await db.select({ question: savedAnswers.question, value: savedAnswers.value })
    .from(savedAnswers).where(eq(savedAnswers.userId, user.id))
    .orderBy(desc(savedAnswers.updatedAt))
  // Extension sync source, independent of any run: the content script
  // reads this bookmarklet's data on the tracker. It used to exist
  // only inside a captcha pause card, so with no captcha run the
  // extension never synced ("installed but not synced yet").
  const autofillBookmarklet = profile ? autofillScript(
    { ...profile, email: profile.email || user.email,
      name: profile.name || user.name }, saved)?.bookmarklet ?? null : null
  // Strip the stored tailored PDF bytes: tracker polls must stay light.
  const runs = rows.map(({ tailoredResumeData: _tailored, ...run }) => ({ ...run,
    prefilled: profile ? prefilledApplyUrl(run.applyUrl,
      { ...profile, email: profile.email || user.email, name: profile.name || user.name },
      saved) : null }))
  if (new URL(request.url).searchParams.has("tracker")) return NextResponse.json({ runs, entitlement, queueReady: queueReady(), checkoutMode: checkoutMode(), autofillBookmarklet })
  const { jobs } = await currentJobs()
  return NextResponse.json({ entitlement, queueReady: queueReady(), checkoutMode: checkoutMode(), runs, totalJobs: jobs.length, jobs, autofillBookmarklet })
}
export function POST(request: Request) {
  return queueApproval(request, { currentUser, enqueueJobs, enqueueLink })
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
  await ensureWaitingColumns(db)
  await ensureActivityColumn(db)
  if (!(await entitlementFor(user.id)).active) return NextResponse.json({ error: "Paid plan is not active" }, { status: 403 })
  const runId = String(body?.runId ?? "")
  if (body.action === "stop") {
    // User Stop on a running agent (Mayank, 30 Dec 2026): clear the
    // claim so the worker's next lease heartbeat learns the run is
    // stopped and kills its browser child; any late outcome/event
    // from that worker no longer matches claimedBy and is discarded.
    const stopped = await db.execute(sql`
      UPDATE application_run SET status='paused', "stopReason"='stopped',
        "pendingQuestion"='Stopped by you — the agent was stopped and nothing more will be submitted from this run.',
        "claimedBy"=NULL, "waitingQuestion"=NULL, "waitingAnswers"=NULL, "waitingUntil"=NULL,
        proof=NULL, "updatedAt"=now()
      WHERE id=${runId} AND "userId"=${user.id}
        AND status IN ('queued','claimed','submitting') RETURNING id`)
    if (!stopped.rows.length) return NextResponse.json({ error: "This agent is not running." }, { status: 409 })
    return NextResponse.json({ ok: true, stopped: true })
  }
  if (body.action === "remove") {
    const removed = await db.execute(sql`
      DELETE FROM application_run WHERE id = ${runId} AND "userId" = ${user.id}
        AND status IN ('queued','claimed','submitting','paused','unconfirmed','failed') RETURNING id`)
    if (!removed.rows.length) return NextResponse.json({ error: "Submitted applications cannot be removed." }, { status: 409 })
    return NextResponse.json({ ok: true, removed: true })
  }
  if (body.action === "instruction-retry") {
    // Unconfirmed/failed entry: user gives an instruction (e.g. "cover
    // letter: <text>"), it is saved and the agent retries
    // with it. Saved as an instruction answer the agent reads when
    // planning cover-letter/unknown fields.
    const instruction = String(body.instruction ?? "").trim().slice(0, 4000)
    if (protectedInstruction(instruction))
      return NextResponse.json({ error: "Enter credentials, codes and CAPTCHA answers only on the official form." }, { status: 400 })
    if (!instruction) return NextResponse.json({ error: "Write an instruction first." }, { status: 400 })
    const [run] = await db.select().from(applicationRuns)
      .where(and(eq(applicationRuns.id, runId), eq(applicationRuns.userId, user.id))).limit(1)
    if (!run || !["unconfirmed", "failed", "paused"].includes(run.status))
      return NextResponse.json({ error: "Only unconfirmed, failed or paused applications can retry with an instruction." }, { status: 409 })
    await db.execute(sql`
      INSERT INTO saved_answer (id, "userId", question, value)
      VALUES (${crypto.randomUUID()}, ${user.id}, ${"Instruction: " + run.company + " — " + run.title}, ${instruction})
      ON CONFLICT ("userId", question) DO UPDATE SET value = excluded.value, "updatedAt" = now()`)
    const retried = await db.execute(sql`
      UPDATE application_run SET "activity"=coalesce((SELECT jsonb_agg(e ORDER BY n) FROM jsonb_array_elements(coalesce(activity,'[]'::jsonb)) WITH ORDINALITY AS t(e,n) WHERE e->>'step' NOT IN ('tailoring-resume','resume-tailored')),'[]'::jsonb), status='queued', "stopReason"=NULL, "pendingQuestion"=NULL, "claimedBy"=NULL, proof=NULL, "waitingQuestion"=NULL, "waitingAnswers"=NULL, "waitingUntil"=NULL, "updatedAt"=now()
      WHERE id=${runId} AND "userId"=${user.id} AND status IN ('unconfirmed','failed','paused') RETURNING id`)
    if (!retried.rows.length) return NextResponse.json({ error: "This application has already changed." }, { status: 409 })
    return NextResponse.json({ ok: true, retried: true, instruction: true })
  }
  if (body.action === "retry") {
    const retried = await db.execute(sql`
      UPDATE application_run SET "activity"=coalesce((SELECT jsonb_agg(e ORDER BY n) FROM jsonb_array_elements(coalesce(activity,'[]'::jsonb)) WITH ORDINALITY AS t(e,n) WHERE e->>'step' NOT IN ('tailoring-resume','resume-tailored')),'[]'::jsonb), status='queued', "stopReason"=NULL, "pendingQuestion"=NULL, "claimedBy"=NULL, proof=NULL, "waitingQuestion"=NULL, "waitingAnswers"=NULL, "waitingUntil"=NULL, "updatedAt"=now()
      WHERE id=${runId} AND "userId"=${user.id} AND status IN ('failed','paused') RETURNING id`)
    if (!retried.rows.length) return NextResponse.json({ error: "Only failed or paused applications can be retried." }, { status: 409 })
    return NextResponse.json({ ok: true, retried: true })
  }
  const [run] = await db.select().from(applicationRuns).where(and(eq(applicationRuns.id, runId), eq(applicationRuns.userId, user.id))).limit(1)
  if (body.action === "captcha-done" || body.action === "resume-done") {
    if (!run || !pausedResume(run)) return NextResponse.json({ error: "This run is not waiting for you to resume it." }, { status: 409 })
    const resumed = await db.execute(sql`
      UPDATE application_run SET "activity"=coalesce((SELECT jsonb_agg(e ORDER BY n) FROM jsonb_array_elements(coalesce(activity,'[]'::jsonb)) WITH ORDINALITY AS t(e,n) WHERE e->>'step' NOT IN ('tailoring-resume','resume-tailored')),'[]'::jsonb), status = 'queued', "stopReason" = NULL, "pendingQuestion" = NULL,
        "claimedBy" = NULL, proof = NULL, "updatedAt" = now()
      WHERE id = ${runId} AND "userId" = ${user.id} AND status = 'paused' AND "stopReason" = ${run.stopReason}
        AND proof = ${JSON.stringify(run.proof)}::jsonb RETURNING id`)
    if (!resumed.rows.length) return NextResponse.json({ error: "This pause has already changed." }, { status: 409 })
    return NextResponse.json({ ok: true })
  }
  // Batch answers (all unknown questions at once) or the legacy single
  // answer. Either way the run re-queues exactly once.
  const batch = run && Array.isArray(body.answers) ? screeningAnswers(run, body.answers) : null
  const single = run && !batch ? screeningAnswer(run, body.question, body.answer) : null
  const pairs = batch ?? (single && run ? [{ question: run.pendingQuestion!, answer: single }] : null)
  if (!run || !pairs?.length) return NextResponse.json({ error: "Check the current question and allowed answers." }, { status: 409 })

  // Live waiting run: agent holds the same form page open. Deliver the
  // answers to that page (waitingAnswers) - do NOT re-queue/restart.
  // Saved answers are stored too, so they are reused on later jobs.
  if (isLiveWaiting(run)) {
    const delivered = await db.execute(sql`
      UPDATE application_run SET "waitingAnswers" = ${JSON.stringify(pairs.map(p => ({ question: p.question, answer: p.answer })))}::jsonb,
        "updatedAt" = now()
      WHERE id = ${runId} AND "userId" = ${user.id} AND status IN ('claimed','submitting')
        AND "claimedBy" IS NOT NULL AND "waitingQuestion" IS NOT NULL
        AND "waitingAnswers" IS NULL AND "waitingUntil" > now()
      RETURNING "userId"`)
    if (!delivered.rows.length) return NextResponse.json({ error: "This question has already changed." }, { status: 409 })
    for (const pair of pairs) {
      // A security code is used once, never stored as a saved answer.
      if (/security code/i.test(pair.question)) continue
      await db.execute(sql`
        INSERT INTO saved_answer (id, "userId", question, value)
        VALUES (${crypto.randomUUID()}, ${user.id}, ${pair.question}, ${pair.answer})
        ON CONFLICT ("userId", question) DO UPDATE SET value = excluded.value, "updatedAt" = now()`)
    }
    return NextResponse.json({ ok: true, saved: pairs.length, live: true })
  }

  // Save only if we still own this exact pause. A lost response or stale
  // browser must never reset a claimed, submitted or unconfirmed run.
  const resumed = await db.execute(sql`
    UPDATE application_run SET "activity"=coalesce((SELECT jsonb_agg(e ORDER BY n) FROM jsonb_array_elements(coalesce(activity,'[]'::jsonb)) WITH ORDINALITY AS t(e,n) WHERE e->>'step' NOT IN ('tailoring-resume','resume-tailored')),'[]'::jsonb), status = 'queued', "stopReason" = NULL, "pendingQuestion" = NULL,
      "claimedBy" = NULL, proof = NULL, "waitingQuestion" = NULL, "waitingAnswers" = NULL,
      "waitingUntil" = NULL, "updatedAt" = now()
    WHERE id = ${runId} AND "userId" = ${user.id} AND status = 'paused'
      AND "stopReason" = ${run.stopReason} AND "pendingQuestion" = ${run.pendingQuestion}
      AND proof = ${JSON.stringify(run.proof)}::jsonb
    RETURNING "userId"`)
  if (!resumed.rows.length) return NextResponse.json({ error: "This question has already changed." }, { status: 409 })
  for (const pair of pairs) {
    if (/security code/i.test(pair.question)) continue
    await db.execute(sql`
      INSERT INTO saved_answer (id, "userId", question, value)
      VALUES (${crypto.randomUUID()}, ${user.id}, ${pair.question}, ${pair.answer})
      ON CONFLICT ("userId", question) DO UPDATE SET value = excluded.value, "updatedAt" = now()`)
  }
  return NextResponse.json({ ok: true, saved: pairs.length })
}
