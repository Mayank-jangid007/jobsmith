import { setTimeout as sleep } from "node:timers/promises"
import type { CompanySlug, FetchResult, Job, SourceConnector } from "@jobsmith/core"
import { filterGlobalStages } from "@jobsmith/core/eligibility"
import { locations, normalizeJob, optionalText, postingInfo, record, required } from "./connector.ts"
import { classifyLink } from "./headcount-links.ts"

export interface HeadcountWindow {
  since: string
  until: string
  cursor?: string
  /** Page size (records per request), not a total budget. */
  limit?: number
  /** Hard cap on records charged in this run; the walk resumes by cursor. */
  maxRecords?: number
}

function counters() {
  return {
    records: 0, monthlyUsed: 0, cap: 0, invalid: 0, loginWalls: 0, directAts: 0, companySites: 0,
    india: 0, developers: 0, discovered: 0,
  }
}

export type HeadcountResult = FetchResult & {
  usage: ReturnType<typeof counters>
  boards: CompanySlug[]
  stopped: boolean
  resume?: HeadcountWindow
}

function value(field: unknown) {
  const wrapped = record(field ?? {})
  return wrapped.state === "known" || wrapped.state === "derived" ? wrapped.value : undefined
}

function parse(raw: unknown, boards: Map<string, CompanySlug>): Job | null {
  const row = record(raw)
  if (row.currentness !== "current" || row.stale || !Array.isArray(row.locations) || !Array.isArray(row.postings)) return null
  const places = row.locations.map(value).filter(Boolean).map(record)
  const local = places.filter(place => place.country === "IN")
  const location = locations((local.length ? local : places).map(place => place.city), places.map(place => place.country))
  const company = required(value(row.employer_name), "employer")
  const title = required(value(row.title), "title")
  const externalId = required(row.job_id, "job ID")
  let best: Job | undefined
  for (const item of row.postings) {
    const post = record(item)
    const check = record(post.latest_application_check ?? {})
    if (post.posting_status !== "listed" || check.result === "closed" || check.result === "broken") continue
    const applyUrl = optionalText(value(post.application_url)) || optionalText(value(post.posting_url))
    const link = classifyLink(applyUrl)
    if (!link) continue
    const credit = record(post.attribution ?? {})
    let attribution: Job["attribution"]
    if (credit.required === true) {
      const url = URL.parse(optionalText(credit.link))
      if (url?.protocol !== "https:" || !optionalText(credit.text)) continue
      attribution = { text: required(credit.text, "credit"), link: url.href }
    }
    if (link.board) boards.set(link.board.source + "/" + link.board.slug.toLowerCase(), { ...link.board, company })
    if (best?.linkType === "direct-ats" || (best?.linkType === "company-site" && link.type !== "direct-ats")) continue
    best = normalizeJob({ source: "headcount", slug: "india", company }, {
      externalId, title, ...location, description: optionalText(value(row.description)),
      ...postingInfo(post.source_posted_at, value(row.work_arrangement)),
      applyUrl, linkType: link.type, attribution,
    })
  }
  return best ?? null
}

function readNumber(response: Response, name: string) {
  const text = response.headers.get("X-Data-Records-" + name)
  if (!text || !/^\d+$/.test(text) || !Number.isSafeInteger(Number(text))) throw new Error("Missing usage")
  return Number(text)
}

