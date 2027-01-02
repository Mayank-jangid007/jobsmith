import { after, NextResponse } from "next/server"
import { protectedInstruction, protectedQuestion } from "@jobsmith/core"
import { and, asc, desc, eq, gt, inArray, isNull, lt, ne, or, sql } from "drizzle-orm"
import { nextUserJob, secretMatches } from "../../../../lib/paid/logic"
import { cleanActiveRunIds, LEASE_STALE_MS } from "../../../../lib/paid/lease"
import { applicationRuns, entitlementFor, subscriptions, profiles, savedAnswers } from "../../../../lib/paid/server"
import { getDb } from "../../../../lib/db"
import { demoPaymentReady, queueReady } from "../../../../lib/paid/readiness"
import { ensurePauseNotifiedColumn } from "../../../../lib/paid/notify"
import { ensureAgentRules, ensureWaitingColumns } from "../../../../lib/paid/activity"
import { cleanProfileResumeText, ensureTailoredResumeColumns, TAILORED_RESUME_VERSION } from "../../../../lib/paid/tailored-resume"
import { cleanProfileData, plausibleSavedAnswer } from "../../../../lib/profile/profile"
export const runtime = "nodejs"
export async function POST(request: Request) {
  if (!secretMatches(request.headers.get("x-agent-secret"), process.env.AGENT_WORKER_SECRET)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!queueReady()) return NextResponse.json({ run: null })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  const body = await request.json().catch(() => ({})) as { workerId?: string; busy?: string[]; activeRunIds?: unknown; heartbeatOnly?: boolean }
  await ensurePauseNotifiedColumn(db)
  await ensureWaitingColumns(db)
  await ensureTailoredResumeColumns(db)
  const workerId = String(body.workerId || "agent").slice(0, 80)
  const runs = applicationRuns
  // Lease renewal: the supervisor reports every run it is actively working
  // on (claim polls + 30s heartbeat, including while draining on SIGTERM).
  // Only runs this worker actually claimed can be renewed.
  const activeRunIds = cleanActiveRunIds(body.activeRunIds)
  let stoppedRunIds: string[] = []
  if (activeRunIds.length) {
    const now = new Date()
    await db.update(runs).set({ claimedAt: now, updatedAt: now })
      .where(and(inArray(runs.id, activeRunIds), eq(runs.claimedBy, workerId), inArray(runs.status, ["claimed", "submitting"])))
    // Runs the user stopped (or removed) no longer match this worker:
    // tell the supervisor so it kills that browser child immediately
    // instead of letting it run to completion (Mayank, 30 Dec 2026).
    const stillMine = await db.select({ id: runs.id }).from(runs)
      .where(and(inArray(runs.id, activeRunIds), eq(runs.claimedBy, workerId),
        inArray(runs.status, ["claimed", "submitting"])))
    const mine = new Set(stillMine.map(row => row.id))
    stoppedRunIds = activeRunIds.filter(id => !mine.has(id))
  }
  // Lost responses and hard host stops must never cause automatic resubmission.
  // A run is disconnected only when its lease AND its last activity are both
  // stale (worker stopped heartbeating), never just because it has been
  // running a long time. claimedBy is kept so a worker that was only
  // network-partitioned can still post its real outcome afterwards; a user
  // retry clears claimedBy, which closes that window.
  const cutoff = new Date(Date.now() - LEASE_STALE_MS)
  const stale = await db.update(runs).set({ status: "unconfirmed", updatedAt: new Date(),
    stopReason: "Worker disconnected — no heartbeat for 2 minutes. Review before retrying.",
    proof: { state: "unconfirmed", reason: "Worker disconnected — no heartbeat for 2 minutes. Review before retrying." } })
    .where(and(inArray(runs.status, ["claimed", "submitting"]), lt(runs.claimedAt, cutoff),
      or(isNull(runs.updatedAt), lt(runs.updatedAt, cutoff)))).returning()
  // No email for stale/unconfirmed runs: only the first question pause and
  // submitted email the user (two-email rule, 30 Dec 2026).
  void stale
  if (body.heartbeatOnly) return NextResponse.json({ run: null, stoppedRunIds })
  after(() => ensureAgentRules(db)) // Optional. Never hold up a lease or claim for pgvector.
  const busy = await db.select({ userId: runs.userId }).from(runs).where(inArray(runs.status, ["claimed", "submitting"]))
  if (busy.length >= 6) return NextResponse.json({ run: null, stoppedRunIds })
  const history = db.select({ userId: runs.userId, last: sql<Date | null>`max(${runs.claimedAt})`.mapWith(runs.claimedAt).as("last") })
    .from(runs).groupBy(runs.userId).as("history")
  const queued: { id: string; userId: string; last: Date | null }[] = await db.select({ id: runs.id, userId: runs.userId, last: history.last }).from(runs)
    .innerJoin(history, eq(history.userId, runs.userId))
    .innerJoin(subscriptions, eq(subscriptions.userId, runs.userId))
    .where(and(eq(runs.status, "queued"), eq(subscriptions.plan, "paid"), eq(subscriptions.status, "active"),
      or(ne(subscriptions.provider, "demo"), demoPaymentReady() ? gt(subscriptions.currentPeriodEnd, new Date()) : undefined),
      or(isNull(subscriptions.currentPeriodEnd), gt(subscriptions.currentPeriodEnd, new Date()))))
    .orderBy(desc(runs.priority), asc(runs.createdAt), asc(runs.id))
  const run = nextUserJob(queued, [...busy.map((row: { userId: string }) => row.userId), ...(body.busy ?? [])])
  if (run) {
    const entitlement = await entitlementFor(run.userId)
    if (!entitlement.active) return NextResponse.json({ run: null })
    const [claimed] = await db.update(applicationRuns).set({ status: "claimed", claimedBy: workerId, claimedAt: new Date(), updatedAt: new Date(), waitingQuestion: null, waitingAnswers: null, waitingUntil: null })
      .where(and(eq(runs.id, run.id), eq(runs.status, "queued"))).returning()
    if (!claimed) return NextResponse.json({ run: null })
    // passportStatus column self-heal (added 1 Jan 2027, Zoho
    // Passport Status kept asking - it had no profile home).
    await db.execute(sql`ALTER TABLE "profile" ADD COLUMN IF NOT EXISTS "passportStatus" text`).catch(() => {})
    // passportExpiry self-heal (2 Jan 2027): Have Passport reveals an
    // expiry-date field on Zoho; it needs a profile home too.
    await db.execute(sql`ALTER TABLE "profile" ADD COLUMN IF NOT EXISTS "passportExpiry" text`).catch(() => {})
    const [profile] = await db.select().from(profiles).where(eq(profiles.userId, run.userId)).limit(1)
    const answers = await db.select().from(savedAnswers).where(eq(savedAnswers.userId, run.userId))
    if (profile) { profile.resumeText = cleanProfileResumeText(profile); Object.assign(profile, cleanProfileData(profile)) }
    // Stored tailored resume is reused on retry as-is; only a stale
    // version (older generator) is dropped so it tailors once more.
    if ((claimed.tailoredResumeVersion ?? 0) < TAILORED_RESUME_VERSION)
      claimed.tailoredResumeData = null
    return NextResponse.json({ run: claimed, entitlement, profile: profile ?? null,
      savedAnswers: answers.filter((answer: { question: string; value: string }) =>
        plausibleSavedAnswer(answer.question, answer.value) &&
        (/^instruction:/i.test(answer.question) ? !protectedInstruction(answer.value) : !protectedQuestion(answer.question))),
      stoppedRunIds })
  }
  return NextResponse.json({ run: null, stoppedRunIds })
}
