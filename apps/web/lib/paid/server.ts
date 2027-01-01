import { desc, eq, sql } from "drizzle-orm"
import { unstable_cache } from "next/cache"
import type { Listing } from "@jobsmith/core"
import { getSessionSafe } from "../../auth"
import { snapshot } from "../../app/snapshot"
import { getDb } from "../db"
import {
  applicationRuns, billingOrders, jobs as jobsTable, profiles, refreshRuns, savedAnswers, subscriptions, users,
} from "../db/schema"
import { demoPaymentReady } from "./readiness"
import { approvedJobs, demoSubscription, isPaidActive, PAID_DAILY_CAP, QueueError, listingFromJob, mergeStoredListings, queueDecision, requireQueueProfile, userLinkJob, type UserLinkInput, summarizeListings } from "./logic"
import type { QueuedRun } from "./approval"

export { applicationRuns, billingOrders, jobsTable, profiles, refreshRuns, savedAnswers, subscriptions }

export async function currentUser() {
  const session = await getSessionSafe()
  if (!session?.user) return null
  if (session.user.id) return { id: session.user.id, email: session.user.email ?? "", name: session.user.name ?? "" }
  const db = getDb()
  if (!db || !session.user.email) return null
  const [user] = await db.select({ id: users.id, email: users.email, name: users.name })
    .from(users).where(eq(users.email, session.user.email)).limit(1)
  return user ? { id: user.id, email: user.email ?? "", name: user.name ?? "" } : null
}

export async function entitlementFor(userId: string) {
  const db = getDb()
  if (!db) return { plan: "free" as const, active: false, status: "inactive", currentPeriodEnd: null as Date | null, migrationPending: false }
  try {
    const [row] = await db.select().from(subscriptions).where(eq(subscriptions.userId, userId)).limit(1)
    const active = isPaidActive(row, new Date(), demoPaymentReady())
    return {
      plan: active ? "paid" as const : "free" as const,
      active, demo: active && row?.provider === "demo",
      status: row?.status ?? "inactive",
      currentPeriodEnd: row?.currentPeriodEnd ?? null,
      migrationPending: false,
    }
  } catch {
    return { plan: "free" as const, active: false, status: "inactive", currentPeriodEnd: null, migrationPending: true }
  }
}

export async function activatePaid(userId: string, providerPaymentId: string) {
  const db = getDb()
  if (!db) throw new Error("Database is not configured")
  const end = new Date(Date.now() + 30 * 86_400_000)
  await db.insert(subscriptions).values({
    userId, plan: "paid", status: "active", provider: "razorpay",
    providerSubscriptionId: providerPaymentId, currentPeriodEnd: end, updatedAt: new Date(),
  }).onConflictDoUpdate({
    target: subscriptions.userId,
    set: { plan: "paid", status: "active", provider: "razorpay", providerSubscriptionId: providerPaymentId, currentPeriodEnd: end, updatedAt: new Date() },
  })
  return end
}

export async function activateDemo(userId: string) {
  const db = getDb()
  if (!db || !demoPaymentReady()) return null
  const grant = demoSubscription(userId)
  // One guarded write prevents double clicks from extending the expiry or
  // overwriting a live Razorpay entitlement.
  const [created] = await db.insert(subscriptions).values(grant).onConflictDoUpdate({
    target: subscriptions.userId,
    set: grant,
    setWhere: sql`${subscriptions.status} <> 'active' OR ${subscriptions.currentPeriodEnd} <= now()`,
  }).returning({ end: subscriptions.currentPeriodEnd })
  return created?.end ?? null
}

function rowToListing(row: Omit<typeof jobsTable.$inferSelect, "description" | "active" | "lastSeenAt">): Listing {
  return {
    id: row.id, source: row.source as Listing["source"], externalId: row.externalId, slug: row.slug,
    company: row.company, title: row.title, location: row.location, remote: row.remote,
    firstSeenAt: row.firstSeenAt?.toISOString(),
    postedAt: row.postedAt ?? undefined, applyUrl: row.applyUrl,
    linkType: row.linkType as Listing["linkType"], skills: row.skills,
  }
}

// Jobs change once a day; cache 60s so landing/jobs/profile do not hit
// Neon on every request. Queue paths still read the same cached list,
// which is at most a minute stale.
export const currentJobs = unstable_cache(loadCurrentJobs, ["current-jobs"], { revalidate: 60 })

async function loadCurrentJobs() {
  const fallback: Listing[] = snapshot?.jobs ?? []
  const fromSnapshot = { jobs: fallback, origin: "snapshot" as const, refreshedAt: snapshot?.generatedAt ?? null, counts: snapshot?.counts ?? null, summary: summarizeListings(fallback) }
  const db = getDb()
  if (!db) return fromSnapshot
  try {
    const [rows, [refresh]] = await Promise.all([
      db.select({ id: jobsTable.id, source: jobsTable.source, externalId: jobsTable.externalId,
        slug: jobsTable.slug, company: jobsTable.company, title: jobsTable.title,
        location: jobsTable.location, remote: jobsTable.remote, postedAt: jobsTable.postedAt,
        applyUrl: jobsTable.applyUrl, linkType: jobsTable.linkType, skills: jobsTable.skills,
        firstSeenAt: jobsTable.firstSeenAt })
        .from(jobsTable).where(eq(jobsTable.active, true))
        .orderBy(desc(jobsTable.firstSeenAt), desc(jobsTable.postedAt)).limit(500),
      db.select({ createdAt: refreshRuns.createdAt, returned: refreshRuns.returned, eligible: refreshRuns.eligible, stored: refreshRuns.stored }).from(refreshRuns)
        .orderBy(desc(refreshRuns.createdAt)).limit(1),
    ])
    if (!rows.length) return fromSnapshot
    const merged = mergeStoredListings(rows.map(rowToListing), fallback)
    return {
      jobs: merged,
      origin: "database" as const,
      refreshedAt: refresh?.createdAt?.toISOString() ?? snapshot?.generatedAt ?? null,
      // Database listings carry their own counts; the bundled snapshot
      // funnel describes only the snapshot and must not label these jobs.
      counts: null,
      summary: summarizeListings(merged),
      refresh: refresh ? { ...refresh, createdAt: refresh.createdAt?.toISOString() ?? null } : null,
    }
  } catch {
    return fromSnapshot
  }
}

