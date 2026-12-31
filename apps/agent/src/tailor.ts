// Tailored resume per job, built on the agent server.
// Rules first: JD skills first (only skills already in the profile,
// never invented), headline = job title. Gemini, when a key exists,
// may only REORDER the same profile skills; output is validated as a
// subset, anything else falls back to rules.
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
  const jd = new Set([...(job.skills ?? []), ...(job.description ?? "").split(/[^A-Za-z0-9+#.]+/)]
    .map(norm).filter(Boolean))
  const seen = new Set<string>(); const uniq = profileSkills.filter(s => {
    const k = norm(s); if (!k || seen.has(k)) return false; seen.add(k); return true
  })
  return [...uniq.filter(s => jd.has(norm(s))), ...uniq.filter(s => !jd.has(norm(s)))]
}

export async function geminiOrder(skills: string[], job: TailorJob,
  fetchFn: typeof fetch = fetch): Promise<string[] | null> {
  const key = process.env.GEMINI_API_KEY?.trim()
  if (!key || skills.length < 2) return null
  try {
    const res = await fetchFn(
      `https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL || "gemini-2.0-flash-lite"}:generateContent?key=${key}`,
      { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text:
          `Reorder these skills for the job "${job.title}" at ${job.company}. ` +
          `Return ONLY a JSON array containing exactly these skills, no new ones: ${JSON.stringify(skills)}` }] }],
          generationConfig: { temperature: 0 } }),
        signal: AbortSignal.timeout(8000) })
    if (!res.ok) return null
    const data = await res.json() as any
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? ""
    const arr = JSON.parse(text.slice(text.indexOf("["), text.lastIndexOf("]") + 1))
    if (!Array.isArray(arr)) return null
    const allowed = new Map(skills.map(s => [norm(s), s]))
    const out = arr.map((s: unknown) => allowed.get(norm(String(s)))).filter(Boolean) as string[]
    // Must be a permutation of the profile skills, nothing invented/dropped.
    return out.length === skills.length && new Set(out).size === skills.length ? out : null
  } catch { return null }
}

function wrap(text: string, max: number): string[] {
  const lines: string[] = []
  for (const para of text.split(/\n+/)) {
    let line = ""
    for (const word of para.split(/\s+/).filter(Boolean)) {
      if ((line + " " + word).trim().length > max) { if (line) lines.push(line); line = word }
      else line = (line + " " + word).trim()
    }
    if (line) lines.push(line)
  }
  return lines
}
const clean = (s: string) => s.replace(/[^\x20-\x7E]/g, "").trim()

export async function tailoredResumePdf(profile: TailorProfile, job: TailorJob): Promise<Uint8Array> {
  const skills = (await geminiOrder(orderSkills(profile.skills ?? [], job), job))
    ?? orderSkills(profile.skills ?? [], job)
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  let page = doc.addPage([595, 842]); let y = 800
  const line = (text: string, size = 11, f = font, gap = 16) => {
    for (const part of wrap(clean(text), Math.floor(500 / (size * 0.52)))) {
      if (y < 50) { page = doc.addPage([595, 842]); y = 800 }
      page.drawText(part, { x: 48, y, size, font: f, color: rgb(0.1, 0.1, 0.1) }); y -= gap
    }
  }
  line(profile.name || "Resume", 20, bold, 26)
  line(job.title, 13, bold, 20) // headline = applied role
  line([profile.email, profile.phone, profile.location].filter(Boolean).join(" | "), 10)
  for (const link of profile.links ?? []) line(link, 10)
  y -= 8
  if (profile.summary) { line("Summary", 12, bold, 18); line(profile.summary); y -= 8 }
  if (skills.length) { line("Skills", 12, bold, 18); line(skills.join(", ")); y -= 8 }
  if (profile.yearsExperience != null)
    { line("Experience", 12, bold, 18); line(`${profile.yearsExperience} years`); y -= 8 }
  if (profile.education) { line("Education", 12, bold, 18); line(profile.education); y -= 8 }
  if (profile.resumeText) { line("Details", 12, bold, 18); line(profile.resumeText.slice(0, 6000)) }
  return doc.save()
}
