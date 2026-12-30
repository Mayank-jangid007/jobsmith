import type { Job } from "@jobsmith/core"
import { filterGlobalStages } from "@jobsmith/core/eligibility"
import { normalizeJob, optionalText, record, required } from "./connector.ts"

export interface RemoteResult {
  ok: boolean
  jobs: Job[]
  returned: number
  eligible: number
  feeds: { name: string; returned: number; error?: string }[]
}

function text(value: unknown) {
  return typeof value === "string" ? value : value == null ? "" : String(value)
}
function list(value: unknown) {
  return Array.isArray(value) ? value.map(text).filter(Boolean) : []
}

// Feeds disagree on dates: Arbeitnow sends epoch seconds, others ISO text.
function postedAt(row: Record<string, unknown>) {
  const raw = row.pubDate ?? row.created_at ?? row.publication_date
  const seconds = typeof raw === "number" ? raw : /^\d{10}$/.test(text(raw)) ? Number(raw) : Number.NaN
  const date = Number.isFinite(seconds) ? new Date(seconds * 1000) : new Date(text(raw))
  return Number.isFinite(date.getTime()) ? date.toISOString() : undefined
}

export function parseRemoteFeed(name: string, body: unknown): Job[] {
  const root = record(body)
  const rows = Array.isArray(root.jobs) ? root.jobs : Array.isArray(root.data) ? root.data : []
  const jobs: Job[] = []
  for (const raw of rows) {
    const row = record(raw)
    try {
      const title = required(text(row.title), "title")
      const company = required(text(row.companyName ?? row.company_name ?? row.company), "company")
      const url = required(text(row.applicationLink ?? row.url ?? row.applyUrl), "url")
      if (!url.startsWith("https://")) continue
      const locations = [
        ...list(row.locationRestrictions), ...list(row.location), text(row.candidate_required_location),
        text(row.location), row.remote === true ? "Remote" : "",
      ].filter(Boolean)
      const location = [...new Set(locations)].join(", ") || "Remote"
      const countries = /india/i.test(location) ? ["IN"] : /worldwide|anywhere|global/i.test(location) ? ["IN"] : []
      jobs.push(normalizeJob({ source: "remote", slug: name, company }, {
        externalId: text(row.id ?? row.slug ?? url),
        title,
        location: /india/i.test(location) ? location : `${location} · Remote`,
        countries,
        remote: true,
        postedAt: postedAt(row),
        description: optionalText([text(row.description ?? row.excerpt), ...list(row.categories), ...list(row.tags), ...list(row.skills)].join(" ")),
        applyUrl: url,
        linkType: "company-site",
      }))
    } catch { /* skip malformed feed rows */ }
  }
  return jobs
}

const feeds = [
  ["himalayas", "https://himalayas.app/jobs/api?limit=100"],
  ["arbeitnow", "https://www.arbeitnow.com/api/job-board-api"],
  ["remotive", "https://remotive.com/api/remote-jobs?category=software-dev&limit=100"],
] as const

export async function fetchRemoteJobs(request: typeof fetch = fetch): Promise<RemoteResult> {
  // Feeds run in parallel with a short timeout so one slow feed cannot
  // stall the whole refresh.
  const settled = await Promise.all(feeds.map(async ([name, url]) => {
    try {
      const response = await request(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(10000) })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const jobs = parseRemoteFeed(name, await response.json())
      return { jobs, feed: { name, returned: jobs.length } }
    } catch (error) {
      return { jobs: [] as Job[], feed: { name, returned: 0, error: error instanceof Error ? error.message : "failed" } }
    }
  }))
  const all = settled.flatMap(item => item.jobs)
  const feedResults = settled.map(item => item.feed)
  const filtered = filterGlobalStages(all)
  return {
    ok: feedResults.some(feed => !feed.error),
    jobs: filtered.jobs,
    returned: all.length,
    eligible: filtered.jobs.length,
    feeds: feedResults,
  }
}
