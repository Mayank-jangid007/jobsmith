// Email rule (Mayank, 30 Dec 2026): at most TWO emails per application —
// one when the agent first pauses with a question (or CAPTCHA) and needs
// the user, and one when the application is submitted. Later question
// pauses on the same application do not email again, and failed /
// unconfirmed runs never email (the tracker shows those). Pure module so
// the rule is regression-tested without a database; sending lives in
// notify.ts.

export type AgentEmailKind = "captcha" | "login" | "question" | "submitted"

export interface AgentEmailNotice {
  userId: string
  company: string
  title: string
  kind: AgentEmailKind
  /** The questionnaire text, captcha note, or board confirmation. */
  detail?: string | null
  /** Official form link; captcha/login mail sends the user there. */
  applyUrl?: string | null
}

/**
 * Which email, if any, an agent outcome earns. Pure so the two-email rule
 * is regression-tested: first pause emails once, repeat pauses and
 * failed/unconfirmed never email, submitted always emails.
 */
export function emailKindForOutcome(
  state: string,
  pendingKind: string | null | undefined,
  pauseAlreadyNotified: boolean,
): AgentEmailKind | null {
  if (state === "submitted") return "submitted"
  if (state === "paused" && !pauseAlreadyNotified) {
    return pendingKind === "captcha" ? "captcha" : pendingKind === "login" ? "login" : "question"
  }
  return null
}

const TRACKER_URL = "https://jobsmith-roan.vercel.app/dashboard#tracker"

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char] as string))
}

export function agentEmail(notice: AgentEmailNotice, name: string) {
  const job = `${notice.title} at ${notice.company}`
  const subject =
    notice.kind === "captcha" ? `Jobsmith agent needs you: CAPTCHA for ${job}`
    : notice.kind === "login" ? `Jobsmith agent needs you: login/signup for ${job}`
    : notice.kind === "question" ? `Jobsmith agent needs your answer: ${job}`
    : `Jobsmith: application submitted — ${job}`
  const lead =
    notice.kind === "captcha"
      ? `Your Jobsmith agent was applying to <strong>${escapeHtml(job)}</strong>, but the company site showed a CAPTCHA. The agent cannot solve a CAPTCHA, so this application was <strong>not submitted</strong> — please apply yourself using the official form link below.`
      : notice.kind === "login"
        ? `Your Jobsmith agent was applying to <strong>${escapeHtml(job)}</strong>, but the company site asks for an account first - login if you already have one, signup if you do not. This application was <strong>not submitted</strong>. Please login/signup and apply yourself using the official form link below; enter your id/password only on the official site, never in Jobsmith.`
        : notice.kind === "question"
        ? `Your Jobsmith agent was applying to <strong>${escapeHtml(job)}</strong> and the form asked a question it cannot answer for you. It is paused and waiting for your answer.`
        : `Your Jobsmith agent has submitted your application for <strong>${escapeHtml(job)}</strong>.`
  const detail = notice.detail?.trim()
    ? `<p style="background:#f4f4f5;border-radius:8px;padding:12px 16px">${escapeHtml(notice.detail.trim())}</p>`
    : ""
  const applyUrl = notice.applyUrl && /^https:\/\//i.test(notice.applyUrl) ? notice.applyUrl : null
  const action =
    notice.kind === "submitted"
      ? `<p><a href="${TRACKER_URL}">Open your tracker</a> to see the submission proof.</p>`
      : notice.kind === "captcha" || notice.kind === "login"
        ? `${applyUrl ? `<p>Apply yourself here: <a href="${escapeHtml(applyUrl)}">${escapeHtml(applyUrl)}</a></p>` : ""}` +
          `<p>After applying, remove this entry from <a href="${TRACKER_URL}">your tracker</a> (Stop &amp; remove) so the agent does not run it again.</p>`
        : `<p><a href="${TRACKER_URL}">Open your tracker to continue</a> — answer there and the agent will resume this application. You will not get another email for further questions on this application, only when it is submitted.</p>`
  const html = `<p>Hi ${escapeHtml(name || "there")},</p><p>${lead}</p>${detail}${action}<p>— Jobsmith</p>`
  return { subject, html }
}

