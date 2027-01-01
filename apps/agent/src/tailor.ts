// Tailored resume per job, built on the agent server.
// 1 Jan 2027: khali words replace — original resume text/template
// stays verbatim; only the headline becomes the applied role and
// skill words move JD-first. Raw/garbage resumeText is never printed
// (the claim route re-extracts clean text from the stored file).
import { PDFDocument, StandardFonts, rgb } from "pdf-lib"

export interface TailorProfile {
  name?: string; email?: string; phone?: string; location?: string
  headline?: string; skills?: string[]; links?: string[]
  summary?: string; education?: string; yearsExperience?: number | null
  resumeText?: string
}
export interface TailorJob { title: string; company: string; skills?: readonly string[]; description?: string }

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

// PDF-internal/binary garbage that leaked into stored resumeText from
// old parses (1 Jan 2027: "opensource...mailto:.../FontDescriptor").
// Such a line is never resume content and must never be printed.
const GARBAGE = /FontDescriptor|FontName|endstream|endobj|LiberationSans|\/Type\s*\/|mailto:|tel:\+|^opensource|stream$|obj\s*<</i
export function isGarbageLine(line: string): boolean {
  if (GARBAGE.test(line)) return true
  const tokens = line.split(/\s+/).filter(Boolean)
  // Binary blobs: one very long token, or mostly symbol soup.
  if (tokens.some(t => t.length > 45 && !/^(https?:\/\/|www\.)/.test(t))) return true
  const letters = (line.match(/[A-Za-z]/g) ?? []).length
  return line.length > 25 && letters / line.length < 0.45
}

// Original resume lines, verbatim. Only control-char bullets/dashes
// from extraction become printable "-"; wording is untouched.
export function cleanResumeLines(text?: string | null): string[] {
  if (!text) return []
  const raw = text.replace(/\r/g, "").split("\n")
    .map(l => l.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, " ")
      .replace(/[ \t]+/g, " ").trim())
    .filter(Boolean)
  const lines = raw.filter(l => !isGarbageLine(l))
  // Mostly garbage = old raw-PDF text, not a resume. Caller re-extracts
  // from the stored file or falls back to clean profile fields.
  if (raw.length > 4 && lines.length < raw.length * 0.6) return []
  return lines
}

const HEADING = /^[A-Z][A-Z &/]{2,40}$/
const roleTitle = (title: string) => title
  .replace(/\s*\((?:f\/m\/d|m\/f\/d|f\/m|m\/f|all genders?)\)\s*/gi, " ")
  .replace(/\s+/g, " ").trim()

// Khali words replace (Mayank, 1 Jan 2027): original template/text
// stays exactly; only the headline line becomes the applied role and
// skill words inside the skills section move JD-first. Summary,
// experience and projects are verbatim.
export function tailorLines(lines: string[], profile: TailorProfile,
  job: TailorJob): string[] {
  const out = [...lines]
  const headlineAt = out.slice(0, 6).findIndex((line, i) => i > 0 &&
    !/@|\d{5,}|\|/.test(line) && line.length <= 80 &&
    (line === profile.headline?.trim() ||
      /(developer|engineer|designer|analyst|intern)/i.test(line)))
  if (headlineAt > 0 && roleTitle(job.title)) out[headlineAt] = roleTitle(job.title)
  let inSkills = false
  for (let i = 0; i < out.length; i++) {
    const line = out[i]!
    if (HEADING.test(line)) { inSkills = /SKILLS/.test(line); continue }
    if (!inSkills || !line.includes(",")) continue
    const labelAt = line.indexOf(":")
    const label = labelAt > 0 && labelAt < 35 ? line.slice(0, labelAt + 1) + " " : ""
    const items = line.slice(label.length).split(",").map(s => s.trim()).filter(Boolean)
    if (items.length > 1) out[i] = label + orderSkills(items, job).join(", ")
  }
  return out
}

function fallbackLines(profile: TailorProfile, job: TailorJob): string[] {
  const cleanField = (s?: string | null) => {
    const lines = cleanResumeLines(s ?? "")
    return lines.join(" ")
      // Stored summary once called Splitza a group-expense app; it is a
      // subscription cost-sharing marketplace. Word replacement only.
      .replace(/group expense management application/gi,
        "subscription cost-sharing marketplace")
      .replace(/group-expense app/gi, "subscription cost-sharing marketplace")
  }
  const lines = [profile.name || "Resume", roleTitle(job.title),
    [profile.email, profile.phone, profile.location].filter(Boolean).join(" | "),
    ...(profile.links ?? []).filter(l => !isGarbageLine(l))]
  const summary = cleanField(profile.summary)
  if (summary) lines.push("PROFESSIONAL SUMMARY", summary)
  const skills = orderSkills(profile.skills ?? [], job)
  if (skills.length) lines.push("TECHNICAL SKILLS", skills.join(", "))
  const education = cleanField(profile.education)
  if (education) lines.push("EDUCATION", education)
  return lines.filter(Boolean)
}

function wrap(text: string, max: number): string[] {
  const lines: string[] = []
  let line = ""
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if ((line + " " + word).trim().length > max) {
      if (line) lines.push(line); line = word
    } else line = (line + " " + word).trim()
  }
  if (line) lines.push(line)
  return lines
}
const printable = (s: string) => s.replace(/[^\x20-\x7E]/g, "").trim()

export async function tailoredResumePdf(
  profile: TailorProfile, job: TailorJob): Promise<Uint8Array> {
  const source = cleanResumeLines(profile.resumeText)
  const lines = source.length >= 5
    ? tailorLines(source, profile, job) : fallbackLines(profile, job)
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  // Same one-page layout as the original: name, headline, contact,
  // then the original sections in original order.
  type Entry = { text: string; size: number; bold: boolean; gap: number; x: number }
  const entries: Entry[] = []
  lines.forEach((raw, i) => {
    const text = printable(raw)
    if (!text) return
    const heading = HEADING.test(text)
    const size = i === 0 ? 16 : i === 1 ? 11.5 : heading ? 10 : 8.8
    const max = Math.floor(511 / (size * 0.48))
    wrap(text, max).forEach((part, j) => entries.push({
      text: part, size, bold: i < 2 || heading,
      gap: size * 1.14 + (j === 0 && heading ? 5 : 0), x: 42,
    }))
  })
  const total = entries.reduce((sum, e) => sum + e.gap, 0)
  const scale = total > 752 ? Math.max(0.8, 752 / total) : 1
  let page = doc.addPage([595, 842]); let y = 800
  for (const e of entries) {
    if (y < 42) { page = doc.addPage([595, 842]); y = 800 }
    page.drawText(e.text, { x: e.x, y, size: e.size * scale,
      font: e.bold ? bold : font, color: rgb(0.1, 0.1, 0.1) })
    y -= e.gap * scale
  }
  return doc.save()
}
