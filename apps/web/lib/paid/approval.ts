export interface QueuedRun {
  id: string
  jobId: string
  title: string
  company: string
  location: string
  applyUrl: string
  status: "queued"
}

export type Approval =
  | { kind: "error"; message: string; profile?: boolean }
  | { kind: "queued" | "duplicate"; message: string; runs: QueuedRun[] }

const unknown: Approval = {
  kind: "error", message: "Queue status unknown. Check your application tracker before trying again.",
}

export async function approveJobs(jobIds: string[], send = fetch): Promise<Approval> {
  try {
    const response = await send("/api/paid/queue", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ jobIds }), signal: AbortSignal.timeout(30_000),
    })
    const data = await response.json()
    if (!response.ok) {
      return typeof data?.error === "string" && data.error.trim()
        ? { kind: "error", message: data.error, profile: response.status === 422 }
        : unknown
    }
    if (data?.ok !== true || !Array.isArray(data.runs) || data.queued !== data.runs.length ||
        data.duplicates !== jobIds.length - data.queued || data.duplicates < 0 ||
        !data.runs.every((run: QueuedRun) => run?.id && jobIds.includes(run.jobId) && run.status === "queued")) {
      return unknown
    }
    if (!data.queued) return {
      kind: "duplicate", runs: [],
      message: `No new applications queued. ${data.duplicates} already in the tracker or marked Applied.`,
    }
    return {
      kind: "queued", runs: data.runs,
      message: `${data.queued} application${data.queued === 1 ? "" : "s"} queued.` +
        (data.duplicates ? ` ${data.duplicates} duplicate${data.duplicates === 1 ? "" : "s"} skipped.` : ""),
    }
  } catch { return unknown }
}

// Paid bring-your-own-link approval: one pasted link, one queued run
// in the tracker. Same unknown-on-doubt rule as approveJobs.
export async function approveLink(
  link: { url: string; title?: string; company?: string }, send = fetch): Promise<Approval> {
  try {
    const response = await send("/api/paid/queue", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ link }), signal: AbortSignal.timeout(30_000),
    })
    const data = await response.json()
    if (!response.ok) {
      return typeof data?.error === "string" && data.error.trim()
        ? { kind: "error", message: data.error, profile: response.status === 422 }
        : unknown
    }
    if (data?.ok !== true || !Array.isArray(data.runs) || data.queued !== data.runs.length ||
        data.duplicates !== 1 - data.queued || data.duplicates < 0 ||
        !data.runs.every((run: QueuedRun) => run?.id && run.status === "queued")) {
      return unknown
    }
    if (!data.queued) return {
      kind: "duplicate", runs: [],
      message: "That link is already in your tracker — the agent will not apply twice.",
    }
    return { kind: "queued", runs: data.runs,
      message: "Link queued — the agent will apply on your link and save proof in the tracker." }
  } catch { return unknown }
}

export function mergeRuns<T extends { id: string }>(current: T[], added: QueuedRun[]) {
  return [...added, ...current.filter(run => !added.some(item => item.id === run.id))]
}

// CAPTCHA pause (Mayank, 30 Dec 2026): the agent cannot solve a CAPTCHA
// and one solved in the user's own browser does not transfer to the
// agent's session, so "Done — resume agent" only loops. Tell the user
// plainly to apply themselves and give them the official-form link.
export function captchaNotice(company: string, title: string) {
  return {
    heading: "CAPTCHA appeared — agent stopped, nothing submitted",
    body: `The agent was filling the form for ${title} (${company}), but the company site showed a CAPTCHA. ` +
      "The agent cannot solve a CAPTCHA, so it stopped and this application was not submitted. " +
      "The CAPTCHA screenshot is in the activity above. Press Open filled form below — " +
      "the official form opens here in Jobsmith with your details filled and your " +
      "resume attached. Check every field, solve the CAPTCHA and submit yourself. " +
      "After applying, remove this job below so the agent does not run it again.",
    linkLabel: "Open official form",
  }
}

// Runs that ended before the agent learned to classify a post-submit
// CAPTCHA rejection sit in the tracker as generic unconfirmed
// ("Submission attempted without a verified receipt") with the board's
// captcha error only inside the activity thread - and no apply button
// (Playpower/AiPrise, 30 Dec 2026). Detect that from the saved proof
// so those entries also show "Apply yourself" + official link.
const CAPTCHA_BLOCKED = /problem verifying (?:this|your) submission with captcha|captcha (?:verification )?(?:failed|error|required|was not|not verified|check failed)|(?:failed|error|unable)[^.\n]{0,80}captcha|captcha[^.\n]{0,80}(?:try again|ad ?blocker)/i
// Emailed security-code run (Greenhouse, 1 Jan 2027): "enter the
// 8-character code to confirm you're a human" is a code step, never
// a CAPTCHA - the tracker must show the code field and a security
// code screenshot label, not a CAPTCHA box with no field.
export function securityCodeRun(run: {
  stopReason?: string | null; pendingQuestion?: string | null
  proof?: { reason?: string } | null
  activity?: { label: string; detail?: string }[] | null
}) {
  if (run.stopReason === "otp") return true
  const texts = [run.pendingQuestion ?? "", run.proof?.reason ?? "",
    ...(run.activity ?? []).flatMap(e => [e.label, e.detail ?? ""])]
  return texts.some(text =>
    /(?:security|verification) code was sent|enter the (?:\d+-character )?(?:security|verification) code|security code screenshot|waiting for your security code/i.test(text))
}

