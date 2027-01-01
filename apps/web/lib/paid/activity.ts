import { sql } from "drizzle-orm"
import type { NeonHttpDatabase } from "drizzle-orm/neon-http"
import type * as schema from "../db/schema"
import type { ActivityEvent } from "../db/schema"

type Db = NeonHttpDatabase<typeof schema>
let healed: Promise<void> | null = null

// Live Neon was hand-provisioned and deploys do not run migrations, so the
// activity column heals itself on first use (same pattern as profile storage).
export function ensureActivityColumn(db: Db) {
  healed ??= db.execute(sql`ALTER TABLE "application_run" ADD COLUMN IF NOT EXISTS "activity" jsonb NOT NULL DEFAULT '[]'::jsonb`)
    .then(() => undefined).catch(() => { healed = null })
  return healed
}

// "check" = agent verification proof (pre-submit field read-back, submit
// outcome); "diagnostic" = exact failure evidence (combobox/fill/no-receipt).
// Both were emitted by the agent for weeks but rejected here because the
// steps were missing from this list, so the tracker never showed why a run
// stopped or what the agent actually filled (30 Dec 2026).
export const ACTIVITY_STEPS = ["queued", "agent-started", "tailoring-resume", "resume-tailored", "form-opened", "resume-uploaded",
  "questions-filled", "check", "diagnostic", "submitting", "submitted", "paused",
  "failed", "unconfirmed", "screenshot", "waiting", "answered"] as const

let waitingHealed: Promise<void> | null = null
export function ensureWaitingColumns(db: Db) {
  waitingHealed ??= (async () => {
    await db.execute(sql`ALTER TABLE "application_run" ADD COLUMN IF NOT EXISTS "waitingQuestion" jsonb`)
    await db.execute(sql`ALTER TABLE "application_run" ADD COLUMN IF NOT EXISTS "waitingAnswers" jsonb`)
    await db.execute(sql`ALTER TABLE "application_run" ADD COLUMN IF NOT EXISTS "waitingUntil" timestamp`)
  })().then(() => undefined).catch(() => { waitingHealed = null })
  return waitingHealed
}

export function cleanActivityEvent(body: Record<string, unknown>): ActivityEvent | null {
  const step = String(body.step ?? "")
  if (!(ACTIVITY_STEPS as readonly string[]).includes(step)) return null
  const label = String(body.label ?? step).replace(/\u0000/g, "").slice(0, 200)
  // A pre-submit check lists every field with its value; 500 chars cut it off.
  const detail = body.detail ? String(body.detail).replace(/\u0000/g, "")
    .slice(0, step === "check" ? 4000 : 800) : undefined
  let screenshot: string | undefined
  if (typeof body.screenshot === "string" && body.screenshot.startsWith("data:image/jpeg;base64,")
      && body.screenshot.length < 900_000) screenshot = body.screenshot
  return { at: new Date().toISOString(), step, label, ...(detail && { detail }), ...(screenshot && { screenshot }) }
}

// Append one event, keeping the thread bounded (last 50). Only the
// LATEST screenshot is retained: the agent now shoots every outcome
// (waiting question, captcha/login/otp pause, failed, unconfirmed,
// submitted), and keeping each ~800k data URL would bloat the row and
// every tracker poll. Older screenshot events keep their label/detail.
export async function appendActivity(db: Db, runId: string, event: ActivityEvent, workerId?: string) {
  await ensureActivityColumn(db)
  const entry = JSON.stringify([event])
  if (workerId) {
    await db.execute(sql`UPDATE "application_run"
      SET "activity" = (SELECT coalesce(jsonb_agg(e ORDER BY n), '[]'::jsonb) FROM (
        SELECT CASE WHEN n = max(CASE WHEN e ? 'screenshot' THEN n END) OVER ()
                    THEN e ELSE e - 'screenshot' END AS e, n
        FROM jsonb_array_elements(coalesce("activity", '[]'::jsonb) || ${entry}::jsonb) WITH ORDINALITY AS t(e, n)
        ORDER BY n DESC LIMIT 50) s), "updatedAt" = now()
      WHERE "id" = ${runId} AND ("claimedBy" = ${workerId}
        OR ("claimedBy" IS NULL AND "status" IN ('submitted','paused','unconfirmed','failed')
          AND ${event.step} IN ('screenshot','check','diagnostic')))`)
  } else {
    await db.execute(sql`UPDATE "application_run"
      SET "activity" = (SELECT coalesce(jsonb_agg(e ORDER BY n), '[]'::jsonb) FROM (
        SELECT CASE WHEN n = max(CASE WHEN e ? 'screenshot' THEN n END) OVER ()
                    THEN e ELSE e - 'screenshot' END AS e, n
        FROM jsonb_array_elements(coalesce("activity", '[]'::jsonb) || ${entry}::jsonb) WITH ORDINALITY AS t(e, n)
        ORDER BY n DESC LIMIT 50) s), "updatedAt" = now()
      WHERE "id" = ${runId}`)
  }
}

// Same DDL as 0011_agent_rule.sql. Hand-provisioned Neon may lack the
// extension or DDL privileges. Try once per process, outside the claim path.
let rulesReady: Promise<void> | undefined
export function ensureAgentRules(db: Db) {
  return rulesReady ??= (async () => {
    await db.execute(sql`CREATE EXTENSION IF NOT EXISTS vector`)
    await db.execute(sql`CREATE TABLE IF NOT EXISTS "agent_rule" (
      "id" text PRIMARY KEY,
      "source_file" text NOT NULL,
      "section" text NOT NULL,
      "text" text NOT NULL,
      "embedding_model" text NOT NULL,
      "embedding" vector(768) NOT NULL,
      "updated_at" timestamptz NOT NULL DEFAULT now()
    )`)
  })().catch(() => {})
}
