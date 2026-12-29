import { DatabaseSync } from "node:sqlite"
import { ApplicationTracker } from "@jobsmith/core/tracker"
import { paidAnswerProvider } from "@jobsmith/answers"
import { paidResumeProvider } from "@jobsmith/resume"
import { apply, type Dependencies } from "./index.ts"

interface Claimed {
  entitlement?: { plan: "free" | "paid"; active: boolean }
  run: {
    id: string; userId: string; jobId: string; source: string; slug: string; externalId: string
    company: string; title: string; location: string; applyUrl: string; skills: readonly string[]
  } | null
  profile?: {
    name?: string; email?: string; phone?: string; skills?: string[]; yearsExperience?: number | null
    location?: string; headline?: string; links?: string[]; summary?: string; education?: string
    expectedCtc?: string; availability?: string; workAuthorization?: string
    resumeText?: string; targetRoles?: string[]; preferredCities?: string[]; workMode?: string
    resumeFileName?: string; resumeData?: string; resumeMediaType?: string
  } | null
  savedAnswers?: { userId: string; question: string; value: string }[]
}

export type Claim = Claimed & { run: NonNullable<Claimed["run"]> }

export async function execute(claimed: Claim, offline?: Required<Pick<Dependencies, "serveOffline" | "getBrowser">>) {
  const run = claimed.run
  const profile = claimed.profile ?? {}
  const name = profile.name?.trim() ?? ""
  const [firstName, ...rest] = name.split(/\s+/)
  // Saved resume may arrive as a data URL; strip the prefix so the bytes
  // decoded for upload are the real file, not an empty/garbled buffer.
  const resumeBytes = profile.resumeData
    ? Buffer.from(profile.resumeData.replace(/^data:[^;]+;base64,/, ""), "base64")
    : Buffer.alloc(0)
  const resume = resumeBytes.length
    ? paidResumeProvider({ userId: run.userId, file: {
        name: (profile.resumeFileName || "resume.pdf").replace(/[/\\]/g, "-"),
        mediaType: profile.resumeMediaType || "application/pdf",
        bytes: resumeBytes,
      } })
    : paidResumeProvider(null)
  const db = new DatabaseSync(":memory:")
  const tracker = new ApplicationTracker(db)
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
      location: profile.location || undefined, headline: profile.headline || undefined,
      links: profile.links ?? [], summary: profile.summary || undefined,
      education: profile.education || undefined, expectedCtc: profile.expectedCtc || undefined,
      availability: profile.availability || undefined,
      workAuthorization: profile.workAuthorization || undefined,
      // All provided data reaches the agent: full resume text, target
      // roles/cities and work mode included. Ask only what is missing.
      resumeText: profile.resumeText || undefined,
      targetRoles: profile.targetRoles ?? [], preferredCities: profile.preferredCities ?? [],
      workMode: profile.workMode || undefined,
    },
    saved: claimed.savedAnswers ?? [],
  }, {
    tracker, ...offline,
    onEvent: (step, label, detail, screenshot) =>
      console.error("EVENT:" + JSON.stringify({ step, label, detail, screenshot })),
    entitlement: async () => claimed.entitlement ?? null,
    resume,
    answer: paidAnswerProvider,
  }).finally(() => db.close())
  const { runId: _localRunId, userId: _userId, jobId: _jobId, ...outcome } = proof
  return outcome
}

if (import.meta.main) {
  const started = Date.now()
  console.error("STAGE:starting")
  const beat = setInterval(() =>
    console.error("STAGE:alive " + Math.round((Date.now() - started) / 1000) + "s"), 15_000)
  try {
    let payload = ""
    process.stdin.setEncoding("utf8")
    for await (const chunk of process.stdin) payload += chunk
    console.error("STAGE:applying")
    process.stdout.write(JSON.stringify(await execute(JSON.parse(payload))))
    console.error("STAGE:done")
  } catch (error) {
    console.error("STAGE:failed " + (error instanceof Error ? error.message.slice(0, 300) : "unknown"))
    process.exitCode = 1
  } finally { clearInterval(beat) }
}
