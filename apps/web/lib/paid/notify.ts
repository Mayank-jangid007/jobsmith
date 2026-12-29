import { eq } from "drizzle-orm"
import { getDb } from "../db"
import { profiles, users } from "../db/schema"

// Email the user when the Paid agent stops and needs them (captcha /
// questionnaire) or cannot finish (failed / unconfirmed), so they do not
// have to keep watching the tracker. Sent via Brevo, same provider/env as
// the daily digest. Never throws: a mail failure must not break the agent
// complete/claim routes. Callers invoke this exactly once per pause because
// they only run it on the guarded claimed -> paused/failed/unconfirmed
// transition, which can happen once per claim.

export type AgentStopKind = "captcha" | "question" | "failed" | "unconfirmed"

export interface AgentStopNotice {
  userId: string
  company: string
  title: string
  kind: AgentStopKind
  /** The questionnaire text, captcha note, or failure reason. */
  detail?: string | null
}

const TRACKER_URL = "https://jobsmith-roan.vercel.app/dashboard#tracker"

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char] as string))
}

export function agentStopEmail(notice: AgentStopNotice, name: string) {
  const job = `${notice.title} at ${notice.company}`
  const subject =
    notice.kind === "captcha" ? `Jobsmith agent needs you: CAPTCHA for ${job}`
    : notice.kind === "question" ? `Jobsmith agent needs your answer: ${job}`
    : notice.kind === "failed" ? `Jobsmith agent could not apply: ${job}`
    : `Jobsmith agent stopped: check ${job}`
  const lead =
    notice.kind === "captcha"
      ? `Your Jobsmith agent was applying to <strong>${escapeHtml(job)}</strong> and hit a CAPTCHA. It is paused and waiting for you.`
      : notice.kind === "question"
        ? `Your Jobsmith agent was applying to <strong>${escapeHtml(job)}</strong> and the form asked a question it cannot answer for you. It is paused and waiting for your answer.`
        : notice.kind === "failed"
          ? `Your Jobsmith agent could not finish applying to <strong>${escapeHtml(job)}</strong>.`
          : `Your Jobsmith agent stopped while applying to <strong>${escapeHtml(job)}</strong>, and the submission could not be confirmed. Please review before retrying so you do not apply twice.`
  const detail = notice.detail?.trim()
    ? `<p style="background:#f4f4f5;border-radius:8px;padding:12px 16px">${escapeHtml(notice.detail.trim())}</p>`
    : ""
  const action =
    notice.kind === "captcha" || notice.kind === "question"
      ? `<p><a href="${TRACKER_URL}">Open your tracker to continue</a> — answer there and the agent will resume this application.</p>`
      : `<p><a href="${TRACKER_URL}">Open your tracker</a> to see what happened and retry if you want.</p>`
  const html = `<p>Hi ${escapeHtml(name || "there")},</p><p>${lead}</p>${detail}${action}<p>— Jobsmith</p>`
  return { subject, html }
}

export async function notifyAgentStopped(notice: AgentStopNotice): Promise<boolean> {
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
    const { subject, html } = agentStopEmail(notice, name)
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
