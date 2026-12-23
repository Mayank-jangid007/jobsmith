import { NextResponse } from "next/server"
import { eq } from "drizzle-orm"
import { secretMatches } from "../../../../lib/basic/logic"
import { currentJobs } from "../../../../lib/basic/server"
import { digestHtml, sendBrevoDigest } from "../../../../lib/basic/digest"
import { scoreJob } from "../../../../lib/profile/profile"
import { getDb } from "../../../../lib/db"
import { digestLogs, digestPreferences, profiles, users } from "../../../../lib/db/schema"
export const runtime = "nodejs"; export const maxDuration = 60
async function run(request: Request) {
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null
  if (!secretMatches(bearer, process.env.CRON_SECRET) && !secretMatches(request.headers.get("x-cron-secret"), process.env.CRON_SECRET)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!process.env.BREVO_API_KEY || !process.env.DIGEST_FROM_EMAIL) return NextResponse.json({ error: "Brevo digest provider is not configured" }, { status: 503 })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  const prefs = await db.select().from(digestPreferences).where(eq(digestPreferences.enabled, true))
  const { jobs } = await currentJobs(); let sent = 0, skipped = 0
  for (const pref of prefs) {
    const [user] = await db.select().from(users).where(eq(users.id, pref.userId)).limit(1)
    const [profile] = await db.select().from(profiles).where(eq(profiles.userId, pref.userId)).limit(1)
    if (!user?.email || !profile?.skills?.length) { skipped++; continue }
    const since = pref.lastSentAt?.getTime() ?? Date.now() - 86_400_000
    const matched = jobs.filter(job => !job.postedAt || new Date(job.postedAt).getTime() >= since - 7 * 86_400_000)
      .map(job => ({ job, ...scoreJob(profile.skills, job) })).filter(item => item.score > 0)
      .sort((a, b) => b.score - a.score).slice(0, 10)
    if (!matched.length) { skipped++; continue }
    try {
      await sendBrevoDigest({ to: user.email, name: user.name ?? profile.name ?? "", html: digestHtml(user.name ?? profile.name ?? "", matched) })
      await db.insert(digestLogs).values({ userId: pref.userId, status: "sent", jobCount: matched.length })
      await db.update(digestPreferences).set({ lastSentAt: new Date(), updatedAt: new Date() }).where(eq(digestPreferences.userId, pref.userId))
      sent++
    } catch (error) {
      await db.insert(digestLogs).values({ userId: pref.userId, status: "failed", jobCount: matched.length, detail: error instanceof Error ? error.message : "failed" })
      skipped++
    }
  }
  return NextResponse.json({ ok: true, sent, skipped, optedIn: prefs.length })
}
export const GET = run; export const POST = run
