import assert from "node:assert/strict"
import test from "node:test"
import type { SourceConnector } from "@jobsmith/core"
import { ashby, greenhouse, lever } from "../src/index.ts"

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
  for (const create of [greenhouse, lever, ashby]) {
    const api = create(async () => new Response(null, { status: 429, headers: { "Retry-After": "60" } }))
    assert.deepEqual(await api.fetchJobs({ ...board, source: api.source }), {
      ok: false, error: "HTTP 429", status: 429, retryAfter: "60",
    })
  }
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
