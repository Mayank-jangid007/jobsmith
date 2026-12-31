import { NextResponse } from "next/server"
import { and, desc, eq } from "drizzle-orm"
import { applicationRuns, currentUser, profiles, savedAnswers }
  from "../../../../lib/paid/server"
import { getDb } from "../../../../lib/db"
import { autofillScript, resumeDownload } from "../../../../lib/paid/prefill"
import { ensureTailoredResumeColumns } from "../../../../lib/paid/tailored-resume"
import { filledFormCsp, framingAllowed, officialFormUrl,
  rewriteOfficialHtml } from "../../../../lib/paid/filled-form"
export const runtime = "nodejs"

// Filled official form inside Jobsmith (Task 80): owner-only. The
// run must belong to the signed-in user and be paused (CAPTCHA/login
// stop); the apply URL must be an allowlisted official board host.
// We fetch that page, inject autofill + saved resume, and serve it
// for a sandboxed iframe. Submit posts straight to the board.
export async function GET(request: Request) {
  const user = await currentUser()
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  const db = getDb()
  if (!db) return NextResponse.json(
    { error: "Database is not configured" }, { status: 503 })
  await ensureTailoredResumeColumns(db)
  const runId = new URL(request.url).searchParams.get("runId") ?? ""
  const [run] = await db.select().from(applicationRuns)
    .where(and(eq(applicationRuns.id, runId),
      eq(applicationRuns.userId, user.id))).limit(1)
  if (!run || run.status !== "paused") return NextResponse.json(
    { error: "This application is not paused for you." }, { status: 409 })
  const official = officialFormUrl(run.applyUrl)
  if (!official) return NextResponse.json(
    { error: "This form is not on an official board Jobsmith can open here. Use the official link." },
    { status: 400 })
  // Task 91: ?mode=check - can the OFFICIAL page itself be framed
  // here? Direct official iframe keeps the board origin, so its
  // CAPTCHA hostname check passes and the challenge opens inside
  // Jobsmith. Board framing headers decide; never stripped.
  if (new URL(request.url).searchParams.get("mode") === "check") {
    try {
      const response = await fetch(official.href, {
        headers: { "user-agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) " +
          "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
          accept: "text/html" },
        redirect: "follow", signal: AbortSignal.timeout(20000),
      })
      const finalUrl = officialFormUrl(response.url)
      const embeddable = response.ok && !!finalUrl && framingAllowed(
        response.headers, new URL(request.url).origin, official.origin)
      return NextResponse.json({ embeddable,
        url: embeddable ? official.href : null })
    } catch {
      return NextResponse.json({ embeddable: false, url: null })
    }
  }
  const [profile] = await db.select().from(profiles)
    .where(eq(profiles.userId, user.id)).limit(1)
  if (!profile) return NextResponse.json(
    { error: "Save your profile first." }, { status: 409 })
  const saved = await db.select({ question: savedAnswers.question,
    value: savedAnswers.value }).from(savedAnswers)
    .where(eq(savedAnswers.userId, user.id))
    .orderBy(desc(savedAnswers.updatedAt))
  const autofill = autofillScript(
    { ...profile, email: profile.email || user.email,
      name: profile.name || user.name }, saved)
  if (!autofill) return NextResponse.json(
    { error: "Save your profile first." }, { status: 409 })
  let html: string
  try {
    const response = await fetch(official.href, {
      headers: { "user-agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) " +
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
        accept: "text/html" },
      redirect: "follow", signal: AbortSignal.timeout(20000),
    })
    const finalUrl = officialFormUrl(response.url)
    if (!response.ok || !finalUrl ||
      !/text\/html/i.test(response.headers.get("content-type") ?? ""))
      throw new Error("board fetch failed")
    html = await response.text()
    if (html.length > 3_000_000) throw new Error("board page too large")
  } catch {
    return NextResponse.json(
      { error: "The official form could not be opened here. Use Open official form below." },
      { status: 502 })
  }
  const file = resumeDownload(profile)
  const resume = file ? { fileName: file.fileName,
    mediaType: file.mediaType, base64: file.bytes.toString("base64") } : null
  return new NextResponse(
    rewriteOfficialHtml(html, official, autofill.script, resume),
    { headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "private, no-store",
      "content-security-policy": filledFormCsp(official),
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
    } })
}
