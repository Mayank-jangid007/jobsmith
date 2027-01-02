import { NextResponse } from "next/server"
import { extractResumeText } from "../../../../lib/profile/extract"
import { parseResumeText, sanitizeProfile, uniqueSkills } from "../../../../lib/profile/profile"

export const runtime = "nodejs"

async function geminiEnrich(text: string) {
  const key = (process.env.GEMINI_API_KEY ?? "").trim().replace(/^["']|["']$/g, "").replace(/\s+/g, "")
  if (!key) return null
  // Retired 2.x names 404 for new keys; map them (2 Jan 2027).
  const envModel = (process.env.GEMINI_MODEL ?? "").trim().replace(/^models\//, "")
  const model = !envModel ||
    /^gemini-(?:2\.5|2\.0|1\.5)-flash(?:-lite)?$/.test(envModel)
    ? "gemini-3.5-flash-lite" : envModel
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          contents: [{ parts: [{ text: `Extract only facts explicitly present in this resume. Return JSON with headline, summary, skills array. Resume:\n${text.slice(0, 20000)}` }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0 },
        }),
      },
    )
    if (!response.ok) return null
    const data = await response.json() as { candidates?: { content?: { parts?: { text?: string }[] } }[] }
    const raw = data.candidates?.[0]?.content?.parts?.map(part => part.text ?? "").join("") ?? ""
    return JSON.parse(raw) as { headline?: string; summary?: string; skills?: string[] }
  } catch { return null }
}

export async function POST(request: Request) {
  const form = await request.formData().catch(() => null)
  const file = form?.get("resume")
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a resume file" }, { status: 400 })
  if (file.size > 5 * 1024 * 1024) return NextResponse.json({ error: "Resume must be 5 MB or smaller" }, { status: 413 })
  try {
    const bytes = Buffer.from(await file.arrayBuffer())
    const text = extractResumeText(bytes, file.name)
    if (text.replace(/\s/g, "").length < 40) {
      return NextResponse.json({ error: "We could not read enough text. Try a text-based PDF, DOCX or TXT, or enter skills manually." }, { status: 422 })
    }
    const local = parseResumeText(text, file.name)
    const ai = await geminiEnrich(text)
    const profile = sanitizeProfile({
      ...local,
      headline: ai?.headline || local.headline,
      summary: ai?.summary || local.summary,
      skills: uniqueSkills([...local.skills, ...(ai?.skills ?? [])]),
      resumeData: bytes.toString("base64"), resumeMediaType: file.type || "application/octet-stream",
    })
    return NextResponse.json({ profile, parser: ai ? "gemini+local" : "local" })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not parse resume" }, { status: 422 })
  }
}
