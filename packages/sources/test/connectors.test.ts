import assert from "node:assert/strict"
import test from "node:test"
import type { SourceConnector } from "@jobsmith/core"
import { ashby, greenhouse, lever, recruitee, smartrecruiters, workable } from "../src/index.ts"

const board = { company: "Example", slug: "example" }

function fixture(url: string, body: unknown): typeof fetch {
  return async (input, init) => {
    assert.equal(input, url)
    assert.equal(init?.method ?? "GET", "GET")
    return Response.json(body)
  }
}

async function success(connector: SourceConnector) {
  const result = await connector.fetchJobs({ ...board, source: connector.source })
  if (!result.ok) assert.fail(result.error)
  return result
}

test("Greenhouse keeps the post ID, official company URL and decoded description", async () => {
  const applyUrl = "https://careers.example.com/jobs?gh_jid=123"
  const body = { jobs: [{
    id: 123, internal_job_id: 456, title: " Java Developer ", location: { name: "Delhi" },
    content: "&lt;p&gt;Java &amp; SQL&lt;/p&gt;", absolute_url: applyUrl,
  }] }
  const result = await success(greenhouse(fixture(
    "https://boards-api.greenhouse.io/v1/boards/example/jobs?content=true", body,
  )))
  assert.deepEqual(result, {
    ok: true, before: 1, after: 1,
    jobs: [{
      ...board, source: "greenhouse", externalId: "123", title: "Java Developer",
      location: "Delhi", description: "Java & SQL", skills: ["Java", "SQL"], applyUrl,
    }],
  })
})

test("Lever uses the application form, extra locations and requirements list", async () => {
  const applyUrl = "https://jobs.lever.co/example/abc/apply"
  const body = [{
    id: "abc", text: "Web Developer", hostedUrl: "https://jobs.lever.co/example/abc", applyUrl,
    categories: { location: "London", allLocations: ["London", "Pune"] },
    descriptionPlain: "JavaScript", lists: [{ content: "<li>Node.js</li>" }],
  }]
  const result = await success(lever(fixture("https://api.lever.co/v0/postings/example?mode=json", body)))
  assert.deepEqual(result.jobs, [{
    ...board, source: "lever", externalId: "abc", title: "Web Developer", location: "London / Pune",
    description: "JavaScript\nNode.js", skills: ["JavaScript", "Node.js"], applyUrl,
  }])
})

test("Ashby counts unlisted exclusions and preserves India eligibility and official form", async () => {
  const applyUrl = "https://jobs.ashbyhq.com/example/def/application"
  const body = { jobs: [{ isListed: false }, {
    id: "def", title: "SDE I", isListed: true, location: "Remote",
    secondaryLocations: [{ location: "Hybrid", address: { addressCountry: "IN" } }],
    descriptionPlain: "C++ or C#", applyUrl,
  }] }
  const result = await success(ashby(fixture("https://api.ashbyhq.com/posting-api/job-board/example", body)))
  assert.deepEqual(result, {
    ok: true, before: 2, after: 1,
    jobs: [{
      ...board, source: "ashby", externalId: "def", title: "SDE I", location: "Remote / Hybrid", countries: ["IN"],
      description: "C++ or C#", skills: ["C++", "C#"], applyUrl,
    }],
  })
})

test("Workable uses the shortcode, details and direct application URL", async () => {
  const applyUrl = "https://apply.workable.com/example/j/ABC/apply/"
  const result = await success(workable(fixture("https://apply.workable.com/api/v1/widget/accounts/example?details=true", {
    jobs: [{
      shortcode: "ABC", title: "Developer", location: { city: "Pune", countryCode: "IN" },
      description: "<p>React</p>", requirements: "SQL", application_url: applyUrl,
    }],
  })))
  assert.deepEqual(result.jobs, [{
    ...board, source: "workable", externalId: "ABC", title: "Developer", location: "Pune",
    countries: ["IN"], description: "React\nSQL", skills: ["React", "SQL"], applyUrl,
  }])
})

test("Workable widget fields retain flat and secondary locations, publication and remote status", async () => {
  const { jobs } = await success(workable(async () => Response.json({ jobs: [{
    shortcode: "123", title: "Developer", city: "London", country: "United Kingdom",
    locations: [{ city: "Pune", countryCode: "IN" }], telecommuting: true,
    published_on: "2026-01-02", url: "https://apply.workable.com/example/j/123/",
  }] })))
  assert.equal(jobs[0]?.location, "London / Pune")
  assert.deepEqual(jobs[0]?.countries, ["United Kingdom", "IN"])
  assert.equal(jobs[0]?.remote, true)
  assert.equal(jobs[0]?.postedAt, "2026-01-02T00:00:00.000Z")
})

