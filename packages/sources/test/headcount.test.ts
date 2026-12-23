import assert from "node:assert/strict"
import test from "node:test"
import { classifyLink, headcount } from "../src/index.ts"

const window = { since: "2026-11-01T00:00:00Z", until: "2026-11-02T00:00:00Z" }
const known = (value: unknown) => ({ state: "known", value })
const posting = (url: string) => ({
  posting_status: "listed", application_url: known(url), source_posted_at: "2026-10-30",
})
const job = {
  job_id: "1", currentness: "current", employer_name: known("Example"), title: known("Software Engineer I"),
  description: known("React and TypeScript"), work_arrangement: { state: "derived", value: "remote" },
  locations: [known({ city: "Bengaluru", country: "IN" })],
  postings: [posting("https://careers.example.org/1")],
}
function page(used: number, data: unknown[] = [], next_cursor: string | null = null) {
  return Response.json({ data, next_cursor }, { headers: {
    "X-Data-Records-Used": String(used), "X-Data-Records-Remaining": String(100000 - used),
    "X-Data-Records-Charged": String(data.length),
  } })
}

function fixture(...pages: Response[]) {
  const calls: { url: URL; init?: RequestInit }[] = []
  const connector = headcount(async (url, init) => {
    calls.push({ url: new URL(String(url)), init })
    return pages.shift() ?? new Response(null, { status: 500 })
  }, async () => {})
  return { calls, run: () => connector.fetchJobs(window) }
}

// Test files run in isolated processes. Never use an inherited API key for fixtures.
test.beforeEach(() => {
  process.env.HEADCOUNT_API_KEY = "fixture"
  delete process.env.HEADCOUNT_MONTHLY_CAP
})

test("wrapped fields, public posting selection, seniority, country and rejected records are counted", async () => {
  const credit = { required: true, text: "Source", link: "https://example.org/" }
  const data = [
    { ...job, postings: [...job.postings, { ...posting("https://jobs.lever.co/example/1"), attribution: credit }] },
    { ...job, job_id: "2", description: { state: "source_omitted" } },
    { ...job, postings: [posting("https://example.org/login")] },
    { ...job, postings: [posting("javascript:void(0)")] },
    { ...job, employer_name: { state: "source_omitted", value: "ignored" } },
    { ...job, description: known("Requires 5 years of experience") },
    { ...job, title: known("Senior Developer") },
    { ...job, title: known("Analyst") },
    { ...job, locations: [known({ country: "GB", city: "London" })] },
    { ...job, stale: true },
    { ...job, postings: [{ ...job.postings[0], latest_application_check: { result: "closed" } }] },
  ]
  const { calls, run } = fixture(page(20), page(31, data))
  const result = await run()
  assert.ok(result.ok)
  assert.deepEqual(result.usage, { records: 11, monthlyUsed: 31, cap: 50000, invalid: 4, loginWalls: 1,
    directAts: 1, companySites: 5, india: 5, developers: 5, discovered: 1 })
  assert.deepEqual([result.before, result.after], [11, 3])
  assert.deepEqual(result.boards, [{ source: "lever", company: "Example", slug: "example" }])
  assert.deepEqual(result.jobs[0], {
    source: "headcount", slug: "india", company: "Example", externalId: "1", title: "Software Engineer I",
    location: "Bengaluru", countries: ["IN"], skills: ["React", "TypeScript"], remote: true,
    description: "React and TypeScript", postedAt: "2026-10-30T00:00:00.000Z",
    linkType: "direct-ats", applyUrl: "https://jobs.lever.co/example/1", attribution: { text: credit.text, link: credit.link },
  })
  assert.equal(result.jobs[1]?.linkType, "company-site")
  assert.equal(result.jobs[1]?.description, "")
  assert.deepEqual(calls.map(call => call.url.pathname), ["/v1/jobs/count", "/v1/jobs"])
  for (const { url, init } of calls) {
    assert.equal(url.origin, "https://api.headcountlabs.com")
    assert.equal(url.searchParams.get("country"), null)
    assert.ok((url.searchParams.get("title_advanced")?.length ?? Infinity) <= 200)
    assert.equal(url.searchParams.get("first_seen_since"), window.since)
    assert.equal(url.searchParams.get("first_seen_until"), window.until)
    assert.ok(url.searchParams.get("title_advanced")?.includes("developer"))
    assert.equal(new Headers(init?.headers).get("Authorization"), "Bearer fixture")
    assert.equal(init?.redirect, "error")
    assert.ok(!url.href.includes("fixture"))
  }
})

