import { NextResponse } from "next/server"
import { eq } from "drizzle-orm"
import { getSessionSafe } from "../../../auth"
import { getDb } from "../../../lib/db"
import { profiles, users } from "../../../lib/db/schema"
import { sanitizeProfile } from "../../../lib/profile/profile"

export const runtime = "nodejs"

async function currentUserId() {
  const session = await getSessionSafe()
  if (!session?.user) return null
  if (session.user.id) return session.user.id
  const db = getDb()
  if (!db || !session.user.email) return null
  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.email, session.user.email)).limit(1)
  return user?.id ?? null
}

export async function GET() {
  const userId = await currentUserId()
  if (!userId) return NextResponse.json({ error: "Sign in to load your saved profile" }, { status: 401 })
  const db = getDb()
  if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  try {
    const [profile] = await db.select().from(profiles).where(eq(profiles.userId, userId)).limit(1)
    const safe = profile ? sanitizeProfile(profile) : null; if (safe) delete safe.resumeData; return NextResponse.json({ profile: safe })
  } catch {
    return NextResponse.json({ error: "Profile storage migration is pending" }, { status: 503 })
  }
}

export async function POST(request: Request) {
  const userId = await currentUserId()
  if (!userId) return NextResponse.json({ error: "Sign in to save your profile" }, { status: 401 })
  const db = getDb()
  if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  const profile = sanitizeProfile(await request.json().catch(() => null))
  try {
    await db.insert(profiles).values({ userId, ...profile, updatedAt: new Date() })
      .onConflictDoUpdate({ target: profiles.userId, set: { ...profile, updatedAt: new Date() } })
    const safe = { ...profile }; delete safe.resumeData; return NextResponse.json({ ok: true, profile: safe })
  } catch {
    return NextResponse.json({ error: "Profile storage migration is pending" }, { status: 503 })
  }
}
