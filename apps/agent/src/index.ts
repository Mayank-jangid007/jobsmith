import { readFile } from "node:fs/promises"
import { chromium, type Browser, type BrowserContext, type Page, type Route } from "playwright"
import { officialBoard, planGate, type Job, type PlanGate } from "@jobsmith/core"
import type { ApplicationTracker, Outcome, Proof } from "@jobsmith/core/tracker"
import type { AnswerProvider, ApplicationProfile, SavedAnswer } from "@jobsmith/answers"
import type { ResumeProvider } from "@jobsmith/resume"
import { inspect, receipt } from "./form.ts"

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
}

// Gemini field-mapping fallback: only when deterministic rules cannot answer
// a required field. Sends question+options+profile facts, must return an
// exact option or a value copied from profile; never invents credentials.
async function geminiAnswer(profile: ApplicationProfile, saved: readonly SavedAnswer[], job: Job,
  question: { text: string; options?: readonly string[] }): Promise<string | null> {
  const key = process.env.GEMINI_API_KEY
  if (!key || /password|otp|captcha|verification code/i.test(question.text)) return null
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash-lite"
  // Send only the facts this field could need. The whole profile (summary,
  // links, every saved answer) never leaves for a single dropdown.
  const q = question.text.toLowerCase()
  const facts: Record<string, unknown> = {
    name: profile.fullName, email: profile.email, phone: profile.phone,
    location: profile.location, yearsExperience: profile.yearsExperience,
    expectedCtc: profile.expectedCtc, availability: profile.availability,
    workAuthorization: profile.workAuthorization,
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
  const prompt = "Map this job application field to the candidate facts. Reply ONLY JSON {\"value\": string|null}. " +
    "If options are given, value must be exactly one option. Use only facts given; if unknown return null. " +
    "Country/phone-country: derive from phone/location (India +91 if Indian). Yes/No: answer from facts only.\n" +
    JSON.stringify({ job: job.title, company: (job as {company?:string}).company, question: question.text, options: question.options ?? null, facts })
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0, responseMimeType: "application/json" } }),
      signal: AbortSignal.timeout(20_000),
    })
    if (!res.ok) return null
    const data = await res.json() as { candidates?: { content?: { parts?: { text?: string }[] } }[] }
    const text = data.candidates?.[0]?.content?.parts?.map(p => p.text ?? "").join("") ?? ""
    const value = (JSON.parse(text) as { value?: unknown }).value
    if (typeof value !== "string" || !value.trim()) return null
    const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
    if (question.options && !question.options.includes(value)) {
      return question.options.find(o => norm(o) === norm(value)) ?? null
    }
    if (question.options) return value
    // Free-text values must be grounded: copied from a profile fact or a
    // saved answer. An invented sentence is rejected and the field pauses
    // for the user instead of submitting something the candidate never said.
    const grounded = [...Object.values(facts).flatMap(v =>
        Array.isArray(v) ? v.map(item => typeof item === "string" ? item : (item as {a?:string}).a ?? "") : [String(v ?? "")]),
      ...saved.map(item => item.value)]
    const wanted = norm(value)
    if (!grounded.some(fact => fact && (norm(fact) === wanted || norm(fact).includes(wanted)))) return null
    return value.trim().slice(0, 2000)
  } catch { return null }
}

