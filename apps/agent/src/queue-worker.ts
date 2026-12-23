import { DatabaseSync } from "node:sqlite"
import { ApplicationTracker } from "@jobsmith/core/tracker"
import { basicAnswerProvider } from "@jobsmith/answers"
import { basicResumeProvider } from "@jobsmith/resume"
import { apply } from "./index.ts"

interface Claimed {
  run: {
    id: string; userId: string; jobId: string; source: string; slug: string; externalId: string
    company: string; title: string; location: string; applyUrl: string; skills: string[]
  } | null
  profile?: {
    name?: string; email?: string; phone?: string; skills?: string[]; yearsExperience?: number | null
    resumeFileName?: string; resumeData?: string; resumeMediaType?: string
  } | null
  savedAnswers?: { userId: string; question: string; value: string }[]
}

export async function runQueueOnce(options: {
  baseUrl: string
  secret: string
  workerId?: string
  fetchFn?: typeof fetch
}) {
  const fetchFn = options.fetchFn ?? fetch
  const workerId = options.workerId ?? `agent-${process.pid}`
  const headers = { "content-type": "application/json", "x-agent-secret": options.secret }
  const claimResponse = await fetchFn(`${options.baseUrl.replace(/\/$/, "")}/api/agent/claim`, {
    method: "POST", headers, body: JSON.stringify({ workerId }),
  })
  if (!claimResponse.ok) throw new Error(`Claim failed with HTTP ${claimResponse.status}`)
  const claimed = await claimResponse.json() as Claimed
  if (!claimed.run) return { claimed: false as const }
  const run = claimed.run
  const profile = claimed.profile ?? {}
  const name = profile.name?.trim() ?? ""
  const [firstName, ...rest] = name.split(/\s+/)
  const resume = profile.resumeData
    ? basicResumeProvider({ userId: run.userId, file: {
        name: profile.resumeFileName || "resume.pdf",
        mediaType: profile.resumeMediaType || "application/pdf",
        bytes: Buffer.from(profile.resumeData, "base64"),
      } })
    : basicResumeProvider(null)
  const tracker = new ApplicationTracker(new DatabaseSync(":memory:"))
  const proof = await apply({
    jobId: run.jobId,
    job: {
      source: run.source as never, slug: run.slug, externalId: run.externalId, company: run.company,
      title: run.title, location: run.location, description: "", skills: run.skills, applyUrl: run.applyUrl,
    },
    profile: {
      userId: run.userId, skills: profile.skills ?? [], yearsExperience: profile.yearsExperience ?? undefined,
      fullName: name || undefined, firstName: firstName || undefined,
      lastName: rest.join(" ") || undefined, email: profile.email || undefined, phone: profile.phone || undefined,
    },
    saved: claimed.savedAnswers ?? [],
  }, {
    tracker,
    entitlement: async () => ({ plan: "basic", active: true }),
    resume,
    answer: basicAnswerProvider,
  })
  const { runId: _localRunId, userId: _userId, jobId: _jobId, ...outcome } = proof
  const complete = await fetchFn(`${options.baseUrl.replace(/\/$/, "")}/api/agent/complete`, {
    method: "POST", headers, body: JSON.stringify({ runId: run.id, workerId, outcome }),
  })
  if (!complete.ok) throw new Error(`Complete failed with HTTP ${complete.status}`)
  return { claimed: true as const, runId: run.id, outcome }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const baseUrl = process.env.JOBSMITH_URL || "https://jobsmith-roan.vercel.app"
  const secret = process.env.AGENT_WORKER_SECRET
  if (!secret) throw new Error("AGENT_WORKER_SECRET is required")
  const loop = process.argv.includes("--loop")
  do {
    const result = await runQueueOnce({ baseUrl, secret })
    console.log(result.claimed ? `Run ${result.runId}: ${result.outcome.state}` : "Queue empty")
    if (loop) await new Promise(resolve => setTimeout(resolve, result.claimed ? 1000 : 15000))
  } while (loop)
}
