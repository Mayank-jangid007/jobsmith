import { NextResponse } from "next/server"
import { and, asc, eq, gt, isNull, lt, ne, or, sql } from "drizzle-orm"
import { nextUserJob, secretMatches } from "../../../../lib/paid/logic"
import { applicationRuns, entitlementFor, subscriptions, profiles, savedAnswers } from "../../../../lib/paid/server"
import { getDb } from "../../../../lib/db"
import { demoPaymentReady, queueReady } from "../../../../lib/paid/readiness"
import { notifyAgentStopped } from "../../../../lib/paid/notify"
export const runtime = "nodejs"
export async function POST(request: Request) {
  if (!secretMatches(request.headers.get("x-agent-secret"), process.env.AGENT_WORKER_SECRET)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!queueReady()) return NextResponse.json({ run: null })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  const body = await request.json().catch(() => ({})) as { workerId?: string; busy?: string[] }
  const workerId = String(body.workerId || "agent").slice(0, 80)
  const runs = applicationRuns
  // Lost responses and hard host stops must never cause automatic resubmission.
  const stale = await db.update(runs).set({ status: "unconfirmed", claimedBy: null, updatedAt: new Date(),
    stopReason: "Worker disconnected", proof: { state: "unconfirmed", reason: "Worker disconnected" } })
    .where(and(eq(runs.status, "claimed"), lt(runs.claimedAt, new Date(Date.now() - 300_000)))).returning()
  // Each stale run transitions once, so each gets exactly one email.
  for (const run of stale) {
    await notifyAgentStopped({ userId: run.userId, company: run.company, title: run.title,
      kind: "unconfirmed", detail: "The agent stopped responding before the submission could be confirmed." })
  }
  const busy = await db.select({ userId: runs.userId }).from(runs).where(eq(runs.status, "claimed"))
  if (busy.length >= 6) return NextResponse.json({ run: null })
  const history = db.select({ userId: runs.userId, last: sql<Date | null>`max(${runs.claimedAt})`.mapWith(runs.claimedAt).as("last") })
    .from(runs).groupBy(runs.userId).as("history")
  const queued: { id: string; userId: string; last: Date | null }[] = await db.select({ id: runs.id, userId: runs.userId, last: history.last }).from(runs)
    .innerJoin(history, eq(history.userId, runs.userId))
    .innerJoin(subscriptions, eq(subscriptions.userId, runs.userId))
    .where(and(eq(runs.status, "queued"), eq(subscriptions.plan, "paid"), eq(subscriptions.status, "active"),
      or(ne(subscriptions.provider, "demo"), demoPaymentReady() ? gt(subscriptions.currentPeriodEnd, new Date()) : undefined),
      or(isNull(subscriptions.currentPeriodEnd), gt(subscriptions.currentPeriodEnd, new Date()))))
    .orderBy(asc(runs.createdAt), asc(runs.id))
  const run = nextUserJob(queued, [...busy.map((row: { userId: string }) => row.userId), ...(body.busy ?? [])])
  if (run) {
    const entitlement = await entitlementFor(run.userId)
    if (!entitlement.active) return NextResponse.json({ run: null })
    const [claimed] = await db.update(applicationRuns).set({ status: "claimed", claimedBy: workerId, claimedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(runs.id, run.id), eq(runs.status, "queued"))).returning()
    if (!claimed) return NextResponse.json({ run: null })
    const [profile] = await db.select().from(profiles).where(eq(profiles.userId, run.userId)).limit(1)
    const answers = await db.select().from(savedAnswers).where(eq(savedAnswers.userId, run.userId))
    return NextResponse.json({ run: claimed, entitlement, profile: profile ?? null, savedAnswers: answers })
  }
  return NextResponse.json({ run: null })
}