test("only supported ATS hosts and posting paths yield board slugs", () => {
  for (const [source, path] of Object.entries({
    greenhouse: "job-boards.greenhouse.io/acme/jobs/1", lever: "jobs.lever.co/acme/2/apply",
    ashby: "jobs.ashbyhq.com/acme/3", workable: "apply.workable.com/acme/j/4/",
    smartrecruiters: "jobs.smartrecruiters.com/acme/5", recruitee: "acme.recruitee.com/o/6",
  })) {
    assert.deepEqual(classifyLink("https://" + path), { type: "direct-ats", board: { source, slug: "acme" } })
  }
  for (const path of ["www.linkedin.com/jobs/1", "naukri.com/1", "internshala.com/1", "jobs.lever.co/acme/login",
    "auth.example.org/1", "example.org/sign-in?next=1"]) {
    assert.equal(classifyLink("https://" + path)?.type, "login-wall")
  }
  assert.deepEqual(classifyLink("https://boards.greenhouse.io/embed/job_app?for=example&token=123")?.board,
    { source: "greenhouse", slug: "example" })
  assert.equal(classifyLink("https://jobs.lever.co.evil.invalid/acme/1")?.board, undefined)
  assert.equal(classifyLink("https://user@example.org"), null)
  assert.equal(classifyLink("http://example.org"), null)
})

test("absent key and invalid cap make no requests, absent usage fails closed", async () => {
  const f = fixture(Response.json({ count: 1 }))
  delete process.env.HEADCOUNT_API_KEY
  assert.equal((await f.run()).ok, false)
  process.env.HEADCOUNT_API_KEY = "fixture"
  for (const cap of ["100001", "-1", "five", "1.5"]) {
    process.env.HEADCOUNT_MONTHLY_CAP = cap
    assert.equal((await f.run()).ok, false)
  }
  assert.equal(f.calls.length, 0)
  process.env.HEADCOUNT_MONTHLY_CAP = "100"
  assert.equal((await f.run()).ok, false)
  assert.equal(f.calls.length, 1)
})

test("usage at cap stops after a free count and a short budget bounds the very first page", async () => {
  process.env.HEADCOUNT_MONTHLY_CAP = "10"
  const full = fixture(page(10))
  assert.equal((await full.run()).stopped, true)
  assert.equal(full.calls.length, 1)
  const near = fixture(page(8), page(10, [job, null], "next"))
  const result = await near.run()
  assert.ok(result.ok && result.stopped)
  assert.equal(near.calls.length, 2)
  assert.equal(near.calls[1]?.url.searchParams.get("limit"), "2")
  assert.deepEqual(result.resume, { ...window, cursor: "next", limit: 2 })
  assert.equal(result.usage.records, 2)
  assert.equal(result.usage.invalid, 1)
})

test("opaque cursors retain page size and account usage can halt a walk before its next page", async () => {
  const f = fixture(page(0), page(1, [job], "a+b/c"), page(49990, [{ ...job, job_id: "2" }], "more"))
  const result = await f.run()
  assert.ok(result.ok && result.stopped)
  assert.equal(result.usage.records, 2)
  assert.equal(f.calls.length, 3)
  assert.equal(f.calls[2]?.url.searchParams.get("cursor"), "a+b/c")
  assert.deepEqual(f.calls.slice(1).map(c => c.url.searchParams.get("limit")), ["250", "250"])
})

test("a per-run record budget stops after whole pages and returns a resume cursor", async () => {
  const calls: URL[] = []
  const pages = [page(0), page(100, Array.from({ length: 100 }, (_, i) => ({ ...job, job_id: String(i) })), "next-page")]
  const connector = headcount(async url => {
    calls.push(new URL(String(url)))
    return pages.shift() ?? new Response(null, { status: 500 })
  }, async () => {})
  const result = await connector.fetchJobs({ ...window, limit: 100, maxRecords: 150 })
  assert.ok(result.ok && result.stopped)
  assert.equal(result.usage.records, 100)
  assert.equal(calls.length, 2)
  assert.deepEqual(result.resume, { ...window, cursor: "next-page", limit: 100, maxRecords: 150 })
})

test("HTTP errors expose retry guidance without echoing secrets or retrying", async () => {
  const f = fixture(page(5), new Response("fixture", { status: 429, headers: { "retry-after": "30" } }))
  const result = await f.run()
  assert.ok(!result.ok)
  assert.equal(result.retryAfter, "30")
  assert.equal(f.calls.length, 2)
  assert.ok(!JSON.stringify(result).includes("fixture"))
})

test("a bad response after a charge counts the records and never follows another page", async () => {
  const f = fixture(page(8), new Response("invalid", { headers: {
    "X-Data-Records-Used": "10", "X-Data-Records-Charged": "2", "X-Data-Records-Remaining": "99990",
  } }))
  const result = await f.run()
  assert.ok(!result.ok)
  assert.equal(result.usage.records, 2)
  assert.equal(result.usage.monthlyUsed, 10)
  assert.equal(f.calls.length, 2)
})
