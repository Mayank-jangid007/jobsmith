import { NextResponse } from "next/server"
import { and, eq } from "drizzle-orm"
import { currentUser } from "../../../lib/basic/server"
import { getDb } from "../../../lib/db"
import { trackerEntries } from "../../../lib/db/schema"
export const runtime = "nodejs"
const statuses = ["Saved", "Skipped", "Applied"]
export async function GET() {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  try {
    const rows = await db.select().from(trackerEntries).where(eq(trackerEntries.userId, user.id))
    return NextResponse.json({ tracker: Object.fromEntries(rows.map(row => [row.jobId, row.status])) })
  } catch { return NextResponse.json({ error: "Tracker migration is pending" }, { status: 503 }) }
}
export async function POST(request: Request) {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  const jobId = String(body.jobId ?? ""), status = String(body.status ?? "")
  if (!jobId) return NextResponse.json({ error: "jobId is required" }, { status: 400 })
  try {
    if (!status) {
      await db.delete(trackerEntries).where(and(eq(trackerEntries.userId, user.id), eq(trackerEntries.jobId, jobId)))
      return NextResponse.json({ ok: true })
    }
    if (!statuses.includes(status)) return NextResponse.json({ error: "Invalid status" }, { status: 400 })
    await db.insert(trackerEntries).values({ userId: user.id, jobId, status, company: String(body.company ?? ""), title: String(body.title ?? ""), applyUrl: String(body.applyUrl ?? ""), updatedAt: new Date() })
      .onConflictDoUpdate({ target: [trackerEntries.userId, trackerEntries.jobId], set: { status, updatedAt: new Date() } })
    return NextResponse.json({ ok: true })
  } catch { return NextResponse.json({ error: "Tracker migration is pending" }, { status: 503 }) }
}
