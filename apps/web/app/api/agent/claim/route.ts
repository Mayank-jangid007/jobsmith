import { NextResponse } from "next/server"
import { asc, eq } from "drizzle-orm"
import { secretMatches } from "../../../../lib/basic/logic"
import { applicationRuns, entitlementFor, profiles, savedAnswers } from "../../../../lib/basic/server"
import { getDb } from "../../../../lib/db"
export const runtime = "nodejs"
export async function POST(request: Request) {
  if (!secretMatches(request.headers.get("x-agent-secret"), process.env.AGENT_WORKER_SECRET)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  const body = await request.json().catch(() => ({})) as { workerId?: string }
  const workerId = String(body.workerId || "agent").slice(0, 80)
  const queued = await db.select().from(applicationRuns).where(eq(applicationRuns.status, "queued")).orderBy(asc(applicationRuns.createdAt)).limit(20)
  for (const run of queued) {
    if (!(await entitlementFor(run.userId)).active) continue
    const [claimed] = await db.update(applicationRuns).set({ status: "claimed", claimedBy: workerId, claimedAt: new Date(), updatedAt: new Date() })
      .where(eq(applicationRuns.id, run.id)).returning()
    // Neon HTTP has no interactive transaction here; re-check ownership before returning work.
    if (!claimed || claimed.claimedBy !== workerId) continue
    const [profile] = await db.select().from(profiles).where(eq(profiles.userId, run.userId)).limit(1)
    const answers = await db.select().from(savedAnswers).where(eq(savedAnswers.userId, run.userId))
    return NextResponse.json({ run: claimed, profile: profile ?? null, savedAnswers: answers })
  }
  return NextResponse.json({ run: null })
}