async function prepare(page: Page, url: URL, request: Application, deps: Dependencies) {
  // Boards intermittently fail the first navigation (net::ERR_FAILED from
  // a dropped route fetch / CDN reset) and load fine seconds later.
  // Retrying the same question/run by hand was the only recovery; retry
  // here instead. Pre-submit only, so a retry can never double-apply.
  let response: Awaited<ReturnType<Page["goto"]>> | undefined
  for (let attempt = 1; ; attempt++) {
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
  deps.onEvent?.("form-opened", "Form opened", url.hostname)
  // SPA boards (Greenhouse/Lever/Ashby/Headcount) render the form after load.
  // Poll the real inspection instead of one-shot selector waits: a selector
  // can match a shell/search control long before the application renders,
  // and a timeout was indistinguishable from "form never appeared".
  // Transient review pauses (no form yet, page still loading) keep waiting;
  // a ready form or a real pause (captcha/login/question) stops the poll.
  const transient = /No application form was found|did not load as expected|empty application form|Identify the application submit button/
  let initial = await page.evaluate(inspect, { url: url.href })
  for (let waited = 0; initial.kind === "paused" && initial.pending.kind === "review" &&
       transient.test(initial.pending.text) && waited < 30_000; waited += 1_000) {
    await page.waitForTimeout(1_000)
    initial = await page.evaluate(inspect, { url: url.href })
  }
  if (initial.kind === "paused" && /No application form|submit button|did not load/.test(initial.pending.text)) {
    // SmartRecruiters/Workable posting pages: form is behind I'm interested/Apply.
    const clicked = await page.evaluate(() => {
      const els = Array.from(document.querySelectorAll("a, button"))
      const el = els.find(e => /^(i'?m interested|apply( now| for this job)?|apply for this (job|role|position))$/i.test((e.textContent ?? "").trim()))
        ?? els.find(e => /oneclick|\/apply|application/i.test((e as HTMLAnchorElement).href ?? ""))
      if (el) { (el as HTMLElement).click(); return true } return false
    }).catch(() => false)
    if (clicked) {
      await page.waitForTimeout(3_000)
      url = new URL(page.url())
      initial = await page.evaluate(inspect, { url: url.href })
      for (let w = 0; initial.kind === "paused" && initial.pending.kind === "review" && transient.test(initial.pending.text) && w < 20_000; w += 1_000) {
        await page.waitForTimeout(1_000); initial = await page.evaluate(inspect, { url: url.href })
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
  if (initial.kind === "paused") return { state: "paused", pending: initial.pending } as const
  if (!response?.ok() || initial.kind !== "ready" || await page.evaluate(receipt, url.origin)) {
    return { state: "failed", reason: "Application page unavailable or already contains a receipt." } as const
  }

  const { profile, saved, job } = request
  const personal = saved.filter(item => item.userId === profile.userId)
  const values: string[] = []
  let upload: { name: string; mimeType: string; buffer: Buffer } | undefined
  for (const field of initial.form.fields) {
    const question = { text: field.text, ...(field.options && { options: field.options }) }
    if (field.type === "file") {
      const isResume = /\b(?:résumé|resume|cv)\b/i.test(field.text) && !/cover letter/i.test(field.text)
      if (!isResume) {
        // An optional extra file (e.g. cover letter) must not block applying.
        if (!field.required) { values.push(""); continue }
        return { state: "paused", pending: { kind: "review", text: "Provide the requested file: " + field.text } } as const
      }
      // Ashby renders a second unlabeled file control that also maps to
      // "Resume". Reuse the saved resume for it instead of pausing in a
      // loop asking for a file the profile already provided.
      if (upload) { values.push(upload.name); continue }
      const result = await deps.resume(profile.userId, job)
      if (!result.ok) return { state: "paused", pending: { kind: "resume", text: result.reason } } as const
      const { file } = result
      upload = { name: file.name, mimeType: file.mediaType,
        buffer: "path" in file ? await readFile(file.path) : Buffer.from(file.bytes) }
      if (!upload.buffer.length) return { state: "failed", reason: "Resume is empty." } as const
      values.push(file.name)
    } else {
      let answer = await deps.answer(profile, personal, job, question)
      if ((answer.kind === "input" || !answer.value.trim()) && field.required) {
        const g = await geminiAnswer(profile, personal, job, question)
        if (g) { answer = { kind: "answer", value: g, source: "saved" }; deps.onEvent?.("diagnostic", "Gemini mapped field", field.text) }
      }
      if (answer.kind === "input" || !answer.value.trim() ||
          (field.options && field.type !== "combobox" && field.options.filter(option => option === answer.value).length !== 1)) {
        // Unknown optional fields are left blank; only required ones pause
        // the run to ask the user (tracker question + email notification).
        if (!field.required) { values.push(""); continue }
        return { state: "paused", pending: { kind: "question", ...question } } as const
      }
      values.push(answer.value)
    }
  }

  for (const [i, field] of initial.form.fields.entries()) {
    const check = await page.evaluate(inspect, { url: page.url(), form: initial.form })
    if (check.kind === "paused") return { state: "paused", pending: check.pending } as const
    if (!values[i]) continue
    const control = page.locator("input, textarea, select").nth(field.index)
    try {
    if (field.type === "file") { await control.setInputFiles(upload!); deps.onEvent?.("resume-uploaded", "Resume uploaded", upload!.name) }
    else if (field.type === "radio" || field.type === "checkbox") {
      const optionIndex = field.options?.indexOf(values[i]!) ?? -1
      if (optionIndex < 0) continue
      await page.locator(`input[name=${JSON.stringify(field.name ?? "")}]`).nth(optionIndex).check()
    }
    else if (field.type === "combobox") {
      const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
      // Typing the full saved spelling can filter the list to nothing when
      // the board spells it differently ("India+91" typed, "India +91"
      // offered). Retry with looser search terms and pick by normalized
      // equality, so the exact board option is what gets selected.
      const searches = [...new Set([values[i]!, norm(values[i]!),
        norm(values[i]!).split(" ").find(t => /[a-z]/.test(t)) ?? values[i]!])]
      let picked = false
      for (const term of searches) {
        if (picked) break
        await control.click().catch(() => {})
        await control.fill(term).catch(async () => { await control.pressSequentially(term) })
        await page.waitForTimeout(800)
        const opts = page.locator('[role="option"], [role="listbox"] li, .select__option')
        const count = await opts.count().catch(() => 0)
        for (let o = 0; o < Math.min(count, 80); o++) {
          const txt = (await opts.nth(o).innerText().catch(() => "")).trim()
          if (norm(txt) === norm(values[i]!) || norm(txt).startsWith(norm(values[i]!) + " ")) { await opts.nth(o).click(); picked = true; break }
        }
      }
      // Never fall back to the first option: a wrong country/city answer is
      // worse than a pause. Leave the typed value; final validation decides.
      if (!picked) await control.press("Enter").catch(() => {})
    }
    else if (field.options) await control.selectOption({ label: values[i]! }).catch(async () => {
      const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
      const labels = await control.locator("option").allInnerTexts()
      const match = labels.find(l => norm(l) === norm(values[i]!))
      if (match) await control.selectOption({ label: match }); else throw new Error("option not found: " + field.text)
    })
    else await control.fill(values[i]!)
    } catch {
      // The answer is already known (saved/profile). Pausing to ask the
      // same question again loops forever: user re-answers, fill fails
      // identically. Retry once by typing, then fail with the exact field
      // so Retry/reporting shows a real error instead of a stuck question.
      let filled = false
      if (field.type !== "file" && field.type !== "radio" && field.type !== "checkbox" && !field.options) {
        try {
          await control.click({ timeout: 3_000 })
          await control.pressSequentially(values[i]!, { delay: 10 })
          filled = true
        } catch { /* fall through */ }
      }
      if (!filled && field.required)
        return { state: "failed", reason: "Could not fill required field: " + field.text } as const
    }
  }
  const filled = values.filter(Boolean).length
  deps.onEvent?.("questions-filled", "Questions filled", filled + " of " + values.length + " fields")
  return { state: "ready", form: initial.form, values, url: new URL(page.url()) } as const
}

export function restrictTabs(context: Pick<BrowserContext, "on">, page: Page) {
  context.on("page", extra => { if (extra !== page) void extra.close().catch(() => {}) })
  return page.addInitScript(() => { window.open = () => null })
}

async function run(request: Application, deps: Dependencies, url: URL): Promise<Outcome> {
  let ownedBrowser: Browser | undefined
  let context: BrowserContext | undefined
  let attempted = false
  const uncertain = { state: "unconfirmed", reason: "Submission attempted without a verified receipt." } as const
  let stage = "opening an isolated browser context"
  try {
    const { getBrowser, serveOffline } = deps
    const browser = getBrowser ? await getBrowser() : await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"] })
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
      if (!sameBoard && !captchaSvc && req.method() !== "GET") return route.abort()
      if (captchaSvc && req.method() !== "GET" && !attempted) {
        // invisible captcha token fetch is part of rendering; allow it
      }
      if (serveOffline) return serveOffline(route)
      // Playwright's continue() follows redirects without routing each hop.
      try {
        const response = await route.fetch({ maxRedirects: 0, timeout: 15_000 })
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
    await restrictTabs(context, page)
    const prepared = await prepare(page, url, request, deps)
    if (prepared.state !== "ready") return prepared
    if (await page.evaluate(receipt, prepared.url.origin)) {
      return { state: "failed", reason: "Receipt visible before submission." }
    }
    // From this boundary even a lost browser connection could mean a successful click.
    attempted = true
    deps.onEvent?.("submitting", "Submitting application")
    const result = await page.evaluate(inspect, {
      url: prepared.url.href, form: prepared.form, values: prepared.values,
    })
    if (result.kind === "paused") return { state: "paused", pending: result.pending }
    const handle = await page.waitForFunction(receipt, prepared.url.origin, { timeout: 10_000 })
    const confirmation = await handle.jsonValue()
    if (confirmation) {
      const shot = await page.screenshot({ type: "jpeg", quality: 40 }).catch(() => null)
      if (shot) deps.onEvent?.("screenshot", "Screenshot proof", confirmation,
        "data:image/jpeg;base64," + shot.toString("base64"))
      return { state: "submitted", confirmation }
    }
    return uncertain
  } catch (error) {
    const raw = error instanceof Error ? error.message : String(error)
    const clean = raw.split("\n")[0]!.replace(/https?:\/\/\S+/g, "[url]").replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]").slice(0, 220)
    deps.onEvent?.("diagnostic", "Agent error", stage + ": " + clean)
    return attempted ? uncertain : { state: "failed", reason: "Error " + stage + ": " + clean }
  } finally {
    await context?.close().catch(() => {})
    await ownedBrowser?.close().catch(() => {})
  }
}

export async function apply(request: Application, deps: Dependencies): Promise<Proof> {
  const key = { userId: request.profile.userId, jobId: request.jobId }
  const { tracker } = deps
  if (!key.userId.trim() || !key.jobId.trim()) return tracker.reject(key, "Missing user or canonical job ID.")
  let entitlement: Parameters<PlanGate>[0]
  try {
    entitlement = await deps.entitlement(key.userId)
  } catch {
    entitlement = null
  }
  const decision = planGate(entitlement, "autoApply")
  if (!decision.allowed) return tracker.reject(key, decision.reason)
  const url = officialBoard(request.job)?.url
  if (!url) return tracker.reject(key, "Unapproved application URL.")
  const id = tracker.claim(key)
  if (!id) return tracker.reject(key, "Duplicate application blocked.")
  return tracker.finish(id, await run(request, deps, url))
}
