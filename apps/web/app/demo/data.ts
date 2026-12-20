import { match, type Job, type MatchResult, type Profile } from "@jobsmith/core"

export const profile: Profile = {
  userId: "demo", yearsExperience: 0, skills: ["React", "Node", "TypeScript"],
}

const jobs: Job[] = [
  {
    company: "Razorpay", source: "greenhouse", slug: "razorpaysoftwareprivatelimited",
    externalId: "demo-1", title: "Frontend Developer", location: "Bengaluru",
    description: "Build payment interfaces.", skills: ["React", "TypeScript"],
    applyUrl: "https://job-boards.greenhouse.io/razorpaysoftwareprivatelimited",
  },
  {
    company: "Freshworks", source: "smartrecruiters", slug: "Freshworks",
    externalId: "demo-2", title: "Junior Full Stack Developer", location: "Chennai",
    description: "Develop customer support tools.", skills: ["React", "Node", "TypeScript", "SQL"],
    applyUrl: "https://careers.smartrecruiters.com/Freshworks",
  },
  {
    company: "Meesho", source: "lever", slug: "meesho",
    externalId: "demo-3", title: "Software Engineer I", location: "Bengaluru",
    description: "Develop storefront features.", skills: ["React", "TypeScript", "GraphQL"],
    applyUrl: "https://jobs.lever.co/meesho",
  },
  {
    company: "AiPrise", source: "ashby", slug: "aiprise",
    externalId: "demo-4", title: "Backend Developer Intern", location: "Remote, India",
    description: "Help build verification APIs.", skills: ["Node", "TypeScript", "PostgreSQL", "Docker"],
    applyUrl: "https://jobs.ashbyhq.com/aiprise",
  },
]

export const matches = jobs.map((job): { job: Job; result: MatchResult } =>
  ({ job, result: match(profile, job) }))

export const actions = { Saved: "Save", Skipped: "Skip", Applied: "Applied" } as const
export type Status = keyof typeof actions
export type Tracker = Partial<Record<string, Status>>
export const statuses = Object.keys(actions) as Status[]

export function track(current: Tracker, id: string, status: Status): Tracker {
  const next = { ...current }
  if (next[id] === status) delete next[id]
  else next[id] = status
  return next
}
