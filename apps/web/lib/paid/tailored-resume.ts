// Per-run tailored resume PDF (31 Dec 2026, Mayank: download must be
// the tailored resume for that job, never the original upload).
// Same rules as the agent server (apps/agent/src/tailor.ts): JD skills
// first, only skills already in the profile, headline = job title.
// Generated once per run and stored on the run row, so the download
// is the exact file for that application every time.
import { PDFDocument, StandardFonts, rgb } from "pdf-lib"
import { sql } from "drizzle-orm"
import type { NeonHttpDatabase } from "drizzle-orm/neon-http"
import type * as schema from "../db/schema"

type Db = NeonHttpDatabase<typeof schema>
let healed: Promise<void> | null = null
// Live Neon deploys do not run migrations; heal columns on first use
// (same pattern as activity/waiting columns).
export function ensureTailoredResumeColumns(db: Db) {
  healed ??= (async () => {
    await db.execute(sql`ALTER TABLE "application_run" ADD COLUMN IF NOT EXISTS "tailoredResumeData" text`)
    await db.execute(sql`ALTER TABLE "application_run" ADD COLUMN IF NOT EXISTS "tailoredResumeFileName" text`)
  })().then(() => undefined).catch(() => { healed = null })
  return healed
}

export interface TailorProfile {
  name?: string | null; email?: string | null; phone?: string | null
  location?: string | null; skills?: string[] | null; links?: string[] | null
  summary?: string | null; education?: string | null
  yearsExperience?: number | null; resumeText?: string | null
}
export interface TailorJob {
  title: string; company: string
  skills?: readonly string[] | null; description?: string | null
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9+#.]/g, "")

export function orderSkills(profileSkills: string[], job: TailorJob): string[] {
  const jd = new Set([...(job.skills ?? []),
    ...(job.description ?? "").split(/[^A-Za-z0-9+#.]+/)]
    .map(norm).filter(Boolean))
  const seen = new Set<string>()
  const uniq = profileSkills.filter(s => {
    const k = norm(s); if (!k || seen.has(k)) return false; seen.add(k); return true
  })
  return [...uniq.filter(s => jd.has(norm(s))),
    ...uniq.filter(s => !jd.has(norm(s)))]
}

export function tailoredFileName(profile: TailorProfile, job: TailorJob): string {
  const base = (profile.name || "Resume").replace(/[^\w]+/g, "_")
    .replace(/^_+|_+$/g, "") || "Resume"
  const company = job.company.replace(/[^\w]+/g, "_")
    .replace(/^_+|_+$/g, "")
  return company ? `${base}_Resume_${company}.pdf` : `${base}_Resume.pdf`
}

function wrap(text: string, max: number): string[] {
  const lines: string[] = []
  for (const para of text.split(/\n+/)) {
    let line = ""
    for (const word of para.split(/\s+/).filter(Boolean)) {
      if ((line + " " + word).trim().length > max) {
        if (line) lines.push(line); line = word
      } else line = (line + " " + word).trim()
    }
    if (line) lines.push(line)
  }
  return lines
}
const clean = (s: string) => s.replace(/[^\x20-\x7E]/g, "").trim()

export async function tailoredResumePdf(
  profile: TailorProfile, job: TailorJob): Promise<Uint8Array> {
  const skills = orderSkills(profile.skills ?? [], job)
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  let page = doc.addPage([595, 842]); let y = 800
  const line = (text: string, size = 11, f = font, gap = 16) => {
    for (const part of wrap(clean(text), Math.floor(500 / (size * 0.52)))) {
      if (y < 50) { page = doc.addPage([595, 842]); y = 800 }
      page.drawText(part, { x: 48, y, size, font: f, color: rgb(0.1, 0.1, 0.1) })
      y -= gap
    }
  }
  line(profile.name || "Resume", 20, bold, 26)
  line(job.title, 13, bold, 20) // headline = applied role
  line([profile.email, profile.phone, profile.location]
    .filter(Boolean).join(" | "), 10)
  for (const link of profile.links ?? []) line(link, 10)
  y -= 8
  if (profile.summary) { line("Summary", 12, bold, 18); line(profile.summary); y -= 8 }
  if (skills.length) { line("Skills", 12, bold, 18); line(skills.join(", ")); y -= 8 }
  if (profile.yearsExperience != null) {
    line("Experience", 12, bold, 18); line(`${profile.yearsExperience} years`); y -= 8
  }
  if (profile.education) { line("Education", 12, bold, 18); line(profile.education); y -= 8 }
  if (profile.resumeText) {
    line("Details", 12, bold, 18); line(profile.resumeText.slice(0, 6000))
  }
  return doc.save()
}
