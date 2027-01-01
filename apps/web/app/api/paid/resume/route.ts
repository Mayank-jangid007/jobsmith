import { NextResponse } from "next/server"
import { and, eq } from "drizzle-orm"
import { applicationRuns, currentUser, jobsTable, profiles } from "../../../../lib/paid/server"
import { getDb } from "../../../../lib/db"
import { resumeDownload } from "../../../../lib/paid/prefill"
import {
  cleanResumeLines, ensureTailoredResumeColumns, formatTailorReport,
  tailorLines, tailorReport, tailoredFileName, tailoredResumePdf,
  TAILORED_RESUME_VERSION,
} from "../../../../lib/paid/tailored-resume"
import { appendActivity } from "../../../../lib/paid/activity"
export const runtime = "nodejs"

// Owner-only resume download.
// With ?runId= (tracker stopped-run button): the TAILORED resume for
// that run's job, generated once and stored on the run row — never
// the original upload (31 Dec 2026).
// Without runId: exact saved resume, used by the autofill extension
// sync (a file cannot travel in a URL).
export async function GET(request: Request) {
  const user = await currentUser()
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  const db = getDb()
  if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  const runId = new URL(request.url).searchParams.get("runId")
  if (runId) return tailoredDownload(db, user, runId)
  const [profile] = await db.select({ resumeFileName: profiles.resumeFileName,
    resumeData: profiles.resumeData, resumeMediaType: profiles.resumeMediaType })
    .from(profiles).where(eq(profiles.userId, user.id)).limit(1)
  const file = profile && resumeDownload(profile)
  if (!file) return NextResponse.json(
    { error: "No saved resume on your profile. Upload it on the official form." },
    { status: 404 })
  return pdfResponse(file.bytes, file.fileName, file.mediaType)
}

function pdfResponse(bytes: Uint8Array, fileName: string,
  mediaType = "application/pdf") {
  return new NextResponse(new Uint8Array(bytes), { headers: {
    "content-type": mediaType,
    "content-disposition": `attachment; filename="${fileName}"`,
    "cache-control": "private, no-store",
  } })
}

async function tailoredDownload(
  db: NonNullable<ReturnType<typeof getDb>>,
  user: { id: string; name?: string | null; email?: string | null },
  runId: string) {
  await ensureTailoredResumeColumns(db)
  const [run] = await db.select({
    id: applicationRuns.id, jobId: applicationRuns.jobId,
    company: applicationRuns.company, title: applicationRuns.title,
    skills: applicationRuns.skills,
    tailoredResumeData: applicationRuns.tailoredResumeData,
    tailoredResumeFileName: applicationRuns.tailoredResumeFileName,
    tailoredResumeVersion: applicationRuns.tailoredResumeVersion,
  }).from(applicationRuns)
    .where(and(eq(applicationRuns.id, runId),
      eq(applicationRuns.userId, user.id))).limit(1)
  if (!run) return NextResponse.json(
    { error: "Application not found." }, { status: 404 })
  // Stored PDFs from older generations (garbage Details section)
  // are regenerated, never served again.
  if (run.tailoredResumeData &&
      (run.tailoredResumeVersion ?? 0) >= TAILORED_RESUME_VERSION) {
    const bytes = Buffer.from(run.tailoredResumeData, "base64")
    if (bytes.length) return pdfResponse(bytes,
      run.tailoredResumeFileName || "Resume.pdf")
  }
  const [profile] = await db.select({
    name: profiles.name, email: profiles.email, phone: profiles.phone,
    location: profiles.location, skills: profiles.skills,
    links: profiles.links, summary: profiles.summary,
    education: profiles.education,
    yearsExperience: profiles.yearsExperience,
    resumeText: profiles.resumeText, headline: profiles.headline,
    resumeData: profiles.resumeData, resumeFileName: profiles.resumeFileName,
  }).from(profiles).where(eq(profiles.userId, user.id)).limit(1)
  if (!profile || (!profile.name && !profile.skills?.length))
    return NextResponse.json(
      { error: "Save your profile first so the tailored resume can be built." },
      { status: 404 })
  const [job] = await db.select({ description: jobsTable.description })
    .from(jobsTable).where(eq(jobsTable.id, run.jobId)).limit(1)
    .catch(() => [undefined])
  const tailorProfile = { ...profile,
    name: profile.name || user.name, email: profile.email || user.email }
  const tailorJob = { title: run.title, company: run.company,
    skills: run.skills, description: job?.description ?? "" }
  await appendActivity(db, run.id, { at: new Date().toISOString(),
    step: "tailoring-resume", label: "Tailoring resume for this job..." })
    .catch(() => undefined)
  const bytes = await tailoredResumePdf(tailorProfile, tailorJob)
  const base = cleanResumeLines(tailorProfile.resumeText)
  await appendActivity(db, run.id, { at: new Date().toISOString(),
    step: "resume-tailored", label: "Resume tailored",
    detail: formatTailorReport(tailorReport(base,
      tailorLines(base, tailorProfile, tailorJob), tailorProfile, tailorJob)) })
    .catch(() => undefined)
  const fileName = tailoredFileName(tailorProfile, tailorJob)
  // Store on the run so every later download is this exact tailored
  // file. A store failure still returns the generated PDF.
  await db.update(applicationRuns).set({
    tailoredResumeData: Buffer.from(bytes).toString("base64"),
    tailoredResumeFileName: fileName,
    tailoredResumeVersion: TAILORED_RESUME_VERSION,
  }).where(and(eq(applicationRuns.id, run.id),
    eq(applicationRuns.userId, user.id))).catch(() => undefined)
  return pdfResponse(bytes, fileName)
}