export async function enqueueJobs(userId: string, jobIds: string[]) {
  const { jobs } = await currentJobs()
  return enqueueSelected(userId, approvedJobs(jobIds, jobs), jobIds.length)
}

// Paid bring-your-own-link: same entitlement/profile/cap/duplicate
// rules and the same tracker run as a listed job, so tailoring,
// screenshot proof and pauses work identically on the pasted link.
export async function enqueueLink(userId: string, link: UserLinkInput) {
  return enqueueSelected(userId, [userLinkJob(link)], 1)
}

async function enqueueSelected(userId: string,
  selected: ReturnType<typeof approvedJobs>, requested: number) {
  const db = getDb()
  if (!db) throw new QueueError("Queue storage is not configured.", 503)
  const entitlement = await entitlementFor(userId)
  if (entitlement.migrationPending) throw new QueueError("Could not verify your Paid plan. Try again later.", 503)
  if (!entitlement.active) throw new QueueError("Paid plan is not active. Check your plan in the dashboard.", 403)
  const [profile] = await db.select({ ready: sql<boolean>`coalesce(length(${profiles.resumeData}), 0) > 0` })
    .from(profiles).where(eq(profiles.userId, userId)).limit(1)
  requireQueueProfile(profile)

  // Neon batches run in one transaction. Lock first so the following statement
  // sees the last approval's committed counts even when two tabs race.
  const [, result] = await db.batch([
    db.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update"),
    db.execute<{ used: number; fresh: number; runs: QueuedRun[] }>(sql`
      WITH prior AS (
        SELECT * FROM application_run WHERE "userId" = ${userId}
      ), fresh AS (
        SELECT j.* FROM jsonb_populate_recordset(NULL::application_run, ${JSON.stringify(selected)}::jsonb) j
        WHERE NOT EXISTS (SELECT 1 FROM prior p WHERE p."jobKey" = j."jobKey"
          OR p."jobId" = j."jobId" OR p."applyUrl" = j."applyUrl")
        AND NOT EXISTS (SELECT 1 FROM tracker_entry t WHERE t."userId" = ${userId}
          AND t."jobId" = j."jobId" AND t.status = 'Applied')
      ), counts AS (
        SELECT count(*)::int AS used, (SELECT count(*)::int FROM fresh) AS fresh
        FROM prior WHERE ("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date
          = (now() AT TIME ZONE 'Asia/Kolkata')::date
      ), inserted AS (
        INSERT INTO application_run
          (id, "userId", "jobKey", "jobId", source, slug, "externalId", company, title, location, "applyUrl", skills, priority)
        SELECT id, ${userId}, "jobKey", "jobId", source, slug, "externalId", company, title, location, "applyUrl", skills, 10
        FROM fresh WHERE ${entitlement.demo ? 9999 : PAID_DAILY_CAP} >= (SELECT used + fresh FROM counts)
        ON CONFLICT DO NOTHING RETURNING id, "jobId", company, title, location, "applyUrl", status
      )
      SELECT used, fresh, coalesce((SELECT jsonb_agg(inserted) FROM inserted), '[]'::jsonb) AS runs FROM counts
    `),
  ])
  const { used, fresh, runs } = result.rows[0]!
  const decision = queueDecision({
    entitled: entitlement.active, requested: selected.length, usedToday: used, alreadyQueued: selected.length - fresh, testExempt: !!entitlement.demo,
  })
  if (!decision.allowed) throw new QueueError(decision.reason, 409)
  return { runs, queued: runs.length, duplicates: requested - runs.length, capacity: decision.capacity - runs.length }
}

export async function storeJobs(listings: Listing[]) {
  const db = getDb()
  if (!db) throw new Error("Database is not configured")
  // One upsert per chunk instead of one round trip per job; a repeated id
  // inside a single statement would break ON CONFLICT, so dedupe first.
  const unique = [...new Map(listings.map(job => [job.id, job])).values()]
  const now = new Date()
  for (let start = 0; start < unique.length; start += 50) {
    const chunk = unique.slice(start, start + 50)
    // firstSeenAt uses the database insert default and never changes on conflict.
    await db.insert(jobsTable).values(chunk.map(job => ({
      id: job.id, source: job.source, externalId: job.externalId, slug: job.slug, company: job.company,
      title: job.title, location: job.location, remote: job.remote, postedAt: job.postedAt ?? null,
      applyUrl: job.applyUrl, linkType: job.linkType ?? null, skills: [...job.skills],
      description: "", active: true, lastSeenAt: now,
    }))).onConflictDoUpdate({
      target: jobsTable.id,
      set: {
        company: sql`excluded."company"`, title: sql`excluded."title"`,
        location: sql`excluded."location"`, remote: sql`excluded."remote"`,
        postedAt: sql`excluded."postedAt"`, applyUrl: sql`excluded."applyUrl"`,
        linkType: sql`excluded."linkType"`, skills: sql`excluded."skills"`,
        active: true, lastSeenAt: now,
      },
    })
  }
  return unique.length
}

export { listingFromJob }
