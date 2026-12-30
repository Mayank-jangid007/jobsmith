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

export function mergeRuns<T extends { id: string }>(current: T[], added: QueuedRun[]) {
  return [...added, ...current.filter(run => !added.some(item => item.id === run.id))]
}

// CAPTCHA pause (Mayank, 30 Dec 2026): the agent cannot solve a CAPTCHA
// and one solved in the user's own browser does not transfer to the
// agent's session, so "Done — resume agent" only loops. Tell the user
// plainly to apply themselves and give them the official-form link.
export function captchaNotice(company: string, title: string) {
  return {
    heading: "CAPTCHA aa gaya — ye application tumhe khud apply karni hogi",
    body: `Agent ${title} (${company}) ka form bhar raha tha, lekin company ki site ne CAPTCHA dikha diya. ` +
      "Agent CAPTCHA solve nahi kar sakta, isliye ye application submit nahi hui. " +
      "Neeche wale link par jaake khud apply karo — wahi official form hai. " +
      "Apply karne ke baad is entry ko tracker se hata do (Stop & remove), taaki agent dobara na chalaye.",
    linkLabel: "Apply yourself — official form kholo",
  }
}

// Runs that ended before the agent learned to classify a post-submit
// CAPTCHA rejection sit in the tracker as generic unconfirmed
// ("Submission attempted without a verified receipt") with the board's
// captcha error only inside the activity thread - and no apply button
// (Playpower/AiPrise, 30 Dec 2026). Detect that from the saved proof
// so those entries also show "Apply yourself" + official link.
const CAPTCHA_BLOCKED = /problem verifying (?:this|your) submission with captcha|captcha (?:verification )?(?:failed|error|required|was not|not verified|check failed)|(?:failed|error|unable)[^.\n]{0,80}captcha|captcha[^.\n]{0,80}(?:try again|ad ?blocker)/i
export function captchaBlocked(run: {
  status: string; stopReason?: string | null; pendingQuestion?: string | null
  proof?: { reason?: string } | null
  activity?: { label: string; detail?: string }[] | null
}) {
  if (!["unconfirmed", "failed"].includes(run.status)) return false
  const texts = [run.stopReason ?? "", run.pendingQuestion ?? "", run.proof?.reason ?? "",
    ...(run.activity ?? []).flatMap(e => [e.label, e.detail ?? ""])]
  return texts.some(text => CAPTCHA_BLOCKED.test(text))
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
    heading: "Login/signup aa gaya — dono me se kya karna hai?",
    body: `Agent ${title} (${company}) ka form bhar raha tha, lekin company ki site pehle account mang rahi hai, ` +
      "isliye ye application submit nahi hui. " +
      "Account pehle se hai to login karo, nahi hai to signup karke naya account banao — dono me se jo chahiye wo official form par khud choose karo. " +
      "Id/password sirf official site par dalo; agent, tracker ya chat me password kabhi mat dalo, agent password store nahi karta. " +
      "Login/signup ke baad wahi se apply complete karo, kyunki tumhara login agent ke session me transfer nahi hota. " +
      "Apply karne ke baad is entry ko tracker se hata do (Stop & remove), taaki agent dobara na chalaye.",
    linkLabel: "Login/signup karke apply karo — official form kholo",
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
