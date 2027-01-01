import type { Job } from "@jobsmith/core"
import { normalizeJob, plainText, record, required } from "./connector.ts"

const portals = {
  internshala: { origin: "https://internshala.com", path: /^\/(?:job|internship)\/detail\/[^/]+\/?$/ },
  cutshort: { origin: "https://cutshort.io", path: /^\/job\/[^/]+\/?$/ },
}

// Offline normalization of supplied schema.org JobPosting records.
export function parsePortalJobs(source: keyof typeof portals, rows: readonly unknown[]) {
  const portal = portals[source]
  const jobs = new Map<string, Job>()
  for (const raw of rows) {
    try {
      const row = record(raw)
      if (row["@type"] !== "JobPosting") continue
      const url = new URL(required(row.url, "url"), portal.origin)
      if (url.origin !== portal.origin || url.username || url.password || !portal.path.test(url.pathname)) continue
      const externalId = url.pathname.replace(/\/$/, "").split("/").at(-1)!
      const company = required(record(row.hiringOrganization).name, "company")
      const title = required(row.title, "title")
      const places = Array.isArray(row.jobLocation) ? row.jobLocation : [row.jobLocation]
      const remote = row.jobLocationType === "TELECOMMUTE"
      const location = places.filter(Boolean).map(place =>
        required(record(record(place).address).addressLocality, "city")
      ).join(" / ") || (remote ? "Remote" : "")
      if (!location || jobs.has(externalId)) continue
      jobs.set(externalId, normalizeJob({ source, slug: "jobs", company }, {
        externalId, title, location, remote, description: plainText(row.description),
        applyUrl: url.origin + url.pathname,
      }))
    } catch { /* Ignore malformed records without losing other postings. */ }
  }
  return { jobs: [...jobs.values()], before: rows.length, after: jobs.size }
}

// Live fetch (Mayank, 31 Dec 2026: Internshala/Cutshort cards must
// appear in live jobs). Public listing pages only, no login, no
// captcha bypass: a blocked page returns empty with its reason.
const PAGES: Record<keyof typeof portals, string[]> = {
  internshala: [
    "https://internshala.com/internships/web-development-internship",
    "https://internshala.com/internships/full-stack-development-internship",
    "https://internshala.com/jobs/full-stack-developer-jobs",
  ],
  cutshort: [
    "https://cutshort.io/jobs/reactjs-jobs",
    "https://cutshort.io/jobs/full-stack-developer-jobs",
    "https://cutshort.io/jobs/nodejs-jobs",
  ],
}
const strip = (html: string) => plainText(html)
export function parsePortalPage(source: keyof typeof portals, html: string): Job[] {
  const jobs = new Map<string, Job>()
  if (source === "internshala") {
    const card = /<a class="job-title-href"[^>]*href="(\/(?:internship|job)\/detail\/[^"]+)"[^>]*>([^<]+)<\/a>[\s\S]{0,600}?<p class="company-name">\s*([^<]+?)\s*<\/p>([\s\S]{0,4000}?)/g
    for (const m of html.matchAll(card)) {
      const [, path, title, company, rest] = m
      const loc = /row-1-item locations">([\s\S]{0,300}?)<\/div>/.exec(rest ?? "")
      const location = strip(loc?.[1] ?? "").replace(/₹[\s\S]*$/, "").trim()
        || (/work-from-home/i.test(path!) ? "Work from home" : "India")
      const externalId = path!.split("/").at(-1)!
      if (jobs.has(externalId)) continue
      jobs.set(externalId, normalizeJob(
        { source, slug: "jobs", company: strip(company!) }, {
          externalId, title: strip(title!) + (/internship/i.test(path!) ? " Intern" : ""),
          location, remote: /work from home|remote/i.test(location + path!),
          countries: ["IN"], description: `${strip(title!)} at ${strip(company!)} via Internshala`,
          applyUrl: "https://internshala.com" + path, linkType: "company-site",
        }))
    }
    return [...jobs.values()]
  }
  const next = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(html)
  if (next) {
    try {
      const data = JSON.parse(next[1]!)
      const rows = data?.props?.pageProps?.dehydratedState?.queries?.[0]
        ?.state?.data?.data?.pageData?.jobs ?? []
      for (const row of rows) {
        try {
          const url = required(row.publicUrl, "url")
          if (!url.startsWith("https://cutshort.io/job/")) continue
          const externalId = url.split("/").at(-1)!
          if (jobs.has(externalId)) continue
          const summary = row.jobFactSummary ?? {}
          const location = (Array.isArray(row.locations) ? row.locations.join(", ") : "")
            || summary.locations || "India"
          jobs.set(externalId, normalizeJob(
            { source, slug: "jobs", company: required(
              row.companyDetails?.name ?? summary.companyName, "company") }, {
              externalId, title: required(row.headline ?? summary.roleTitle, "title"),
              location, remote: /remote/i.test(String(row.remoteType ?? location)),
              countries: ["IN"],
              ...(summary.postedDate ? { postedAt: new Date(summary.postedDate).toISOString() } : {}),
              description: [row.headline, summary.experience,
                ...(Array.isArray(row.allSkills) ? row.allSkills : [])]
                .filter(Boolean).join(" "),
              applyUrl: url, linkType: "company-site",
            }))
        } catch { /* skip malformed row */ }
      }
    } catch { /* fall through to link list */ }
  }
  if (!jobs.size) { // JSON-LD ItemList fallback: name + url only.
    for (const m of html.matchAll(
      /"@type":"ListItem"[^}]*"name":"([^"]+)"[^}]*"url":"(https:\/\/cutshort\.io\/job\/[^"]+)"/g)) {
      const externalId = m[2]!.split("/").at(-1)!
      if (!jobs.has(externalId)) jobs.set(externalId, normalizeJob(
        { source, slug: "jobs", company: "Cutshort" }, {
          externalId, title: m[1]!, location: "India", countries: ["IN"],
          description: `${m[1]} via Cutshort`, applyUrl: m[2]!,
          linkType: "company-site",
        }))
    }
  }
  return [...jobs.values()]
}

export interface PortalResult {
  jobs: Job[]; returned: number
  feeds: { name: string; returned: number; error?: string }[]
}
export async function fetchPortalJobs(request: typeof fetch = fetch): Promise<PortalResult> {
  const settled = await Promise.all(
    (Object.entries(PAGES) as [keyof typeof portals, string[]][]).map(
      async ([source, urls]) => {
        const all = new Map<string, Job>()
        let error: string | undefined
        for (const url of urls) {
          try {
            const response = await request(url, {
              headers: { accept: "text/html",
                "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120 Safari/537.36" },
              signal: AbortSignal.timeout(12000),
            })
            if (!response.ok) throw new Error(`HTTP ${response.status}`)
            for (const job of parsePortalPage(source, await response.text()))
              all.set(job.externalId, job)
          } catch (e) { error = e instanceof Error ? e.message : "failed" }
        }
        return { jobs: [...all.values()],
          feed: { name: source, returned: all.size,
            ...(all.size ? {} : { error: error ?? "no jobs parsed" }) } }
      }))
  const jobs = settled.flatMap(s => s.jobs)
  return { jobs, returned: jobs.length, feeds: settled.map(s => s.feed) }
}
