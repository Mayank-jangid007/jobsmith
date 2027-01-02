export type BoardSource = "greenhouse" | "lever" | "ashby" | "workable" | "smartrecruiters" | "recruitee"

export type Source = BoardSource | "headcount" | "remote" | "internshala" | "cutshort" | "linkedin"

export interface CompanySlug {
  source: BoardSource
  slug: string
  company: string
}

export interface Job extends Omit<CompanySlug, "source"> {
  source: Source
  linkType?: "direct-ats" | "company-site" | "login-wall"
  attribution?: { text: string; link: string }
  externalId: string
  title: string
  location: string
  countries?: readonly string[]
  remote?: boolean
  postedAt?: string
  description: string
  applyUrl: string
  skills: readonly string[]
}

export interface Listing extends Omit<Job, "description" | "countries"> {
  firstSeenAt?: string
  remote: boolean
  id: string
}

export interface JobsSnapshot {
  origin: "live" | "fixture"
  generatedAt: string
  counts: {
    boardsAttempted: number
    boardsFetched: number
    sourcesFetched: number
    returned: number
    fetched: number
    india: number
    developers: number
    afterFilter: number
    afterDedupe: number
    headcount?: {
      status: "complete" | "capped" | "failed"
      returned: number; invalid: number; loginWalls: number; directAts: number; companySites: number
      eligible: number; cached: number; expired: number; addedBoards: number; merged: number
    }
  }
  failedBoards: string[]
  jobs: Listing[]
}

export interface JobList {
  jobs: Job[]
  before: number
  after: number
}

export type FetchResult =
  | ({ ok: true } & JobList)
  | { ok: false; error: string; status?: number; retryAfter?: string }

export interface SourceConnector<Input = CompanySlug, Result extends FetchResult = FetchResult> {
  readonly source: Input extends CompanySlug ? BoardSource : Source
  fetchJobs(input: Input): Promise<Result>
}

export interface Profile {
  userId: string
  skills: readonly string[]
  yearsExperience?: number
}

export interface MatchResult {
  matchedSkills: string[]
  missingSkills: string[]
  score: number
}

// Score the share of distinct requested skills covered, retaining the job's spelling.
export function match(profile: Profile, job: Pick<Job, "skills">): MatchResult {
  const known = new Set(profile.skills.map(skill => skill.trim().toLowerCase()))
  const seen = new Set<string>()
  const matchedSkills: string[] = []
  const missingSkills: string[] = []
  for (const skill of job.skills) {
    const key = skill.trim().toLowerCase()
    if (!key || seen.has(key)) continue
    seen.add(key)
    const reasons = known.has(key) ? matchedSkills : missingSkills
    reasons.push(skill.trim())
  }
  const score = seen.size ? Math.round(100 * matchedSkills.length / seen.size) : 0
  return { matchedSkills, missingSkills, score }
}

type Action = "match" | "autoApply" | "tailorResume"
type Entitlement = { plan: "free" | "paid"; active: boolean }

// Supply only entitlements resolved by the server for the authenticated user.
export type PlanGate = (entitlement: Entitlement | null, action: Action) => {
  allowed: boolean
  reason: string
  capabilities: readonly Action[]
}

const capabilitiesByPlan: Record<Entitlement["plan"], readonly Action[]> = {
  free: ["match"],
  paid: ["match", "autoApply"],
}

export const planGate: PlanGate = (entitlement, action) => {
  if (entitlement?.active !== true || !Object.hasOwn(capabilitiesByPlan, entitlement.plan)) {
    return { allowed: false, reason: "Unknown or inactive entitlement", capabilities: [] }
  }
  const capabilities = [...capabilitiesByPlan[entitlement.plan]]
  const allowed = capabilities.includes(action)
  const reason = allowed ? "Included in plan" : "Unavailable on this plan"
  return { allowed, reason, capabilities }
}

export { classifyLink, officialBoard, isOfficialBoardJob, agentDestination, isAgentEligibleJob, unapprovedReason } from "./official.ts"

// Shared by form mapping and the tracker API, including legacy live waits.
export function protectedQuestion(text: string, type = "") {
  // The tracker security-code field (Mayank, 1 Jan 2027) is the one
  // explicit exception: the user types the emailed code there, the
  // agent fills it once on the same page, it is never saved.
  if (type === "security-code") return false
  return /password|passcode|(?:^|[^a-z])otp(?:[^a-z]|$)|one[-_ ]?time|(?:security|verification|authentication)[-_ ]?code|captcha/i
    .test(type + " " + text)
}

// A request to retry or show a CAPTCHA screenshot is safe to retain.
// Credentials, supplied challenge answers and grid selections are not.
export function protectedInstruction(text: string) {
  return protectedQuestion(text.replace(/\b(?:re|h)?captcha\b/gi, "")) ||
    /captcha\s*(?:answer|code|solution|:|is\b)|\br\d+c\d+\b|\brow\b.{0,80}\bcol(?:umn)?s?\b/i.test(text)
}
