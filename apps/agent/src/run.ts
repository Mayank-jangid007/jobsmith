import { DatabaseSync } from "node:sqlite"
import { ApplicationTracker } from "@jobsmith/core/tracker"
import { paidAnswerProvider, preparedAnswers } from "@jobsmith/answers"
import { cleanResumeLines, formatTailorReport, tailorLines, tailorReport, tailoredResumePdf } from "./tailor.ts"
import { paidResumeProvider } from "@jobsmith/resume"
import { apply, type Dependencies } from "./index.ts"

interface Claimed {
  entitlement?: { plan: "free" | "paid"; active: boolean }
  run: {
    id: string; userId: string; jobId: string; source: string; slug: string; externalId: string
    company: string; title: string; location: string; applyUrl: string; skills: readonly string[]
    tailoredResumeData?: string | null; tailoredResumeFileName?: string | null
  } | null
  profile?: {
    name?: string; email?: string; phone?: string; skills?: string[]; yearsExperience?: number | null
    location?: string; headline?: string; links?: string[]; summary?: string; education?: string
    expectedCtc?: string; availability?: string; workAuthorization?: string
    sponsorshipRequired?: string; willingToRelocate?: string; passportStatus?: string; passportExpiry?: string
    noticePeriod?: string
    currentCtc?: string; gender?: string; disabilityStatus?: string; veteranStatus?: string
    resumeText?: string; targetRoles?: string[]; preferredCities?: string[]; workMode?: string
    resumeFileName?: string; resumeData?: string; resumeMediaType?: string
  } | null
  savedAnswers?: { userId: string; question: string; value: string }[]
}

export type Claim = Claimed & { run: NonNullable<Claimed["run"]> }


// Retry rule (1 Jan 2027): a run whose tailored resume is already
// stored reuses that exact PDF — no re-tailoring, no tailoring steps,
// only form filling. Tailoring happens once, on the first attempt.
export async function resumeForRun(claimed: Claim,
  emit: (step: string, label: string, detail?: string) => void) {
  const run = claimed.run, profile = claimed.profile ?? {}
  if (run.tailoredResumeData) {
    const bytes = Buffer.from(run.tailoredResumeData, "base64")
    if (bytes.subarray(0, 4).toString() === "%PDF")
      return { bytes, name: run.tailoredResumeFileName || "Mayank_Jangid_Resume.pdf",
        newlyTailored: false }
  }
  if (!profile.name && !profile.skills?.length) return null
  try {
    emit("tailoring-resume", "Tailoring resume for this job...")
    const bytes = await tailoredResumePdf(profile, run)
    if (!bytes?.length) return null
    // Rule 13: changes/missing/keyword-match shown in tracker.
    const base = cleanResumeLines(profile.resumeText)
    emit("resume-tailored", "Resume tailored", formatTailorReport(
      tailorReport(base, tailorLines(base, profile, run), profile, run)))
    return { bytes: Buffer.from(bytes), name: "Mayank_Jangid_Resume.pdf",
      newlyTailored: true }
  } catch { return null }
}

