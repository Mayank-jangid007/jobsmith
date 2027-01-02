import { readFile } from "node:fs/promises"
import { chromium, type Browser, type BrowserContext, type Page, type Route } from "playwright"
import { rulePrompt, type RuleContext } from "./rules/retrieve.ts"
import { protectedInstruction, protectedQuestion, agentDestination, planGate, unapprovedReason, type Job, type PlanGate } from "@jobsmith/core"
import type { ApplicationTracker, Outcome, Pending, Proof } from "@jobsmith/core/tracker"
import type { AnswerProvider, ApplicationProfile, SavedAnswer } from "@jobsmith/answers"
import type { ResumeProvider } from "@jobsmith/resume"
import { captchaMonitorConfig, monitorCaptcha, type CaptchaMonitorConfig, type CaptchaSignals } from "./captcha-monitor.ts"
import { instructionNote, latestInstruction, interpretInstruction } from "./instruction.ts"
import { captchaChallengeView, captchaTokenState, enterSecurityCode, expandedCaptchaChallenge, inspect, pageAlerts, receipt, requestSubmitFallback, securityCodePrompt, validationErrors } from "./form.ts"
import { fieldLabelRecovery, fieldUnderstanding, geminiModelName, instructionGemini, stuckRecovery } from "./stuck.ts"

// Board ids are not CSS-safe: Ashby/Greenhouse use ids with ":" / ".",
// and Ashby custom-question ids are UUIDs that can START with a digit
// (Playpower "Linkedin Profile Link" id 1978e947-...). "#1978..." is an
// invalid CSS selector, so escaping punctuation alone still fails the
// fill. An attribute selector matches any id verbatim. One helper, used
// by fill, file refill and text refill alike - no raw "#"+id anywhere.
export const cssId = (id: string) => `[id=${JSON.stringify(id)}]`

// Field.index counts this exact selector in inspect() (form.ts),
// custom div controls included; every nth() locator must use it too.
export const CONTROL_SELECTOR =
  "input, textarea, select, [contenteditable]:not([contenteditable=false]), " +
  "[role=radio], [role=checkbox], [role=switch]"

// Provided answers arrive in human formats ("07/08/2005", "Immediate",
// "5 LPA"); native date/month/time/range controls only accept their
// own format and silently read back blank otherwise, which used to
// pause as a mismatch question. Normalize from the provided value
// only - an unparseable value is returned unchanged so the board /
// pre-submit check surfaces it exactly.
export function normalizeFieldValue(type: string, value: string, label = ""): string {
  const v = value.trim()
  const pad = (n: number) => String(n).padStart(2, "0")
  const months: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5,
    jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 }
  const parseDate = (text: string): { y: number; m: number; d: number } | null => {
    if (/^(?:immediate|immediately|today|now|available now)$/i.test(text)) {
      const now = new Date()
      return { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() }
    }
    let m = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
    if (m) return { y: +m[1]!, m: +m[2]!, d: +m[3]! }
    m = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/)
    if (m) return { y: +m[3]!, m: +m[2]!, d: +m[1]! }
    m = text.match(/^(\d{1,2})\s+([A-Za-z]{3,9})\.?\s+(\d{4})/)
    if (m && months[m[2]!.slice(0, 3).toLowerCase()])
      return { y: +m[3]!, m: months[m[2]!.slice(0, 3).toLowerCase()]!, d: +m[1]! }
    m = text.match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})/)
    if (m && months[m[1]!.slice(0, 3).toLowerCase()])
      return { y: +m[3]!, m: months[m[1]!.slice(0, 3).toLowerCase()]!, d: +m[2]! }
    return null
  }
  if (type === "date" || type === "datetime-local" || type === "week") {
    const date = parseDate(v)
    if (!date) return v
    const iso = `${date.y}-${pad(date.m)}-${pad(date.d)}`
    if (type === "date") return iso
    if (type === "week") {
      const d = new Date(Date.UTC(date.y, date.m - 1, date.d))
      const day = (d.getUTCDay() + 6) % 7
      d.setUTCDate(d.getUTCDate() - day + 3)
      const first = new Date(Date.UTC(d.getUTCFullYear(), 0, 4))
      const week = 1 + Math.round(((d.getTime() - first.getTime()) / 86400000 -
        3 + ((first.getUTCDay() + 6) % 7)) / 7)
      return `${d.getUTCFullYear()}-W${pad(week)}`
    }
    const time = v.match(/(\d{1,2}):(\d{2})\s*(am|pm)?/i)
    let hh = time ? +time[1]! : 9
    if (time?.[3]?.toLowerCase() === "pm" && hh < 12) hh += 12
    if (time?.[3]?.toLowerCase() === "am" && hh === 12) hh = 0
    return `${iso}T${pad(hh)}:${time ? time[2] : "00"}`
  }
  if (type === "month") {
    const date = parseDate(v) ??
      (() => { const m = v.match(/^(\d{1,2})[/-](\d{4})$/)
        return m ? { y: +m[2]!, m: +m[1]!, d: 1 } : null })() ??
      (() => { const m = v.match(/^([A-Za-z]{3,9})\.?\s+(\d{4})$/)
        const mon = m && months[m[1]!.slice(0, 3).toLowerCase()]
        return mon ? { y: +m[2]!, m: mon, d: 1 } : null })()
    return date ? `${date.y}-${pad(date.m)}` : v
  }
  if (type === "time") {
    const m = v.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i)
    if (!m) return v
    let hh = +m[1]!
    if (m[3]?.toLowerCase() === "pm" && hh < 12) hh += 12
    if (m[3]?.toLowerCase() === "am" && hh === 12) hh = 0
    return `${pad(hh)}:${m[2] ?? "00"}`
  }
  // Zoho salary box has its own ₹ prefix and wants a plain number:
  // profile "5 LPA" / "₹5,00,000" must land as 500000, not text the
  // board rejects or a tracker question.
  if (/salary|ctc|compensation/i.test(label)) {
    const lpa = v.replace(/,/g, "").match(/(\d+(?:\.\d+)?)(?:\s*[-–]\s*\d+(?:\.\d+)?)?\s*(?:lpa|lakhs?)/i)
    if (lpa) return String(Math.round(Number(lpa[1]) * 100000))
    const n = v.replace(/,/g, "").match(/\d+(?:\.\d+)?/)
    // Salary box wants a plain number, always: "25000/month",
    // "₹25,000/month", "25k per month" all read invalid on Zoho
    // (Sisco live) and came back as a tracker question.
    if (n) return n[0]
  }
  // Mobile with separate country-code selector (Zoho flag +91):
  // "+91 8875705668" read invalid; the box wants the 10-digit number.
  if (type === "tel" || /mobile|phone/i.test(label)) {
    const digits = v.replace(/\D/g, "")
    if (/^91[6-9]\d{9}$/.test(digits)) return digits.slice(2)
    if (/^0[6-9]\d{9}$/.test(digits)) return digits.slice(1)
    if (/^[6-9]\d{9}$/.test(digits)) return digits
  }
  if (type === "range" || type === "number") {
    const n = v.replace(/,/g, "").match(/-?\d+(?:\.\d+)?/)
    return n ? n[0] : v
  }
  return v
}

// Does a file input's accept list allow this file? Uploading a PDF
// into a .docx-only field (or Cover_Letter.txt into pdf-only) fails
// registration silently; planning pauses exactly instead.
export function acceptsFile(accept: string | undefined, name: string, mime: string): boolean {
  if (!accept?.trim()) return true
  const ext = "." + (name.split(".").pop() ?? "").toLowerCase()
  return accept.split(",").map(t => t.trim().toLowerCase()).some(token =>
    token === "*/*" || token === ext ||
    (token.endsWith("/*") && mime.toLowerCase().startsWith(token.slice(0, -1))) ||
    token === mime.toLowerCase())
}

// Board file uploads go to object storage (Greenhouse/Ashby post the
// resume + cover letter to an S3 bucket before submit). These requests
// must go through the BROWSER (route.continue), never route.fetch:
// fetch replays the POST from Node and fulfils a buffered response, so
// the page's XHR never sees upload progress and Greenhouse leaves the
// field on a 0% progress bar with the file input removed - S3 returned
// 201 yet the board UI never showed the filename and the run paused
// "The file upload did not register in the board UI: Resume; Cover
// Letter" (Tailscale live, 30 Dec 2026, reproduced locally).
export const isUploadService = (hostname: string) =>
  /(^|\.)(amazonaws\.com|storage\.googleapis\.com|blob\.core\.windows\.net)$/i.test(hostname)

export interface Application {
  jobId: string
  job: Job
  profile: ApplicationProfile
  saved: readonly SavedAnswer[]
}

export interface Dependencies {
  tracker: ApplicationTracker
  entitlement: (userId: string) => Promise<Parameters<PlanGate>[0]>
  resume: ResumeProvider
  answer: AnswerProvider
  // Workers may share a browser. Each run owns and closes its own context.
  getBrowser?: () => Promise<Browser>
  // Activity thread events for the tracker (form opened, resume uploaded…).
  onEvent?: (step: string, label: string, detail?: string, screenshot?: string) => void
  serveOffline?: (route: Route) => Promise<void>
  // Dry-run hook for local real-form tests: return true to abort a
  // request (submit/upload POSTs) without taking the context offline.
  blockRequest?: (route: Route) => Promise<boolean>
  // True resume-from-question (Mayank, 30 Dec 2026): when unknown
  // required questions occur, the SAME page/form session stays open
  // waiting; the tracker answer comes back here and only those fields
  // are filled on the same page - no restart, no resume re-upload, no
  // refilling already-filled fields. Null = no live channel / wait
  // timed out / session died: only then fall back to the old paused
  // outcome (answer saves, re-queue restarts the form).
  askUser?: (questions: { text: string; options?: readonly string[]; type?: string }[]) =>
    Promise<{ question: string; answer: string }[] | null>
  // CAPTCHA monitor overrides (captcha-monitor.ts): detection,
  // informational screenshot, same-session poll for a self-clear,
  // auto-resume if it clears, exact pause otherwise. Env-configured
  // by default (CAPTCHA_MONITOR_*); tests pass waitMs 0.
  captchaMonitor?: Partial<CaptchaMonitorConfig>
}


// Per-job cover letter (Mayank, 30 Dec 2026): every job gets its own
// letter, generated from the provided profile + resume text + this
// job's title/company/description. Grounded only - matched skills are
// profile skills that the job itself asks for, summary/headline/
// education/availability are copied from the profile, nothing is
// invented. A user instruction with cover letter text overrides this.
// Returns null when the profile has too little to write from, so the
// agent asks the user on the same page instead of guessing.
export function generateCoverLetter(profile: ApplicationProfile, job: Job): string | null {
  const name = profile.fullName?.trim()
  const skills = (profile.skills ?? []).map(skill => skill.trim()).filter(Boolean)
  const summary = profile.summary?.trim()
  const headline = profile.headline?.trim()
  if (!name || (!skills.length && !summary && !headline)) return null
  const company = (job as { company?: string }).company?.trim()
  const jd = `${job.title} ${job.description ?? ""} ${(job.skills ?? []).join(" ")}`.toLowerCase()
  const matched = skills.filter(skill => jd.includes(skill.toLowerCase().replace(/\.js$/, "")))
  const relevant = (matched.length ? matched : skills).slice(0, 6)
  const lines = [
    company ? `Dear ${company} team,` : "Dear team,",
    "",
    `I am applying for the ${job.title} role${company ? ` at ${company}` : ""}.` +
      (headline ? ` I am a ${headline}.` : ""),
  ]
  if (summary) lines.push("", summary.endsWith(".") ? summary : summary + ".")
  if (relevant.length) lines.push("",
    `My skills relevant to this role include ${relevant.join(", ")}.`)
  const facts = [
    profile.education?.trim() ? `Education: ${profile.education.trim()}.` : "",
    profile.location?.trim() ? `I am based in ${profile.location.trim()}.` : "",
    profile.availability?.trim() ? `Availability: ${profile.availability.trim()}.` : "",
  ].filter(Boolean)
  if (facts.length) lines.push("", facts.join(" "))
  lines.push("", "Thank you for considering my application. I would welcome the chance to discuss how I can contribute.",
    "", "Best regards,", name)
  if (profile.email?.trim()) lines.push(profile.email.trim())
  if (profile.phone?.trim()) lines.push(profile.phone.trim())
  return lines.join("\n")
}

// Gemini field-mapping fallback: only when deterministic rules cannot answer
// a required field. Sends question+options+profile facts, must return an
// exact option or a value copied from profile; never invents credentials.
export async function geminiAnswer(profile: ApplicationProfile, saved: readonly SavedAnswer[], job: Job,
  question: { text: string; options?: readonly string[]; type?: string }, context: RuleContext = {}): Promise<string | null> {
  const key = (process.env.GEMINI_API_KEY ?? "").trim().replace(/^["']|["']$/g, "").replace(/\s+/g, "")
  if (!key || protectedQuestion(question.text, question.type)) return null
  const rules = await rulePrompt("field", JSON.stringify({
    label: question.text, type: question.type, options: question.options,
  }), context)
  const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
  saved = saved.filter(s => s.userId === profile.userId && !protectedQuestion(s.question) &&
    (!/^instruction:/i.test(s.question) || (!rules && !protectedInstruction(s.value))) &&
    (!rules || norm(s.question) === norm(question.text)))
  const model = geminiModelName(process.env.GEMINI_MODEL)
  // Send only the facts this field could need. The whole profile (summary,
  // links, every saved answer) never leaves for a single dropdown.
  const q = question.text.toLowerCase()
  const facts: Record<string, unknown> = {
    name: profile.fullName, email: profile.email, phone: profile.phone,
    location: profile.location, yearsExperience: profile.yearsExperience,
    expectedCtc: profile.expectedCtc, availability: profile.availability,
    workAuthorization: profile.workAuthorization,
    sponsorshipRequired: profile.sponsorshipRequired,
    willingToRelocate: profile.willingToRelocate, noticePeriod: profile.noticePeriod,
    currentCtc: profile.currentCtc, gender: profile.gender,
    disabilityStatus: profile.disabilityStatus, veteranStatus: profile.veteranStatus,
    saved: saved.map(s => ({ q: s.question, a: s.value })),
  }
  if (/link|url|website|portfolio|github|linkedin/.test(q)) facts.links = profile.links
  if (/summary|about|cover|why|describe|tell us/.test(q)) facts.summary = profile.summary
  if (/education|degree|qualification|college|university/.test(q)) facts.education = profile.education
  if (/title|role|headline/.test(q)) facts.headline = profile.headline
  facts.skills = profile.skills
  facts.targetRoles = profile.targetRoles
  facts.preferredCities = profile.preferredCities
  facts.workMode = profile.workMode
  // Resume text is provided data: the mapper may copy employer/degree/
  // college/projects from it instead of pausing to ask what user gave.
  if (profile.resumeText) facts.resumeText = profile.resumeText.slice(0, 6000)
  const prompt = rules + (rules ? "Copy the answer directly from a fact, including for choices. " : "") +
    "Map this job application field to the candidate facts. Reply ONLY JSON {\"value\": string|null}. " +
    "If options are given, value must be exactly one option. Use only facts given; if unknown return null. " +
    "Country/phone-country: derive from phone/location (India +91 if Indian). Yes/No: answer from facts only.\n" +
    JSON.stringify({ job: job.title, company: (job as {company?:string}).company, question: question.text, options: question.options ?? null, facts })
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0, responseMimeType: "application/json" } }),
      signal: AbortSignal.timeout(20_000),
    })
    if (!res.ok) return null
    const data = await res.json() as { candidates?: { content?: { parts?: { text?: string }[] } }[] }
    const text = data.candidates?.[0]?.content?.parts?.map(p => p.text ?? "").join("") ?? ""
    const value = (JSON.parse(text) as { value?: unknown }).value
    if (typeof value !== "string" || !value.trim()) return null
    if (!rules && question.options) return question.options.includes(value)
      ? value : question.options.find(o => norm(o) === norm(value)) ?? null
    // Free-text values must be grounded: copied from a profile fact or a
    // saved answer. An invented sentence is rejected and the field pauses
    // for the user instead of submitting something the candidate never said.
    const grounded = Object.values(facts).flatMap(v =>
      Array.isArray(v) ? v.map(item => typeof item === "string" ? item : (item as {a?:string}).a ?? "") : [String(v ?? "")])
    const wanted = norm(value)
    if (!wanted) return null
    if (rules) {
      // An offered option alone is not evidence. A retrieved example
      // cannot be copied as a candidate fact, even for a Yes/No choice.
      const exact = (v: string) => v.trim().toLowerCase().replace(/\s+/g, " ")
      const fact = grounded.find(fact => fact && exact(fact) === exact(value))
      if (!fact) return null
      if (/^(yes|no|true|false)$/.test(wanted) && !saved.some(s => norm(s.value) === wanted)) return null
      if (question.options) {
        const matches = question.options.filter(o => exact(o) === exact(value))
        return matches.length === 1 ? matches[0]! : null
      }
      // Return the supplied spelling. Normalization must not let a model
      // change punctuation in an email address, link or number.
      return fact.trim().slice(0, 2000)
    } else if (!grounded.some(fact => fact && norm(fact).includes(wanted))) return null
    return value.trim().slice(0, 2000)
  } catch { return null }
}

// Facts Gemini may pick from when a field is not understood (Mayank,
// 1 Jan 2027). Minimized for privacy: email/phone only for contact
// fields, gender/disability/veteran only when the label asks that,
// resume lines with email/phone redacted. Protected fields never
// reach here (protectedQuestion gate at the call site).
export function understandingFacts(profile: ApplicationProfile,
    saved: readonly SavedAnswer[], label: string, type?: string):
    Record<string, string> {
  const facts: Record<string, string> = {}
  const put = (k: string, v: unknown) => {
    const text = Array.isArray(v) ? v.join(", ") : String(v ?? "").trim()
    if (text) facts[k] = text.slice(0, 500)
  }
  const nameParts = (profile.fullName ?? "").trim().split(/\s+/)
  put("fullName", profile.fullName)
  put("firstName", profile.firstName ?? nameParts[0])
  put("lastName", profile.lastName ?? nameParts.slice(1).join(" "))
  put("headline", profile.headline); put("location", profile.location)
  put("yearsExperience", (profile as { yearsExperience?: unknown }).yearsExperience)
  put("expectedCtc", profile.expectedCtc); put("currentCtc", profile.currentCtc)
  put("availability", profile.availability); put("noticePeriod", profile.noticePeriod)
  put("workAuthorization", profile.workAuthorization)
  put("sponsorshipRequired", profile.sponsorshipRequired)
  put("willingToRelocate", profile.willingToRelocate)
  put("passportStatus", profile.passportStatus)
  put("passportExpiry", (profile as { passportExpiry?: unknown }).passportExpiry)
  put("education", profile.education); put("skills", profile.skills)
  put("targetRoles", profile.targetRoles)
  put("preferredCities", profile.preferredCities); put("workMode", profile.workMode)
  put("links", profile.links); put("summary", profile.summary)
  const q = label.toLowerCase()
  if (type === "email" || /e-?mail/.test(q)) put("email", profile.email)
  if (type === "tel" || /phone|mobile|contact number|whatsapp|country|dial/.test(q))
    put("phone", profile.phone)
  // Country fact (2 Jan 2027): Gemini playbook says set the phone
  // country dropdown to India (+91) first, but no fact backed that
  // value, so the grounded-fill validator would reject it. Derive
  // only from provided phone/location, never assume.
  const digits = (profile.phone ?? "").replace(/\D/g, "")
  if (/^91[6-9]\d{9}$/.test(digits) || /^[6-9]\d{9}$/.test(digits) ||
      /\bindia\b|gurugram|gurgaon|haryana|jodhpur|rajasthan|delhi|bengaluru|bangalore|mumbai|pune|hyderabad|chennai|kolkata|ahmedabad|jaipur/i
        .test(profile.location ?? "")) {
    put("country", "India")
    put("phoneCountry", "India (+91)")
  }
  if (/gender/.test(q)) put("gender", profile.gender)
  if (/disab/.test(q)) put("disabilityStatus", profile.disabilityStatus)
  if (/veteran|military/.test(q)) put("veteranStatus", profile.veteranStatus)
  for (const item of saved.slice(0, 30))
    if (!protectedQuestion(item.question) && !/^instruction:/i.test(item.question))
      put("saved: " + item.question.slice(0, 80), item.value)
  if (profile.resumeText)
    profile.resumeText
      .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]")
      .replace(/\+?\d[\d\s-]{7,}\d/g, "[phone]")
      .split(/\n+/).map(line => line.trim())
      .filter(line => line.length >= 3 && line.length <= 160)
      .slice(0, 60)
      .forEach((line, i) => { facts["resume line " + (i + 1)] = line })
  return facts
}

