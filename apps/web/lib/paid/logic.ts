import { createHash, createHmac, timingSafeEqual } from "node:crypto"
import { agentDestination, classifyLink, planGate, type Job, type Listing } from "@jobsmith/core"

export const PAID_PRICE_PAISE = 29900
export const PAID_DAILY_CAP = 10

export interface EntitlementRow {
  provider?: string
  plan: string
  status: string
  currentPeriodEnd?: Date | string | null
}

export function isPaidActive(row: EntitlementRow | null | undefined, now = new Date(), demoEnabled = false) {
  if (row?.provider === "demo" && (!demoEnabled || !row.currentPeriodEnd)) return false
  if (!row || row.plan !== "paid") return false
  if (!planGate({ plan: row.plan, active: row.status === "active" }, "autoApply").allowed) return false
  if (!row.currentPeriodEnd) return true
  return new Date(row.currentPeriodEnd).getTime() > now.getTime()
}

export function demoSubscription(userId: string, now = new Date()) {
  return {
    userId, plan: "paid", status: "active", provider: "demo",
    providerSubscriptionId: null, providerCustomerId: null,
    currentPeriodEnd: new Date(now.getTime() + 30 * 86_400_000), updatedAt: now,
  }
}

export function verifyHmacSha256(payload: string, signature: string, secret: string) {
  if (!payload || !signature || !secret) return false
  const expected = createHmac("sha256", secret).update(payload).digest("hex")
  const a = Buffer.from(expected)
  const b = Buffer.from(signature.trim().toLowerCase())
  return a.length === b.length && timingSafeEqual(a, b)
}

export function verifyRazorpayCheckout(orderId: string, paymentId: string, signature: string, secret: string) {
  return verifyHmacSha256(`${orderId}|${paymentId}`, signature, secret)
}

export function verifyRazorpayWebhook(rawBody: string, signature: string, secret: string) {
  return verifyHmacSha256(rawBody, signature, secret)
}

export { isOfficialBoardJob, isAgentEligibleJob, agentDestination } from "@jobsmith/core"

export function jobKey(job: Pick<Listing, "company" | "title" | "location">) {
  return [job.company, job.title, job.location]
    .map(value => value.toLowerCase().replace(/\bbangalore\b/g, "bengaluru").replace(/[^a-z0-9]+/g, " ").trim())
    .join("|")
}

// A title or location edit can change the dedupe key without changing the ID.
// Never render a stale snapshot copy alongside its database row.
export function mergeStoredListings(stored: readonly Listing[], snapshot: readonly Listing[]) {
  const storedIds = new Set(stored.map(job => job.id))
  // A fallback link with a different ID must never inherit a stored row's badge.
  const storedKeys = new Set(stored.map(jobKey))
  return mergeListings(stored, snapshot.filter(job => !storedIds.has(job.id) && !storedKeys.has(jobKey(job))))
}

export function mergeListings(existing: readonly Listing[], incoming: readonly Listing[]) {
  const merged = new Map<string, Listing>()
  for (const job of [...existing, ...incoming]) {
    const key = jobKey(job)
    const current = merged.get(key)
    const direct = (item: Listing) => item.source !== "headcount" || item.linkType === "direct-ats"
    if (!current) {
      merged.set(key, job)
      continue
    }
    const preferred = direct(job) && !direct(current) ? job : current
    // Changing preferred sources must not make a previously seen job look new.
    const earliest = [current.firstSeenAt, job.firstSeenAt]
      .filter((date): date is string => !!date && Number.isFinite(Date.parse(date)))
      .sort((a, b) => Date.parse(a) - Date.parse(b))[0]
    merged.set(key, earliest ? { ...preferred, firstSeenAt: earliest } : preferred)
  }
  return [...merged.values()].sort((a, b) => (b.firstSeenAt ?? b.postedAt ?? "").localeCompare(a.firstSeenAt ?? a.postedAt ?? ""))
}

