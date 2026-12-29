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

export const ACTIVITY_STEPS = ["queued", "agent-started", "form-opened", "resume-uploaded",
  "questions-filled", "submitting", "submitted", "paused", "failed", "unconfirmed", "screenshot"] as const

export function cleanActivityEvent(body: Record<string, unknown>): ActivityEvent | null {
  const step = String(body.step ?? "")
  if (!(ACTIVITY_STEPS as readonly string[]).includes(step)) return null
  const label = String(body.label ?? step).replace(/\u0000/g, "").slice(0, 200)
  const detail = body.detail ? String(body.detail).replace(/\u0000/g, "").slice(0, 500) : undefined
  let screenshot: string | undefined
  if (typeof body.screenshot === "string" && body.screenshot.startsWith("data:image/jpeg;base64,")
      && body.screenshot.length < 900_000) screenshot = body.screenshot
  return { at: new Date().toISOString(), step, label, ...(detail && { detail }), ...(screenshot && { screenshot }) }
}

// Append one event, keeping the thread bounded (last 50, one screenshot max).
export async function appendActivity(db: Db, runId: string, event: ActivityEvent, workerId?: string) {
  await ensureActivityColumn(db)
  const entry = JSON.stringify([event])
  if (workerId) {
    await db.execute(sql`UPDATE "application_run"
      SET "activity" = (SELECT coalesce(jsonb_agg(e ORDER BY n), '[]'::jsonb) FROM (
        SELECT e, n FROM jsonb_array_elements(coalesce("activity", '[]'::jsonb) || ${entry}::jsonb) WITH ORDINALITY AS t(e, n)
        ORDER BY n DESC LIMIT 50) s), "updatedAt" = now()
      WHERE "id" = ${runId} AND "claimedBy" = ${workerId}`)
  } else {
    await db.execute(sql`UPDATE "application_run"
      SET "activity" = (SELECT coalesce(jsonb_agg(e ORDER BY n), '[]'::jsonb) FROM (
        SELECT e, n FROM jsonb_array_elements(coalesce("activity", '[]'::jsonb) || ${entry}::jsonb) WITH ORDINALITY AS t(e, n)
        ORDER BY n DESC LIMIT 50) s), "updatedAt" = now()
      WHERE "id" = ${runId}`)
  }
}
