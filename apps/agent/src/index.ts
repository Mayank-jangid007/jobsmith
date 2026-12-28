import { readFile } from "node:fs/promises"
import { chromium, type Browser, type BrowserContext, type Page, type Route } from "playwright"
import { planGate, type Job, type PlanGate } from "@jobsmith/core"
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
  serveOffline?: (route: Route) => Promise<void>
}

function officialUrl(job: Job) {
  const url = URL.parse(job.applyUrl)
  if (!url || url.protocol !== "https:" || url.username || url.password || url.port ||
      !/^[\w.-]+$/.test(job.slug)) return null
  const hosts: Record<Job["source"], string[]> = {
    headcount: [], remote: [], // Aggregated links are for manual review only.
    greenhouse: ["boards.greenhouse.io", "job-boards.greenhouse.io"],
    lever: ["jobs.lever.co", "jobs.eu.lever.co"],
    ashby: ["jobs.ashbyhq.com"],
    workable: ["apply.workable.com"],
    smartrecruiters: ["jobs.smartrecruiters.com"],
    recruitee: [job.slug.toLowerCase() + ".recruitee.com"],
  }
  return Object.hasOwn(hosts, job.source) && hosts[job.source].includes(url.hostname) &&
    (job.source === "recruitee" || url.pathname.startsWith("/" + job.slug + "/")) ? url : null
}

async function prepare(page: Page, url: URL, request: Application, deps: Dependencies) {
  const response = await page.goto(url.href, { waitUntil: "domcontentloaded" })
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
      if (upload || !/^(?:upload (?:your )?)?(?:résumé|resume|cv)\s*\*?$/i.test(field.text)) {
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
        return { state: "paused", pending: { kind: "question", ...question } } as const
      }
      values.push(answer.value)
    }
  }

  for (const [i, field] of initial.form.fields.entries()) {
    const check = await page.evaluate(inspect, { url: url.href, form: initial.form })
    if (check.kind === "paused") return { state: "paused", pending: check.pending } as const
    const control = page.locator("input, textarea, select").nth(field.index)
    if (field.type === "file") await control.setInputFiles(upload!)
    else if (field.options) await control.selectOption({ label: values[i]! })
    else await control.fill(values[i]!)
  }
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
    const browser = getBrowser ? await getBrowser() : await chromium.launch()
    if (!getBrowser) ownedBrowser = browser
    context = await browser.newContext({ serviceWorkers: "block", offline: !!serveOffline })
    context.setDefaultTimeout(10_000)
    await context.routeWebSocket("**/*", socket => socket.close())
    await context.route("**/*", async route => {
      const req = route.request()
      if (new URL(req.url()).origin !== url.origin || (!attempted && req.method() !== "GET")) {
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
    const result = await page.evaluate(inspect, {
      url: url.href, form: prepared.form, values: prepared.values,
    })
    if (result.kind === "paused") return { state: "paused", pending: result.pending }
    const handle = await page.waitForFunction(receipt, url.origin, { timeout: 4_000 })
    const confirmation = await handle.jsonValue()
    return confirmation ? { state: "submitted", confirmation } : uncertain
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
  const url = officialUrl(request.job)
  if (!url) return tracker.reject(key, "Unapproved application URL.")
  const id = tracker.claim(key)
  if (!id) return tracker.reject(key, "Duplicate application blocked.")
  return tracker.finish(id, await run(request, deps, url))
}
