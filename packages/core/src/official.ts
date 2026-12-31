import type { BoardSource, Job } from "./index.ts"

type Link = {
  type: NonNullable<Job["linkType"]>
  board?: { source: BoardSource; slug: string }
}

// Classify supplied links only. Never visit a page to see if it asks for a login.
export function classifyLink(href: string): Link | null {
  const url = URL.parse(href)
  if (!url || url.protocol !== "https:" || url.username || url.password || url.port) return null
  const host = url.hostname
  let path: string
  try { path = decodeURIComponent(url.pathname + url.search + url.hash) } catch { return null }
  if (/(^|\.)(linkedin\.com|naukri\.com|internshala\.com|indeed\.com|glassdoor\.com)$/.test(host)
    || /^(login|auth|accounts|signin|sso)\./.test(host)
    || /(?:^|[\/?.#=&_-])(?:log-?in|sign-?in|auth|sso|register)(?:$|[\/?.#=&_-])/i.test(path)) return { type: "login-wall" }

  const [, first, second, third] = url.pathname.split("/")
  const tenant = host.match(/^([a-z0-9-]+)\.recruitee\.com$/)?.[1]
  let source: BoardSource | undefined
  let slug: string | undefined
  if (/^(?:boards|job-boards)(?:\.eu)?\.greenhouse\.io$/.test(host) && second === "jobs" && third) source = "greenhouse"
  if (/^jobs(?:\.eu)?\.lever\.co$/.test(host) && second) source = "lever"
  if (host === "jobs.ashbyhq.com" && second) source = "ashby"
  if (host === "apply.workable.com" && second === "j" && third) source = "workable"
  if (host === "jobs.smartrecruiters.com" && second) source = "smartrecruiters"
  if (host === "jobs.smartrecruiters.com" && first === "oneclick-ui") { source = "smartrecruiters"; slug = url.searchParams.get("dcr_ci") ?? third }
  if (tenant && first === "o" && second) source = "recruitee"
  slug = slug ?? tenant ?? first
  if (/^(?:boards|job-boards)(?:\.eu)?\.greenhouse\.io$/.test(host)
    && first === "embed" && second === "job_app" && url.searchParams.has("token")) {
    source = "greenhouse"
    slug = url.searchParams.get("for") ?? undefined
  }
  if (source && slug && /^[\w-][\w.-]*$/.test(slug)) {
    return { type: "direct-ats", board: { source, slug } }
  }
  if (/(^|\.)(?:myworkdayjobs\.com|myworkdaysite\.com|icims\.com|taleo\.net|successfactors\.(?:com|eu)|oraclecloud\.com)$/.test(host)
    || host === "apply.workable.com" || host === "jobs.smartrecruiters.com") return { type: "direct-ats" }
  return { type: "company-site" }
}

type Destination = Pick<Job, "source" | "slug" | "applyUrl" | "linkType">

// Keep the feed's canonical job ID, but persist the actual board and tenant.
export function officialBoard(job: Destination) {
  if (job.linkType === "login-wall" || job.linkType === "company-site") return null
  const board = classifyLink(job.applyUrl)?.board
  if (!board) return null
  if (job.source === "headcount") {
    if (job.linkType !== "direct-ats") return null
  } else if (board.source !== job.source || board.slug.toLowerCase() !== job.slug.toLowerCase()) return null
  const url = new URL(job.applyUrl)
  // Lever feeds often give the posting page (jobs.lever.co/slug/id), which has
  // no application form; the form lives under /apply.
  if (board.source === "lever") {
    const parts = url.pathname.split("/").filter(Boolean)
    if (parts.length === 2) url.pathname = "/" + parts.join("/") + "/apply"
  }
  // Ashby posting pages hide the form behind an Apply tab; /application
  // renders it directly.
  if (board.source === "ashby") {
    const parts = url.pathname.split("/").filter(Boolean)
    if (parts.length === 2) url.pathname = "/" + parts.join("/") + "/application"
  }
  if (board.source === "recruitee" && !/\/c\/new$/.test(url.pathname)) url.pathname = url.pathname.replace(/\/+$/, "") + "/c/new"
  if (board.source === "workable" && !/\/apply$/.test(url.pathname)) url.pathname = url.pathname.replace(/\/+$/, "") + "/apply"
  return { ...board, url }
}

export function isOfficialBoardJob(job: Destination) {
  return officialBoard(job) !== null
}

// Every job is agent-eligible (Mayank, 31 Dec 2026): official boards
// keep their canonical form URL; company-site and aggregator links are
// followed as-is and the agent clicks through to the real form,
// pausing (never bypassing) on login walls and CAPTCHAs.
export function agentDestination(job: Destination) {
  const board = officialBoard(job)
  if (board) return { source: board.source as string, slug: board.slug, url: board.url }
  const url = URL.parse(job.applyUrl)
  if (!url || url.protocol !== "https:" || url.username || url.password) return null
  return { source: job.source as string, slug: job.slug, url }
}

export function isAgentEligibleJob(job: Destination) {
  return agentDestination(job) !== null
}

// Exact reason a link is unapproved, for the tracker. "Unapproved
// application URL." alone told the user nothing (31 Dec 2026): which
// host, what kind of link, and that nothing was opened or submitted.
export function unapprovedReason(job: Destination): string {
  const url = URL.parse(job.applyUrl)
  const host = url?.hostname ?? "an unreadable link"
  const why = !url
    ? "the link could not be read"
    : url.protocol !== "https:"
      ? "the link is not a secure https link"
      : "the link carries embedded credentials"
  return `Unapproved application URL — not submitted. The agent stopped before opening the link (${host}) because ${why}. Nothing was filled or submitted, and an instruction cannot change this link. Open the official form yourself from the tracker, or remove this job.`
}
