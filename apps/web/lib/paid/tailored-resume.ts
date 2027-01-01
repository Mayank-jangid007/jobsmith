// Per-run tailored resume PDF (31 Dec 2026, Mayank: download must be
// the tailored resume for that job, never the original upload).
// 1 Jan 2027: khali words replace — original resume text/template
// stays verbatim; only the headline becomes the applied role and
// skill words move JD-first. Raw stored resumeText (old parses leaked
// PDF-internal garbage into it) is never printed: clean text is
// re-extracted from the stored resume file when needed.
import {
  PDFDocument, PDFName, PDFNumber, PDFRawStream, StandardFonts,
  decodePDFRawStream, rgb,
} from "pdf-lib"
import { sql } from "drizzle-orm"
import type { NeonHttpDatabase } from "drizzle-orm/neon-http"
import type * as schema from "../db/schema"
import { extractResumeText } from "../profile/extract.ts"

type Db = NeonHttpDatabase<typeof schema>
let healed: Promise<void> | null = null
// Bump when generation changes so stored PDFs from older (garbage)
// generations are regenerated instead of served again.
export const TAILORED_RESUME_VERSION = 3
// Live Neon deploys do not run migrations; heal columns on first use
// (same pattern as activity/waiting columns).
export function ensureTailoredResumeColumns(db: Db) {
  healed ??= (async () => {
    await db.execute(sql`ALTER TABLE "application_run" ADD COLUMN IF NOT EXISTS "tailoredResumeData" text`)
    await db.execute(sql`ALTER TABLE "application_run" ADD COLUMN IF NOT EXISTS "tailoredResumeFileName" text`)
    await db.execute(sql`ALTER TABLE "application_run" ADD COLUMN IF NOT EXISTS "tailoredResumeVersion" integer`)
  })().then(() => undefined).catch(() => { healed = null })
  return healed
}

export interface TailorProfile {
  name?: string | null; email?: string | null; phone?: string | null
  location?: string | null; headline?: string | null
  skills?: string[] | null; links?: string[] | null
  summary?: string | null; education?: string | null
  yearsExperience?: number | null; resumeText?: string | null
  resumeData?: string | null; resumeFileName?: string | null
}
export interface TailorJob {
  title: string; company: string
  skills?: readonly string[] | null; description?: string | null
}

// Clean original-resume text for tailoring/agent facts. Stored
// resumeText from old parses can be raw PDF internals; when it is
// garbage (or missing), re-extract from the stored file bytes.
export function cleanProfileResumeText(profile: TailorProfile): string {
  if (cleanResumeLines(profile.resumeText).length >= 5)
    return profile.resumeText ?? ""
  if (profile.resumeData) {
    try {
      const bytes = Buffer.from(
        profile.resumeData.replace(/^data:[^;]+;base64,/, ""), "base64")
      const text = extractResumeText(bytes,
        profile.resumeFileName || "resume.pdf")
      if (cleanResumeLines(text).length >= 5) return text
    } catch { /* fall through to clean fields only */ }
  }
  return ""
}