export function headcount(request: typeof fetch = fetch, pause = () => sleep(1000)):
    SourceConnector<HeadcountWindow, HeadcountResult> {
  return {
    source: "headcount",
    async fetchJobs(window) {
      const key = process.env.HEADCOUNT_API_KEY?.trim()
      const usage = counters()
      const boards = new Map<string, CompanySlug>()
      const fail = (error: string, response?: Response): HeadcountResult => ({
        ok: false, error, status: response?.status, retryAfter: response?.headers.get("retry-after") ?? undefined,
        usage, boards: [], stopped: false,
      })
      if (!key) return fail("HEADCOUNT_API_KEY is absent")
      const cap = process.env.HEADCOUNT_MONTHLY_CAP?.trim() || "50000"
      if (!/^\d+$/.test(cap) || Number(cap) > 100_000) return fail("Invalid HEADCOUNT_MONTHLY_CAP")
      usage.cap = Number(cap)
      if (window.limit !== undefined && (!Number.isInteger(window.limit) || window.limit < 1 || window.limit > 250)) {
        return fail("Invalid Headcount page size")
      }
      if (window.maxRecords !== undefined
        && (!Number.isInteger(window.maxRecords) || window.maxRecords < 1 || window.maxRecords > 1000)) {
        return fail("Invalid Headcount record budget")
      }
      const params = new URLSearchParams({
        currentness: "current", stale: "false", posting_status: "listed",
        title_advanced: "(developer OR programmer OR software OR SDE OR SWE OR frontend OR backend OR fullstack " +
          'OR "full stack" OR "mobile engineer" OR "web engineer") AND NOT (senior OR lead OR principal OR staff)',
        first_seen_since: window.since, first_seen_until: window.until,
      })
      const get = (path: string) => request("https://api.headcountlabs.com/v1/jobs" + path + "?" + params, {
        headers: { Authorization: "Bearer " + key }, redirect: "error", signal: AbortSignal.timeout(12_000),
      })
      const jobs: Job[] = []
      let cursor = window.cursor
      let limit = window.limit
      try {
        // Counts are free. Account usage covers previous runs and other keys, even on a fresh worker.
        const count = await get("/count")
        if (!count.ok) return fail("Headcount count HTTP " + count.status, count)
        await count.body?.cancel()
        usage.monthlyUsed = readNumber(count, "Used")
        let remaining = Math.min(usage.cap - usage.monthlyUsed, readNumber(count, "Remaining"))
        // Cursors require a fixed page size, so the run budget is spent in
        // whole pages: stop before a page would exceed maxRecords and hand
        // back a resume cursor instead of walking the whole window.
        const budget = window.maxRecords ?? Number.POSITIVE_INFINITY
        limit ??= Math.min(250, remaining, budget)
        const seen = new Set<string>()
        let firstPage = true
        while (limit > 0 && limit <= remaining && usage.records + limit <= budget) {
          params.set("limit", String(limit))
          if (cursor) {
            if (seen.has(cursor)) return fail("Repeated Headcount cursor")
            seen.add(cursor)
            params.set("cursor", cursor)
          }
          if (!firstPage) await pause()
          firstPage = false
          const response = await get("")
          if (!response.ok) return fail("Headcount HTTP " + response.status, response)
          const charged = readNumber(response, "Charged")
          usage.records += charged
          usage.monthlyUsed = Math.max(usage.monthlyUsed + charged, readNumber(response, "Used"))
          const body = record(await response.json())
          if (!Array.isArray(body.data)) return fail("Invalid Headcount page")
          if (body.data.length > limit || charged !== body.data.length) {
            return fail("Unexpected Headcount record count")
          }
          remaining = Math.min(usage.cap - usage.monthlyUsed, readNumber(response, "Remaining"))
          for (const row of body.data) {
            let job: Job | null
            try { job = parse(row, boards) } catch { job = null }
            if (!job) usage.invalid++
            else if (job.linkType === "login-wall") usage.loginWalls++
            else {
              if (job.linkType === "direct-ats") usage.directAts++
              else usage.companySites++
              jobs.push(job)
            }
          }
          if (body.next_cursor === null) {
            cursor = undefined
            break
          }
          if (!body.data.length) return fail("Empty Headcount page with cursor")
          cursor = required(body.next_cursor, "cursor")
        }
        const filtered = filterGlobalStages(jobs)
        usage.india = filtered.india
        usage.developers = filtered.developers
        usage.discovered = boards.size
        const stopped = !!cursor || limit <= 0
        return {
          ok: true, jobs: filtered.jobs, before: usage.records, after: filtered.jobs.length,
          boards: [...boards.values()], usage, stopped,
          resume: cursor ? { ...window, cursor, limit } : undefined,
        }
      } catch {
        // Do not expose request headers, token-bearing errors or response bodies in worker logs.
        return fail("Headcount request, response or usage headers invalid")
      }
    },
  }
}