// Every stopped run can be retried (1 Jan 2027: captcha/login/
// unconfirmed runs showed no Retry agent button, so a stuck job had
// no way back). Submitted and running runs never show it.
export function retryableRun(run: { status: string }) {
  return ["paused", "failed", "unconfirmed"].includes(run.status)
}

export function captchaBlocked(run: {
  status: string; stopReason?: string | null; pendingQuestion?: string | null
  proof?: { reason?: string } | null
  activity?: { label: string; detail?: string }[] | null
}) {
  if (!["unconfirmed", "failed"].includes(run.status)) return false
  if (securityCodeRun(run)) return false
  const texts = [run.stopReason ?? "", run.pendingQuestion ?? "", run.proof?.reason ?? "",
    ...(run.activity ?? []).flatMap(e => [e.label, e.detail ?? ""])]
  return texts.some(text => CAPTCHA_BLOCKED.test(text))
}

// Unapproved application URL (31 Dec 2026): the agent stopped before
// opening the link because it is not an official ATS form it can apply
// on. An instruction or retry can never change that link, so the
// tracker must not ask for an answer - only the official-form link
// (apply yourself) and remove make sense.
export function unapprovedUrl(run: {
  status: string; stopReason?: string | null; pendingQuestion?: string | null
  proof?: { reason?: string } | null
}) {
  if (!["unconfirmed", "failed", "paused"].includes(run.status)) return false
  return [run.stopReason ?? "", run.pendingQuestion ?? "", run.proof?.reason ?? ""]
    .some(text => /unapproved application url/i.test(text))
}

// Login/signup wall (Mayank, 30 Dec 2026): some boards demand an
// account before the application form. Ask the user which of the two
// they want - login if they already have an account, signup if not -
// but the id/password is entered only on the official form. The agent
// never asks for or stores a password, and a login in the user's
// browser does not transfer to the agent session, so "Done - resume
// agent" would only loop back to the same wall.
export function loginNotice(company: string, title: string) {
  return {
    heading: "Login/signup appeared — which one do you want to do?",
    body: `The agent was filling the form for ${title} (${company}), but the company site asks for an account first, ` +
      "so this application was not submitted. " +
      "Log in if you already have an account, or sign up to create one — choose whichever you need on the official form. " +
      "Enter your id/password only on the official site; never enter your password in the agent, tracker or chat — the agent does not store passwords. " +
      "After login/signup, complete the application there, because your login does not transfer to the agent session. " +
      "After applying, remove this entry from the tracker (Stop & remove) so the agent does not run it again.",
    linkLabel: "Log in/sign up and apply — open the official form",
  }
}

// Tracker order: what the agent is running right now stays on top, runs
// waiting on the user come next, and submitted applications move out of
// the main list into their own Submitted section. Order inside a group
// is the API's (most recently updated first). Unknown statuses land in
// "attention" so a run is never silently hidden.
export function groupRuns<T extends { status: string }>(runs: T[]) {
  const running: T[] = [], attention: T[] = [], submitted: T[] = []
  for (const run of runs) {
    if (["queued", "claimed", "submitting"].includes(run.status)) running.push(run)
    else if (run.status === "submitted") submitted.push(run)
    else attention.push(run)
  }
  return { running, attention, submitted }
}

// Tracker step (1 Queued, 2 Applying, 3 Submitting, 4 Applied). Status is
// the source of truth, but activity is the fallback: older runs stayed
// "claimed" through submit (submitting was only an activity line), so
// step 3 never showed and a submitted run could look stuck at step 2.
export function runProgress(run: {
  status: string
  activity?: { step: string }[] | null
  proof?: { confirmation?: string } | null
}): number {
  const steps = (run.activity ?? []).map(event => event.step)
  if (run.status === "submitted" || steps.includes("submitted") || run.proof?.confirmation) return 4
  if (run.status === "submitting" || steps.includes("submitting")) return 3
  if (run.status === "queued") return 1
  return 2
}

// Latest proof screenshot on a run, shown big on the submitted card
// instead of buried at the bottom of the activity thread.
export function latestScreenshot(run: {
  activity?: { screenshot?: string }[] | null
}): string | undefined {
  const shots = (run.activity ?? []).filter(event => event.screenshot)
  return shots.at(-1)?.screenshot
}

// Exact click mapping for the live captcha view: coordinates are
// normalized against the IMAGE box itself (not its button wrapper,
// whose inline-image baseline gap shifted clicks down a few px -
// enough to miss a photo tile edge). Clamped to the viewport.

// Completed flow (1 Jan 2027): a submitted run first shows its big
// thread + post-submit screenshot; once the user has seen it, it
// moves to the Completed section as a small card.
export function splitSubmitted<T extends { id: string }>(
  runs: T[], seenIds: ReadonlySet<string>) {
  return { unseen: runs.filter(r => !seenIds.has(r.id)),
    completed: runs.filter(r => seenIds.has(r.id)) }
}
