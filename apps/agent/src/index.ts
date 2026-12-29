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

async function prepare(page: Page, url: URL, request: Application, deps: Dependencies) {
  const response = await page.goto(url.href, { waitUntil: "domcontentloaded" })
  // SPA boards (Greenhouse/Lever/Ashby/Headcount) render the form after load.
  // Ashby renders without a <form>; wait for application controls anywhere.
  await page.waitForSelector(
    'form input, input[type="email"], input[name*="email" i], input[autocomplete="email"], input[type="file"]',
    { timeout: 15_000 }).catch(() => {})
  await page.waitForFunction(() =>
    document.querySelectorAll("input, textarea, select").length >= 3,
    undefined, { timeout: 10_000 }).catch(() => {})
  deps.onEvent?.("form-opened", "Form opened", url.hostname)
  const initial = await page.evaluate(inspect, { url: url.href })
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
      if (upload || !isResume) {
        // An optional extra file (e.g. cover letter) must not block applying.
        if (!field.required) { values.push(""); continue }
        return { state: "paused", pending: { kind: "review", text: "Provide the requested file: " + field.text } } as const
      }
      const result = await deps.resume(profile.userId, job)
      if (!result.ok) return { state: "paused", pending: { kind: "resume", text: result.reason } } as const
      const { file } = result
      upload = { name: file.name, mimeType: file.mediaType,
        buffer: "path" in file ? await readFile(file.path) : Buffer.from(file.bytes) }
      if (!upload.buffer.length) return { state: "failed", reason: "Resume is empty." } as const
      values.push(file.name)
    } else {
      const answer = await deps.answer(profile, personal, job, question)
      if (answer.kind === "input" || !answer.value.trim() ||
          (field.options && field.options.filter(option => option === answer.value).length !== 1)) {
        // Unknown optional fields are left blank; only required ones pause
        // the run to ask the user (tracker question + email notification).
        if (!field.required) { values.push(""); continue }
        return { state: "paused", pending: { kind: "question", ...question } } as const
      }
      values.push(answer.value)
    }
  }

  for (const [i, field] of initial.form.fields.entries()) {
    const check = await page.evaluate(inspect, { url: url.href, form: initial.form })
    if (check.kind === "paused") return { state: "paused", pending: check.pending } as const
    if (!values[i]) continue
    const control = page.locator("input, textarea, select").nth(field.index)
    if (field.type === "file") { await control.setInputFiles(upload!); deps.onEvent?.("resume-uploaded", "Resume uploaded", upload!.name) }
    else if (field.type === "radio" || field.type === "checkbox") {
      const optionIndex = field.options?.indexOf(values[i]!) ?? -1
      if (optionIndex < 0) continue
      await page.locator(`input[name=${JSON.stringify(field.name ?? "")}]`).nth(optionIndex).check()
    }
    else if (field.options) await control.selectOption({ label: values[i]! })
    else await control.fill(values[i]!)
  }
  const filled = values.filter(Boolean).length
  deps.onEvent?.("questions-filled", "Questions filled", filled + " of " + values.length + " fields")
  return { state: "ready", form: initial.form, values } as const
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
      // Ashby is a cross-origin SPA: its JS/API load from other Ashby
      // origins, so blocking cross-origin GETs left a blank page with no
      // form. Allow reads anywhere; writes only to the board origin, and
      // only after the submit boundary.
      if ((!attempted && req.method() !== "GET") ||
          (req.method() !== "GET" && new URL(req.url()).origin !== url.origin)) {
        return route.abort()
      }
      if (serveOffline) return serveOffline(route)
      // Playwright's continue() follows redirects without routing each hop.
      try {
        const response = await route.fetch({ maxRedirects: 0, timeout: 15_000 })
        if (response.status() >= 300 && response.status() < 400) await route.abort()
        else await route.fulfill({ response })
      } catch {
        await route.abort().catch(() => {})
      }
    })
    stage = "loading or filling the application form"
    const page = await context.newPage()
    await restrictTabs(context, page)
    const prepared = await prepare(page, url, request, deps)
    if (prepared.state !== "ready") return prepared
    if (await page.evaluate(receipt, url.origin)) {
      return { state: "failed", reason: "Receipt visible before submission." }
    }
    // From this boundary even a lost browser connection could mean a successful click.
    attempted = true
    deps.onEvent?.("submitting", "Submitting application")
    const result = await page.evaluate(inspect, {
      url: url.href, form: prepared.form, values: prepared.values,
    })
    if (result.kind === "paused") return { state: "paused", pending: result.pending }
    const handle = await page.waitForFunction(receipt, url.origin, { timeout: 10_000 })
    const confirmation = await handle.jsonValue()
    if (confirmation) {
      const shot = await page.screenshot({ type: "jpeg", quality: 40 }).catch(() => null)
      if (shot) deps.onEvent?.("screenshot", "Screenshot proof", confirmation,
        "data:image/jpeg;base64," + shot.toString("base64"))
      return { state: "submitted", confirmation }
    }
    return uncertain
  } catch {
    // Browser errors may include answers, paths or page contents.
    return attempted ? uncertain : { state: "failed", reason: "Error " + stage + "." }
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