// Counts shown to users are always computed from the listings actually
// being served, never carried over from an older snapshot.
export function summarizeListings(jobs: readonly Listing[]) {
  const region = (job: Listing) =>
    /\b(?:india|bengaluru|bangalore|hyderabad|pune|chennai|mumbai|delhi|noida|gurugram|gurgaon|kolkata|ahmedabad|jaipur|kochi|cochin|trivandrum|thiruvananthapuram|chandigarh|indore|coimbatore|bhubaneswar|mysuru|mysore|nagpur|lucknow|surat|mohali|vadodara|visakhapatnam|tiruchirappalli|trichy|madurai|jodhpur|karnataka|maharashtra|tamil nadu|telangana|kerala|uttar pradesh|haryana|gujarat|rajasthan|west bengal|madhya pradesh|andhra pradesh|punjab|odisha)\b|^\s*(?:remote\s*[-/]\s*)?IN\s*$/i.test(job.location)
      ? "india" : job.remote || /remote/i.test(job.location) ? "remote" : "foreign"
  return {
    total: jobs.length,
    india: jobs.filter(job => region(job) === "india").length,
    remote: jobs.filter(job => region(job) === "remote").length,
    foreign: jobs.filter(job => region(job) === "foreign").length,
    sources: new Set(jobs.map(job => job.source)).size,
    boards: new Set(jobs.map(job => `${job.source}/${job.slug}`)).size,
  }
}

export function listingFromJob(job: Job): Listing {
  const { description: _description, countries: _countries, ...rest } = job
  return { ...rest, remote: Boolean(job.remote), id: `${job.source}/${job.slug}/${job.externalId}` }
}

export class QueueError extends Error {
  readonly status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}

export function requireQueueProfile(profile: { ready: boolean } | undefined) {
  if (!profile) throw new QueueError("Upload your resume and save your profile to your account before approving jobs.", 422)
  if (!profile.ready) throw new QueueError("Your saved profile has no resume file. Upload your resume and save it to your account.", 422)
}

export function approvedJobs(jobIds: string[], available: Listing[]) {
  if (!jobIds.length || jobIds.length > PAID_DAILY_CAP) throw new QueueError("Select 1 to 10 jobs")
  const byId = new Map(available.map(job => [job.id, job]))
  const rows = Array.from(new Set(jobIds), id => {
    const job = byId.get(id)
    if (!job) throw new QueueError("One or more selected jobs are no longer available")
    const board = agentDestination(job)
    if (!board) throw new QueueError("This job link cannot be opened by the agent")
    return {
      id: crypto.randomUUID(), jobKey: jobKey(job), jobId: job.id, source: board.source, slug: board.slug,
      externalId: job.externalId, company: job.company, title: job.title, location: job.location,
      applyUrl: board.url.toString(), skills: job.skills,
    }
  })
  // Different feeds can list the same form with different titles or IDs.
  return rows.filter((row, index) => !rows.slice(0, index).some(other =>
    other.jobKey === row.jobKey || other.applyUrl === row.applyUrl))
}

// Paid bring-your-own-link (1 Jan 2027): a Paid user who already
// knows a job pastes its link and the agent applies on that link
// exactly like a listed job - same queue, tailored resume, tracker
// entry and screenshot proof. Only the link is validated here; the
// agent still pauses (never bypasses) on login/CAPTCHA/OTP.
export interface UserLinkInput { url?: unknown; title?: unknown; company?: unknown }

const PRIVATE_HOST = /^(?:localhost|.*\.local|.*\.internal|metadata\.google\.internal)$/i
function privateIp(host: string) {
  const v4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])]
    return a === 0 || a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 169 && b === 254) || a >= 224
  }
  return host.includes(":") // bare IPv6 literal - not a job board link
}

