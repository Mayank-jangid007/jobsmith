export type Source = "greenhouse" | "lever" | "ashby" | "workable" | "smartrecruiters" | "recruitee"

export interface CompanySlug {
  source: Source
  slug: string
  company: string
}

export interface Job extends CompanySlug {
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

export interface SourceConnector {
  readonly source: Source
  fetchJobs(board: CompanySlug): Promise<FetchResult>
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
type Entitlement = { plan: "free" | "basic" | "advance"; active: boolean }

// Supply only entitlements resolved by the server for the authenticated user.
export type PlanGate = (entitlement: Entitlement | null, action: Action) => {
  allowed: boolean
  reason: string
  capabilities: readonly Action[]
}

const capabilitiesByPlan: Record<Entitlement["plan"], readonly Action[]> = {
  free: ["match"],
  basic: ["match", "autoApply"],
  advance: ["match", "autoApply", "tailorResume"],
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