export function tailoredFileName(profile: TailorProfile, job: TailorJob): string {
  const base = (profile.name || "Resume").replace(/[^\w]+/g, "_")
    .replace(/^_+|_+$/g, "") || "Resume"
  const company = job.company.replace(/[^\w]+/g, "_")
    .replace(/^_+|_+$/g, "")
  return company ? `${base}_Resume_${company}.pdf` : `${base}_Resume.pdf`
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


// ---- Same-template edit (Mayank, 1 Jan 2027) ----
// Original uploaded PDF hi edit hota hai, naya page/template nahi
// banta. Sirf headline words aur skills-order words purani jagah par
// replace hote hain: purana text stream se blank + white cover + wahi
// font size/color me naya text. Baki PDF bilkul same. Word position
// na mile to null — caller original PDF as-is bhejta hai.
type Mat = [number, number, number, number, number, number]
const mulMat = (m: Mat, n: Mat): Mat => [
  m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3],
  m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3],
  m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5],
]
interface Tok { kind: string; value: string; start: number; end: number; items?: Tok[] }
function tokenize(s: string): Tok[] {
  const toks: Tok[] = []; let i = 0
  const readString = (at: number): Tok => {
    let depth = 1, j = at + 1, out = ""
    while (j < s.length && depth > 0) {
      const c = s[j]!
      if (c === "\\") {
        const n = s[j + 1] ?? ""
        if (/[0-7]/.test(n)) {
          let oct = n, k = j + 2
          while (k < s.length && oct.length < 3 && /[0-7]/.test(s[k]!)) oct += s[k++]
          out += String.fromCharCode(parseInt(oct, 8)); j = k; continue
        }
        out += ({ n: "\n", r: "\r", t: "\t", b: "\b", f: "\f" } as Record<string, string>)[n] ?? n
        j += 2; continue
      }
      if (c === "(") depth++
      if (c === ")") { depth--; if (!depth) { j++; break } }
      out += c; j++
    }
    return { kind: "str", value: out, start: at, end: j }
  }
  while (i < s.length) {
    const c = s[i]!
    if (/\s/.test(c)) { i++; continue }
    if (c === "%") { while (i < s.length && s[i] !== "\n") i++; continue }
    if (c === "(") { const t = readString(i); toks.push(t); i = t.end; continue }
    if (c === "<" && s[i + 1] === "<") { // dict: skip balanced
      let depth = 0, j = i
      while (j < s.length) {
        if (s.startsWith("<<", j)) { depth++; j += 2 }
        else if (s.startsWith(">>", j)) { depth--; j += 2; if (!depth) break }
        else j++
      }
      toks.push({ kind: "dict", value: "", start: i, end: j }); i = j; continue
    }
    if (c === "<") {
      const j = s.indexOf(">", i); if (j < 0) break
      const hex = s.slice(i + 1, j).replace(/\s/g, "")
      let out = ""
      for (let k = 0; k + 1 < hex.length; k += 2)
        out += String.fromCharCode(parseInt(hex.slice(k, k + 2), 16))
      toks.push({ kind: "str", value: out, start: i, end: j + 1 }); i = j + 1; continue
    }
    if (c === "[") {
      let depth = 1, j = i + 1
      while (j < s.length && depth > 0) {
        if (s[j] === "(") { j = readString(j).end; continue }
        if (s[j] === "[") depth++
        if (s[j] === "]") depth--
        j++
      }
      const inner = tokenize(s.slice(i + 1, j - 1))
      toks.push({ kind: "arr", value: inner.filter(t => t.kind === "str")
        .map(t => t.value).join(""), start: i, end: j, items: inner })
      i = j; continue
    }
    let j = i
    while (j < s.length && !/[\s()<>[\]{}/%]/.test(s[j]!)) j++
    if (j === i && c === "/") { // name, may contain #xx and '+'
      j = i + 1
      while (j < s.length && !/[\s()<>[\]{}/%]/.test(s[j]!)) j++
      toks.push({ kind: "name", value: s.slice(i + 1, j), start: i, end: j }); i = j; continue
    }
    if (j === i) { i++; continue }
    const word = s.slice(i, j)
    toks.push({ kind: /^-?[\d.]+$/.test(word) ? "num" : "op",
      value: word, start: i, end: j })
    i = j
  }
  return toks
}
interface Run {
  page: number; stream: number; start: number; end: number; kind: string
  text: string; x: number; y: number; size: number; width: number
  color: [number, number, number]; bold: boolean
}
function splitTop(text: string): string[] {
  const parts: string[] = []; let depth = 0, cur = ""
  for (const c of text) {
    if (c === "(") depth++
    if (c === ")") depth--
    if (c === "," && depth === 0) { parts.push(cur); cur = "" } else cur += c
  }
  parts.push(cur); return parts
}

