import { and, desc, eq, gte, inArray, sql } from "drizzle-orm"
import type { Listing } from "@jobsmith/core"
import { getSessionSafe } from "../../auth"
import { snapshot } from "../../app/snapshot"
import { getDb } from "../db"
import {
  applicationRuns, billingOrders, jobs as jobsTable, profiles, refreshRuns, savedAnswers, subscriptions, users,
} from "../db/schema"
import { isPaidActive, isOfficialBoardJob, jobKey, listingFromJob, mergeListings, queueDecision, summarizeListings } from "./logic"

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
    const active = isPaidActive(row)
    return {
      plan: active ? "paid" as const : "free" as const,
      active,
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
    set: { plan: "paid", status: "active", providerSubscriptionId: providerPaymentId, currentPeriodEnd: end, updatedAt: new Date() },
  })
  return end
}

function rowToListing(row: typeof jobsTable.$inferSelect): Listing {
  return {
    id: row.id, source: row.source as Listing["source"], externalId: row.externalId, slug: row.slug,
    company: row.company, title: row.title, location: row.location, remote: row.remote,
    firstSeenAt: row.firstSeenAt?.toISOString(),
    postedAt: row.postedAt ?? undefined, applyUrl: row.applyUrl,
    linkType: row.linkType as Listing["linkType"], skills: row.skills,
  }
}

export async function currentJobs() {
  const fallback: Listing[] = (snapshot?.jobs ?? []).map(({ firstSeenAt: _ignored, ...job }) => job)
  const fromSnapshot = { jobs: fallback, origin: "snapshot" as const, refreshedAt: snapshot?.generatedAt ?? null, counts: snapshot?.counts ?? null, summary: summarizeListings(fallback) }
  const db = getDb()
  if (!db) return fromSnapshot
  try {
    const rows = await db.select().from(jobsTable).where(eq(jobsTable.active, true))
      .orderBy(desc(jobsTable.postedAt)).limit(500)
    const [refresh] = await db.select().from(refreshRuns).orderBy(desc(refreshRuns.createdAt)).limit(1)
    if (!rows.length) return fromSnapshot
    const merged = mergeListings(rows.map(rowToListing), fallback)
    return {
      jobs: merged,
      origin: "database" as const,
      refreshedAt: refresh?.createdAt?.toISOString() ?? snapshot?.generatedAt ?? null,
      // Database listings carry their own counts; the bundled snapshot
      // funnel describes only the snapshot and must not label these jobs.
      counts: null,
      summary: summarizeListings(merged),
      refresh: refresh ?? null,
    }
  } catch {
    return fromSnapshot
  }
}

export async function enqueueJobs(userId: string, jobIds: string[]) {
  const db = getDb()
  if (!db) throw new Error("Database is not configured")
  const entitlement = await entitlementFor(userId)
  const { jobs: available } = await currentJobs()
  const selected = [...new Map(jobIds.map(id => [id, available.find(job => job.id === id)] as const)).values()]
    .filter((job): job is Listing => Boolean(job))
  if (selected.length !== new Set(jobIds).size) throw new Error("One or more selected jobs are no longer available")
  const ineligible = selected.filter(job => !isOfficialBoardJob(job))
  if (ineligible.length) throw new Error("Paid applies only on official ATS forms; remove company-site or login-wall jobs")
  const keys = selected.map(jobKey)
  const existing = keys.length
    ? await db.select().from(applicationRuns)
      .where(and(eq(applicationRuns.userId, userId), inArray(applicationRuns.jobKey, keys)))
    : []
  const start = new Date(); start.setHours(0, 0, 0, 0)
  const today = await db.select({ id: applicationRuns.id }).from(applicationRuns)
    .where(and(eq(applicationRuns.userId, userId), gte(applicationRuns.createdAt, start)))
  const decision = queueDecision({
    entitled: entitlement.active, requested: selected.length,
    usedToday: today.length, alreadyQueued: existing.length,
  })
  if (!decision.allowed) throw new Error(decision.reason)
  const existingKeys = new Set(existing.map(run => run.jobKey))
  const fresh = selected.filter(job => !existingKeys.has(jobKey(job)))
  if (fresh.length) {
    await db.insert(applicationRuns).values(fresh.map(job => ({
      userId, jobKey: jobKey(job), jobId: job.id, source: job.source, slug: job.slug,
      externalId: job.externalId, company: job.company, title: job.title, location: job.location,
      applyUrl: job.applyUrl, skills: [...job.skills], status: "queued", updatedAt: new Date(),
    }))).onConflictDoNothing()
  }
  // A paused run the user answered is re-queued by the answer endpoint; other
  // existing runs stay as proof and are never duplicated.
  return { queued: fresh.length, duplicates: existing.length, capacity: decision.capacity }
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