// Post-submit CAPTCHA block: Ashby's invisible captcha can pass the
// pre-submit check, then reject the submit itself with "There was a
// problem verifying this submission with CAPTCHA. Please try turning
// off your ad blocker or try again later." That is a definite
// not-submitted the agent cannot fix, so it must pause as captcha
// (tracker shows "Apply yourself" + official link), never end as
// generic unconfirmed "Submission attempted without a verified
// receipt" with no apply button (Playpower/AiPrise, 30 Dec 2026).
// Only error wording matches - the "protected by reCAPTCHA" footer
// on a normal form never does.
const CAPTCHA_SUBMIT_ERROR = [
  /problem verifying (?:this|your) submission with captcha/i,
  /captcha (?:verification )?(?:failed|error|required|was not|not verified|check failed)/i,
  /(?:failed|error|unable)[^.\n]{0,80}captcha/i,
  /captcha[^.\n]{0,80}(?:try again|ad ?blocker)/i,
  /complete the captcha|solve the captcha|verify (?:that )?you(?:'re| are) human/i,
]
// Emailed security-code step (Greenhouse, 1 Jan 2027): "A verification
// code was sent to ... enter the 8-character code to confirm you're a
// human." The "confirm you're a human" wording matched the CAPTCHA
// error list, so the tracker showed a CAPTCHA screenshot with no code
// field while the OTP sat in the inbox. A security-code prompt is
// NEVER a captcha: it wins over every captcha wording below.
export function securityCodeText(pageText: string): boolean {
  return /(?:security|verification|authentication) code|\botp\b|one[- ]time (?:code|passcode|password)/i
    .test(pageText)
}
export function captchaSubmitError(pageText: string): string | null {
  if (securityCodeText(pageText)) return null
  for (const line of pageText.split(/\n/)) {
    const clean = line.replace(/\s+/g, " ").trim()
    if (clean && CAPTCHA_SUBMIT_ERROR.some(re => re.test(clean)))
      return clean.slice(0, 300)
  }
  return null
}

// Submit network proof (Tailscale live, 30 Dec 2026): submit was clicked,
// resume + cover letter filenames were verified, 19/19 fields verified,
// then 30s of silence - form still open in the screenshot, no error, no
// captcha, no security code, no confirmation anywhere visible, and the
// submit button itself was below the screenshot. Page text alone could
// not say what happened. The submit request/response can: no request =
// click never reached the board (client validation), 4xx = board
// rejected it with a reason, 2xx success body / confirmation redirect =
// board accepted it even if the page never repainted. Only method,
// path (no query), status and a sanitized classification are recorded -
// never request data, tokens, cookies or raw bodies.
export interface SubmitNetwork {
  method: string; path: string; status?: number; failure?: string
  verdict: "submitted" | "not_submitted" | "unclear"; reason: string
}
const sanitizeBoardText = (v: string) => v
  .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]")
  .replace(/\+?\d[\d\s-]{7,}\d/g, "[phone]")
  .replace(/https?:\/\/\S+/g, "[url]")
  .replace(/\s+/g, " ").trim().slice(0, 240)
export function classifySubmitResponse(status: number, contentType: string,
  body: string, location = ""): { verdict: SubmitNetwork["verdict"]; reason: string } {
  const text = body.slice(0, 20000)
  if (status >= 300 && status < 400 && /\/(?:confirmation|thank-you|thanks|success)\b/i.test(location))
    return { verdict: "submitted", reason: "Board redirected to its confirmation page (HTTP " + status + ")." }
  if (securityCodeText(text))
    return { verdict: "not_submitted", reason: "Board wants the emailed security code entered before the application counts as submitted." }
  const captcha = captchaSubmitError(text.replace(/<[^>]+>/g, " "))
  if (captcha) return { verdict: "not_submitted", reason: "Board rejected the submit with CAPTCHA: " + sanitizeBoardText(captcha) }
  // JSON bodies: read only error/message/success-shaped fields, never
  // echo candidate data the board may return.
  let parsed: unknown = null
  if (/json/i.test(contentType) || /^\s*[{[]/.test(text)) {
    try { parsed = JSON.parse(text) } catch {}
  }
  const messages: string[] = []
  const walk = (v: unknown, depth: number) => {
    if (depth > 4 || messages.length >= 6) return
    if (Array.isArray(v)) { v.slice(0, 10).forEach(item => walk(item, depth + 1)); return }
    if (v && typeof v === "object") {
      for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
        if (/^(?:error|errors|message|detail|reason|title)$/i.test(k) && typeof val === "string" && val.trim())
          messages.push(sanitizeBoardText(val))
        else if (/error|invalid|validation/i.test(k)) walk(val, depth + 1)
      }
    } else if (typeof v === "string" && /required|invalid|error|failed|captcha/i.test(v))
      messages.push(sanitizeBoardText(v))
  }
  if (parsed !== null) walk(parsed, 0)
  const successFlag = parsed !== null && typeof parsed === "object" &&
    ((parsed as Record<string, unknown>).success === true ||
     (parsed as Record<string, unknown>).submitted === true ||
     typeof (parsed as Record<string, unknown>).application_id === "number" ||
     typeof (parsed as Record<string, unknown>).applicationId === "number")
  const successText = /(?:application (?:has been |was |is )?(?:successfully )?(?:submitted|received)|thank(?:s| you) for (?:applying|your application)|successfully applied)/i
    .test(text.replace(/<[^>]+>/g, " "))
  if (status >= 200 && status < 300 && (successFlag || successText))
    return { verdict: "submitted", reason: "Board accepted the submit request (HTTP " + status + ") and its response confirms the application." }
  if (status >= 400) {
    const why = messages.filter(Boolean).join("; ")
    return { verdict: "not_submitted",
      reason: "Board rejected the submit request (HTTP " + status + ")" + (why ? ": " + why : " with no readable reason in its response.") }
  }
  if (messages.length && /required|invalid|error|failed|missing/i.test(messages.join(" ")))
    return { verdict: "not_submitted", reason: "Board response reported a problem: " + messages.join("; ") }
  return { verdict: "unclear",
    reason: "Board answered the submit request with HTTP " + status + " but no confirmation or error wording the agent can prove." }
}
export const isSubmitRequest = (method: string, rawUrl: string) => {
  // Every method counts as submit evidence: writes (POST/PUT/PATCH/
  // DELETE) to a board application path, and GET only when it lands on
  // a confirmation/thank-you path (a plain GET of the form is not a
  // submit). Lever Hevo 30 Dec 2026 captured nothing at all, so the
  // request itself - not only its response - is recorded below.
  if (!/^(?:POST|PUT|PATCH|DELETE|GET)$/i.test(method)) return false
  let u: URL
  try { u = new URL(rawUrl) } catch { return false }
  if (isUploadService(u.hostname)) return false
  if (/(^|\.)(google\.com|gstatic\.com|hcaptcha\.com|cloudflare\.com|segment\.io|amplitude\.com|mixpanel\.com)$/i.test(u.hostname)) return false
  if (/^GET$/i.test(method))
    return /\/(?:confirmation|thank-you|thanks|success)\b|application[-_/](?:submitted|received|complete)/i.test(u.pathname)
  return /application|apply|submit|candidate|job_application/i.test(u.pathname) ||
    /(ashbyhq\.com|lever\.co|greenhouse\.io|smartrecruiters\.com|recruitee\.com|workable\.com|headcountlabs\.com)$/i.test(u.hostname)
}

// Gemini confirmation reader: every board words its confirmation page
// differently ("Woohoo! We received your application!", "You're in!",
// company-written Greenhouse text...), so fixed phrases alone keep
// missing real submissions and reporting unconfirmed. Deterministic
// receipt() runs first; only when it finds nothing after the submit
// click does Gemini read the page TEXT (never a screenshot) and classify
// it. Guardrails so AI can never invent a submission:
// - verdict "submitted" is accepted only with an evidence quote that is
//   verbatim present in the page text (normalized substring check);
// - negated evidence, an explicit failure line, or a security-code
//   prompt on the page rejects the verdict outright;
// - no profile/resume/saved answers are sent, only the board's own page
//   text (emails/phones redacted), final path and job title/company;
// - no GEMINI_API_KEY or any error = null, deterministic result stands.
export interface ConfirmationRead {
  verdict: "submitted" | "not_submitted" | "unclear"
  evidence: string
  reason?: string
}
export async function geminiConfirmation(job: Job, pageText: string, finalPath: string,
  signals: { formFields: number; submitButton: boolean; network?: string; alerts?: string },
  context: RuleContext = {}): Promise<ConfirmationRead | null> {
  const key = (process.env.GEMINI_API_KEY ?? "").trim().replace(/^["']|["']$/g, "").replace(/\s+/g, "")
  if (!key || !pageText.trim() || securityCodeText(pageText) || captchaSubmitError(pageText) ||
      /\b(?:enter|type|confirm|create) (?:a |your |the )?(?:password|passcode)\b/i.test(pageText)) return null
  const model = geminiModelName(process.env.GEMINI_MODEL)
  const text = pageText
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]")
    .replace(/\+?\d[\d\s-]{7,}\d/g, "[phone]")
    .slice(0, 6000)
  const rules = await rulePrompt("confirmation", "Post-submit receipt check. " +
    "Remaining fields: " + signals.formFields + ", submit button: " + signals.submitButton +
    ", alerts: " + Boolean(signals.alerts) + ", page indicators: " +
    [...new Set(text.toLowerCase().match(/\b(?:received|application|submitted|thank|review|error|failed|required|invalid|confirmation|success|complete|rejected)\b/g))].join(" "), context)
  const prompt = rules + "A job application form was just submitted by clicking its submit button. " +
    "Read the page text now shown and decide whether the board confirms the application was received/submitted. " +
    "Reply ONLY JSON {\"verdict\": \"submitted\"|\"not_submitted\"|\"unclear\", \"evidence\": string, \"reason\": string}. " +
    "Reason is one exact sentence saying what happened and why (validation, captcha, security code, board rejection, confirmation, or truly unclear), grounded only in the page text, alerts and submit-network classification given. " +
    "Evidence must be an exact quote copied from the page text that proves your verdict (empty string if none). " +
    "submitted: the page clearly says the application was received/submitted/complete, in any wording. " +
    "not_submitted: the page shows the form again, validation errors, a captcha/login/security-code step, or says it failed/not submitted. " +
    "unclear: anything else, including a generic thank-you with no application confirmation. " +
    "When in doubt choose unclear, never guess submitted.\n" +
    JSON.stringify({ job: job.title, company: (job as { company?: string }).company,
      finalPath, formFieldsStillShown: signals.formFields,
      submitButtonStillShown: signals.submitButton,
      submitNetwork: signals.network ?? "no submit request captured",
      pageAlerts: signals.alerts ?? "", pageText: text })
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0, responseMimeType: "application/json" } }),
      signal: AbortSignal.timeout(20_000),
    })
    if (!res.ok) return null
    const data = await res.json() as { candidates?: { content?: { parts?: { text?: string }[] } }[] }
    const raw = data.candidates?.[0]?.content?.parts?.map(part => part.text ?? "").join("") ?? ""
    const parsed = JSON.parse(raw) as { verdict?: unknown; evidence?: unknown; reason?: unknown }
    const reason = typeof parsed.reason === "string" && parsed.reason.trim() &&
      (!rules || text.includes(parsed.reason.trim()))
      ? sanitizeBoardText(parsed.reason) : undefined
    if (parsed.verdict !== "submitted" && parsed.verdict !== "not_submitted" &&
        parsed.verdict !== "unclear") return null
    const evidence = typeof parsed.evidence === "string" ? parsed.evidence.trim().slice(0, 200) : ""
    if (parsed.verdict === "not_submitted") {
      // Board reason must be verbatim on the page too, else unclear.
      const norm0 = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
      return evidence.length >= 8 && (rules ? text.includes(evidence) : norm0(pageText).includes(norm0(evidence)))
        ? { verdict: "not_submitted", evidence, ...(reason && { reason }) }
        : { verdict: "unclear", evidence, ...(reason && { reason }) }
    }
    if (parsed.verdict !== "submitted") return { verdict: parsed.verdict, evidence, ...(reason && { reason }) }
    // Proof check: the quote must really be on the page, must not be a
    // negation, and the page must not contradict it with a failure or a
    // security-code prompt. Anything else stays unconfirmed.
    const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
    const negated = /not (?:yet )?(?:submitted|received|sent)|submission (?:failed|was not)|failed to submit/i
    const receiptWording = /\b(?:application|candidacy|submission|profile)\b/i.test(evidence) &&
      /\b(?:received|submitted|accepted|recorded|sent|completed|is complete|in our system|(?:will|shall) review)\b/i.test(evidence)
    if ((rules && (!text.includes(evidence) ||
        !(receiptWording || /\b(?:successfully applied|thank(?:s| you) for applying)\b/i.test(evidence)) ||
        /\b(?:not|never|unable to|couldn['’]t|wasn['’]t|hasn['’]t|will be|can be|must be|once|if)\b[^.\n]{0,45}\b(?:received?|submit(?:ted)?|sent|accept(?:ed)?|completed?)\b/i.test(pageText) ||
        /\[not submitted\]/i.test(signals.network ?? "") ||
        /required|invalid|failed|not submitted|rejected|missing|captcha|security code/i.test(signals.alerts ?? ""))) ||
        evidence.length < 8 || negated.test(evidence) ||
        !norm(pageText).includes(norm(evidence)) || negated.test(pageText) ||
        /(?:security|verification) code was sent|enter the (?:\d+-character )?(?:security|verification) code/i.test(pageText))
      return { verdict: "unclear", evidence, ...(reason && { reason }) }
    return { verdict: "submitted", evidence, ...(reason && { reason }) }
  } catch { return null }
}

// Screenshot proof for EVERY outcome, not only after submit. Live
// AiPrise captcha pause (30 Dec 2026) reached the tracker as text +
// apply link with no screenshot, because shotEvent only existed in the
// post-submit paths and an early captcha/login/question pause returned
// before it. Full-page, quality-shrunk under the server 900k cap; a
// shot that still cannot fit is reported, never silently dropped.
// Registrable domain (eTLD+1, small suffix list): company-site SPAs
// POST to their own API subdomains to render the form at all.
// Blocking every non-GET off known boards left a white blank page
// that never rendered (31 Dec 2026). Same-site writes are the site's
// own rendering/draft traffic; third-party writes stay blocked and
// the agent itself never submits before the submit boundary.
export function registrableDomain(hostname: string): string {
  const parts = hostname.toLowerCase().split(".").filter(Boolean)
  if (parts.length <= 2) return parts.join(".")
  const secondLevel = /^(co|com|org|net|ac|gov|edu)$/.test(parts[parts.length - 2]!)
  return parts.slice(secondLevel && parts[parts.length - 1]!.length === 2 ? -3 : -2).join(".")
}

export async function proofShot(page: Page, deps: Dependencies, label: string, detail: string) {
  // White blank page (31 Dec 2026): the screenshot proof itself was
  // a blank white image, so the stop looked like nothing happened.
  // If the page rendered nothing, stamp the exact stop reason onto
  // the page before shooting - honest proof, never a white screen.
  const blank = await page.evaluate(() =>
    (document.body?.innerText ?? "").trim().length < 20 &&
    !document.querySelector("input, textarea, select, button, a")).catch(() => false)
  if (blank) await page.evaluate((text: string) => {
    const box = document.createElement("div")
    box.id = "jobsmith-blank-proof"
    box.setAttribute("style", "position:fixed;inset:0;background:#111;color:#fff;" +
      "font:20px/1.6 system-ui,sans-serif;padding:48px;z-index:2147483647")
    box.textContent = text
    document.body.appendChild(box)
  }, "The application page opened blank (white screen) - nothing " +
    "rendered here. Agent stopped. " + label + ": " + detail.slice(0, 300))
    .catch(() => {})
  const height = await page.evaluate(async () => {
    window.scrollTo(0, 0)
    await new Promise(r => setTimeout(r, 250))
    window.scrollTo(0, document.body.scrollHeight)
    await new Promise(r => setTimeout(r, 250))
    const height = document.body.scrollHeight
    window.scrollTo(0, 0)
    return height
  }).catch(() => 0)
  // Binary cap 450k => ~600k base64: comfortably under the server
  // 900k cap AND small enough that the event post does not time out
  // on a slow link (a dropped screenshot post = tracker reason with
  // no screenshot, 31 Dec 2026). Full page first, then viewport,
  // then a clipped top region - some proof always beats none.
  let shot: Buffer | null = null
  for (const quality of [40, 24, 14, 8]) {
    shot = await page.screenshot({ type: "jpeg", quality, scale: "css", fullPage: true })
      .catch(() => null)
    if (shot && shot.length <= 450_000) break
  }
  if (!shot || shot.length > 450_000)
    shot = await page.screenshot({ type: "jpeg", quality: 16, scale: "css" }).catch(() => null)
  if (!shot || shot.length > 450_000)
    shot = await page.screenshot({ type: "jpeg", quality: 10, scale: "css",
      clip: { x: 0, y: 0, width: 900, height: 700 } }).catch(() => null)
  if (shot && shot.length <= 450_000) {
    deps.onEvent?.("screenshot", label,
      detail.slice(0, 500) + " · full page (" + height + "px tall, top to bottom)",
      "data:image/jpeg;base64," + shot.toString("base64"))
    return true
  }
  deps.onEvent?.("diagnostic", "Screenshot proof unavailable",
    label + ": the board page could not be captured under the size limit.")
  return false
}

type Prepared =
  | { state: "paused"; pending: Pending }
  | { state: "failed"; reason: string }
  | { state: "ready";
      form: Extract<ReturnType<typeof inspect>, { kind: "ready" }>["form"];
      values: string[];
      upload: { name: string; mimeType: string; buffer: Buffer } | undefined;
      url: URL;
      refillPlanned: (indices: number[]) => Promise<boolean>;
      fillAnswered: (qs: { text: string; options?: readonly string[]; type?: string }[]) =>
        Promise<number[] | null>;
      userAnsweredTexts: Set<string> }

// Overlay dismissal (31 Dec 2026 screenshots): a cookie popup
// ("Your Cookie Choices... ACCEPT / DECLINE") rendered over the
// email+terms gate, and newsletter popups do the same - the agent
// could not click the button underneath and stalled. The old code
// ran once at page open and only matched containers whose class/id
// said cookie/consent; this popup's container did not. Now: any
// visible Accept/Decline/Reject button whose surrounding box talks
// about cookies/consent/privacy counts, preference is Decline/Reject
// then Close then Accept, and dismissal runs at every stage (open,
// after Apply click-through, before filling, before Next) because
// banners often appear seconds late or after a step change.
// Never clicks a button inside the application form itself, and
// never an "I agree" terms checkbox/button of the application.
export async function dismissOverlays(page: Page, deps: Dependencies): Promise<boolean> {
  const clicked = await page.evaluate(() => {
    const els = Array.from(document.querySelectorAll("button, a, [role=button]"))
      .filter(el => { const r = el.getBoundingClientRect()
        return r.width > 0 && r.height > 0 && !el.closest("form") })
    const text = (el: Element) => (el.textContent ?? "").replace(/\s+/g, " ").trim()
    const banner = (el: Element) => {
      if (el.closest('[class*="cookie" i], [id*="cookie" i], [class*="consent" i], ' +
          '[id*="consent" i], [aria-label*="cookie" i], [class*="gdpr" i], [id*="gdpr" i]'))
        return true
      let node: Element | null = el
      for (let depth = 0; depth < 5 && node?.parentElement; depth++) {
        node = node.parentElement
        const box = (node.textContent ?? "").replace(/\s+/g, " ")
        if (box.length <= 1200 && /cookie|consent|privacy (?:policy|statement|choices)|we use cookies/i.test(box))
          return true
      }
      return false
    }
    const pick = els.find(el => banner(el) &&
        /^(?:reject(?: all)?|decline(?: all)?|only necessary|necessary only|essential only)$/i.test(text(el)))
      ?? els.find(el => banner(el) && /^(?:close|dismiss|×|x|no thanks)$/i.test(text(el)))
      ?? els.find(el => banner(el) &&
        /^(?:accept(?: all)?(?: cookies)?|allow(?: all)?(?: cookies)?|got it|ok|agree)$/i.test(text(el)))
      // Newsletter/job-alert popup covering the form: close it only.
      ?? els.find(el => /^(?:close|dismiss|×|x|no thanks)$/i.test(text(el)) &&
        !!el.closest('[class*="newsletter" i], [id*="newsletter" i], [class*="subscribe" i], ' +
          '[id*="subscribe" i], [class*="popup" i], [class*="modal" i]') &&
        /newsletter|subscribe|job alerts?/i.test(el.closest("div")?.textContent ?? ""))
    if (pick) { (pick as HTMLElement).click(); return text(pick) }
    return ""
  }).catch(() => "")
  if (clicked) deps.onEvent?.("diagnostic", "Overlay dismissed",
    "Clicked \"" + clicked + "\" on a cookie/newsletter overlay covering the form.")
  return !!clicked
}

// Apply click-through (31 Dec 2026, Arbeitnow/Alassio screenshot):
// the posting page's only route to the form is an "Apply Now" link
// with an external-link icon - target=_blank to the company board.
// The old hop did el.click(): restrictTabs() closes every extra tab
// (one-tab rule) and window.open is nulled, so the new tab died
// instantly, the agent stayed on the description page, clicked the
// same button 3 hops, and paused "No application form was found"
// with the form never opened. Fix: never let Apply open a tab.
// An anchor/form GET target is followed by navigating THIS page to
// its href; a JS button's window.open(url) is captured and followed
// the same way. Only a plain in-page button (reveals a hidden form
// or modal) is really clicked.
export async function followApplyButton(page: Page): Promise<string> {
  const found = await page.evaluate(() => {
    const els = Array.from(document.querySelectorAll(
      "a, button, input[type=button], input[type=submit], [role=button], [data-href], [data-url]"))
      .filter(el => {
        const r = el.getBoundingClientRect(), style = getComputedStyle(el)
        return r.width > 0 && r.height > 0 && style.display !== "none" &&
          style.visibility !== "hidden" && Number(style.opacity) !== 0 &&
          !el.closest("[hidden], [aria-hidden=true]") &&
          !(el as HTMLButtonElement).disabled
      })
    const label = (el: Element) => (((el as HTMLElement).innerText ||
        (el as HTMLInputElement).value || el.getAttribute("aria-label") ||
        el.getAttribute("title") || el.textContent || "")
      .replace(/\s+/g, " ").trim()
      .replace(/^[\u2190-\u2bff\ufe0f\s]+|[\u2190-\u2bff\ufe0f\s]+$/g, ""))
    const applyLabel = (text: string) =>
      /^(?:i'?m interested|apply(?: now| again| today| here| externally| for this (?:job|role|position)| on (?:the )?(?:company|employer)(?:'s)? (?:site|website)| via [a-z][a-z .&-]{0,30})?|start (?:your )?application|begin application|continue application)$/i
        .test(text) && !/linkedin|indeed|google|facebook|share|save|newsletter|subscribe/i.test(text)
    const hrefOf = (el: Element) => {
      const raw = (el as HTMLAnchorElement).href ||
        el.getAttribute("data-href") || el.getAttribute("data-url") || ""
      if (!/^https?:\/\//i.test(raw)) return ""
      try {
        const target = new URL(raw), here = new URL(location.href)
        // Hash-only link reveals/scrolls to a form on this page: click it.
        if (target.origin === here.origin && target.pathname === here.pathname &&
            target.search === here.search) return ""
        return target.href
      } catch { return "" }
    }
    const ranked = els
      .map(el => ({ el, text: label(el), href: hrefOf(el),
        decoy: !!el.closest("footer, header, nav") }))
      .filter(c => applyLabel(c.text) ||
        (/\bapply\b/i.test(c.text) &&
         !/linkedin|indeed|google|facebook|share|save|newsletter|subscribe/i.test(c.text) &&
         /\/apply(?:\/|$|\?)|oneclick|application/i.test(c.href)))
      .sort((a, b) => Number(a.decoy) - Number(b.decoy))
    const pick = ranked[0]
    if (!pick) return { label: "", href: "", opened: "" }
    if (pick.href) return { label: pick.text, href: pick.href, opened: "" }
    // GET form whose target=_blank would open the form in a new tab.
    const form = (pick.el as HTMLButtonElement).form
    if (form && /^get$/i.test(form.method) && /^https?:\/\//i.test(form.action) &&
        form.action !== location.href)
      return { label: pick.text, href: form.action, opened: "" }
    // JS button: capture window.open(url) instead of letting the
    // one-tab guard kill it, then follow that URL in this page.
    let opened = ""
    const original = window.open
    window.open = ((url?: string | URL) => { opened = String(url ?? ""); return null }) as typeof window.open
    try { (pick.el as HTMLElement).click() } finally { window.open = original }
    return { label: pick.text, href: "", opened }
  }).catch(() => ({ label: "", href: "", opened: "" }))
  if (!found.label) return ""
  const target = found.href ||
    (found.opened ? new URL(found.opened, page.url()).href : "")
  if (target && /^https?:\/\//i.test(target) && target !== page.url())
    await page.goto(target, { waitUntil: "domcontentloaded", timeout: 30_000 })
      .catch(() => {})
  return found.label
}