export function userLinkJob(input: UserLinkInput) {
  const raw = typeof input?.url === "string" ? input.url.trim() : ""
  if (!raw || raw.length > 2000)
    throw new QueueError("Paste the job link first.")
  const url = URL.parse(raw)
  if (!url) throw new QueueError("That link could not be read. Paste the full job link, starting with https://")
  if (url.protocol !== "https:")
    throw new QueueError("Only secure https job links can be given to the agent.")
  if (url.username || url.password)
    throw new QueueError("Remove the username/password from the link and paste it again.")
  const host = url.hostname.toLowerCase()
  if (!host.includes(".") || PRIVATE_HOST.test(host) || privateIp(host))
    throw new QueueError("That link does not look like a public job page.")
  url.hash = ""
  const clean = (value: unknown, max: number) =>
    typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, max) : ""
  // Company/title are optional: derive honest labels from the link so
  // the tracker card and tailored-resume headline still read sensibly.
  const title = clean(input.title, 160) || "Job from your link"
  const hash = createHash("sha256").update(url.toString()).digest("hex").slice(0, 24)
  // Official-board links keep their canonical form URL (Lever /apply,
  // Ashby /application, ...); any other public link is followed as-is
  // and the agent clicks through to the real form.
  const board = classifyLink(url.toString())?.board
  const company = clean(input.company, 120) ||
    (board?.slug ?? host.replace(/^(?:www|jobs|boards|job-boards|careers|apply)\./, "").split(".")[0]!)
      .replace(/[-_]+/g, " ").replace(/\b\w/g, c => c.toUpperCase())
  const destination = agentDestination({
    source: (board?.source ?? "user-link") as Listing["source"],
    slug: board?.slug ?? host, applyUrl: url.toString(),
    linkType: board ? "direct-ats" : "company-site",
  })
  if (!destination) throw new QueueError("This job link cannot be opened by the agent.")
  return {
    id: crypto.randomUUID(), jobKey: `user-link|${hash}`, jobId: `user-link/${hash}`,
    source: destination.source, slug: destination.slug, externalId: hash,
    company, title, location: "From your link",
    applyUrl: destination.url.toString(), skills: [] as string[],
  }
}

export function queueDecision(input: {
  entitled: boolean
  requested: number
  usedToday: number
  alreadyQueued: number
  testExempt?: boolean
}) {
  if (!input.entitled) return { allowed: false, reason: "Paid plan is not active", capacity: 0 }
  const capacity = input.testExempt ? 999 : Math.max(0, PAID_DAILY_CAP - input.usedToday)
  if (!input.requested) return { allowed: false, reason: "Select at least one job", capacity }
  if (input.requested - input.alreadyQueued > capacity) {
    return { allowed: false, reason: `Paid allows ${PAID_DAILY_CAP} applications per day. ${capacity} remain today`, capacity }
  }
  return { allowed: true, reason: "Queued", capacity }
}

export type WorkerOutcome =
  | { state: "submitted"; confirmation: string }
  | { state: "paused"; pending: { kind: string; text: string; options?: string[]; type?: string; questions?: { text: string; options?: string[]; type?: string }[] } }
  | { state: "failed" | "unconfirmed"; reason: string }