export async function editOriginalResumePdf(
  original: Uint8Array, profile: TailorProfile,
  job: TailorJob): Promise<Uint8Array | null> {
  if (Buffer.from(original.slice(0, 4)).toString() !== "%PDF") return null
  const doc = await PDFDocument.load(original, { ignoreEncryption: true })
  const regular = await doc.embedFont(StandardFonts.Helvetica)
  const boldFont = await doc.embedFont(StandardFonts.HelveticaBold)
  const widthOf = (text: string, size: number, bold: boolean) =>
    (bold ? boldFont : regular).widthOfTextAtSize(
      text.replace(/[^\x20-\x7E]/g, " "), size)
  const runs: Run[] = []
  const pageStreams: string[][] = []
  const pageObjects: any[][] = []
  for (let p = 0; p < doc.getPageCount(); p++) {
    const page = doc.getPage(p)
    // Font resource name -> BaseFont, bold pehchan ke liye.
    const baseFonts = new Map<string, string>()
    try {
      const resources = doc.context.lookup(page.node.Resources()) as any
      const fonts = doc.context.lookup(resources?.get(PDFName.of("Font"))) as any
      for (const [key, ref] of fonts?.entries?.() ?? []) {
        const dict = doc.context.lookup(ref) as any
        baseFonts.set(key.decodeText(), String(
          dict?.get?.(PDFName.of("BaseFont"))?.decodeText?.() ?? ""))
      }
    } catch { /* bold guess from name only */ }
    const contents = page.node.Contents() as any
    const refs = contents?.asArray ? contents.asArray() : contents ? [contents] : []
    const streams: string[] = []
    const objects: any[] = []
    refs.forEach((ref: any, streamIndex: number) => {
      const obj = doc.context.lookup(ref)
      objects.push(obj)
      if (!(obj instanceof PDFRawStream)) { streams.push(""); return }
      const text = Buffer.from(decodePDFRawStream(obj).decode()).toString("latin1")
      streams.push(text)
      let ctm: Mat = [1, 0, 0, 1, 0, 0]
      let color: [number, number, number] = [0, 0, 0]
      const stack: { ctm: Mat; color: [number, number, number] }[] = []
      let fontName = "", fontSize = 10, leading = 0
      let textMat: Mat = [1, 0, 0, 1, 0, 0], lineMat: Mat = [1, 0, 0, 1, 0, 0]
      const operands: Tok[] = []
      const move = (tx: number, ty: number) => {
        lineMat = mulMat([1, 0, 0, 1, tx, ty], lineMat); textMat = [...lineMat]
      }
      for (const tok of tokenize(text)) {
        if (tok.kind !== "op") { operands.push(tok); continue }
        const nums = operands.filter(t => t.kind === "num").map(t => parseFloat(t.value))
        const last = operands[operands.length - 1]
        switch (tok.value) {
          case "q": stack.push({ ctm: [...ctm], color: [...color] }); break
          case "Q": { const s = stack.pop(); if (s) { ctm = s.ctm; color = s.color } break }
          case "cm": if (nums.length >= 6)
            ctm = mulMat(nums.slice(-6) as Mat, ctm); break
          case "rg": if (nums.length >= 3)
            color = nums.slice(-3) as [number, number, number]; break
          case "g": if (nums.length >= 1)
            color = [nums.at(-1)!, nums.at(-1)!, nums.at(-1)!]; break
          case "k": if (nums.length >= 4) { const [c1, m, y1, k1] = nums.slice(-4)
            color = [(1 - c1!) * (1 - k1!), (1 - m!) * (1 - k1!), (1 - y1!) * (1 - k1!)] } break
          case "BT": textMat = [1, 0, 0, 1, 0, 0]; lineMat = [...textMat]; break
          case "Tf": fontName = operands.find(t => t.kind === "name")?.value ?? ""
            fontSize = nums.at(-1) ?? fontSize; break
          case "TL": leading = nums.at(-1) ?? leading; break
          case "Tm": if (nums.length >= 6) {
            textMat = nums.slice(-6) as Mat; lineMat = [...textMat] } break
          case "Td": case "TD": if (nums.length >= 2) move(nums.at(-2)!, nums.at(-1)!); break
          case "T*": move(0, -leading); break
          case "Tj": case "TJ": case "'": case '"': {
            if (tok.value === "'" || tok.value === '"') move(0, -leading)
            if (!last || (last.kind !== "str" && last.kind !== "arr")) break
            const shown = last.value
            const bold = /bold|black|semibold/i.test(
              baseFonts.get(fontName) ?? fontName)
            const scale = Math.hypot(ctm[0], ctm[1]) || 1
            const size = fontSize * scale
            const width = widthOf(shown, size, bold)
            const m = mulMat(textMat, ctm)
            if (shown.trim()) runs.push({ page: p, stream: streamIndex,
              start: last.start, end: last.end, kind: last.kind, text: shown,
              x: m[4], y: m[5], size, width, color: [...color], bold })
            textMat = mulMat([1, 0, 0, 1, width / scale, 0], textMat)
            break
          }
        }
        operands.length = 0
      }
    })
    pageStreams.push(streams); pageObjects.push(objects)
  }
  // Targets: headline (page 1 top) + skills-section comma lines.
  interface Target { run: Run; replacement: string; center: boolean }
  const targets: Target[] = []
  const role = roleTitle(job.title)
  const page0 = runs.filter(r => r.page === 0)
  const pageHeight = doc.getPage(0).getHeight()
  const headline = page0.find((r, i) => i > 0 && r.y > pageHeight * 0.72 &&
    r.text.trim().length <= 80 && !/@|\d{5,}|\|/.test(r.text) &&
    r.text.trim() !== profile.name?.trim() &&
    (r.text.trim() === profile.headline?.trim() ||
      /(developer|engineer|designer|analyst|intern)/i.test(r.text)))
  if (headline && role && role !== headline.text.trim())
    targets.push({ run: headline, replacement: role, center: true })
  const skillsHead = runs.find(r => /SKILLS/.test(r.text) &&
    r.text.trim() === r.text.trim().toUpperCase())
  if (skillsHead) {
    const nextHeadY = Math.max(0, ...runs.filter(r =>
      r.page === skillsHead.page && r.y < skillsHead.y - 4 &&
      /^[A-Z][A-Z &/]{2,40}$/.test(r.text.trim())).map(r => r.y))
    for (const run of runs.filter(r => r.page === skillsHead.page &&
        r.y < skillsHead.y - 4 && r.y > nextHeadY && r.text.includes(","))) {
      const labelAt = run.text.indexOf(":")
      const hasLabel = labelAt > 0 && labelAt < 35 &&
        !run.text.slice(0, labelAt).includes(",")
      const label = hasLabel ? run.text.slice(0, labelAt + 1) + " " : ""
      const rest = run.text.slice(label.length)
      const trailing = rest.trimEnd().endsWith(",") ? "," : ""
      const items = splitTop(rest).map(s => s.trim()).filter(Boolean)
      if (items.length < 2) continue
      const lead = run.text.startsWith(" ") && !label ? " " : ""
      const replacement = lead + label + orderSkills(items, job).join(", ") + trailing
      if (replacement !== run.text)
        targets.push({ run, replacement, center: false })
    }
  }
  if (!targets.length) return null
  // Purana text stream se blank (extraction me purana na aaye), phir
  // white cover + wahi jagah/size/color me naya text.
  const editedStreams = pageStreams.map(s => [...s])
  const byStream = new Map<string, Target[]>()
  for (const t of targets) {
    const key = `${t.run.page}:${t.run.stream}`
    byStream.set(key, [...(byStream.get(key) ?? []), t])
  }
  for (const [key, list] of byStream) {
    const [p, s] = key.split(":").map(Number)
    let text = editedStreams[p!]![s!]!
    for (const t of [...list].sort((a, b) => b.run.start - a.run.start))
      text = text.slice(0, t.run.start) +
        (t.run.kind === "arr" ? "[]" : "()") + text.slice(t.run.end)
    editedStreams[p!]![s!] = text
  }
  // Stream wahi object me badlo (orphan copy nahi banti, warna text
  // scanners purana headline bhi padh lete hain). Bytes latin1 rakho.
  for (const [key] of byStream) {
    const [p, s] = key.split(":").map(Number)
    const obj = pageObjects[p!]![s!]
    if (!(obj instanceof PDFRawStream)) continue
    const bytes = Buffer.from(editedStreams[p!]![s!]!, "latin1")
    ;(obj as any).contents = bytes
    obj.dict.set(PDFName.of("Length"), PDFNumber.of(bytes.length))
    obj.dict.delete(PDFName.of("Filter"))
    obj.dict.delete(PDFName.of("DecodeParms"))
  }
  for (const { run, replacement, center } of targets) {
    const page = doc.getPage(run.page)
    const text = replacement.replace(/[^\x20-\x7E]/g, "").trim()
    if (!text) continue
    let size = run.size
    const maxWidth = center ? page.getWidth() - 72 : run.width * 1.03 + 8
    while (size > 6 && widthOf(text, size, run.bold) > maxWidth) size -= 0.25
    const width = widthOf(text, size, run.bold)
    page.drawRectangle({ x: run.x - 2, y: run.y - 2.5,
      width: Math.max(run.width, width) + 4, height: run.size * 1.4,
      color: rgb(1, 1, 1) })
    const leadGap = replacement.startsWith(" ")
      ? widthOf(" ", size, run.bold) : 0
    const x = center && Math.abs(run.x + run.width / 2 - page.getWidth() / 2) < 40
      ? page.getWidth() / 2 - width / 2 : run.x + leadGap
    page.drawText(text, { x, y: run.y, size,
      font: run.bold ? boldFont : regular,
      color: rgb(run.color[0], run.color[1], run.color[2]) })
  }
  return doc.save()
}
function originalResumeBytes(profile: TailorProfile): Uint8Array | null {
  if (!profile.resumeData) return null
  try {
    const bytes = Buffer.from(
      profile.resumeData.replace(/^data:[^;]+;base64,/, ""), "base64")
    return bytes.length && Buffer.from(bytes.slice(0, 4)).toString() === "%PDF"
      ? bytes : null
  } catch { return null }
}

export async function tailoredResumePdf(
  profile: TailorProfile, job: TailorJob): Promise<Uint8Array> {
  // Same template: original PDF edit; position na mile to as-is.
  const original = originalResumeBytes(profile)
  if (original) {
    const edited = await editOriginalResumePdf(original, profile, job)
      .catch(() => null)
    return edited ?? original
  }
  const source = cleanResumeLines(cleanProfileResumeText(profile))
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