test("Workable fetches Fioneer directly from the widget API with redirects blocked", async () => {
  const applyUrl = "https://apply.workable.com/j/TEST/apply/"
  const widget = fixture("https://apply.workable.com/api/v1/widget/accounts/fioneer?details=true", {
    jobs: [{ shortcode: "TEST", title: "Developer", location: "Pune", application_url: applyUrl }],
  })
  const api = workable(async (input, init) => {
    assert.equal(init?.redirect, "error")
    if (input === "https://www.workable.com/api/accounts/fioneer?details=true") {
      throw new TypeError("fetch failed", { cause: new Error("unexpected redirect") })
    }
    return widget(input, init)
  })
  const result = await api.fetchJobs({ source: "workable", slug: "fioneer", company: "SAP Fioneer" })
  if (!result.ok) assert.fail(result.error)
  assert.equal(result.before, 1)
  assert.equal(result.after, 1)
  assert.equal(result.jobs[0]?.applyUrl, applyUrl)
})

test("SmartRecruiters advances by returned rows and links to public postings", async () => {
  let offset = 0
  const result = await success(smartrecruiters(async input => {
    assert.equal(input, "https://api.smartrecruiters.com/v1/companies/example/postings?limit=100&offset=" + offset)
    return Response.json({ offset, totalFound: 2, content: [{
      id: String(++offset), name: "Java Developer", location: { city: "Remote", country: "in" },
      ref: "https://api.smartrecruiters.com/v1/companies/example/postings/" + offset,
    }] })
  }))
  assert.equal(result.before, 2)
  assert.equal(result.after, 2)
  assert.deepEqual(result.jobs.map(job => job.externalId), ["1", "2"])
  assert.deepEqual(result.jobs[1], {
    ...board, source: "smartrecruiters", externalId: "2", title: "Java Developer", location: "Remote",
    countries: ["in"], description: "", skills: ["Java"], applyUrl: "https://jobs.smartrecruiters.com/example/2",
  })
})

test("an incomplete SmartRecruiters board fails instead of returning partial results", async () => {
  const api = smartrecruiters(async () => Response.json({ totalFound: 1, content: [] }))
  const result = await api.fetchJobs({ ...board, source: api.source })
  if (result.ok) assert.fail("Expected an incomplete board error")
  assert.match(result.error, /Incomplete board/)
})

test("Recruitee retains secondary locations, requirements and the form link", async () => {
  const applyUrl = "https://example.recruitee.com/o/dev/c/new"
  const result = await success(recruitee(fixture("https://example.recruitee.com/api/offers", {
    offers: [{
      id: 45, title: "Developer", city: "London", country_code: "GB",
      locations: [{ city: "Pune", country_code: "IN" }], requirements: "<p>Python</p>",
      careers_apply_url: applyUrl, careers_url: "https://example.recruitee.com/o/dev",
    }],
  })))
  assert.deepEqual(result.jobs, [{
    ...board, source: "recruitee", externalId: "45", title: "Developer", location: "London / Pune",
    countries: ["GB", "IN"], description: "Python", skills: ["Python"], applyUrl,
  }])
})

test("a valid empty board is a successful fetch", async () => {
  assert.deepEqual(await success(lever(async () => Response.json([]))), {
    ok: true, before: 0, after: 0, jobs: [],
  })
})

test("a nested transport error identifies the failed lookup", async () => {
  const api = lever(async () => {
    throw new TypeError("fetch failed", { cause: new Error("getaddrinfo ENOTFOUND api.lever.co") })
  })
  assert.deepEqual(await api.fetchJobs({ ...board, source: "lever" }), {
    ok: false, error: "fetch failed (getaddrinfo ENOTFOUND api.lever.co)",
  })
})

test("all connectors surface HTTP errors and Retry-After", async () => {
  for (const create of [greenhouse, lever, ashby, workable, smartrecruiters, recruitee]) {
    const api = create(async () => new Response(null, { status: 429, headers: { "Retry-After": "60" } }))
    assert.deepEqual(await api.fetchJobs({ ...board, source: api.source }), {
      ok: false, error: "HTTP 429", status: 429, retryAfter: "60",
    })
  }
})

test("invalid boards fail before fetching and malformed postings keep their row number", async () => {
  let requests = 0
  const api = greenhouse(async () => {
    requests++
    return Response.json({ jobs: [
      { id: 1, title: "Developer", absolute_url: "https://careers.example.com/jobs/1" },
      { title: "Missing id" },
    ] })
  })
  assert.deepEqual(await api.fetchJobs({ ...board, source: api.source, slug: "../other" }), {
    ok: false, error: "Invalid board source or slug",
  })
  assert.equal(requests, 0)
  assert.deepEqual(await api.fetchJobs({ ...board, source: api.source }), {
    ok: false, error: "Posting 2: Error: Invalid id",
  })
  assert.equal(requests, 1)
})

test("network, JSON, shape and unsafe URL errors cannot look like empty boards", async () => {
  const failures: (typeof fetch)[] = [
    async () => { throw new Error("offline") },
    async () => new Response("invalid JSON"),
    async () => Response.json({ jobs: {} }),
    async () => Response.json({ jobs: [{ title: "Missing id" }] }),
    async () => Response.json({ jobs: [{ id: 1, title: "Developer", absolute_url: "javascript:void(0)" }] }),
  ]
  for (const request of failures) {
    const result = await greenhouse(request).fetchJobs({ ...board, source: "greenhouse" })
    if (result.ok) assert.fail("Expected a connector error")
    assert.ok(result.error)
  }
})