export async function execute(claimed: Claim, offline?: Required<Pick<Dependencies, "serveOffline" | "getBrowser">>,
  askUser?: Dependencies["askUser"]) {
  const run = claimed.run
  const profile = claimed.profile ?? {}
  const name = profile.name?.trim() ?? ""
  const [firstName, ...rest] = name.split(/\s+/)
  // Saved resume may arrive as a data URL; strip the prefix so the bytes
  // decoded for upload are the real file, not an empty/garbled buffer.
  const resumeBytes = profile.resumeData
    ? Buffer.from(profile.resumeData.replace(/^data:[^;]+;base64,/, ""), "base64")
    : Buffer.alloc(0)
  const emit = (step: string, label: string, detail?: string) =>
    console.error("EVENT:" + JSON.stringify({ step, label, detail }))
  const picked = await resumeForRun(claimed, emit)
  const tailored = picked?.bytes ?? null
  const resume = tailored?.length
    ? paidResumeProvider({ userId: run.userId, file: {
        name: picked!.name, mediaType: "application/pdf",
        bytes: Buffer.from(tailored),
      } })
    : resumeBytes.length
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
      sponsorshipRequired: profile.sponsorshipRequired || undefined,
      willingToRelocate: profile.willingToRelocate || undefined,
      passportStatus: profile.passportStatus || undefined,
      passportExpiry: profile.passportExpiry || undefined,
      noticePeriod: profile.noticePeriod || undefined,
      currentCtc: profile.currentCtc || undefined, gender: profile.gender || undefined,
      disabilityStatus: profile.disabilityStatus || undefined,
      veteranStatus: profile.veteranStatus || undefined,
      // All provided data reaches the agent: full resume text, target
      // roles/cities and work mode included. Ask only what is missing.
      resumeText: profile.resumeText || undefined,
      targetRoles: profile.targetRoles ?? [], preferredCities: profile.preferredCities ?? [],
      workMode: profile.workMode || undefined,
    },
    saved: [...(claimed.savedAnswers ?? []), ...preparedAnswers(profile).map(a => ({ userId: run.userId, ...a }))],
  }, {
    tracker, ...offline, askUser,
    onEvent: (step, label, detail, screenshot) =>
      console.error("EVENT:" + JSON.stringify({ step, label, detail, screenshot })),
    entitlement: async () => claimed.entitlement ?? null,
    resume,
    answer: paidAnswerProvider,
  }).finally(() => db.close())
  const { runId: _localRunId, userId: _userId, jobId: _jobId, ...outcome } = proof
  // First tailoring only: hand the PDF back so the server stores it on
  // the run; every retry then reuses it instead of tailoring again.
  return picked?.newlyTailored
    ? { ...outcome, tailoredResumeData: Buffer.from(picked.bytes).toString("base64"),
        tailoredResumeFileName: picked.name }
    : outcome
}

if (import.meta.main) {
  const started = Date.now()
  console.error("STAGE:starting")
  const beat = setInterval(() =>
    console.error("STAGE:alive " + Math.round((Date.now() - started) / 1000) + "s"), 15_000)
  try {
    // Line protocol: first stdin line is the claim; later lines are
    // tracker answers for a question the agent is waiting on, on the
    // same open form page (true resume-from-question). The agent emits
    // ASK:{id,questions} on stderr and holds the page until the
    // supervisor writes the answer line back.
    process.stdin.setEncoding("utf8")
    let buffer = ""
    const lines: string[] = []
    const waiters: ((line: string) => void)[] = []
    const pendingAsks = new Map<string, (pairs: { question: string; answer: string }[] | null) => void>()
    process.stdin.on("data", chunk => {
      buffer += chunk
      let at: number
      while ((at = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, at); buffer = buffer.slice(at + 1)
        if (!line.trim()) continue
        const waiter = waiters.shift()
        if (waiter) waiter(line); else lines.push(line)
      }
    })
    const nextLine = () => lines.length
      ? Promise.resolve(lines.shift()!)
      : new Promise<string>(resolve => waiters.push(resolve))
    const payload = await nextLine()
    // Answer lines arriving after the claim resolve their ask.
    void (async () => {
      for (;;) {
        const line = await nextLine()
        try {
          const msg = JSON.parse(line) as { askId?: string; answers?: { question: string; answer: string }[] | null }
          if (msg.askId && pendingAsks.has(msg.askId)) {
            pendingAsks.get(msg.askId)!(msg.answers ?? null)
            pendingAsks.delete(msg.askId)
          }
        } catch { /* malformed answer line */ }
      }
    })()
    let askSeq = 0
    const askUser = (questions: { text: string; options?: readonly string[]; type?: string }[]) =>
      new Promise<{ question: string; answer: string }[] | null>(resolve => {
        const id = "ask" + (++askSeq)
        pendingAsks.set(id, resolve)
        console.error("ASK:" + JSON.stringify({ id, questions }))
      })
    console.error("STAGE:applying")
    process.stdout.write(JSON.stringify(await execute(JSON.parse(payload), undefined, askUser)))
    console.error("STAGE:done")
  } catch (error) {
    console.error("STAGE:failed " + (error instanceof Error ? error.message.slice(0, 300) : "unknown"))
    process.exitCode = 1
  } finally { clearInterval(beat); process.stdin.destroy() }
}
