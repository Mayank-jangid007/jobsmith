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