async function prepare(page: Page, url: URL, request: Application, deps: Dependencies,
  stage = 1): Promise<Prepared> {
  // Boards intermittently fail the first navigation (net::ERR_FAILED from
  // a dropped route fetch / CDN reset) and load fine seconds later.
  // Retrying the same question/run by hand was the only recovery; retry
  // here instead. Pre-submit only, so a retry can never double-apply.
  let response: Awaited<ReturnType<Page["goto"]>> | undefined
  // Stage > 1 is a multi-step wizard step reached by clicking Next on
  // the same page: never navigate again (that would restart step 1).
  for (let attempt = 1; stage === 1; attempt++) {
    try {
      response = await page.goto(url.href, { waitUntil: "domcontentloaded", timeout: 30_000 })
      break
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if (attempt >= 3 || !/ERR_FAILED|ERR_NETWORK|ERR_CONNECTION|ERR_TIMED_OUT|ERR_ABORTED|Timeout/i.test(message)) throw error
      deps.onEvent?.("diagnostic", "Page load retry", "attempt " + (attempt + 1) + " of 3")
      await page.waitForTimeout(1_500 * attempt)
    }
  }
  // Emit immediately: the SPA wait below can take ~30s, and emitting only
  // after it made the thread look like the pause came 1s after opening.
  deps.onEvent?.("form-opened", stage > 1 ? "Form step " + stage + " opened" : "Form opened", url.hostname)
  await dismissOverlays(page, deps)
  // SPA boards (Greenhouse/Lever/Ashby/Headcount) render the form after load.
  // Poll the real inspection instead of one-shot selector waits: a selector
  // can match a shell/search control long before the application renders,
  // and a timeout was indistinguishable from "form never appeared".
  // Transient review pauses (no form yet, page still loading) keep waiting;
  // a ready form or a real pause (captcha/login/question) stops the poll.
  const transient = /No application form was found|did not load as expected|empty application form|Identify the application submit button/
  let initial = await page.evaluate(inspect, { url: url.href, allowCaptcha: false })
  for (let waited = 0; initial.kind === "paused" && initial.pending.kind === "review" &&
       transient.test(initial.pending.text) && waited < 30_000; waited += 1_000) {
    // Embedded iframe form will never appear in the main document;
    // stop polling and open the embed instead of waiting 30s.
    if (await page.evaluate(() => !!document.querySelector("iframe[src]")).catch(() => false)) break
    // Posting page with an Apply Now button and no form yet: the form
    // sits behind that button, it will not render here by waiting.
    // Break to the click-through hop instead of polling 30s first
    // (Arbeitnow/Alassio, 31 Dec 2026).
    if (await page.evaluate(() => Array.from(document.querySelectorAll(
        "a, button, [role=button]")).some(el => {
          const r = el.getBoundingClientRect()
          const text = ((el as HTMLElement).innerText || el.textContent || "")
            .replace(/\s+/g, " ").trim()
          return r.width > 0 && r.height > 0 &&
            /^(?:apply(?: now| again| today| externally)?|i'?m interested|start (?:your )?application)[\s\u2190-\u2bff\ufe0f]*$/i.test(text)
        })).catch(() => false)) break
    await page.waitForTimeout(1_000)
    await dismissOverlays(page, deps)
    initial = await page.evaluate(inspect, { url: url.href, allowCaptcha: false })
  }
  if (initial.kind === "paused" && /No application form|did not load/.test(initial.pending.text)) {
    // Embedded board iframe (Greenhouse embed on a company page): the
    // form lives in a same-board-family iframe, invisible to the main
    // document scan. Navigate to that official embed URL directly.
    const embed = await page.evaluate(() => {
      const frames = Array.from(document.querySelectorAll("iframe[src]"))
      const hit = frames.find(f => {
        try {
          const u = new URL((f as HTMLIFrameElement).src)
          return /(ashbyhq\.com|lever\.co|greenhouse\.io|smartrecruiters\.com|recruitee\.com|workable\.com|headcountlabs\.com)$/i
            .test(u.hostname) && /apply|application|embed|job/i.test(u.pathname + u.search)
        } catch { return false }
      })
      return hit ? (hit as HTMLIFrameElement).src : null
    }).catch(() => null)
    if (embed && embed !== page.url()) {
      deps.onEvent?.("diagnostic", "Embedded application form",
        "Opening the official board form embedded in this page.")
      await page.goto(embed, { waitUntil: "domcontentloaded", timeout: 30_000 }).catch(() => {})
      url = new URL(page.url())
      initial = await page.evaluate(inspect, { url: url.href, allowCaptcha: false })
      for (let w = 0; initial.kind === "paused" && initial.pending.kind === "review" && transient.test(initial.pending.text) && w < 20_000; w += 1_000) {
        await page.waitForTimeout(1_000); initial = await page.evaluate(inspect, { url: url.href, allowCaptcha: false })
      }
    }
  }
  // Posting page before the form: the application sits behind an
  // Apply / Apply again / I'm interested / Start application button
  // (31 Dec 2026 screenshot: job description + "Apply again", footer
  // newsletter box below - the agent must follow Apply again, never
  // fill the newsletter email). Loop: description -> Apply again ->
  // email+terms gate -> form can take more than one click-through.
  for (let hop = 0; hop < 3 && initial.kind === "paused" &&
       /No application form|submit button|did not load/.test(initial.pending.text); hop++) {
    await dismissOverlays(page, deps)
    const clicked = await followApplyButton(page)
    if (!clicked) break
    deps.onEvent?.("diagnostic", "Apply button followed",
      "Clicked \"" + clicked + "\" to reach the application form.")
    await page.waitForTimeout(3_000)
    await dismissOverlays(page, deps)
    url = new URL(page.url())
    initial = await page.evaluate(inspect, { url: url.href, allowCaptcha: false })
    for (let w = 0; initial.kind === "paused" && initial.pending.kind === "review" && transient.test(initial.pending.text) && w < 20_000; w += 1_000) {
      await page.waitForTimeout(1_000)
      await dismissOverlays(page, deps)
      initial = await page.evaluate(inspect, { url: url.href, allowCaptcha: false })
    }
  }
  // White blank page: reload once and re-check before pausing
  // no-form (SPA shell whose API was slow/blocked renders on retry).
  if (stage === 1 && initial.kind === "paused" &&
      /No application form|did not load/.test(initial.pending.text) &&
      await page.evaluate(() =>
        (document.body?.innerText ?? "").trim().length < 20).catch(() => false)) {
    deps.onEvent?.("diagnostic", "Blank page reload",
      "The page opened blank (white screen); reloading once.")
    await page.reload({ waitUntil: "domcontentloaded", timeout: 30_000 }).catch(() => {})
    await page.waitForTimeout(3_000)
    await dismissOverlays(page, deps)
    url = new URL(page.url())
    initial = await page.evaluate(inspect, { url: url.href, allowCaptcha: false })
    for (let w = 0; initial.kind === "paused" && initial.pending.kind === "review" && transient.test(initial.pending.text) && w < 15_000; w += 1_000) {
      await page.waitForTimeout(1_000)
      await dismissOverlays(page, deps)
      initial = await page.evaluate(inspect, { url: url.href, allowCaptcha: false })
    }
    if (initial.kind === "paused" &&
        /No application form|did not load/.test(initial.pending.text)) {
      const clicked = await followApplyButton(page)
      if (clicked) {
        await page.waitForTimeout(3_000)
        url = new URL(page.url())
        initial = await page.evaluate(inspect, { url: url.href, allowCaptcha: false })
      }
    }
  }
  // Diagnostic thread event so a pause shows what the agent actually saw
  // (counts/title only, never field values).
  const seen = await page.evaluate(() => ({
    title: document.title.slice(0, 80),
    controls: document.querySelectorAll("input, textarea, select").length,
    forms: document.forms.length,
    email: document.querySelectorAll('input[type="email"], input[name*="email" i], input[id*="email" i], input[autocomplete="email"]').length,
    file: document.querySelectorAll('input[type="file"]').length,
    bodyChars: document.body?.innerText.length ?? 0,
  })).catch(() => null)
  if (seen) deps.onEvent?.("diagnostic", "Page check",
    `"${seen.title}" · ${seen.controls} controls · ${seen.forms} forms · ${seen.email} email · ${seen.file} file · ${seen.bodyChars} chars`)
  // Stuck recovery (1 Jan 2027): question/captcha/OTP/login ke alawa
  // kisi bhi reason se atke (cookie card, popup, form alag tareeke se
  // khula, button samajh na aaye) to screenshot + page text Gemini ko
  // jata hai - "job apply kar raha hai, ye aa raha hai, kaha click
  // karu ki hat jaye, form khul jaye, submit ho jaye" - aur agent
  // uski ek instruction follow karke dobara check karta hai. Max 2
  // koshish; captcha/OTP/login/question pause par kabhi nahi chalta.
  // Stop-flow loop (2 Jan 2027): jaha ruke screenshot tracker me,
  // screenshot+prompt+profile/resume Gemini ko, resolve ho to wapas
  // screenshot aur agent aage; data na mile to sawal user se.
  let geminiAsk: { text: string; type?: string; options?: string[] }[] = []
  for (let stuckTry = 0; stuckTry < 3 &&
       initial.kind === "paused" && initial.pending.kind === "review"; stuckTry++) {
    const moved = await stuckRecovery(page, {
      jobTitle: request.job.title,
      company: (request.job as { company?: string }).company ?? "",
      reason: initial.pending.text,
      facts: understandingFacts(request.profile,
        request.saved.filter(s => s.userId === request.profile.userId &&
          !protectedQuestion(s.question)), "email phone mobile"),
      onAskUser: qs => { geminiAsk = qs },
      onEvent: deps.onEvent,
    }).catch(() => false)
    if (!moved) break
    await dismissOverlays(page, deps)
    url = new URL(page.url())
    initial = await page.evaluate(inspect, { url: url.href, allowCaptcha: false })
    for (let w = 0; initial.kind === "paused" && initial.pending.kind === "review" &&
         transient.test(initial.pending.text) && w < 15_000; w += 1_000) {
      await page.waitForTimeout(1_000)
      await dismissOverlays(page, deps)
      initial = await page.evaluate(inspect, { url: url.href, allowCaptcha: false })
    }
  }
  if (initial.kind === "paused" && initial.pending.kind === "review" && geminiAsk.length)
    return { state: "paused", pending: { kind: "question",
      text: geminiAsk[0]!.text,
      ...(geminiAsk[0]!.type && { type: geminiAsk[0]!.type }),
      ...(geminiAsk[0]!.options && { options: geminiAsk[0]!.options }),
      questions: geminiAsk } } as const
  if (initial.kind === "paused") return { state: "paused", pending: initial.pending } as const
  if ((stage === 1 && !response?.ok()) || initial.kind !== "ready" ||
      await page.evaluate(receipt, url.origin)) {
    return { state: "failed", reason: "Application page unavailable or already contains a receipt." } as const
  }

  // SSR forms render before React hydrates; filling/uploading then is
  // silently discarded on hydration (resume state empty at submit).
  if (!deps.serveOffline) await page.waitForLoadState("networkidle", { timeout: 8_000 }).catch(() => {})
  const { profile, saved, job } = request
  // Gemini status + agent version are emitted at run() start, before
  // the browser opens, so no early pause can lose them.
  const personal = saved.filter(item => item.userId === profile.userId && !protectedQuestion(item.question))
  const values: string[] = []
  // Where each planned value came from, shown in the pre-submit check so
  // the user can see profile vs saved-answer vs resume per field.
  const sources: string[] = []
  // Collect EVERY unknown required question in one pass. Pausing on the
  // first one made the user answer, re-queue, restart the whole form
  // (resume re-upload included), then pause on the next question - 4-5
  // restarts for 4-5 questions. One pause asks them all at once.
  const unknowns: { text: string; options?: readonly string[]; type?: string }[] = []
  // Gemini field-understanding calls are capped per run (quota/cost).
  let understandCalls = 0
  const unknownIdx: number[] = []
  let upload: { name: string; mimeType: string; buffer: Buffer } | undefined
  // Per-field uploads: resume and cover letter are different files.
  const uploads = new Map<number, { name: string; mimeType: string; buffer: Buffer }>()
  // User instruction text overrides generation; a plain saved cover
  // letter answer belongs to a previous job and is never reused.
  const coverInstruction = latestInstruction(personal, job.company, job.title)?.raw
    ?? personal.find(item => /^instruction: cover letter$/i.test(item.question))?.value
  const savedCover = coverInstruction && /cover letter/i.test(coverInstruction)
    ? coverInstruction.replace(/^[^:]*cover letter[^:]*:\s*/i, "").trim() : undefined
  const generatedCover = savedCover && !/^skip$/i.test(savedCover) ? null
    : generateCoverLetter(profile, job)
  // User instruction -> Gemini with screenshot + profile/resume
  // (2 Jan 2027): pehle instruction sirf keyword-classify hoti thi,
  // Gemini tak screenshot/profile jata hi nahi tha aur wahi
  // screenshot wapas aa jata tha. Ab Gemini plan deta hai, tracker
  // me uska jawab dikhta hai, agent wahi bharta hai.
  const userInstruction = latestInstruction(personal, job.company, job.title)
  const instructionPlan = userInstruction && !/^skip$/i.test(userInstruction.raw.trim())
    ? await instructionGemini(page, {
        jobTitle: job.title, company: job.company ?? "",
        instruction: userInstruction.raw,
        fields: initial.form.fields.map(f => ({ text: f.text, type: f.type,
          ...(f.options && { options: f.options }) })),
        facts: understandingFacts(profile, personal, "email phone mobile"),
        onEvent: deps.onEvent }).catch(() => null)
    : null
  const geminiFills = new Map((instructionPlan?.fills ?? []).map(f => [f.field, f]))
  if (instructionPlan?.clicks.length) {
    for (const label of instructionPlan.clicks) {
      const clicked = await page.evaluate((wanted: string) => {
        const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
        const els = Array.from(document.querySelectorAll(
          "button, a, [role=button], input[type=button]"))
          .filter(el => { const r = el.getBoundingClientRect()
            return r.width > 0 && r.height > 0 })
        const text = (el: Element) => (((el as HTMLElement).innerText ||
          (el as HTMLInputElement).value || el.textContent || "")
          .replace(/\s+/g, " ").trim())
        const el = els.find(e => text(e) === wanted) ??
          els.find(e => norm(text(e)) === norm(wanted))
        if (!el) return ""
        el.scrollIntoView({ block: "center" })
        ;(el as HTMLElement).click()
        return text(el)
      }, label).catch(() => "")
      deps.onEvent?.("diagnostic", "Gemini ke kehne par click",
        clicked ? "\"" + clicked + "\" click kiya." :
          "\"" + label + "\" page par nahi mila, click nahi hua.")
      await page.waitForTimeout(1_000)
    }
    const again = await page.evaluate(inspect, { url: page.url(), allowCaptcha: false })
      .catch(() => null)
    if (again?.kind === "ready") initial = again
  }
  for (const [fieldIndex, field] of initial.form.fields.entries()) {
    const question = { text: field.text, ...(field.options && { options: field.options }) }
    if (field.type === "file") {
      const isResume = /\b(?:résumé|resume|cv)\b/i.test(field.text) && !/cover letter/i.test(field.text)
      if (!isResume) {
        if (/cover letter/i.test(field.text)) {
          // Cover letter present (required or not): never submit without
          // asking. Saved cover letter uploads as a text file; otherwise
          // same-page question - user writes the text or says skip
          // (skip only honoured when the field is optional). Live
          // Tailscale submitted with cover letter blank and board said
          // "Cover Letter is required" (30 Dec 2026).
          const coverText = savedCover && !/^skip$/i.test(savedCover) ? savedCover : generatedCover
          if (coverText && !acceptsFile(field.accept, "Cover_Letter.txt", "text/plain")) {
            if (!field.required) { values.push(""); sources.push("left blank (optional, .txt not accepted)"); continue }
            return { state: "paused", pending: { kind: "review", text:
              "The cover letter field only accepts " + field.accept +
              "; the agent's generated Cover_Letter.txt would be rejected. Nothing was submitted." } } as const
          }
          if (coverText) {
            uploads.set(fieldIndex, { name: "Cover_Letter.txt", mimeType: "text/plain",
              buffer: Buffer.from(coverText) })
            values.push("Cover_Letter.txt")
            sources.push(coverText === savedCover ? "your instruction" : "generated for this job from your profile")
            if (coverText !== savedCover) deps.onEvent?.("diagnostic", "Cover letter generated for this job",
              `${job.title}${(job as {company?:string}).company ? " at " + (job as {company?:string}).company : ""} - from your profile and resume, uploaded as Cover_Letter.txt`)
            continue
          }
          unknowns.push({ text: field.text + " — write your cover letter text, or write skip", type: field.type })
          unknownIdx.push(fieldIndex); values.push(""); sources.push("unknown"); continue
        }
        if (!field.required) { values.push(""); sources.push("left blank (optional)"); continue }
        return { state: "paused", pending: { kind: "review", text: "Provide the requested file: " + field.text } } as const
      }
      // Ashby renders a second unlabeled file control that also maps to
      // "Resume". Reuse the saved resume for it instead of pausing in a
      // loop asking for a file the profile already provided.
      if (upload && !acceptsFile(field.accept, upload.name, upload.mimeType))
        return { state: "paused", pending: { kind: "resume", text:
          "This resume field only accepts " + field.accept + "; your saved resume (" +
          upload.name + ") would be rejected. Nothing was submitted." } } as const
      if (upload) { uploads.set(fieldIndex, upload); values.push(upload.name); sources.push("your uploaded resume"); continue }
      const result = await deps.resume(profile.userId, job)
      if (!result.ok) return { state: "paused", pending: { kind: "resume", text: result.reason } } as const
      const { file } = result
      upload = { name: file.name, mimeType: file.mediaType,
        buffer: "path" in file ? await readFile(file.path) : Buffer.from(file.bytes) }
      if (!upload.buffer.length) return { state: "failed", reason: "Resume is empty." } as const
      if (!acceptsFile(field.accept, upload.name, upload.mimeType))
        return { state: "paused", pending: { kind: "resume", text:
          "This resume field only accepts " + field.accept + "; your saved resume (" +
          upload.name + ") would be rejected. Nothing was submitted." } } as const
      uploads.set(fieldIndex, upload)
      values.push(file.name); sources.push("your uploaded resume")
    } else if (/cover letter/i.test(field.text) &&
        ((savedCover && !/^skip$/i.test(savedCover)) || generatedCover)) {
      const coverText = savedCover && !/^skip$/i.test(savedCover) ? savedCover : generatedCover!
      values.push(coverText)
      sources.push(coverText === savedCover ? "your instruction" : "generated for this job from your profile")
      if (coverText !== savedCover) deps.onEvent?.("diagnostic", "Cover letter generated for this job",
        `${job.title} - from your profile and resume`)
    } else {
      // A placeholder-named field ("Select...") has no real question to
      // match a saved answer against; trusting one filled a guess and
      // died bare. Ask it exactly (with board options) instead.
      // No Passport = expiry ka sawal hi nahi banta (Mayank, 2 Jan
      // 2027). Zoho expiry box dikhata rehta hai; usme "No Passport"
      // bharna galat hai, khali chhodo aur required bhi mat mano.
      if (/passport/i.test(field.text) && /(expir|valid)/i.test(field.text) &&
          /^(?:no|no passport|none)$/i.test((profile.passportStatus ?? "").trim())) {
        field.required = false
        values.push(""); sources.push("left blank (no passport)"); continue
      }
      const weakLabel = /^(?:select|choose|please select|please choose|loading|please wait|processing)(?:\s+(?:an?\s+)?(?:option|one|value))?[.…]*$/i
        .test(field.text.trim()) ||
        /(?:rec[_-]?form|field|input|question)[_-]?\d{4,}|\d{6,}/i.test(field.text) ||
        /^board message$/i.test(field.text.trim())
      // Samajh na aaye to Gemini screenshot se field pehchane, phir
      // jawab profile/saved se bhare (Mayank, 1 Jan 2027). Label
      // garbage ho to pehle recovery, warna normal flow.
      if (weakLabel && field.required) {
        const recovered = await fieldLabelRecovery(page, {
          jobTitle: job.title, company: job.company ?? "",
          fieldType: field.type, options: field.options,
          onEvent: deps.onEvent }).catch(() => null)
        if (recovered) field.text = recovered
      }
      const stillWeak = /^(?:select|choose|please select|please choose|loading|please wait|processing)(?:\s+(?:an?\s+)?(?:option|one|value))?[.…]*$/i
        .test(field.text.trim()) ||
        /(?:rec[_-]?form|field|input|question)[_-]?\d{4,}|\d{6,}/i.test(field.text)
      let answer = stillWeak ? { kind: "input" as const }
        : await deps.answer(profile, personal, job,
            { text: field.text, ...(field.options && { options: field.options }) })
      let viaGemini = false
      if ((answer.kind === "input" || !answer.value.trim()) && field.required &&
          !protectedQuestion(field.text, field.type)) {
        // Field samajh na aaye ya jawab profile se match na ho to
        // Gemini screenshot + profile/resume facts dekh kar bataye
        // kya bharna hai (Mayank, 1 Jan 2027). Value sirf facts se
        // grounded ho tabhi bharta hai; warna user se puchte hain.
        if (understandCalls < 6) {
          understandCalls++
          const got = await fieldUnderstanding(page, {
            jobTitle: job.title, company: job.company ?? "",
            label: field.text, fieldType: field.type, options: field.options,
            facts: understandingFacts(profile, personal, field.text, field.type),
            onEvent: deps.onEvent }).catch(() => null)
          if (got) {
            field.text = got.label
            answer = { kind: "answer", value: got.value, source: "saved" }
            viaGemini = true
          }
        }
        if (!viaGemini && !stillWeak) {
          const g = await geminiAnswer(profile, personal, job,
            { text: field.text, ...(field.options && { options: field.options }), type: field.type }, deps)
          if (g) { answer = { kind: "answer", value: g, source: "saved" }; viaGemini = true; deps.onEvent?.("diagnostic", "Gemini mapped field", field.text) }
        }
      }
      // Gemini instruction plan wins for the fields it named: user
      // ne instruction di thi ki agent ko samajh nahi aa raha,
      // Gemini ne profile dekh kar bataya kidhar kya bharna hai.
      const planned = geminiFills.get(field.text)
      if (planned) {
        answer = { kind: "answer", value: planned.value, source: "saved" }
        viaGemini = true
      }
      const optionOk = !field.options || field.type === "combobox" ||
        (field.type === "checkbox" || field.type === "select-multiple"
          ? answer.kind === "answer" && (field.options!.includes(answer.value) ||
              // Sole Terms statement option + consent "Yes": tick it,
              // do not ask (Sisco Terms unticked, 2 Jan 2027).
              (field.options!.length === 1 &&
                /^(?:yes|true|agree|i agree)$/i.test(answer.value.trim())) ||
              answer.value.split(",").map(v => v.trim())
                .filter(Boolean).every(part => field.options!.includes(part)))
          : answer.kind === "answer" &&
            field.options.filter(option => option === answer.value).length === 1)
      if (answer.kind === "input" || !answer.value.trim() || !optionOk) {
        // Unknown optional fields are left blank; only required ones pause
        // the run to ask the user (tracker question + email notification).
        if (!field.required && !/cover letter/i.test(field.text)) { values.push(""); sources.push("left blank (optional)"); continue }
        unknowns.push(/cover letter/i.test(field.text)
          ? { text: field.text + " — write your cover letter text, or write skip", type: field.type }
          : { ...question, type: field.type })
        unknownIdx.push(fieldIndex); values.push(""); sources.push("unknown"); continue
      }
      values.push(normalizeFieldValue(field.type, answer.value, field.text))
      sources.push(viaGemini ? "mapped from your profile" : answer.source === "saved" ? "your saved answer" : "your profile")
    }
  }

  // Unknowns do NOT pause yet: known fields (resume included) fill
  // first on this page, then the agent waits on the same page for the
  // tracker answers and fills only the answered fields.
  // Fields user already answered this run: board flags them again
  // after submit -> never ask the same question again.
  const userAnsweredTexts = new Set<string>()
  const pausedQuestions = (qs: { text: string; options?: readonly string[]; type?: string }[]) =>
    ({ state: "paused", pending: {
      kind: "question", text: qs[0]!.text,
      ...(qs[0]!.options && { options: qs[0]!.options }),
      ...(qs[0]!.type && { type: qs[0]!.type }),
      // Always carry the full list (even one question) so the tracker
      // renders every question with its exact control type.
      questions: qs,
    } } as const)
  // A closed react-select combobox carries no options in inspect()
  // (reading the whole document once gave Yes/No questions the Phone
  // Country dial-code list). But the tracker question needs the exact
  // board options - "Yes" alone cannot pick between "Yes, I live in
  // the country" and "Yes, I am willing to relocate". Open only that
  // field's menu, read its visible options, close it again.
  const readComboboxOptions = async (field: (typeof initial.form.fields)[number]) => {
    if (field.options?.length) return [...field.options]
    if (field.type !== "combobox") return []
    const control = field.id ? page.locator(cssId(field.id))
      : page.locator(CONTROL_SELECTOR).nth(field.index)
    await control.scrollIntoViewIfNeeded().catch(() => {})
    await control.click({ timeout: 3_000 }).catch(() => {})
    if ((await control.getAttribute("aria-expanded").catch(() => null)) !== "true")
      await control.press("ArrowDown").catch(() => {})
    await page.waitForTimeout(600)
    const options = await page.evaluate(() =>
      Array.from(document.querySelectorAll('[role="option"], [role="listbox"] li, .select__option'))
        .filter(el => el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0)
        .map(el => el.textContent?.trim() ?? "").filter(Boolean)).catch(() => [])
    await control.press("Escape").catch(() => {})
    return [...new Set(options)].slice(0, 30)
  }
  type FillResult = { state: "paused"; pending: Pending } | { state: "failed"; reason: string }
  const askAndFill = async (qsIn: { text: string; options?: readonly string[]; type?: string }[],
      indices: number[]): Promise<FillResult | "answered" | null> => {
    if (qsIn.some(q => protectedQuestion(q.text, q.type)) || !deps.askUser) return null
    const qs = [...qsIn]
    for (const [k, fieldIdx] of indices.entries()) {
      if (qs[k]!.options?.length) continue
      const unique = await readComboboxOptions(initial.form.fields[fieldIdx]!)
      if (unique.length) qs[k] = { ...qs[k]!, options: unique }
    }
    await proofShot(page, deps, "Page while waiting for your answer",
      qs.map(q => q.text).join(" · "))
    deps.onEvent?.("waiting", "Waiting for your answer — the form is open on this page",
      qs.map(q => q.text).join(" · ") +
      "\nThe agent has filled the rest of the form and is waiting on this page. Once you answer, it will fill only this field; the form will not restart and the resume will not be uploaded again.")
    let pairs: { question: string; answer: string }[] | null = null
    try { pairs = await deps.askUser(qs) } catch { pairs = null }
    if (!pairs) return null
    const byQuestion = new Map(pairs.map(pair => [pair.question, pair.answer]))
    if (qs.some(q => !byQuestion.get(q.text)?.trim())) return null
    for (const [k, fieldIdx] of indices.entries()) {
      const field = initial.form.fields[fieldIdx]!
      const answer = byQuestion.get(qs[k]!.text)!.trim()
      if (/cover letter/i.test(field.text) && /^(skip|nahi|no|none)$/i.test(answer)) {
        if (field.required) return null // required cover letter cannot skip
        values[fieldIdx] = ""; sources[fieldIdx] = "skipped by you"; continue
      }
      if (field.type === "file" && /cover letter/i.test(field.text)) {
        uploads.set(fieldIdx, { name: "Cover_Letter.txt", mimeType: "text/plain",
          buffer: Buffer.from(answer) })
        values[fieldIdx] = "Cover_Letter.txt"
      } else values[fieldIdx] = normalizeFieldValue(field.type, answer, field.text)
      sources[fieldIdx] = "your answer (same page)"
    }
    deps.onEvent?.("answered", "Answer received — filling only that field",
      qs.map(q => q.text).join(" · "))
    const failure = await fillIndices(new Set(indices))
    if (!failure) qs.forEach(q => userAnsweredTexts.add(q.text))
    return failure ?? ("answered" as const)
  }

  // Resume first: Greenhouse parses the upload and overwrites/clears
  // name/email it cannot read, wiping values filled before it.
  const fillOrder = initial.form.fields.map((field, i) => ({ field, i }))
    .sort((a, b) => Number(b.field.type === "file") - Number(a.field.type === "file"))
  // Fill exactly the given field indices (null = every planned field).
  // Resume-from-question passes only the answered indices, so already
  // filled fields and the uploaded resume are never touched again.
  // Fields already re-asked with exact board options after a fill
  // failure; a second failure on the user's exact pick is a real
  // failure (with the question + options named), never a loop.
  const askedExact = new Set<number>()
  const autoRetried = new Set<number>()
  // Whole-form analysis first (Mayank, 30 Dec 2026): a field that
  // cannot be filled from profile/saved answers does NOT pause the run
  // on the spot. It is collected here, the rest of the form keeps
  // filling/analysing, and every guess-required question - unknown,
  // conditional, fill-failed - is asked together in ONE tracker pause
  // with its exact control (dropdown/radio/text). One-by-one asking
  // made the user answer, wait, answer again for the same form.
  const deferredAsk: { text: string; options?: readonly string[]; type?: string }[] = []
  const deferredIdx: number[] = []
  const deferAsk = (i: number, q: { text: string; options?: readonly string[]; type?: string }) => {
    if (deferredIdx.includes(i)) return
    deferredIdx.push(i); deferredAsk.push(q)
  }

  // Zoho Sisco live: mobile box had a US flag / +1 country selector
  // beside it, so the correct Indian 10-digit number read "Please
  // enter a valid Mobile" and came back as a question. When the
  // planned number is Indian, set the board's country selector to
  // India (+91) first - native select, intl-tel-input flag list, or
  // a Zoho-style flag dropdown - then fill the number.
  const setPhoneCountryIndia = async (control: ReturnType<Page["locator"]>) => {
    const done = await control.evaluate(el => {
      const scope = el.closest("div, td, li, fieldset")?.parentElement ?? el.parentElement
      // Zoho's country selector can sit outside the mobile box's own
      // wrapper (flag + code in a sibling cell), so a scoped search
      // found nothing and the number stayed on the US code. Fall
      // back to the whole document - a >5-option country list is
      // unmistakable.
      const selects = [...new Set([
        ...Array.from((scope ?? document).querySelectorAll("select")),
        ...Array.from(document.querySelectorAll("select"))])]
      for (const sel of selects) {
        const opt = Array.from(sel.options).find(o =>
          /india/i.test(o.label) || o.value === "IN" || o.value === "+91" || o.value === "91")
        const looksCountry = Array.from(sel.options).some(o =>
          /india|united states|\+91|\+1\b/i.test(o.label)) &&
          sel.options.length > 5
        if (opt && looksCountry) {
          sel.value = opt.value
          sel.dispatchEvent(new Event("input", { bubbles: true }))
          sel.dispatchEvent(new Event("change", { bubbles: true }))
          return "select:" + opt.label
        }
      }
      return ""
    }).catch(() => "")
    if (done) { deps.onEvent?.("diagnostic", "Phone country set", done); return }
    // Flag beside THIS mobile box first: a page-wide first flag can
    // be a language picker, and clicking it left mobile on +1
    // (Sisco live, 2 Jan 2027).
    const nearFlag = await control.evaluate(el => {
      let node: Element | null = el
      for (let depth = 0; depth < 5 && node?.parentElement; depth++) {
        node = node.parentElement
        const flag = node.querySelector(
          ".iti__selected-flag, .iti__selected-country, " +
          "[class*='flag' i][role='button'], [class*='country-code' i], " +
          "[class*='dial-code' i], div[class*='flag' i], span[class*='flag' i]")
        if (flag) {
          const text = (flag.textContent ?? "") + " " +
            (flag.getAttribute("title") ?? "") + " " +
            (flag.getAttribute("aria-label") ?? "")
          if (/india|\+91/i.test(text)) return "already-india"
          ;(flag as HTMLElement).click()
          return "clicked:" + text.replace(/\s+/g, " ").trim().slice(0, 60)
        }
        if (node.querySelectorAll("input, select, textarea").length > 3) break
      }
      return ""
    }).catch(() => "")
    if (nearFlag === "already-india") {
      deps.onEvent?.("diagnostic", "Phone country set", "India (+91) already selected")
      return
    }
    if (nearFlag.startsWith("clicked:")) {
      await page.waitForTimeout(500)
      const india = page.locator(
        "li[data-country-code='in'], li[data-dial-code='91'], " +
        "[role='option']:has-text('India'), li:has-text('India (+91)'), li:has-text('India'), " +
        "div:has-text('India (+91)'), span:has-text('India (+91)'), a:has-text('India (+91)')").first()
      if (await india.count().catch(() => 0)) {
        await india.click({ timeout: 3_000 }).catch(() => {})
        await page.waitForTimeout(300)
        deps.onEvent?.("diagnostic", "Phone country set",
          "India (+91) picked beside the mobile box (" + nearFlag.slice(8) + ")")
        return
      }
      await page.keyboard.press("Escape").catch(() => {})
      deps.onEvent?.("diagnostic", "Phone country check",
        "Country dropdown khula lekin India option nahi mila; number as-is bhara.")
      return
    }
    // Flag dropdown (intl-tel-input / Zoho): open it, pick India.
    const flag = page.locator(
      ".iti__selected-flag, .iti__selected-country, [class*='flag' i][role='button'], " +
      "[class*='country-code' i], [class*='dial-code' i], " +
      "div[class*='flag' i], span[class*='flag' i], img[class*='flag' i]").first()
    if (await flag.count().catch(() => 0)) {
      const shown = (await flag.innerText().catch(() => "")) +
        (await flag.getAttribute("title").catch(() => "") ?? "") +
        (await flag.getAttribute("aria-label").catch(() => "") ?? "")
      if (/india|\+91/i.test(shown)) return
      await flag.click({ timeout: 3_000 }).catch(() => {})
      await page.waitForTimeout(500)
      const india = page.locator(
        "li[data-country-code='in'], li[data-dial-code='91'], " +
        "[role='option']:has-text('India'), li:has-text('India (+91)'), li:has-text('India'), " +
        "div:has-text('India (+91)'), span:has-text('India (+91)'), a:has-text('India (+91)')").first()
      if (await india.count().catch(() => 0)) {
        await india.click({ timeout: 3_000 }).catch(() => {})
        await page.waitForTimeout(300)
        deps.onEvent?.("diagnostic", "Phone country set", "India (+91) picked in the flag dropdown")
      } else await page.keyboard.press("Escape").catch(() => {})
    } else {
      // No country selector found at all: say so in the tracker
      // instead of silently filling on whatever code the board
      // defaults to ("Please enter a valid Mobile", Sisco live).
      deps.onEvent?.("diagnostic", "Phone country check",
        "No country selector found beside the mobile box; number filled as-is.")
    }
  }
  const fillIndices = async (only: Set<number> | null): Promise<FillResult | null> => {
  await dismissOverlays(page, deps)
  const order = initial.form.fields.map((field, i) => ({ field, i }))
    .sort((a, b) => Number(b.field.type === "file") - Number(a.field.type === "file"))
  for (const { field, i } of order) {
    if (only && !only.has(i)) continue
    let check = await page.evaluate(inspect, { url: page.url(), form: initial.form, allowCaptcha: false })
    // A conditional field appearing mid-fill (visa type after
    // relocate=Yes) is not a pause: finish filling the planned
    // fields, then the conditional scan plans it into the same
    // one question batch. Captcha/login pauses still stop here.
    if (check.kind === "paused" && check.pending.kind === "question" &&
        !initial.form.fields.some(f => f.text === (check as {pending:{text:string}}).pending.text)) {
      const now = await page.evaluate(inspect, { url: page.url(), allowCaptcha: false })
        .catch(() => null)
      if (now?.kind === "ready") check = now
    }
    if (check.kind === "paused") return { state: "paused", pending: check.pending } as const
    if (!values[i]) continue
    // The DOM shifts while filling (intl-tel-input removes its search
    // box after a country pick, resume parsing inserts controls), so
    // the index captured at first inspect can point at the PREVIOUS
    // field by the time a later combobox fills - the agent cleared
    // Expected Compensation and typed "no" into it instead of opening
    // the other-offers menu. Re-inspect (already done above) and take
    // the fresh index for the same field text+type.
    const fresh = check.kind === "ready"
      ? check.form.fields.find(f => f.text === field.text && f.type === field.type)
      : undefined
    const controlId = fresh?.id ?? field.id
    const control = controlId
      ? page.locator(cssId(controlId))
      : page.locator(CONTROL_SELECTOR).nth(fresh?.index ?? field.index)
    try {
    if (field.type === "file") {
      // Re-upload of the same file fires no change event unless cleared
      // first - the board then never registers the retry upload.
      await control.evaluate(el => { (el as HTMLInputElement).value = "" }).catch(() => {})
      const fileToUpload = uploads.get(i) ?? upload!
      if (await control.count() === 0) {
        // Board already took the file and removed the input (Greenhouse
        // upload chip). Re-uploading is impossible and unnecessary when
        // the filename is shown; when it is not shown yet the pre-submit
        // check waits/pauses with the exact reason - never submit.
        deps.onEvent?.("diagnostic", "Upload control already replaced by the board",
          field.text + " " + fileToUpload.name)
      } else {
      await control.setInputFiles(fileToUpload);
      // Board uploads the file to object storage asynchronously and
      // Greenhouse removes the input, showing a progress bar then a
      // filename chip. Poll until the board UI shows the filename (or
      // the input still holds the file) instead of a fixed sleep:
      // submitting before registration said "Resume/CV is required".
      let registered = ""
      for (let waited = 0; waited < 30_000 && !registered; waited += 1_000) {
        const state = await page.evaluate(inspect, { url: page.url(), form: initial.form, allowCaptcha: false })
          .catch(() => null)
        if (state?.kind === "ready") {
          registered = state.uploads[field.text] ??
            Object.values(state.uploads).find(name => name === fileToUpload.name) ?? ""
          const at = state.form.fields.findIndex(f => f.text === field.text && f.type === "file")
          if (!registered && at >= 0 && state.values[at]) registered = state.values[at]!
          if (!registered && !state.uploading.includes(field.text) && waited >= 3_000) break
        }
        if (!registered) await page.waitForTimeout(1_000)
      }
      deps.onEvent?.("resume-uploaded",
        /cover letter/i.test(field.text) ? "Cover letter uploaded" : "Resume uploaded",
        field.text + " " + fileToUpload.name + (registered
          ? " — filename shown in the board UI: " + registered
          : " — filename not shown in the board UI yet")) } }
    else if (field.type === "radio" || field.type === "checkbox") {
      // Checkbox groups (skills, consent) can need several boxes; radio
      // exactly one. Custom-styled boards hide the real input, so a failed
      // check() falls back to clicking its label instead of failing.
      // A sole Terms/consent option is a full statement WITH commas:
      // splitting it on commas made every part a non-option, nothing
      // was checked, and "Terms & Conditions" came back as a tracker
      // question on Zoho Sisco live (1 Jan 2027, after the deploy).
      let wanted = field.type === "checkbox" && !field.options?.includes(values[i]!)
        ? values[i]!.split(",").map(s => s.trim()).filter(Boolean) : [values[i]!]
      // Consent/switch answer is Yes/true; the only option is the
      // statement itself ("I agree to..."). Pick that sole option.
      if (field.options?.length === 1 && wanted.length === 1 &&
          /^(?:yes|true|agree|i agree)$/i.test(wanted[0]!) &&
          !field.options.includes(wanted[0]!)) wanted = [field.options[0]!]
      // A lone consent checkbox often has an id but NO name
      // (cookie-gate fixture): input[name=""] matches nothing, so
      // fall back to the control index inspect() captured.
      const group = field.name
        ? page.locator(`input[name=${JSON.stringify(field.name)}]`)
        : page.locator(CONTROL_SELECTOR)
      let checked = 0
      for (const want of wanted) {
        if (field.custom) {
          // Div choice cards: click the exact role element with this
          // option text inside this question's group, verify aria-checked.
          const ok = await page.evaluate(({ type, want, group }) => {
            const els = Array.from(document.querySelectorAll(
              type === "radio" ? "[role=radio]" : "[role=checkbox], [role=switch]"))
            const el = els.find(e => {
              if ((e.textContent ?? "").replace(/\s+/g, " ").trim() !== want) return false
              const container = e.closest('[role="radiogroup"], [role="group"], fieldset')
              if (!group || !container) return true
              return container.getAttribute("aria-label") === group ||
                (container.querySelector("legend")?.textContent ?? "")
                  .replace(/\s+/g, " ").trim() === group
            })
            if (!el) return false
            if (el.getAttribute("aria-checked") !== "true") (el as HTMLElement).click()
            return el.getAttribute("aria-checked") === "true"
          }, { type: field.type, want, group: field.text }).catch(() => false)
          if (ok) checked++
          continue
        }
        const optionIndex = field.options?.indexOf(want) ?? -1
        if (optionIndex < 0) continue
        const box = field.name ? group.nth(optionIndex)
          : group.nth((fresh?.index ?? field.index) + optionIndex)
        try { await box.check({ timeout: 3_000 }) }
        catch {
          const id = await box.getAttribute("id").catch(() => null)
          const label = id ? page.locator(`label[for=${JSON.stringify(id)}]`) : null
          if (label && await label.count()) await label.first().click({ timeout: 3_000 }).catch(() => {})
          else await box.evaluate(el => (el as HTMLElement).click()).catch(() => {})
        }
        // Zoho Terms box (Sisco live) stayed unticked behind its
        // custom overlay and came back as a question. Last resort:
        // set checked + fire input/change/click so board state sees it.
        if (!await box.isChecked().catch(() => false))
          await box.evaluate(el => {
            const input = el as HTMLInputElement
            input.checked = true
            input.dispatchEvent(new Event("input", { bubbles: true }))
            input.dispatchEvent(new Event("change", { bubbles: true }))
            input.dispatchEvent(new MouseEvent("click", { bubbles: true }))
            if (!input.checked) input.checked = true
          }).catch(() => {})
        if (await box.isChecked().catch(() => false)) checked++
      }
      deps.onEvent?.("diagnostic", "Checkbox check",
        field.text + ": checked " + checked + " of " + wanted.length)
      if (!checked) throw new Error("no option checked: " + field.text)
    }
    else if (field.type === "combobox") {
      // React-select comboboxes (Greenhouse Phone — Country, skills) do not
      // filter on Playwright fill(): the controlled input reverts and the
      // option list never opens, so the known answer "failed to fill".
      // Type real keys, clear between search terms (appending terms
      // filtered the list to nothing), search the plain name first
      // ("India" matches "India (+91)"; "India +91" as a substring does
      // not), click only a normalized-exact visible option, and verify
      // the selection landed in the single/multi-value element.
      const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
      const tokens = (v: string) => norm(v).split(" ").filter(Boolean)
      const tokenSet = (v: string) => tokens(v).sort().join(" ")
      // Greenhouse phone-country shows the full "India (+91)" in the menu
      // but only the dial code "+91" (or only the name) as the selected
      // single-value. Requiring the full text back rejected a correct
      // pick and failed the run live after Task 44. A value whose tokens
      // are a non-empty subset of the wanted tokens (dial code alone,
      // name alone) is the same selection; a different country shares no
      // such subset ("91" is not in "united states 1", "india" is not in
      // "indonesia 62" as a whole token).
      const matches = (option: string, wanted: string) => {
        const o = tokens(option), w = tokens(wanted)
        if (!o.length || !w.length) return false
        return norm(option) === norm(wanted) || tokenSet(option) === tokenSet(wanted) ||
          norm(option).startsWith(norm(wanted) + " ") ||
          o.every(t => w.includes(t)) || w.every(t => o.includes(t))
      }
      const selectedText = () => control.evaluate(el => {
        // Real Greenhouse nesting: input sits in .select__input-container,
        // the chosen value in a SIBLING .select__single-value under
        // .select__value-container. closest("[class*='select']") stops at
        // the input container, which holds no value element, so a correct
        // pick read back empty and the run failed "Could not fill
        // required field: Phone — Country" live (Task 44). Climb ancestors
        // until the value element appears, but never past an ancestor
        // holding a second combobox (that would read another field).
        let node: Element | null = el
        for (let depth = 0; depth < 8 && node; depth++) {
          node = node.parentElement
          if (!node) break
          if (node.querySelectorAll('input[role="combobox"], input[aria-haspopup="listbox"]').length > 1) break
          const chips = Array.from(node.querySelectorAll(
            "[class*='multiValue' i], [class*='multi-value' i], [class*='singleValue' i], [class*='single-value' i]"))
            .map(n => n.textContent?.trim() ?? "").filter(Boolean)
          if (chips.length) return chips.join(", ")
        }
        return ""
      }).catch(() => "")
      // A saved/profile Yes/No is often not the board's option wording:
      // Tailscale "have you used Tailscale before?" offers "Yes, on my
      // personal devices." / "I haven't used it, but I'm excited to
      // learn more!" - no plain "No" option exists, so typing "No"
      // filtered the react-select menu to "No options" and the run
      // failed "no visible options" (30 Dec 2026). The same signature
      // hit Phone — Country live (wanted "India+91", no visible
      // options): typing first is fragile - a filter that matches
      // nothing, or a click landing before hydration/re-render, leaves
      // an empty menu. So: open the menu and pick from the unfiltered
      // list first, type only if that fails, and clear + re-read the
      // full list before giving up. Yes/No semantic picks must be
      // unique - three different "Yes, ..." options is a guess, not a
      // mapping, and stays unpicked.
      const semantic = (option: string, wanted: string) => {
        const w = norm(wanted)
        if (["no", "false", "never", "not yet", "none"].includes(w))
          return /^(?:no\b|not\b|never\b|none\b|i haven|haven'?t|have not|i have not|i don'?t|don'?t have)/i.test(option.trim())
        if (["yes", "true"].includes(w)) return /^yes\b/i.test(option.trim())
        return false
      }
      const pickOne = async (wanted: string): Promise<boolean> => {
        const alpha = wanted.replace(/\+?\d[\d\s-]*$/g, "").trim()
        const dial = wanted.match(/\+?\d[\d\s-]*$/)?.[0]?.trim()
        const searches = [...new Set([alpha, wanted, norm(wanted), dial,
          norm(wanted).split(" ").find(t => /[a-z]/.test(t)) ?? wanted].filter(Boolean) as string[])]
        const verified = async () => {
          const chosen = await selectedText()
          if (chosen && chosen.split(",").some(part =>
            matches(part, wanted) || semantic(part, wanted))) return true
          const typed = await control.inputValue().catch(() => "")
          // Typed search text alone is not a selection: only a full
          // value left in a closed combobox counts here. The dial-code/
          // name-only subset rule applies to the single-value element.
          return !!typed && (norm(typed) === norm(wanted) || tokenSet(typed) === tokenSet(wanted)) &&
            (await control.getAttribute("aria-expanded").catch(() => null)) !== "true"
        }
        let lastSeen = ""
        const visibleOptions = async () => {
          // Options render async after opening/typing; poll briefly.
          let visible: { index: number; text: string }[] = []
          for (let waited = 0; waited < 2_500 && !visible.length; waited += 250) {
            await page.waitForTimeout(250)
            visible = await page.evaluate(() =>
              Array.from(document.querySelectorAll('[role="option"], [role="listbox"] li, .select__option'))
                .map((el, index) => ({ index, text: el.textContent?.trim() ?? "",
                  shown: el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0 &&
                    getComputedStyle(el).visibility !== "hidden" }))
                .filter(o => o.shown && o.text)
                .map(({ index, text }) => ({ index, text }))).catch(() => [])
          }
          if (visible.length)
            lastSeen = visible.slice(0, 5).map(o => o.text).join(" | ")
          return visible
        }
        const findHit = (visible: { index: number; text: string }[]) => {
          // Exact/token-set first; subset (dial-code/name-only) next;
          // unique Yes/No semantic last. A plain Yes/No wanted value
          // must not subset-pick the first of several "Yes, ..." rows.
          const exact = visible.find(o => norm(o.text) === norm(wanted) ||
            tokenSet(o.text) === tokenSet(wanted))
          if (exact) return exact
          const yesNo = ["yes", "no", "true", "false"].includes(norm(wanted))
          if (!yesNo) {
            const subset = visible.find(o => matches(o.text, wanted))
            if (subset) return subset
          }
          const semanticHits = visible.filter(o => semantic(o.text, wanted))
          return semanticHits.length === 1 ? semanticHits[0] : undefined
        }
        const clickHit = async (hit: { index: number; text: string }) => {
          const option = page.locator('[role="option"], [role="listbox"] li, .select__option')
            .nth(hit.index)
          // React-select commits on mousedown; a plain click can be
          // intercepted by the menu overlay and silently do nothing.
          // Try click, force click, then a real mousedown+click on the
          // exact option element, verifying after each.
          await option.scrollIntoViewIfNeeded().catch(() => {})
          await option.click({ timeout: 3_000 }).catch(() => {})
          await page.waitForTimeout(300)
          if (await verified()) return true
          await option.click({ timeout: 3_000, force: true }).catch(() => {})
          await page.waitForTimeout(300)
          if (await verified()) return true
          await option.evaluate(el => {
            for (const type of ["mousedown", "mouseup", "click"])
              el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }))
          }).catch(() => {})
          await page.waitForTimeout(300)
          return verified()
        }
        const openMenu = async () => {
          await control.scrollIntoViewIfNeeded().catch(() => {})
          await control.click({ timeout: 3_000 }).catch(async () => {
            await control.evaluate(el => (el as HTMLElement).focus()).catch(() => {})
          })
          // A click intercepted by a sticky header/menu, or landing
          // before hydration/resume-parse re-render, can leave the
          // react-select menu closed. ArrowDown is react-select's
          // open-menu key; harmless if already open.
          if ((await control.getAttribute("aria-expanded").catch(() => null)) !== "true")
            await control.press("ArrowDown").catch(() => {})
        }
        // Unfiltered list first: no typing, so no filter-to-none and no
        // typed-text race. Country lists render every option in the DOM.
        await openMenu()
        {
          const hit = findHit(await visibleOptions())
          if (hit && await clickHit(hit)) return true
        }
        for (const term of searches) {
          await openMenu()
          await control.press("Control+A").catch(() => {})
          await control.press("Backspace").catch(() => {})
          await control.pressSequentially(term, { delay: 30 }).catch(() => {})
          await control.press("ArrowDown").catch(() => {})
          const visible = await visibleOptions()
          const hit = findHit(visible)
          if (hit && await clickHit(hit)) return true
          // Keyboard path (the documented Greenhouse recipe): type, then
          // ArrowDown+Enter - but only when the highlighted option is the
          // wanted one. Blind Enter could commit a wrong country, and a
          // plain "Yes" must not Enter-pick the first of several
          // different "Yes, ..." options (relocate: "Yes, I live in the
          // country" vs "Yes, I am willing to relocate" are different
          // answers - ambiguous stays for the pre-submit question pause).
          const highlighted = await page.evaluate(() => {
            const el = document.querySelector(
              '[role="option"][aria-selected="true"], .select__option--is-focused, [role="option"].focused')
            return el?.textContent?.trim() ?? ""
          }).catch(() => "")
          const yesNo = ["yes", "no", "true", "false"].includes(norm(wanted))
          const semanticUnique = visible.filter(o => semantic(o.text, wanted)).length === 1
          if (highlighted && (norm(highlighted) === norm(wanted) ||
              tokenSet(highlighted) === tokenSet(wanted) ||
              (!yesNo && matches(highlighted, wanted)) ||
              (semantic(highlighted, wanted) && semanticUnique))) {
            await control.press("Enter").catch(() => {})
            await page.waitForTimeout(300)
            if (await verified()) return true
          }
        }
        // Last resort: clear whatever search text filtered the menu to
        // nothing and re-read the full unfiltered list once more.
        await openMenu()
        await control.press("Control+A").catch(() => {})
        await control.press("Backspace").catch(() => {})
        await control.press("ArrowDown").catch(() => {})
        {
          const hit = findHit(await visibleOptions())
          if (hit && await clickHit(hit)) return true
        }
        if (!lastSeen) lastSeen = "no visible options"
        // Exact failure evidence in the tracker thread instead of a bare
        // field name: what options were visible and what value stuck.
        deps.onEvent?.("diagnostic", "Combobox check",
          field.text + ": wanted \"" + wanted + "\", saw [" + lastSeen +
          "], selected \"" + (await selectedText()) + "\", expanded=" +
          (await control.getAttribute("aria-expanded").catch(() => "?")) +
          ", typed=\"" + (await control.inputValue().catch(() => "?")) + "\"")
        return false
      }
      const value = values[i]!
      // Multi-select combobox (skills, "select the three factors", ...):
      // value parts that are board options are picked one by one. A
      // single pick on a select-three field fails board validation.
      const parts = value.split(",").map(s => s.trim()).filter(Boolean)
      const multi = parts.length > 1 &&
        (!field.options?.length || parts.filter(part =>
          field.options!.some(o => norm(o) === norm(part))).length >= 2)
      if (multi) {
        // Skills multi-select: pick each provided skill; boards that lack
        // one skill option must not lose the rest. Zero picked = failure.
        let pickedCount = 0
        for (const part of parts.slice(0, 12))
          if (await pickOne(part)) pickedCount++
        deps.onEvent?.("diagnostic", "Multi-select check",
          field.text + ": picked " + pickedCount + " of " + parts.length +
          ", selected \"" + (await selectedText()) + "\"")
        if (!pickedCount) throw new Error("no combobox option matched: " + field.text)
      } else if (!await pickOne(value)) {
        // Never fall back to the first option or blind Enter: a wrong
        // country/city is worse than an exact failure the user can retry.
        throw new Error("combobox option not selected: " + field.text)
      }
    }
    else if (field.type === "richtext") {
      // Contenteditable cover-letter/about box: click, clear, insert
      // text as real input events so the board's state updates.
      await control.scrollIntoViewIfNeeded().catch(() => {})
      await control.click({ timeout: 3_000 })
      await control.press("Control+A").catch(() => {})
      await page.keyboard.insertText(values[i]!)
      const shown = await control.evaluate(el => (el.textContent ?? "").trim()).catch(() => "")
      if (!shown) throw new Error("rich text did not register: " + field.text)
    }
    else if (field.type === "select-multiple") {
      await control.selectOption(values[i]!.split(",").map(v => v.trim())
        .filter(Boolean).map(label => ({ label })))
    }
    else if (field.options) {
      await control.selectOption({ label: values[i]! }).catch(async () => {
        const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
        const labels = await control.locator("option").allInnerTexts()
        const match = labels.find(l => norm(l) === norm(values[i]!))
        if (match) await control.selectOption({ label: match }); else throw new Error("option not found: " + field.text)
      })
      // Zoho dropdowns (Willing/Passport, Sisco live) can revert a
      // programmatic pick without a change event: verify the shown
      // option and re-set by value + dispatch if it fell back.
      const shownLabel = () => control.evaluate(el => {
        const sel = el as HTMLSelectElement
        return sel.selectedOptions[0]?.label ?? ""
      }).catch(() => "")
      const normS = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
      let shown = await shownLabel()
      // Zoho picklists can hide the native select behind a custom
      // dropdown: selectOption sets the hidden value but board state
      // stays "-None-" and validation asks Willing/Passport again.
      // The select can also stay technically "visible" under Zoho's
      // overlay, so visibility alone is not the test - a shown label
      // that is not the wanted value is. Click the visible trigger
      // and pick the exact option text like a user.
      if (!await control.isVisible().catch(() => true) ||
          normS(shown) !== normS(values[i]!)) {
        // Trigger can sit 2-3 wrappers up (Zoho picklist overlay),
        // not only in the immediate parent.
        const trigger = control.locator(
          "xpath=ancestor::*[position()<=3]").locator(
          "div, span, a, button").filter({ hasText: /-None-|select/i }).first()
        if (await trigger.count().catch(() => 0)) {
          await trigger.click({ timeout: 3_000 }).catch(() => {})
          await page.waitForTimeout(400)
          const opt = page.locator(
            "[role='option'], li, div, span, a")
            .filter({ hasText: new RegExp("^\\s*" +
              values[i]!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*$") })
            .last()
          if (await opt.count().catch(() => 0)) {
            await opt.click({ timeout: 3_000 }).catch(() => {})
            await page.waitForTimeout(300)
            deps.onEvent?.("diagnostic", "Custom dropdown pick",
              field.text + " = " + values[i]!)
          } else await page.keyboard.press("Escape").catch(() => {})
        }
      }
      shown = await shownLabel()
      if (normS(shown) !== normS(values[i]!))
        await control.evaluate((el, wanted) => {
          const sel = el as HTMLSelectElement
          const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
          const opt = Array.from(sel.options).find(o => norm(o.label) === norm(wanted))
          if (opt) {
            sel.value = opt.value
            sel.dispatchEvent(new Event("input", { bubbles: true }))
            sel.dispatchEvent(new Event("change", { bubbles: true }))
          }
        }, values[i]!).catch(() => {})
      // Exact landed value in the tracker: "Willing to Work Abroad"
      // kept coming back as a question with no evidence of what the
      // dropdown actually held after the fill (Sisco live, 2 Jan).
      deps.onEvent?.("diagnostic", "Dropdown check",
        field.text + ": wanted \"" + values[i]! + "\", shown \"" +
        (await shownLabel()) + "\"")
      // Shown still -None- = pick did not land (Willing/Passport,
      // Sisco live). Fail loudly into the exact-question path
      // instead of submitting empty and looping on validation.
      if (normS(await shownLabel()) !== normS(values[i]!))
        throw new Error("dropdown pick did not land: " + field.text +
          " shown \"" + (await shownLabel()) + "\"")
    }
    else {
      if ((field.type === "tel" || /mobile|phone/i.test(field.text)) &&
          /^[6-9]\d{9}$/.test(values[i]!.replace(/\D/g, "")))
        await setPhoneCountryIndia(control)
      await control.fill(values[i]!)
    }
    } catch (error) {
      deps.onEvent?.("diagnostic", "Fill error", field.text + ": " +
        ((error instanceof Error ? error.message.split("\n")[0] : String(error)) ?? "").slice(0, 160))
      // The answer is already known (saved/profile). Pausing to ask the
      // same question again loops forever: user re-answers, fill fails
      // identically. Retry once by typing, then fail with the exact field
      // so Retry/reporting shows a real error instead of a stuck question.
      let filled = false
      // Comboboxes already tried every search term above; typing the value
      // without selecting an option is not filled, it just looks filled.
      if (field.type !== "file" && field.type !== "radio" && field.type !== "checkbox" &&
          field.type !== "combobox" && field.type !== "richtext" && !field.options) {
        try {
          await control.click({ timeout: 3_000 })
          await control.pressSequentially(values[i]!, { delay: 10 })
          filled = true
        } catch { /* fall through */ }
      }
      if (!filled && field.required) {
        // Choice field whose planned/saved answer did not land (Robinhood
        // retry, 30 Dec 2026: bare "Failed - Could not fill required
        // field: Select...", no question, no options). Read the board's
        // exact options: a unique semantic match to the saved answer
        // fills automatically; otherwise ask the exact question with
        // the exact options in the tracker on this same page - never a
        // bare failure the user cannot act on.
        if (["combobox", "select-one", "select-multiple", "radio", "checkbox"].includes(field.type)) {
          const options = await readComboboxOptions(field)
          const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
          const wanted = norm(values[i]!)
          const matches = options.filter(option => {
            const o = norm(option)
            return o === wanted ||
              (/^(yes|no)$/.test(wanted) && o.startsWith(wanted + " ")) ||
              (wanted.length >= 3 && (o.includes(wanted) || wanted.includes(o)))
          })
          if (matches.length === 1 && matches[0] !== values[i] && !autoRetried.has(i)) {
            autoRetried.add(i)
            values[i] = matches[0]!
            sources[i] = "your saved answer (board wording)"
            const retry = await fillIndices(new Set([i]))
            if (!retry) continue
            return retry
          }
          const question = { text: field.text, type: field.type,
            ...(options.length && { options }) }
          if (!askedExact.has(i)) {
            // Collect, do not ask yet: remaining fields still fill and
            // conditional fields still appear; all questions go out
            // together after the whole form is analysed.
            askedExact.add(i)
            deferAsk(i, question)
            continue
          }
          return { state: "failed", reason: "Could not fill required field: " + field.text +
            (options.length ? " (options: " + options.join(" / ") + ")" : "") } as const
        }
        if (!askedExact.has(i)) {
          askedExact.add(i)
          deferAsk(i, { text: field.text, type: field.type,
            ...(field.options?.length && { options: field.options }) })
          continue
        }
        return { state: "failed", reason: "Could not fill required field: " + field.text } as const
      }
    }
  }
    return null
  }
  const initialFailure = await fillIndices(null)
  if (initialFailure) return initialFailure
  // Verification refill: async resume parsing can clear name/email
  // seconds after upload, after they were filled correctly. Re-check
  // plain text fields against the planned values and refill any that
  // were wiped, instead of pausing a form the agent itself filled.
  for (const { field, i } of fillOrder) {
    if (!values[i]) continue
    if (field.type === "file") {
      const fileUpload = uploads.get(i) ?? upload
      if (!fileUpload) continue
      const check = await page.evaluate(inspect, { url: page.url(), form: initial.form, allowCaptcha: false })
      if (check.kind !== "ready") break
      const at = check.form.fields.findIndex(f => f.text === field.text && f.type === "file")
      if (at < 0) continue
      const fresh = check.form.fields[at]!
      // Board UI must show the filename; input.files alone is not proof
      // the board registered the upload (S3 POST can fail silently).
      if (check.values[at] || check.uploads[field.text] ||
          Object.values(check.uploads).includes(fileUpload.name)) continue
      // Still uploading (progress bar, input replaced): re-uploading is
      // impossible; the pre-submit check waits for the filename.
      if (check.uploading.includes(field.text)) continue
      const control = fresh.id ? page.locator(cssId(fresh.id)) : page.locator(CONTROL_SELECTOR).nth(fresh.index)
      await control.setInputFiles(fileUpload).catch(() => {})
      if (!deps.serveOffline) await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {})
      await page.waitForTimeout(2_000)
      deps.onEvent?.("diagnostic", "Refilled field", field.text + " (file, filename not shown in the board UI)")
      continue
    }
    if (!["text","email","tel","url","number","textarea","search",
          "date","month","week","time","datetime-local","range"].includes(field.type)) continue
    const check = await page.evaluate(inspect, { url: page.url(), form: initial.form, allowCaptcha: false })
    if (check.kind !== "ready") break
    const fresh = check.form.fields.find(f => f.text === field.text && f.type === field.type)
    if (!fresh) continue
    const control = fresh.id ? page.locator(cssId(fresh.id)) : page.locator(CONTROL_SELECTOR).nth(fresh.index)
    const current = await control.inputValue().catch(() => "")
    const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
    const digits = (v: string) => v.replace(/\D/g, "")
    if (norm(current) === norm(values[i]!) ||
        (digits(current).length >= 7 && digits(current) === digits(values[i]!))) continue
    await control.fill(values[i]!).catch(async () => {
      await control.click({ timeout: 3_000 }).catch(() => {})
      await control.press("Control+A").catch(() => {})
      await control.pressSequentially(values[i]!, { delay: 10 }).catch(() => {})
    })
    deps.onEvent?.("diagnostic", "Refilled field", field.text)
  }
  let filled = values.filter(Boolean).length
  deps.onEvent?.("questions-filled", "Questions filled", filled + " of " + values.length + " fields")
  // Conditional fields appear only after earlier answers fill (e.g.
  // sponsorship Yes reveals visa type). Re-scan the whole form and
  // plan those too BEFORE asking anything, so they join the same one
  // question batch instead of surprising the user after submit.
  for (let scan = 0; scan < 3; scan++) {
    const now = await page.evaluate(inspect, { url: page.url(), allowCaptcha: false })
      .catch(() => null)
    if (now?.kind !== "ready") break
    // A conditional field may already be in the initial scan as
    // hidden/optional (visa type behind relocate=Yes): it only
    // becomes required after the earlier answer fills, so excluding
    // every already-seen field missed it and it paused alone after
    // submit. Re-plan it at its existing index instead.
    const fresh = now.form.fields.filter((f, at) => {
      // A select still showing its placeholder ("Choose"/"-None-")
      // is empty, however inspect() reads the selected label.
      if (!f.required || (now.values[at] &&
        !/^(?:choose|select|-none-|please select)[.…]*$/i.test(now.values[at]!.trim()))) return false
      const oldAt = initial.form.fields.findIndex(old =>
        old.text === f.text && old.type === f.type)
      return oldAt < 0 || (!values[oldAt] && !unknownIdx.includes(oldAt) &&
        !deferredIdx.includes(oldAt))
    })
    if (!fresh.length) break
    const fillNow: number[] = []
    for (const field of fresh) {
      const oldAt = initial.form.fields.findIndex(old =>
        old.text === field.text && old.type === field.type)
      const at = oldAt >= 0 ? oldAt : initial.form.fields.length
      if (oldAt >= 0) initial.form.fields[at] = field
      else { initial.form.fields.push(field); values.push(""); sources.push("unknown") }
      if (field.type === "file") {
        if (/\b(?:résumé|resume|cv)\b/i.test(field.text) && upload) {
          uploads.set(at, upload); values[at] = upload.name
          sources[at] = "your uploaded resume"; fillNow.push(at)
        } else if (/cover letter/i.test(field.text) && generatedCover) {
          uploads.set(at, { name: "Cover_Letter.txt", mimeType: "text/plain",
            buffer: Buffer.from(generatedCover) })
          values[at] = "Cover_Letter.txt"; sources[at] = "generated for this job from your profile"
          fillNow.push(at)
        } else { unknowns.push({ text: field.text, type: field.type }); unknownIdx.push(at) }
        continue
      }
      const question = { text: field.text, ...(field.options && { options: field.options }) }
      let answer = await deps.answer(profile, personal, job, question)
      if ((answer.kind === "input" || !answer.value.trim()) &&
          !protectedQuestion(field.text, field.type)) {
        if (understandCalls < 6) {
          understandCalls++
          const got = await fieldUnderstanding(page, {
            jobTitle: job.title, company: job.company ?? "",
            label: field.text, fieldType: field.type, options: field.options,
            facts: understandingFacts(profile, personal, field.text, field.type),
            onEvent: deps.onEvent }).catch(() => null)
          if (got) { field.text = got.label; answer = { kind: "answer", value: got.value, source: "saved" } }
        }
        if (answer.kind === "input" || !answer.value.trim()) {
          const g = await geminiAnswer(profile, personal, job, { ...question, type: field.type }, deps)
          if (g) answer = { kind: "answer", value: g, source: "saved" }
        }
      }
      const optionOk = !field.options || field.type === "combobox" ||
        (answer.kind === "answer" && field.options.includes(answer.value))
      if (answer.kind === "input" || !answer.value.trim() || !optionOk) {
        unknowns.push({ ...question, type: field.type }); unknownIdx.push(at)
      } else {
        values[at] = normalizeFieldValue(field.type, answer.value, field.text)
        sources[at] = answer.source === "saved" ? "your saved answer" : "your profile"
        fillNow.push(at)
      }
    }
    deps.onEvent?.("diagnostic", "Conditional fields found",
      fresh.map(f => f.text).join(" · "))
    if (fillNow.length) {
      const failure = await fillIndices(new Set(fillNow))
      if (failure) return failure
    }
  }
  // ONE pause for every guess-required question on the whole form:
  // planning unknowns + conditional unknowns + fill failures, each
  // with its exact control type and board options.
  const allAsk = [...unknowns]
  const allIdx = [...unknownIdx]
  deferredAsk.forEach((q, k) => {
    if (!allIdx.includes(deferredIdx[k]!)) { allAsk.push(q); allIdx.push(deferredIdx[k]!) }
  })
  if (allAsk.length) {
    deps.onEvent?.("diagnostic", "All questions together",
      allAsk.length + " question(s) need your answer: " +
      allAsk.map(q => q.text).join(" · "))
    const failure = await askAndFill(allAsk, allIdx)
    if (failure && failure !== "answered") return failure
    if (failure !== "answered") return pausedQuestions(allAsk)
    filled = values.filter(Boolean).length
  }
  // Stop-flow loop for every later stop (2 Jan 2027): screenshot
  // tracker me, screenshot+prompt+profile/resume Gemini ko, grounded
  // fills agent bhare, resolve screenshot, aage. Data na mile to
  // Gemini ke sawal user se (askAndFill same page / paused question).
  let stopAsk: { text: string; type?: string; options?: string[] }[] = []
  const geminiStop = (reason: string) => stuckRecovery(page, {
    jobTitle: request.job.title,
    company: (request.job as { company?: string }).company ?? "",
    reason,
    facts: understandingFacts(profile, personal, "email phone mobile"),
    fields: initial.form.fields.map(f => ({ text: f.text, type: f.type,
      ...(f.options && { options: f.options }) })),
    applyFills: async fills => {
      const indices: number[] = []
      for (const fill of fills) {
        const at = initial.form.fields.findIndex(f => f.text === fill.field)
        if (at < 0) continue
        values[at] = normalizeFieldValue(initial.form.fields[at]!.type, fill.value, fill.field)
        sources[at] = "Gemini ne profile/resume se bataya (" + fill.factKey + ")"
        indices.push(at)
      }
      if (!indices.length) return false
      return !(await fillIndices(new Set(indices)))
    },
    onAskUser: qs => { stopAsk = qs },
    onEvent: deps.onEvent,
  }).catch(() => false)
  // Pre-submit check: read every field back from the live form and record
  // exactly what is on it (value + where it came from) in the tracker, so
  // "agent ne kya bhara" is proof, not a claim. A required field whose
  // form value does not match the planned answer stops the run BEFORE
  // submit instead of submitting wrong/blank data.
  for (let checkAttempt = 0; ; checkAttempt++) {
  const verify = await page.evaluate(inspect, { url: page.url(), form: initial.form, allowCaptcha: false })
    .catch(() => null)
  if (verify?.kind === "paused" && verify.pending.kind === "review" && checkAttempt < 3 &&
      await geminiStop(verify.pending.text)) {
    await dismissOverlays(page, deps)
    continue
  }
  if (verify?.kind === "paused" && verify.pending.kind === "review" && stopAsk.length) {
    // Jawab bharne ke baad wahi sawal dobara nahi (2 Jan 2027):
    // jo field user pehle hi answer kar chuka, Gemini use phir
    // askUser me de to hata do; sab purane hon to exact review pause.
    const fresh = stopAsk.filter(q =>
      !allAsk.some(a => a.text === q.text))
    if (fresh.length) return pausedQuestions(fresh)
    return { state: "paused", pending: { kind: "review",
      text: verify.pending.text + " Your earlier answer was already filled; the same question will not be asked again. Nothing was submitted." } } as const
  }
  if (verify?.kind === "paused") return { state: "paused", pending: verify.pending } as const
  if (verify?.kind === "ready") {
    const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
    const digits = (v: string) => v.replace(/\D/g, "")
    const same = (shown: string, planned: string, type: string) => {
      if (shown === planned || norm(shown) === norm(planned)) return true
      if (digits(shown).length >= 7 && digits(shown) === digits(planned)) return true
      if ((type === "combobox" || type === "checkbox" || type === "select-multiple") && shown) {
        // Whole-value Yes/No semantic first: the option text itself can
        // contain commas, so the split below would break it apart.
        const whole = norm(planned)
        if ((["no", "false", "never", "not yet", "none"].includes(whole) &&
              /^(?:no\b|not\b|never\b|none\b|i haven|haven t|have not|i have not|i don t|don t have)/.test(norm(shown))) ||
            (["yes", "true"].includes(whole) && /^yes\b/.test(norm(shown)) &&
              !/^yes\b.*\b(?:live|based|located)\b/.test(norm(shown))))
          return true
        const subset = (a: string, b: string) => {
          const at = a.split(" ").filter(Boolean), bt = b.split(" ").filter(Boolean)
          return at.length > 0 && at.every(t => bt.includes(t))
        }
        const chosen = shown.split(",").map(norm).filter(Boolean)
        const wanted = planned.split(",").map(norm).filter(Boolean)
        // Board Yes/No wording: planned "No" correctly shows as
        // "I haven't used it, but I'm excited to learn more!" - the
        // comma split leaves "i haven t used it" as the first part.
        const semantic = (part: string, w: string) =>
          (["no", "false", "never", "not yet", "none"].includes(w) &&
            /^(?:no\b|not\b|never\b|none\b|i haven|haven t|have not|i have not|i don t|don t have)/.test(part)) ||
          (["yes", "true"].includes(w) && part === "yes" && chosen.length === 1)
        return chosen.length > 0 && chosen.every(part =>
          wanted.some(w => w === part || subset(part, w) || subset(w, part) || semantic(part, w)))
      }
      return false
    }
    const lines: string[] = []
    const bad: { text: string; type: string; i: number; options?: readonly string[] }[] = []
    let verified = 0
    initial.form.fields.forEach((field, i) => {
      const planned = values[i]!
      const at = verify.form.fields.findIndex(f => f.text === field.text && f.type === field.type)
      // Greenhouse removes the file input after upload and shows a
      // filename chip instead: that chip is the board-UI proof.
      const shown = (at >= 0 ? verify.values[at]! : "") ||
        (field.type === "file" ? verify.uploads[field.text] ??
          Object.values(verify.uploads).find(name => name === planned) ?? "" : "")
      const short = (v: string) => v.length > 60 ? v.slice(0, 57) + "…" : v
      if (!planned) {
        // Missing-data check (Mayank, 30 Dec 2026): every required
        // field/file/question not provided or not verified is listed
        // and asked together on the same page. Never submit with a
        // required anything missing - CV ho ya koi bhi field.
        if (field.required) {
          lines.push("✗ " + field.text + " — required, not provided")
          bad.push({ text: field.text, type: field.type, i, ...(field.options && { options: field.options }) })
        } else lines.push("○ " + field.text + " — left blank (optional)")
        return
      }
      // File fields verify against the board UI filename. The old rule
      // counted every planned upload verified even when the board never
      // registered it - pre-submit said 18/18, submit said "Resume/CV
      // is required" + "Cover Letter is required" (Tailscale live).
      if (field.type === "file") {
        if (shown && (norm(shown) === norm(planned) || norm(shown).includes(norm(planned).split(" ")[0]!))) {
          verified++
          lines.push("✓ " + field.text + " = " + short(shown) + " (" + sources[i] + ") — shown in the board UI")
        } else {
          lines.push("✗ " + field.text + " — planned \"" + short(planned) +
            "\", board UI shows \"" + short(shown || "(blank)") + "\"")
          bad.push({ text: field.text, type: field.type, i, ...(field.options && { options: field.options }) })
        }
        return
      }
      if (same(shown, planned, field.type)) {
        verified++
        lines.push("✓ " + field.text + " = " + short(shown || planned) + " (" + sources[i] + ")")
      } else {
        lines.push("✗ " + field.text + " — planned \"" + short(planned) +
          "\", form shows \"" + short(shown || "(blank)") + "\"")
        if (field.required) bad.push({ text: field.text, type: field.type, i, ...(field.options && { options: field.options }) })
      }
    })
    deps.onEvent?.("check",
      "Pre-submit check — " + verified + "/" + filled + " filled fields verified on the form",
      lines.join("\n"))
    if (bad.length) {
      deps.onEvent?.("check",
        "Missing data — the following is not provided/verified, so it will not be submitted",
        bad.map(f => "✗ " + f.text).join("\n") +
        "\nProvide everything together in the tracker; the agent will fill only these fields on this page.")
      // A mismatched required field (e.g. profile "₹6-10 LPA" in a numeric
      // salary box) must pause as a QUESTION for that exact field, so the
      // tracker answer saves against the field and the retry uses it. The
      // old "review" pause showed an answer box the server then rejected
      // (batch answers only accepted kind "question") - dead button.
      const askable = bad.filter(f => f.type !== "file")
      const badFiles = bad.filter(f => f.type === "file")
      if (badFiles.length && checkAttempt < 4) {
        // Upload still in progress (progress bar, no filename yet): wait
        // on the same page and re-check. The input is gone, so a
        // re-upload attempt would only fail on a missing control.
        if (badFiles.some(f => verify.uploading.includes(f.text))) {
          deps.onEvent?.("check", "Waiting for the board to register the upload",
            badFiles.map(f => f.text).join("; ") +
            " — the board is still uploading; nothing will be submitted until the filename is shown.")
          await page.waitForTimeout(5_000)
          continue
        }
        // Board did not register the upload: re-upload only that file
        // on the same page and re-check. Never submit unverified.
        if (checkAttempt < 2) {
          const failure = await fillIndices(new Set(badFiles.map(f => f.i)))
          if (failure) return failure
          continue
        }
      }
      if (badFiles.length) return { state: "paused", pending: { kind: "resume", text:
        "The file upload did not register in the board UI: " + badFiles.map(f => f.text).join("; ") +
        ". Nothing was submitted. Check the file on the official form, then resume the agent." } } as const
      if (askable.length === bad.length) {
        // Board-side overwrite (Zoho resume autofill put the phone
        // number into Current Location after pre-submit verified
        // 11/11, live 2 Jan 2027): the planned value is already
        // known, so refill exactly those fields once and re-check
        // before asking the user anything.
        if (checkAttempt < 1 && askable.every(f => values[f.i])) {
          deps.onEvent?.("check", "Board changed a filled value — refilling planned answer",
            askable.map(f => f.text + " = " + values[f.i]).join("; "))
          const failure = await fillIndices(new Set(askable.map(f => f.i)))
          if (failure) return failure
          continue
        }
        // Same-page wait for the exact mismatched field(s); only those
        // refill, then the check re-runs on the same page.
        if (checkAttempt < 2) {
          const qs = askable.map(f => ({ text: f.text, type: f.type, ...(f.options && { options: f.options }) }))
          const failure = await askAndFill(qs, askable.map(f => f.i))
          if (failure && failure !== "answered") return failure
          if (failure === "answered") continue
        }
        return pausedQuestions(askable.map(f => ({ text: f.text, type: f.type, ...(f.options && { options: f.options }) })))
      }
      return { state: "paused", pending: { kind: "review", text:
        "Pre-submit check failed, nothing was submitted. Form value does not match for: " +
        bad.map(f => f.text).join("; ") } } as const
    }
  }
  break
  }
  // Multi-step wizard: this step is filled and verified, no submit
  // yet, a Next/Continue button is showing. Click it and plan the
  // next step on the same page (stage cap 6; a step that never
  // advances pauses exactly instead of looping). Nothing is
  // submitted by a Next click.
  if (initial.form.nextStep) {
    if (stage >= 6) return { state: "paused", pending: { kind: "review",
      text: "This multi-step form did not reach a final submit step after " +
        stage + " steps. Nothing was submitted." } } as const
    await dismissOverlays(page, deps)
    const clicked = await page.evaluate(() => {
      const els = Array.from(document.querySelectorAll(
        "button, input[type=button], input[type=submit], [role=button], a"))
        .filter(el => { const r = el.getBoundingClientRect()
          return r.width > 0 && r.height > 0 })
      const el = els.find(e => /^(?:next|continue|save (?:and|&) continue|continue application|continue to (?:next step|application)|next step|proceed|proceed to apply)$/i
        .test(((e as HTMLElement).innerText || (e as HTMLInputElement).value ||
          e.textContent || "").replace(/\s+/g, " ").trim()))
      if (el) { (el as HTMLElement).click(); return true }
      return false
    }).catch(() => false)
    if (!clicked && await geminiStop(
        "Multi-step form step " + stage + " is filled but the Next/Continue button was not found.")) {
      await dismissOverlays(page, deps)
      return prepare(page, new URL(page.url()), request, deps, stage + 1)
    }
    if (!clicked) return { state: "paused", pending: { kind: "review",
      text: "Identify the Next button on this multi-step form. Nothing was submitted." } } as const
    deps.onEvent?.("diagnostic", "Multi-step form — step " + stage + " done",
      "Clicked Next; planning step " + (stage + 1) + " on the same page. Nothing submitted yet.")
    await page.waitForTimeout(1_500)
    return prepare(page, new URL(page.url()), request, deps, stage + 1)
  }
  return { state: "ready", form: initial.form, values, upload, url: new URL(page.url()),
    // Post-submit validation questions also resume on the same page:
    // fill only the answered field(s), never the whole form again.
    refillPlanned: async (indices: number[]) =>
      !(await fillIndices(new Set(indices))),
    fillAnswered: async (qs: { text: string; options?: readonly string[]; type?: string }[]) => {
      const indices = qs.map(q => initial.form.fields.findIndex(f => f.text === q.text))
      if (indices.some(i => i < 0)) return null
      const failure = await askAndFill(qs, indices)
      if (failure !== "answered") return null
      return indices
    }, userAnsweredTexts } as const
}

function browserEnv() {
  const { DATABASE_URL, GEMINI_API_KEY, AGENT_WORKER_SECRET, ...env } = process.env
  return env
}

export function restrictTabs(context: Pick<BrowserContext, "on">, page: Page) {
  context.on("page", extra => { if (extra !== page) void extra.close().catch(() => {}) })
  return page.addInitScript(() => { window.open = () => null })
}

async function run(request: Application, depsIn: Dependencies, url: URL): Promise<Outcome> {
  let ownedBrowser: Browser | undefined
  let context: BrowserContext | undefined
  let pageRef: Page | undefined
  let shots = 0
  let lastShotAt = 0
  const deps: Dependencies = { ...depsIn, onEvent: (step, label, detail, screenshot) => {
    if (step === "screenshot" && screenshot) { shots++; lastShotAt = Date.now() }
    depsIn.onEvent?.(step, label, detail, screenshot)
  } }
  // Agent version + Gemini status FIRST, before the browser opens:
  // the Zoho Sisco run kept asking the same 4 questions on 2 Jan 2027
  // with no "Gemini API check" line at all, and there was no way to
  // tell from the tracker whether Railway was even running the pushed
  // fix or an older deploy. The commit the host built from is now in
  // every run's thread, and the Gemini line cannot be lost to an
  // early pause before the form is ready.
  const agentCommit = (process.env.RAILWAY_GIT_COMMIT_SHA ||
    process.env.GIT_COMMIT_SHA || "").slice(0, 7)
  deps.onEvent?.("diagnostic", "Agent version",
    agentCommit ? "Agent host is running commit " + agentCommit + "."
      : "Agent host did not report its commit (RAILWAY_GIT_COMMIT_SHA unset).")
  deps.onEvent?.("diagnostic", "Gemini API check",
    process.env.GEMINI_API_KEY
      ? "GEMINI_API_KEY is set on the agent host (model " +
        (geminiModelName(process.env.GEMINI_MODEL)) +
        "); Gemini is called when a field is not understood or the agent gets stuck."
      : "GEMINI_API_KEY is not set on the agent host, so Gemini cannot be called. " +
        "Set it on Railway and redeploy; deterministic profile/saved answers still run.")
  // Every outcome leaves screenshot proof: submitted, not submitted
  // (captcha/login/otp/question), failed and unconfirmed alike. Paths
  // that already shot the page (post-submit) are not shot twice.
  const finish = async (outcome: Outcome): Promise<Outcome> => {
    // Screenshot wherever the agent stops (31 Dec 2026: "jha bhi ruke
    // wha ss ana chahiye"): a paused/failed/unconfirmed stop always
    // shots the page it stopped on, even if an earlier stage already
    // shot a different page. Only a shot taken seconds ago of this
    // same stop (captcha/post-submit paths shot right before finish)
    // is not duplicated.
    // Submit ke baad ka screenshot hamesha (1 Jan 2027): success par
    // bhi fresh post-submit shot — an earlier waiting-question shot
    // must not suppress it. Only a shot seconds ago of this same
    // final page (post-submit paths) is not duplicated.
    // Stop screenshot kabhi purane screenshot se dabega nahi
    // (2 Jan 2027: "agent stop huwa to ss nhi aya"): paused/failed/
    // unconfirmed par hamesha fresh shot, chahe seconds pehle koi
    // aur screenshot gaya ho. Submitted par bhi fresh, sirf wahi
    // final page seconds pehle shot hua ho to duplicate nahi.
    if (pageRef && (outcome.state !== "submitted" ||
        !shots || Date.now() - lastShotAt > 15_000)) {
      const kind = outcome.state === "paused" ? outcome.pending.kind : outcome.state
      const label = outcome.state === "submitted"
        ? "Screenshot proof — page after submit"
        : kind === "captcha" ? "Page where the agent stopped (CAPTCHA)"
        : kind === "login" ? "Page where the agent stopped (login or signup)"
        : kind === "otp" ? "Page where the agent stopped (security code)"
        : kind === "question" ? "Page where the agent stopped (question for you)"
        : outcome.state === "failed" ? "Page where the agent stopped (failed)"
        : outcome.state === "unconfirmed" ? "Page after submit (no confirmation found)"
        : "Page where the agent stopped"
      const detail = outcome.state === "paused" ? outcome.pending.text
        : outcome.state === "submitted" ? outcome.confirmation : outcome.reason
      await proofShot(pageRef, deps, label, detail)
    }
    return outcome
  }
  let attempted = false
  const uncertain = { state: "unconfirmed", reason: "Submission attempted without a verified receipt." } as const
  let stage = "opening an isolated browser context"
  try {
    const { getBrowser, serveOffline } = deps
    const browser = getBrowser ? await getBrowser() : await chromium.launch({ env: browserEnv(), args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"] })
    if (!getBrowser) ownedBrowser = browser
    context = await browser.newContext({ serviceWorkers: "block", offline: !!serveOffline })
    context.setDefaultTimeout(10_000)
    await context.routeWebSocket("**/*", socket => socket.close())
    await context.route("**/*", async route => {
      const req = route.request()
      // Ashby is a cross-origin SPA: its JS loads from other Ashby origins
      // and the posting/form data itself is fetched with a POST to an
      // Ashby API origin. Blocking non-GETs before submit therefore left
      // a blank page that never rendered a form, however long we waited;
      // the submit POST is cross-origin too. Allow Ashby-to-Ashby traffic
      // on an Ashby board; elsewhere reads anywhere, writes only to the
      // board origin and only after the submit boundary.
      const target = new URL(req.url())
      const boardDomain = (host: string) =>
        host.match(/(ashbyhq\.com|lever\.co|greenhouse\.io|smartrecruiters\.com|recruitee\.com|workable\.com|headcountlabs\.com)$/i)?.[1]?.toLowerCase()
      // Writes stay on the SAME board family as the official form (Ashby API
      // for an Ashby form), never to a different board or third party.
      const sameBoard = !!boardDomain(url.hostname) && boardDomain(url.hostname) === boardDomain(target.hostname)
      const captchaSvc = /(^|\.)(google\.com|gstatic\.com|hcaptcha\.com|cloudflare\.com)$/i.test(target.hostname)
      // Resume uploads go to board-owned object storage (Greenhouse
      // posts the file to its S3 bucket before submit). Aborting that
      // POST left "Resume/CV is required" at submit despite the upload.
      const uploadSvc = isUploadService(target.hostname)
      let frameHost = ""
      try { frameHost = new URL(req.frame()?.url() ?? "").hostname } catch {}
      const sameSite = !!frameHost &&
        registrableDomain(frameHost) === registrableDomain(target.hostname)
      if (!sameBoard && !sameSite && !captchaSvc && !uploadSvc && req.method() !== "GET") return route.abort()
      if (captchaSvc && req.method() !== "GET" && !attempted) {
        // invisible captcha token fetch is part of rendering; allow it
      }
      if (deps.blockRequest && await deps.blockRequest(route).catch(() => false))
        return route.abort()
      if (serveOffline) return serveOffline(route)
      // Real browser XHR for object-storage uploads: progress events
      // fire and the board registers the filename (see isUploadService).
      if (uploadSvc) return route.continue()
      // Playwright's continue() follows redirects without routing each hop.
      try {
        const response = await route.fetch({ maxRedirects: 0, timeout: uploadSvc ? 60_000 : 15_000 })
        if (response.status() >= 300 && response.status() < 400) {
          const loc = response.headers()["location"] ?? ""
          const dest = loc ? new URL(loc, req.url()) : null
          if (dest && boardDomain(dest.hostname) && boardDomain(dest.hostname) === boardDomain(url.hostname))
            await route.fulfill({ response })
          else await route.abort()
        } else await route.fulfill({ response })
      } catch {
        // Aborting the main document navigation is what surfaced as
        // page.goto net::ERR_FAILED. A same-board document GET may load
        // directly; inspect() still verifies the final URL is the form.
        const isDocument = req.resourceType() === "document" && req.method() === "GET" && sameBoard
        if (isDocument && !serveOffline) await route.continue().catch(() => route.abort().catch(() => {}))
        else await route.abort().catch(() => {})
      }
    })
    stage = "loading or filling the application form"
    const page = await context.newPage()
    pageRef = page
    await restrictTabs(context, page)
    // Submit network proof: record only the submit request's method,
    // path, status and sanitized classification (see classifySubmitResponse).
    const submitNetwork: SubmitNetwork[] = []
    let capturingSubmit = false
    page.on("request", req => {
      if (!capturingSubmit || !isSubmitRequest(req.method(), req.url())) return
      let path = ""
      try { path = new URL(req.url()).pathname } catch {}
      submitNetwork.push({ method: req.method(), path, verdict: "unclear",
        reason: "Submit request sent to the board; waiting for its response." })
    })
    page.on("response", response => {
      if (!capturingSubmit) return
      const req = response.request()
      if (!isSubmitRequest(req.method(), req.url())) return
      let path = ""
      try { path = new URL(req.url()).pathname } catch {}
      const entry = submitNetwork.find(n => n.method === req.method() &&
        n.path === path && n.status === undefined && !n.failure) ??
        { method: req.method(), path, verdict: "unclear" as const,
          reason: "Reading board response." }
      entry.status = response.status()
      if (!submitNetwork.includes(entry)) submitNetwork.push(entry)
      void response.text().then(body => {
        const c = classifySubmitResponse(response.status(),
          response.headers()["content-type"] ?? "", body,
          response.headers()["location"] ?? "")
        entry.verdict = c.verdict; entry.reason = c.reason
      }).catch(() => {
        const c = classifySubmitResponse(response.status(), "", "",
          response.headers()["location"] ?? "")
        entry.verdict = c.verdict; entry.reason = c.reason
      })
    })
    page.on("requestfailed", req => {
      if (!capturingSubmit || !isSubmitRequest(req.method(), req.url())) return
      let path = ""
      try { path = new URL(req.url()).pathname } catch {}
      const failure = sanitizeBoardText(req.failure()?.errorText ?? "request failed")
      const entry = submitNetwork.find(n => n.method === req.method() &&
        n.path === path && n.status === undefined && !n.failure)
      const reason = "Submit request never reached the board (" + failure + "), so nothing was submitted by this click."
      if (entry) { entry.failure = failure; entry.verdict = "not_submitted"; entry.reason = reason }
      else submitNetwork.push({ method: req.method(), path, failure,
        verdict: "not_submitted", reason })
    })
    const networkSummary = () => submitNetwork.length
      ? submitNetwork.map(n => n.method + " " + n.path + " -> " +
          (n.status ?? n.failure ?? "no response") + " [" + n.verdict.replace("_", " ") + "] " + n.reason).join("\n")
      : "No submit request was captured after the click - the board never received a submit (client-side validation or the click did not trigger the form)."
    const frameText = async () => {
      const parts: string[] = []
      for (const frame of page.frames()) {
        const text = await frame.evaluate(() =>
          (document.body?.innerText ?? "").slice(0, 20000)).catch(() => "")
        if (text) parts.push(text)
      }
      return parts.join("\n")
    }

    const instruction = latestInstruction(request.saved.filter(s => s.userId === request.profile.userId),
      request.job.company, request.job.title)
    if (instruction) await interpretInstruction(instruction, deps)
    const prepared = await prepare(page, url, request, deps)
    if (prepared.state !== "ready") return await finish(prepared)
    if (await page.evaluate(receipt, prepared.url.origin)) {
      return await finish({ state: "failed", reason: "Receipt visible before submission." })
    }
    // CAPTCHA on the filled form: monitor first (captcha-monitor.ts,
    // 1 Jan 2027). Informational screenshot (not an approval
    // request), same filled session stays open polling for a
    // self-clear/token, Gemini classifies workflow state from page
    // text only. Cleared -> auto-resume and submit from this page.
    // Still visible -> pause exactly as before: user opens the
    // official form from the tracker (extension/bookmarklet fills
    // it), solves the CAPTCHA there and submits. The agent never
    // solves a CAPTCHA itself. Nothing was submitted either way yet.
    const captchaProbe = async (): Promise<CaptchaSignals> => {
      const challengeText = await page.evaluate(expandedCaptchaChallenge).catch(() => null) ??
        await page.evaluate(inspect, { url: prepared.url.href, form: prepared.form, values: prepared.values, click: false, allowCaptcha: false })
          .then(r => r.kind === "paused" && r.pending.kind === "captcha" ? r.pending.text : null)
          .catch(() => null)
      const token = await page.evaluate(captchaTokenState)
        .catch(() => ({ present: false, filled: false }))
      return { challengeText, tokenPresent: token.present,
        tokenFilled: token.filled, pageText: (await frameText()).slice(0, 6000) }
    }
    const preSignals = await captchaProbe()
    if (preSignals.challengeText) {
      const preCaptcha = preSignals.challengeText
      await page.evaluate(captchaChallengeView, true).catch(() => {})
      const monitor = await monitorCaptcha(preSignals, {
        probe: captchaProbe,
        screenshot: (label, detail) => proofShot(page, deps, instruction?.screenshotAgain
          ? "CAPTCHA screenshot again \u2014 as you asked, Verify not clicked" : label, detail),
        onEvent: deps.onEvent,
        config: { ...captchaMonitorConfig(), ...deps.captchaMonitor },
      })
      if (monitor.resumed) {
        deps.onEvent?.("check", "CAPTCHA cleared \u2014 resuming on the same filled form",
          "Verification cleared after " + monitor.waitedMs + "ms (" + monitor.polls +
          " polls); submitting from this page, form not restarted.")
      } else {
        deps.onEvent?.("check", "CAPTCHA appeared \u2014 agent stopped, nothing submitted",
          "Board said: \"" + preCaptcha + "\"\nMonitored the same page for " +
          monitor.waitedMs + "ms (" + monitor.polls + " polls); challenge still visible.\n" +
          "Open the official form from the tracker, solve the CAPTCHA there and submit yourself.")
        return await finish({ state: "paused", pending: { kind: "captcha", text:
          "CAPTCHA appeared on the filled form, so the agent stopped and nothing was submitted. Open the official form from the tracker, solve the CAPTCHA there and submit yourself."
          + (instruction ? " " + instructionNote(instruction) : "") } } as const)
      }
    }
    // From this boundary even a lost browser connection could mean a successful click.
    attempted = true
    let confirmation: string | undefined
    let codePrompt = false
    let captchaError: string | null = null
    let aiRead: ConfirmationRead | null = null
    let aiProof = false
    // Board validation edge case: submit is clicked, the board does not
    // submit and instead points out a missing/wrong field. That is not
    // "unconfirmed" - refill exactly those fields (format-fixed from the
    // planned answer, e.g. "₹6-10 LPA" -> 6 in a numeric box, a bare
    // domain -> https:// in a URL box, a value the board cleared) and
    // submit again, at most twice. A field the agent cannot fix from
    // provided data pauses as a question for that exact field, so the
    // saved answer is used on retry. Captcha errors never resubmit.
    const normField = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
    const fixValue = (planned: string, type: string, message: string) => {
      let v = planned.trim()
      if (type === "number" || /valid number|numeric|only numbers|digits only/i.test(message)) {
        const nums = v.replace(/,/g, "").match(/\d+(?:\.\d+)?/g)
        if (nums) v = nums[0]!
        const min = message.match(/at least\s*([\d,.]+)/i)
        if (min && Number(v) < Number(min[1]!.replace(/,/g, ""))) v = min[1]!.replace(/,/g, "")
        const max = message.match(/at most\s*([\d,.]+)(?!\s*characters)/i)
        if (max && Number(v) > Number(max[1]!.replace(/,/g, ""))) v = max[1]!.replace(/,/g, "")
      }
      if (type === "url" && v && !/^https?:\/\//i.test(v)) v = "https://" + v
      if (type === "tel") {
        const digits = v.replace(/\D/g, "")
        v = /^91[6-9]\d{9}$/.test(digits) ? digits.slice(2)
          : /^0[6-9]\d{9}$/.test(digits) ? digits.slice(1) : digits
      }
      if (/salary|ctc|compensation/i.test(message) || /valid (?:salary|number|amount)/i.test(message)) {
        const lpa = v.replace(/,/g, "").match(/(\d+(?:\.\d+)?)(?:\s*[-–]\s*\d+(?:\.\d+)?)?\s*(?:lpa|lakhs?)/i)
        const n = v.replace(/,/g, "").match(/\d+(?:\.\d+)?/)
        if (lpa) v = String(Math.round(Number(lpa[1]) * 100000))
        else if (n) v = n[0]
      }
      if (type === "email") v = v.toLowerCase()
      const maxChars = message.match(/at most\s*(\d+)\s*characters/i)
      if (maxChars) v = v.slice(0, Number(maxChars[1]))
      return v
    }
    const refilledOnce = new Map<string, number>()
    const askedPostSubmit = new Set<string>()
    // Fields the user already answered on this page: board flags
    // them again -> exact review pause, never the same question
    // again (2 Jan 2027: "jawab fill baad bhi wahi na aaye").
    const userAnswered = new Set<string>(prepared.userAnsweredTexts)
    let fieldErrors: Awaited<ReturnType<typeof validationErrors>> = []
    let codeAsked = false
    let codeEntered = false
    submitLoop:
    for (let attempt = 0; attempt < 5; attempt++) {
      deps.onEvent?.("submitting", codeEntered ? "Submitting with your security code"
        : attempt ? "Resubmitting after fixing field errors" : "Submitting application")
      capturingSubmit = true
      // After the user-entered security code was filled on this same
      // page, only the confirmation wait runs again - never
      // re-inspect (code boxes would pause as OTP), never refill.
      const result = codeEntered ? { kind: "codeSubmitted" as const }
        : await page.evaluate(inspect, {
          url: prepared.url.href, form: prepared.form, values: prepared.values, click: false,
          allowCaptcha: false,
        })
      if (result.kind === "paused" && result.pending.kind === "review" &&
          /correct any invalid fields/.test(result.pending.text) && attempt < 4) {
        // Final inspect found a value the board changed after
        // pre-submit (phone inside Current Location, Zoho live):
        // refill the planned answer for exactly those fields on
        // this page and re-inspect, instead of pausing as review.
        const badIdx = prepared.form.fields
          .map((f, i) => ({ f, i }))
          .filter(({ f, i }) => prepared.values[i] &&
            result.pending.text.includes(f.text + " (got"))
          .map(({ i }) => i)
        if (badIdx.length && await prepared.refillPlanned(badIdx).catch(() => false)) {
          deps.onEvent?.("check", "Board changed a filled value — refilled planned answer",
            badIdx.map(i => prepared.form.fields[i]!.text + " = " +
              prepared.values[i]).join("; "))
          await page.waitForTimeout(500)
          continue
        }
      }
      if (result.kind === "paused") return await finish({ state: "paused", pending: result.pending })
      if (result.kind === "readyToSubmit") {
        // REAL trusted click, not synthetic el.click(): Lever's JS
        // btn-submit handler (invisible captcha execute, then submit)
        // ignored the untrusted click on Hevo live 30 Dec 2026 -
        // pre-submit 10/10, "submit clicked", no request captured,
        // form still open. Scroll it into view, click like a user;
        // mouse-centre, then synthetic, only if the real click fails.
        const button = page.locator("[data-jobsmith-submit='1']").first()
        await button.scrollIntoViewIfNeeded({ timeout: 5_000 }).catch(() => {})
        let clickHow = "real click"
        try {
          await button.click({ timeout: 5_000 })
        } catch {
          const box = await button.boundingBox().catch(() => null)
          if (box) {
            clickHow = "mouse click"
            await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
              .catch(() => { clickHow = "mouse click failed" })
          } else clickHow = "click target not visible"
          if (clickHow !== "mouse click") {
            await button.evaluate(el => (el as HTMLElement).click()).catch(() => {})
            clickHow += " + synthetic click"
          }
        }
        deps.onEvent?.("diagnostic", "Submit click",
          clickHow + " on \"" + result.submitText + "\"")
      }
      // Wait for proof, an emailed security-code prompt, field errors the
      // board points out, or an explicit failure. 30s, not 10s: the submit
      // navigation itself goes through the route guard's fetch (15s
      // timeout), so a slow board confirmation (Greenhouse /confirmation)
      // could still be loading when a 10s wait gave up (NICE, 30 Dec 2026).
      const aiCheck = async () => {
        const snap = await page.evaluate(() => ({
          text: document.body?.innerText ?? "",
          formFields: document.querySelectorAll("input, textarea, select").length,
          submitButton: Array.from(document.querySelectorAll("button, input[type=submit]"))
            .some(el => /submit|apply/i.test((el as HTMLElement).innerText ?? (el as HTMLInputElement).value ?? "")),
        })).catch(() => null)
        if (!snap) return aiRead
        let path = ""
        try { path = new URL(page.url()).pathname } catch {}
        const alerts = await page.evaluate(pageAlerts).catch(() => [])
        aiRead = await geminiConfirmation(request.job,
          [snap.text, await frameText()].join("\n"), path,
          { ...snap, network: networkSummary(), alerts: alerts.join(" | ") }, deps)
        if (aiRead) deps.onEvent?.("diagnostic", "Gemini read the page after submit",
          "verdict=" + aiRead.verdict + (aiRead.evidence ? " evidence=\"" + aiRead.evidence + "\"" : "") +
          (aiRead.reason ? " reason=\"" + aiRead.reason + "\"" : ""))
        if (aiRead?.verdict === "submitted") { confirmation = aiRead.evidence; aiProof = true }
        return aiRead
      }
      const startedAt = Date.now()
      let aiEarlyChecked = false
      let fallbackAt = 0
      fieldErrors = []
      for (const deadline = Date.now() + 30_000; Date.now() < deadline;) {
        // A board can show its code gate on a confirmation URL.
        codePrompt = await page.evaluate(securityCodePrompt, prepared.url.origin).catch(() => false)
        const visibleText = await frameText()
        if (!codePrompt) codePrompt = securityCodeText(visibleText)
        if (codePrompt) break
        captchaError = captchaSubmitError(visibleText) ??
          await page.evaluate(expandedCaptchaChallenge).catch(() => null)
        if (captchaError) break
        confirmation = await page.evaluate(receipt, prepared.url.origin).catch(() => undefined)
        // Confirmation can render inside an embedded board iframe.
        if (!confirmation) for (const frame of page.frames()) {
          if (frame === page.mainFrame()) continue
          confirmation = await frame.evaluate(receipt, prepared.url.origin).catch(() => undefined)
          if (confirmation) break
        }
        if (confirmation) break
        const net = submitNetwork[submitNetwork.length - 1]
        // Network-accepted is proof, but let the board's own
        // confirmation wording win if the page repaints in time.
        if (net?.verdict === "not_submitted" && /CAPTCHA/i.test(net.reason)) {
          captchaError = net.reason; break
        }
        if (net?.verdict === "not_submitted" && /security code/i.test(net.reason)) {
          codePrompt = true; break
        }
        const failed = await page.evaluate(() =>
          /application not submitted|submission failed|failed to submit/i
            .test(document.body?.innerText ?? "")).catch(() => false)
        if (failed) break
        // Give the board a moment to answer, then read the fields it
        // points out. Errors on the still-open form mean NOT submitted,
        // so act on them instead of waiting out the confirmation window.
        if (Date.now() - startedAt >= 1_500) {
          const errors = await page.evaluate(validationErrors).catch(() => [])
          if (errors.some(e => protectedQuestion(e.label) && !/captcha|password/i.test(e.label))) {
            codePrompt = true; break
          }
          if (errors.some(e => /password/i.test(e.label)))
            return await finish({ state: "paused", pending: { kind: "login", text: "Complete login only on the official form." } })
          const captchaField = errors.find(e => /captcha/i.test(e.label + " " + e.message))
          if (captchaField) { captchaError = captchaField.message; break }
          if (errors.length) { fieldErrors = errors; break }
          const netLate = submitNetwork[submitNetwork.length - 1]
          if (netLate?.verdict === "not_submitted") break
        }
        // No request, no error, no confirmation after the real click:
        // the JS handler may be bound to the form submit event, or an
        // invisible captcha is still executing. Wait for its token
        // (up to 15s), then fire form.requestSubmit() once - only
        // while nothing was captured, so it cannot duplicate.
        if (!fallbackAt && !submitNetwork.length &&
            Date.now() - startedAt >= 6_000) {
          const token = await page.evaluate(captchaTokenState)
            .catch(() => ({ present: false, filled: false }))
          if (!token.present || token.filled || Date.now() - startedAt >= 15_000) {
            fallbackAt = Date.now()
            const how = await page.evaluate(requestSubmitFallback)
              .catch(() => "requestSubmit fallback could not run")
            deps.onEvent?.("diagnostic", "Submit fallback",
              "Real click sent no request; " + how +
              (token.present ? " (captcha token " + (token.filled ? "filled" : "still empty") + ")" : ""))
          }
        }
        // Fallback also produced nothing: definite not-submitted,
        // stop waiting out the window and say exactly that below.
        if (fallbackAt && !submitNetwork.length &&
            Date.now() - fallbackAt >= 5_000) break
        // One early AI read once the board had time to answer; a proof
        // quote ends the wait, anything else keeps polling to 30s.
        if (!aiEarlyChecked && Date.now() - startedAt >= 6_000) {
          aiEarlyChecked = true
          aiRead = await aiCheck()
          if (confirmation) break
        }
        await page.waitForTimeout(500)
      }
      // Emailed security code (Greenhouse 8 boxes): keep THIS page
      // open, ask for the code in the tracker, fill the boxes here
      // and submit again - the form never restarts and the resume is
      // never re-uploaded. The code is used once, never stored.
      if (!confirmation && codePrompt && !codeAsked && deps.askUser) {
        codeAsked = true
        await proofShot(page, deps,
          "Security code screenshot — enter the code from your email",
          "The board emailed a security code; enter it in the tracker field.")
        deps.onEvent?.("waiting",
          "Waiting for your security code — the form is open on this page",
          "The board sent a security code to your email (check spam too). " +
          "Enter it in the tracker field; the agent will fill it on this same page and submit. " +
          "This is a security code step, not a CAPTCHA.")
        let pairs: { question: string; answer: string }[] | null = null
        try {
          pairs = await deps.askUser([{ text: "Security code from your email",
            type: "security-code" }])
        } catch { pairs = null }
        const code = pairs?.[0]?.answer?.trim() ?? ""
        if (code) {
          const filled = await page.evaluate(enterSecurityCode, code).catch(() => 0)
          if (filled > 0) {
            deps.onEvent?.("answered", "Security code received — filling it on this page",
              "Filled " + filled + " code box" + (filled === 1 ? "" : "es") + " and submitting.")
            const submit = page.locator(
              "button[type=submit], input[type=submit], button").filter(
              { hasText: /submit|verify|confirm|continue/i }).first()
            await submit.click({ timeout: 5_000 }).catch(async () => {
              await page.evaluate(() => {
                const el = Array.from(document.querySelectorAll(
                  "button, input[type=submit]")).find(e =>
                  /submit|verify|confirm|continue/i.test(
                    (e as HTMLElement).innerText || (e as HTMLInputElement).value || ""))
                ;(el as HTMLElement | undefined)?.click()
              }).catch(() => {})
            })
            codePrompt = false
            captchaError = null
            codeEntered = true
            await page.waitForTimeout(1_000)
            continue
          }
          deps.onEvent?.("diagnostic", "Security code field not found",
            "The code could not be filled on this page; pausing with the exact reason.")
        }
      }
      // Board said not-submitted but pointed at no field the agent could
      // read (Greenhouse react-select dropdowns, Robinhood live 30 Dec
      // 2026): rescan the still-open form for required fields showing
      // empty and ask those exact questions - dropdown in the tracker
      // with the board's own options - on this same page, then resubmit.
      // Never a free-text "give the agent an instruction" for a field
      // the board itself can name.
      if (!confirmation && !codePrompt && !captchaError && !fieldErrors.length &&
          attempt < 4 &&
          (submitNetwork[submitNetwork.length - 1]?.verdict === "not_submitted" ||
           aiRead?.verdict === "not_submitted" ||
           (fallbackAt && !submitNetwork.length))) {
        const fresh = await page.evaluate(inspect, {
          url: page.url(), form: prepared.form, allowCaptcha: false,
        }).catch(() => null)
        if (fresh?.kind === "ready") {
          const ask = fresh.form.fields.flatMap((field, i) => {
            const shown = fresh.values[i] ?? ""
            const plannedAt = prepared.form.fields.findIndex(f =>
              f.text === field.text && f.type === field.type)
            const planned = plannedAt >= 0 ? prepared.values[plannedAt]! : ""
            if (!field.required || field.type === "file" || shown.trim() ||
                askedPostSubmit.has(field.text)) return []
            // A planned answer that never showed is a fill failure, not
            // a question: only ask when nothing was planned for it.
            if (planned.trim()) return []
            return [{ text: field.text, type: field.type,
              ...(field.options?.length && { options: field.options }) }]
          })
          if (ask.length) {
            ask.forEach(q => askedPostSubmit.add(q.text))
            deps.onEvent?.("check",
              "Submit check — NOT submitted, board left required fields empty",
              ask.map(q => "✗ " + q.text).join("\n") +
              "\nAsking these exact questions in the tracker; the form stays open on this page.")
            const filledIdx = await prepared.fillAnswered(ask).catch(() => null)
            if (filledIdx) { ask.forEach(q => userAnswered.add(q.text))
              await page.waitForTimeout(500); continue }
            await proofShot(page, deps, "Page after submit (required fields empty)", ask[0]!.text)
            return await finish({ state: "paused", pending: {
              kind: "question",
              text: "Not submitted — " + ask.map(q => q.text).join(" + ") + " required. " + ask[0]!.text,
              ...(ask[0]!.options && { options: ask[0]!.options }),
              ...(ask[0]!.type && { type: ask[0]!.type }),
              questions: ask,
            } } as const)
          }
        }
      }
      if (confirmation || codePrompt || captchaError || !fieldErrors.length) break
      // Plan refills for exactly the flagged fields.
      const refills: { i: number; candidate: string; label: string; message: string }[] = []
      const unfixable: { text: string; options?: readonly string[]; type?: string }[] = []
      for (const error of fieldErrors) {
        const i = prepared.form.fields.findIndex(f =>
          (error.id && f.id === error.id) ||
          (error.name && f.name === error.name) ||
          normField(f.text) === normField(error.label) ||
          normField(error.label).includes(normField(f.text)) ||
          normField(f.text).includes(normField(error.label)))
        if (i < 0) {
          // Internal ids / "Board message" are never tracker questions.
          const label = error.label.replace(/\*+$/, "").trim()
          if (!/(?:rec[_-]?form|field|input|question)[_-]?\d{4,}|\d{6,}/i.test(label) &&
              !/^board message$/i.test(label) &&
              !/^highlighted fields$/i.test(label) &&
              !/^(?:loading|please wait|processing)[.…]*$/i.test(label))
            unfixable.push({ text: label })
          continue
        }
        const field = prepared.form.fields[i]!
        let planned = prepared.values[i]!
        if (!planned) {
          // Board flagged a field the plan left empty (Mobile/Willing/
          // Passport/Terms, Sisco live 2 Jan 2027): profile/saved data
          // answers it here instead of turning it into a user question.
          const derived = await deps.answer(request.profile,
            request.saved.filter(item => item.userId === request.profile.userId),
            request.job, { text: field.text, options: field.options }).catch(() => null)
          if (derived?.kind === "answer") planned = derived.value
        }
        if (!planned) {
          unfixable.push({ text: field.text, type: field.type, ...(field.options && { options: field.options }) })
          continue
        }
        const candidate = field.type === "file" ? planned : fixValue(planned, field.type, error.message)
        // Shape guard: a phone-shaped candidate can never refill a
        // location/city/address field (and vice versa junk shapes),
        // whatever the board error label matched.
        if (/(?:location|city|address)/i.test(field.text) &&
            /^\+?[\d\s-]{7,}$/.test(candidate.trim())) {
          unfixable.push({ text: field.text, type: field.type, ...(field.options && { options: field.options }) })
          continue
        }
        if ((refilledOnce.get(field.text) ?? 0) >= 2 && candidate === planned) {
          unfixable.push({ text: field.text, type: field.type, ...(field.options && { options: field.options }) })
          continue
        }
        refills.push({ i, candidate, label: field.text, message: error.message })
      }
      const errorLines = fieldErrors.map(e => "✗ " + e.label + " — board said: " + e.message)
      if (!refills.length || attempt === 4) {
        // Board clearly did not submit and the agent cannot fix the field
        // from provided data: ask about that exact field instead of
        // reporting unconfirmed. The saved answer drives the retry.
        const askAll: { text: string; options?: readonly string[]; type?: string }[] = unfixable.length ? unfixable
          : refills.map(r => ({ text: r.label }))
        const ask = askAll.filter(q => !userAnswered.has(q.text))
        if (!ask.length) {
          await proofShot(page, deps, "Page after submit (field errors)", askAll[0]!.text)
          return await finish({ state: "paused", pending: { kind: "review",
            text: "Not submitted — board still rejects " +
              askAll.map(q => q.text).join(" + ") +
              " after your answer was filled on this page, so the same question will not be asked again. " +
              errorLines.join("; ") } } as const)
        }
        deps.onEvent?.("check", "Submit check — NOT submitted, board pointed out field errors",
          errorLines.join("\n") +
          "\nThe agent could not fix these from your provided data, so it is asking about the exact field. Nothing was submitted.")
        // Same-page resume: wait here, fill only the answered field,
        // resubmit. Only timeout/no-live-channel falls back to paused.
        if (attempt < 4) {
          const filledIdx = await prepared.fillAnswered(ask).catch(() => null)
          if (filledIdx) { ask.forEach(q => userAnswered.add(q.text))
            await page.waitForTimeout(500); continue }
        }
        await proofShot(page, deps, "Page after submit (field errors)", ask[0]!.text)
        return await finish({ state: "paused", pending: {
          kind: "question",
          text: "Not submitted — " + ask.map(q => q.text).join(" + ") + " required. " + ask[0]!.text,
          ...(ask[0]!.options && { options: ask[0]!.options }),
          ...(ask[0]!.type && { type: ask[0]!.type }),
          questions: ask,
        } } as const)
      }
      deps.onEvent?.("check", "Board pointed out field errors — refilling and resubmitting",
        errorLines.join("\n") + "\nRefilling: " +
        refills.map(r => r.label + " = " + r.candidate).join("; ") +
        ". Nothing was submitted yet, so resubmitting cannot duplicate the application.")
      // Strong refill (same path as initial fill): custom Zoho
      // dropdown trigger pick, Terms checkbox tick, India +91 before
      // Mobile. The old manual refill used selectOption/check/fill
      // only, so Willing/Passport stayed -None-, Terms stayed
      // unticked and Mobile stayed invalid, then all four came back
      // as user questions (Sisco live 2 Jan 2027).
      for (const refill of refills) {
        prepared.values[refill.i] = refill.candidate
        refilledOnce.set(refill.label, (refilledOnce.get(refill.label) ?? 0) + 1)
      }
      await prepared.refillPlanned(refills.map(r => r.i)).catch(() => false)
      await page.waitForTimeout(500)
    }
    if (!confirmation && !codePrompt && !captchaError && !fieldErrors.length) {
      const netAccepted = submitNetwork[submitNetwork.length - 1]
      if (netAccepted?.verdict === "submitted") confirmation = netAccepted.reason
      const snap = await page.evaluate(() => ({
        text: document.body?.innerText ?? "",
        formFields: document.querySelectorAll("input, textarea, select").length,
        submitButton: Array.from(document.querySelectorAll("button, input[type=submit]"))
          .some(el => /submit|apply/i.test((el as HTMLElement).innerText ?? (el as HTMLInputElement).value ?? "")),
      })).catch(() => null)
      if (snap && !confirmation) {
        let path = ""
        try { path = new URL(page.url()).pathname } catch {}
        const alerts = await page.evaluate(pageAlerts).catch(() => [])
        aiRead = await geminiConfirmation(request.job,
          [snap.text, await frameText()].join("\n"), path,
          { ...snap, network: networkSummary(), alerts: alerts.join(" | ") }, deps)
        if (aiRead) deps.onEvent?.("diagnostic", "Gemini read the page after submit",
          "verdict=" + aiRead.verdict + (aiRead.evidence ? " evidence=\"" + aiRead.evidence + "\"" : "") +
          (aiRead.reason ? " reason=\"" + aiRead.reason + "\"" : ""))
        if (aiRead?.verdict === "submitted") { confirmation = aiRead.evidence; aiProof = true }
      }
      capturingSubmit = false
      deps.onEvent?.("diagnostic", "Submit network check", networkSummary())
    }
    const shotEvent = (label: string, detail: string) => proofShot(page, deps, label, detail)
    let finalPath = ""
    try { finalPath = new URL(page.url()).pathname } catch {}
    if (!confirmation && codePrompt) {
      // Not submitted yet: the board wants the emailed code entered on
      // the form. The agent never reads mail or codes, so pause for the
      // user with the exact truth instead of a generic unconfirmed.
      deps.onEvent?.("check", "Submit check — NOT submitted yet, board wants an emailed security code",
        "Final page: " + finalPath + "\nSubmit was clicked and the board answered with a security-code prompt instead of a confirmation.")
      await shotEvent("Security code screenshot — enter the code from your email", finalPath)
      return await finish({ state: "paused", pending: { kind: "otp", text:
        "Board sent a security code to your email after submit. The application is not submitted until that code is entered. Press Retry agent and enter the new code in the tracker field when asked (check spam too), or enter the code on the official form and submit there." } } as const)
    }
    if (!confirmation && captchaError) {
      // Definite not-submitted: the board rejected the submit on its
      // captcha. Pause as captcha so the tracker shows the
      // "Apply yourself" button with the official-form link.
      // Monitor/classify before pausing (captcha-monitor.ts): the
      // board already rejected this submit, so even a later clear
      // never auto-resubmits - metrics + Gemini state go to the
      // tracker, then the exact captcha pause as before.
      const monitorConfig = { ...captchaMonitorConfig(), ...deps.captchaMonitor }
      const monitor = await monitorCaptcha(
        { challengeText: captchaError, pageText: (await frameText()).slice(0, 6000) },
        { probe: captchaProbe,
          screenshot: (label, detail) => shotEvent(label, detail),
          onEvent: deps.onEvent,
          config: { ...monitorConfig, waitMs: Math.min(monitorConfig.waitMs, 5_000) } })
      deps.onEvent?.("check", "Submit check \u2014 NOT submitted, board blocked the submit with CAPTCHA",
        "Final page: " + finalPath + "\nBoard said: \"" + captchaError + "\"" +
        "\nMonitored " + monitor.waitedMs + "ms (" + monitor.polls + " polls), state=" +
        monitor.state + "." +
        "\nThe agent stopped here. Open the official form from the tracker, solve the CAPTCHA there and submit yourself.")
      await page.evaluate(captchaChallengeView, true).catch(() => {})
      await shotEvent(instruction?.screenshotAgain
        ? "CAPTCHA screenshot again \u2014 as you asked, Verify not clicked"
        : "CAPTCHA screenshot \u2014 agent stopped here", finalPath)
      return await finish({ state: "paused", pending: { kind: "captcha", text:
        "Board blocked the submit with CAPTCHA: \"" + captchaError +
        "\" The application was not submitted. Open the official form from the tracker, solve the CAPTCHA there and submit yourself."
        + (instruction ? " " + instructionNote(instruction) : "") } } as const)
    }
    if (!confirmation && aiRead?.verdict === "not_submitted" && aiRead.evidence) {
      // AI read the post-submit page and the board clearly did not
      // submit (validation/missing field). Say exactly that with the
      // board reason - never generic "submission attempted without a
      // verified receipt" when the page proves not-submitted.
      deps.onEvent?.("check", "Submit check — NOT submitted, the board page showed the reason",
        "Final page: " + finalPath + "\nBoard said: \"" + aiRead.evidence + "\"" +
        "\nAI read the page text and classified it as not submitted. Add an instruction in the tracker and retry; the agent will fix it and apply again.")
      await shotEvent("Page after submit (not submitted)", finalPath)
      return await finish({ state: "paused", pending: { kind: "question",
        text: "Not submitted — board said: " + aiRead.evidence +
          " Add an instruction in the tracker (for example, cover letter text) and the agent will retry.",
        questions: [{ text: "Not submitted — board said: " + aiRead.evidence +
          " Add an instruction and the agent will retry" }] } } as const)
    }
    const netFinal = submitNetwork[submitNetwork.length - 1]
    if (!confirmation && netFinal?.verdict === "not_submitted") {
      deps.onEvent?.("check", "Submit check — NOT submitted, the board answered the submit request",
        "Final page: " + finalPath + "\n" + networkSummary() +
        (aiRead?.reason ? "\nAI analysis: " + aiRead.reason : "") +
        "\nAdd an instruction in the tracker and retry; nothing was submitted, so retrying cannot duplicate.")
      await shotEvent("Page after submit (not submitted)", finalPath)
      return await finish({ state: "paused", pending: { kind: "question",
        text: "Not submitted — " + netFinal.reason +
          " Add an instruction in the tracker and the agent will retry.",
        questions: [{ text: "Not submitted — " + netFinal.reason +
          " Add an instruction and the agent will retry" }] } } as const)
    }
    if (!confirmation && !submitNetwork.length) {
      // Real click + requestSubmit fallback, still no request, no
      // validation, no captcha error, form still open: the board
      // never received anything. That is definite NOT submitted with
      // an exact reason - never generic Unconfirmed (Hevo Lever).
      const reason = "Not submitted — the submit button was clicked and the form submit was triggered, but the board received no submit request and showed no error. Nothing was sent, so retrying cannot duplicate."
      deps.onEvent?.("check", "Submit check — NOT submitted, board received no submit request",
        "Final page: " + finalPath + "\n" + networkSummary() +
        "\nAdd an instruction in the tracker and retry; the agent will submit again.")
      await shotEvent("Page after submit (not submitted)", finalPath)
      return await finish({ state: "paused", pending: { kind: "question",
        text: reason + " Add an instruction in the tracker and the agent will retry.",
        questions: [{ text: reason + " Add an instruction and the agent will retry" }] } } as const)
    }
    if (!confirmation) {
      const text = await page.evaluate(() => (document.body?.innerText ?? "").split(/\n/)
        .filter(line => /error|required|invalid|captcha|please|missing|failed|security code|verification/i.test(line))
        .join(" | ").slice(0, 600)).catch(() => "")
      let path = ""
      try { path = new URL(page.url()).pathname } catch {}
      deps.onEvent?.("check", "Submit check — submit clicked, NO confirmation found on the page",
        "Final page: " + (path || finalPath) +
        "\nThe agent clicked submit and waited 30s; no confirmation text or confirmation page appeared." +
        "\nSubmit network: " + networkSummary() +
        (aiRead ? "\nAI read the page text too: " + aiRead.verdict.replace("_", " ") +
          (aiRead.evidence ? " (\"" + aiRead.evidence + "\")" : "") +
          (aiRead.reason ? " Reason: " + aiRead.reason : "") + "." : "") +
        (text ? "\nPage said: " + text.replace(/\s+/g, " ").slice(0, 300) : "") +
        "\nScreenshot below shows exactly what the board displayed. If a confirmation email arrived, it did submit - do not apply again.")
      await shotEvent("Page after submit (no confirmation found)", path || finalPath)
      return await finish(uncertain)
    }
    deps.onEvent?.("check", "Submit check — confirmation found, application submitted",
      "Final page: " + finalPath + "\nBoard said: \"" + confirmation + "\"" +
      "\nSubmit network: " + networkSummary() +
      (aiProof ? "\nAI read the page text and understood this wording as the board's confirmation; the quote above is verbatim from the page." : ""))
    // Let a confirmation SPA finish rendering before the proof shot.
    await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => {})
    // Leftover question after submit (1 Jan 2027): if required
    // fields/questions still show on the confirmation page, the
    // proof screenshot + detail say so instead of hiding them.
    const leftover = await page.evaluate(() =>
      Array.from(document.querySelectorAll(
        "input[required], textarea[required], select[required]"))
        .filter(el => !(el as HTMLInputElement).value &&
          (el as HTMLElement).offsetParent !== null).length)
      .catch(() => 0)
    await shotEvent("Screenshot proof — page after submit",
      confirmation + (leftover
        ? ` (note: ${leftover} required field(s) still visible on the page after submit — see screenshot)`
        : ""))
    return await finish({ state: "submitted", confirmation })
  } catch (error) {
    const raw = error instanceof Error ? error.message : String(error)
    const clean = raw.split("\n")[0]!.replace(/https?:\/\/\S+/g, "[url]").replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]").slice(0, 220)
    deps.onEvent?.("diagnostic", "Agent error", stage + ": " + clean)
    return await finish(attempted ? uncertain : { state: "failed", reason: "Error " + stage + ": " + clean })
  } finally {
    await context?.close().catch(() => {})
    await ownedBrowser?.close().catch(() => {})
  }
}

// Screenshot proof for stops BEFORE any board page opens (unapproved
// URL, plan gate, duplicate): run()'s finish() shot never existed on
// these paths, so the tracker showed the reason with no screenshot and
// the user asked why (31 Dec 2026, "Unapproved application URL").
// The unapproved link itself is never visited - that is the point of
// the gate - so the proof is an honest stop card rendered locally:
// job, company, link host and the exact reason, labelled as the agent
// stopping before opening anything. Never a fake board page.
export async function stopProofShot(request: Application, deps: Dependencies, reason: string) {
  if (!deps.onEvent) return false
  const esc = (text: string) => text.replace(/[&<>"]/g,
    ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]!))
  const host = URL.parse(request.job.applyUrl)?.hostname ?? request.job.applyUrl
  let owned: Browser | undefined
  let context: BrowserContext | undefined
  try {
    const browser = deps.getBrowser ? await deps.getBrowser()
      : owned = await chromium.launch({ env: browserEnv(), args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"] })
    context = await browser.newContext({ serviceWorkers: "block", offline: true })
    const page = await context.newPage()
    await page.setViewportSize({ width: 900, height: 620 })
    await page.setContent(`<!doctype html><html><body style="margin:0;font-family:system-ui,sans-serif;background:#0a0a0a;color:#e5e5e5;padding:48px">
      <p style="color:#fbbf24;font-size:15px;letter-spacing:.08em;text-transform:uppercase">Agent stopped here — nothing submitted</p>
      <h1 style="font-size:34px;margin:12px 0 6px">${esc(request.job.title)}</h1>
      <p style="font-size:20px;color:#a3a3a3;margin:0 0 28px">${esc(request.job.company)} · ${esc(request.job.location)}</p>
      <p style="font-size:19px;line-height:1.55;background:#171717;border:1px solid #404040;border-radius:14px;padding:22px">${esc(reason)}</p>
      <p style="font-size:16px;color:#a3a3a3">Application link host: ${esc(host)}<br>
      The agent did not open this link, fill anything, or submit anything.</p>
      </body></html>`)
    const shot = await page.screenshot({ type: "jpeg", quality: 55, scale: "css" })
    deps.onEvent("screenshot", "Screenshot proof — agent stopped before opening the link",
      reason.slice(0, 500), "data:image/jpeg;base64," + shot.toString("base64"))
    return true
  } catch {
    deps.onEvent("diagnostic", "Screenshot proof unavailable",
      "The agent stopped before opening the link and the stop-proof card could not be captured. Reason: " + reason.slice(0, 300))
    return false
  } finally {
    await context?.close().catch(() => {})
    await owned?.close().catch(() => {})
  }
}

export async function apply(request: Application, deps: Dependencies): Promise<Proof> {
  const key = { userId: request.profile.userId, jobId: request.jobId }
  const { tracker } = deps
  // Every stop leaves screenshot proof, including pre-browser rejects.
  const reject = async (reason: string) => {
    await stopProofShot(request, deps, reason)
    return tracker.reject(key, reason)
  }
  if (!key.userId.trim() || !key.jobId.trim()) return reject("Missing user or canonical job ID.")
  let entitlement: Parameters<PlanGate>[0]
  try {
    entitlement = await deps.entitlement(key.userId)
  } catch {
    entitlement = null
  }
  const decision = planGate(entitlement, "autoApply")
  if (!decision.allowed) return reject(decision.reason)
  // Every job is agent-eligible (31 Dec 2026): the web queue already
  // accepts company-site/aggregator links via agentDestination, but
  // the agent still gated on officialBoard only, so those queued jobs
  // died here as "Unapproved application URL." with no screenshot.
  // Follow the same destination the queue approved; only insecure or
  // credential-carrying links stop here, with proof.
  const url = agentDestination(request.job)?.url
  if (!url) return reject(unapprovedReason(request.job))
  const id = tracker.claim(key)
  if (!id) return reject("Duplicate application blocked.")
  return tracker.finish(id, await run(request, deps, url))
}
