import { eq, sql } from "drizzle-orm"
import type { NeonHttpDatabase } from "drizzle-orm/neon-http"
import { getDb } from "../db"
import type * as schema from "../db/schema"
import { profiles, users } from "../db/schema"
import { agentEmail, type AgentEmailNotice } from "./email-rule"

export { agentEmail, emailKindForOutcome } from "./email-rule"
export type { AgentEmailKind, AgentEmailNotice } from "./email-rule"

// Sends the two allowed agent emails (see email-rule.ts) via Brevo, same
// provider/env as the daily digest. Never throws: a mail failure must not
// break the agent complete route.

type Db = NeonHttpDatabase<typeof schema>
let healed: Promise<void> | null = null

// Live Neon was hand-provisioned and deploys do not run migrations, so the
// pauseNotifiedAt column heals itself on first use (same pattern as the
// activity column). Must run before any drizzle query that selects the
// whole application_run row, or the missing column would fail the query.
export function ensurePauseNotifiedColumn(db: Db) {
  healed ??= db.execute(sql`ALTER TABLE "application_run" ADD COLUMN IF NOT EXISTS "pauseNotifiedAt" timestamp`)
    .then(() => undefined).catch(() => { healed = null })
  return healed
}

export async function notifyAgentEmail(notice: AgentEmailNotice): Promise<boolean> {
  try {
    const key = process.env.BREVO_API_KEY
    const from = process.env.DIGEST_FROM_EMAIL
    if (!key || !from) {
      console.error("[agent-notify] Brevo not configured, skipping email", notice.kind, notice.company)
      return false
    }
    const db = getDb()
    if (!db) return false
    const [user] = await db.select().from(users).where(eq(users.id, notice.userId)).limit(1)
    const [profile] = await db.select().from(profiles).where(eq(profiles.userId, notice.userId)).limit(1)
    const to = user?.email || profile?.email
    if (!to) {
      console.error("[agent-notify] no email for user, skipping", notice.kind, notice.company)
      return false
    }
    const name = user?.name ?? profile?.name ?? ""
    const { subject, html } = agentEmail(notice, name)
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "content-type": "application/json", "api-key": key },
      body: JSON.stringify({
        sender: { email: from, name: process.env.DIGEST_FROM_NAME || "Jobsmith" },
        to: [{ email: to, name }],
        subject,
        htmlContent: html,
      }),
      signal: AbortSignal.timeout(15000),
    })
    if (!response.ok) {
      console.error("[agent-notify] Brevo HTTP", response.status, notice.kind, notice.company)
      return false
    }
    return true
  } catch (error) {
    console.error("[agent-notify] failed:", error instanceof Error ? error.message : error)
    return false
  }
}