export function validateWorkerOutcome(value: unknown): WorkerOutcome | null {
  if (!value || typeof value !== "object") return null
  const outcome = value as Record<string, unknown>
  if (outcome.state === "submitted" && typeof outcome.confirmation === "string" && outcome.confirmation.trim()) {
    return { state: "submitted", confirmation: outcome.confirmation.trim().slice(0, 2000) }
  }
  if (outcome.state === "paused" && outcome.pending && typeof outcome.pending === "object") {
    const pending = outcome.pending as Record<string, unknown>
    if (typeof pending.kind === "string" && typeof pending.text === "string" && pending.text.trim()) {
      return { state: "paused", pending: {
        kind: pending.kind.slice(0, 40), text: pending.text.trim().slice(0, 2000),
        ...(Array.isArray(pending.options)
          ? { options: pending.options.filter((item): item is string => typeof item === "string") }
          : {}),
        ...(typeof pending.type === "string" ? { type: pending.type.slice(0, 40) } : {}),
        ...(Array.isArray(pending.questions)
          ? { questions: pending.questions.flatMap((item): { text: string; options?: string[]; type?: string }[] => {
              if (!item || typeof item !== "object") return []
              const q = item as Record<string, unknown>
              if (typeof q.text !== "string" || !q.text.trim()) return []
              return [{ text: q.text.trim().slice(0, 2000),
                ...(typeof q.type === "string" ? { type: q.type.slice(0, 40) } : {}),
                ...(Array.isArray(q.options)
                  ? { options: q.options.filter((o): o is string => typeof o === "string") } : {}) }]
            }).slice(0, 20) }
          : {}),
      } }
    }
  }
  if ((outcome.state === "failed" || outcome.state === "unconfirmed")
    && typeof outcome.reason === "string" && outcome.reason.trim()) {
    return { state: outcome.state, reason: outcome.reason.trim().slice(0, 2000) }
  }
  return null
}

export function screeningAnswer(run: {
  status: string; stopReason: string | null; pendingQuestion: string | null; proof: unknown
}, question: unknown, value: unknown) {
  const proof = validateWorkerOutcome(run.proof)
  if (run.status !== "paused" || !["question", "review"].includes(run.stopReason ?? "") || !run.pendingQuestion ||
      run.pendingQuestion !== question || proof?.state !== "paused" || proof.pending.kind !== run.stopReason ||
      proof.pending.text !== question || typeof value !== "string") return null
  const answer = value.trim()
  if (!answer || /password|passcode|\botp\b|one[- ]time|verification code|captcha/i.test(run.pendingQuestion)) return null
  const options = proof.pending.options
  // Stale pauses captured before the combobox fix carry the Phone Country
  // dial-code list as options for unrelated Yes/No questions. Forcing a
  // pick from that list saves a wrong answer; accept free text instead.
  const bogusDialCodes = !!options && options.length >= 5 &&
    options.filter(option => /\+\d{1,4}\b/.test(option)).length >= Math.ceil(options.length * 0.8) &&
    !/phone|country|dial|calling code/i.test(run.pendingQuestion)
  if (options && !bogusDialCodes && options.filter(option => option === answer).length !== 1) return null
  return answer
}

// Batch pause: agent asks every unknown question at once so answering
// re-queues (and restarts the form) once, not once per question.
// Live waiting run: agent holds the same form page open (status stays
// claimed/submitting, claimedBy set) and the tracker answer is delivered
// to that page. Expired wait = dead session, old paused/re-queue path.
export function isLiveWaiting(run: {
  status: string; claimedBy?: string | null
  waitingQuestion?: unknown; waitingAnswers?: unknown; waitingUntil?: Date | string | null
}, now = Date.now()) {
  return ["claimed", "submitting"].includes(run.status) && !!run.claimedBy &&
    Array.isArray(run.waitingQuestion) && run.waitingQuestion.length > 0 &&
    !run.waitingAnswers &&
    !!run.waitingUntil && new Date(run.waitingUntil).getTime() > now
}

