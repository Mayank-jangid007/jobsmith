import { NextResponse } from "next/server"
import { eq } from "drizzle-orm"
import { currentUser } from "../../../lib/basic/server"
import { getDb } from "../../../lib/db"
import { digestPreferences } from "../../../lib/db/schema"
export const runtime = "nodejs"
export async function GET() {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  try {
    const [row] = await db.select().from(digestPreferences).where(eq(digestPreferences.userId, user.id)).limit(1)
    return NextResponse.json({ enabled: row?.enabled ?? false, providerConfigured: Boolean(process.env.BREVO_API_KEY && process.env.DIGEST_FROM_EMAIL) })
  } catch { return NextResponse.json({ error: "Digest migration is pending" }, { status: 503 }) }
}
export async function POST(request: Request) {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  const body = await request.json().catch(() => ({})) as { enabled?: unknown }
  const enabled = body.enabled === true
  try {
    await db.insert(digestPreferences).values({ userId: user.id, enabled, updatedAt: new Date() })
      .onConflictDoUpdate({ target: digestPreferences.userId, set: { enabled, updatedAt: new Date() } })
    return NextResponse.json({ ok: true, enabled, providerConfigured: Boolean(process.env.BREVO_API_KEY && process.env.DIGEST_FROM_EMAIL) })
  } catch { return NextResponse.json({ error: "Digest migration is pending" }, { status: 503 }) }
}