export function screeningAnswers(run: {
  status: string; stopReason: string | null; pendingQuestion: string | null; proof: unknown
  claimedBy?: string | null; waitingQuestion?: unknown; waitingAnswers?: unknown
  waitingUntil?: Date | string | null
}, answers: unknown) {
  const proof = validateWorkerOutcome(run.proof)
  // "review" pauses are accepted only with structured questions; a bare
  // review text is not a question and saving an answer against it would
  // loop forever (the tracker must not offer that dead button either).
  // A live waiting run (same page held open) accepts answers the same way.
  if (!(run.status === "paused" || isLiveWaiting(run)) || !["question", "review"].includes(run.stopReason ?? "") ||
      proof?.state !== "paused" || proof.pending.kind !== run.stopReason ||
      (run.stopReason === "review" && !proof.pending.questions?.length) ||
      !Array.isArray(answers)) return null
  const questions = proof.pending.questions?.length
    ? proof.pending.questions : [{ text: proof.pending.text, options: proof.pending.options }]
  if (answers.length !== questions.length) return null
  const out: { question: string; answer: string }[] = []
  for (const [i, q] of questions.entries()) {
    const item = answers[i] as { question?: unknown; answer?: unknown } | null
    if (!item || item.question !== q.text || typeof item.answer !== "string") return null
    const answer = item.answer.trim()
    if (!answer || /password|passcode|\botp\b|one[- ]time|verification code|captcha/i.test(q.text)) return null
    const options = q.options
    const bogusDialCodes = !!options && options.length >= 5 &&
      options.filter(option => /\+\d{1,4}\b/.test(option)).length >= Math.ceil(options.length * 0.8) &&
      !/phone|country|dial|calling code/i.test(q.text)
    if (options && !bogusDialCodes) {
      // Checkbox / multi-select answers arrive comma-joined; every
      // part must be one exact board option. Single-choice must be
      // exactly one option.
      const parts = (q.type === "checkbox" || q.type === "select-multiple")
        ? answer.split(",").map(v => v.trim()).filter(Boolean) : [answer]
      if (!parts.length || parts.some(part =>
        options.filter(option => option === part).length !== 1)) return null
    }
    out.push({ question: q.text, answer })
  }
  return out
}

export function captchaResume(run: { status: string; stopReason: string | null; proof: unknown }) {
  const proof = validateWorkerOutcome(run.proof)
  return run.status === "paused" && run.stopReason === "captcha" &&
    proof?.state === "paused" && proof.pending.kind === "captcha"
}

// Pauses the user clears on the board itself and the agent can then
// retry (otp/resume): tracker shows a resume button instead of leaving
// the run stuck. Captcha and login/signup are NOT resumable - what the
// user solves/logs into in their own browser does not transfer to the
// agent session, so resuming only loops back to the same wall; those
// pauses tell the user to apply themselves with the official link.
export function pausedResume(run: { status: string; stopReason: string | null; proof: unknown }) {
  const proof = validateWorkerOutcome(run.proof)
  return run.status === "paused" &&
    ["otp", "resume"].includes(run.stopReason ?? "") &&
    proof?.state === "paused" && proof.pending.kind === run.stopReason
}

export function secretMatches(provided: string | null, expected: string | undefined) {
  if (!provided || !expected) return false
  const a = Buffer.from(provided)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

// Headcount window for one refresh run. A saved cursor only resumes while
// its window is still recent: resuming a weeks-old window forever means
// jobs first seen after that window's end never arrive (the board kept
// showing 23 Dec jobs on 30 Dec). A stale cursor is dropped and the run
// reads the last three days instead; a completed recent window continues
// incrementally from where it ended.
export function headcountWindow(
  saved: { since: string; until: string; cursor?: string } | undefined,
  now: Date,
): { since: string; until: string; cursor?: string } {
  const day = 86_400_000
  const untilMs = saved ? Date.parse(saved.until) : Number.NaN
  if (saved?.cursor && untilMs >= now.getTime() - 2 * day) return saved
  if (saved && !saved.cursor && untilMs >= now.getTime() - 7 * day && untilMs < now.getTime()) {
    return { since: saved.until, until: now.toISOString() }
  }
  return { since: new Date(now.getTime() - 3 * day).toISOString(), until: now.toISOString() }
}

// Pick the oldest job of the least recently served eligible user.
export function nextUserJob<T extends { userId: string; last: Date | null }>(rows: T[], busy: string[]) {
  return rows.filter(row => !busy.includes(row.userId))
    .sort((a, b) => (a.last?.getTime() ?? 0) - (b.last?.getTime() ?? 0))[0]
}

