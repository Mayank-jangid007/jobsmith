import assert from "node:assert/strict"
import test from "node:test"
import type { CompanySlug, Job } from "@jobsmith/core"
import { match } from "@jobsmith/core"
import { ashby, greenhouse, lever, recruitee, smartrecruiters, workable } from "@jobsmith/sources"
import { dedupeJobs, filterJobs } from "../src/jobs.ts"
import { runPipeline } from "../src/pipeline.ts"

const job: Job = {
  company: "Example", source: "greenhouse", slug: "example", externalId: "1",
  title: "Software Engineer", location: "Pune", description: "", skills: [],
  applyUrl: "https://boards.greenhouse.io/example/jobs/1",
}

test("filter counts junior and unlevelled developer roles with positive India signals", () => {
  const eligible = [
    job,
    { ...job, title: "SDE-1", location: "Remote - India" },
    { ...job, title: "Junior Frontend Engineer", location: "Bengaluru" },
    { ...job, title: "Software Development Engineer I", location: "Hyderabad" },
    { ...job, title: "Full Stack Developer Intern", location: "Gurgaon" },
    { ...job, title: "SDE1", location: "IN" },
    { ...job, title: "Associate Backend Engineer", location: "London / Mumbai" },
    { ...job, title: "Software Engineering Intern", location: "Remote", countries: ["IN"] },
    { ...job, title: "Java Engineer (1-3 years)" },
  ]
  const rejected = [
    ...["Remote", "Indianapolis, IN", "Indiana", "Singapore", ""].map(location => ({ ...job, location })),
    ...[
      "Senior Software Engineer", "Sr. Developer", "Engineering Manager", "Staff SWE",
      "Tech Lead - Java Developer", "Principal Programmer", "SDE III", "Software Engineer 3",
      "Software Architect", "Sales Engineer", "Business Developer", "Developer Advocate", "Recruiter",
      "Software Engineer (5+ years)", "Web Developer - 3–5 yrs",
    ].map(title => ({ ...job, title })),
  ]
  const all = [...eligible, ...rejected]
  assert.deepEqual(filterJobs(all), { before: all.length, after: eligible.length, jobs: eligible })
})

test("dedupe uses all three normalized fields and retains original source links", () => {
  const alternate = {
    ...job, company: " EXAMPLE ", title: "software  engineer", location: "pune ",
    externalId: "2", applyUrl: "https://boards.greenhouse.io/example/jobs/2",
  }
  const result = dedupeJobs([
    job, alternate, { ...job, company: "Other" }, { ...job, location: "Delhi" },
    { ...job, title: "Backend Engineer" },
  ])
  assert.equal(result.before, 5)
  assert.equal(result.after, 4)
  assert.deepEqual(result.jobs[0], { ...job, alternatives: [alternate] })
  assert.equal(result.jobs.length, 4)
})

test("empty input reports zero counts", () => {
  assert.deepEqual(filterJobs([]), { before: 0, after: 0, jobs: [] })
  assert.deepEqual(dedupeJobs([]), { before: 0, after: 0, jobs: [] })
})

const boards: CompanySlug[] = [
  { source: "greenhouse", slug: "example", company: "Example" },
  { source: "lever", slug: "example-inc", company: "Example" },
  { source: "ashby", slug: "other", company: "Other" },
]

test("the pipeline prints every count and returns usable jobs across a partial outage", async () => {
  const lines: string[] = []
  const result = await runPipeline(boards, {
    greenhouse: greenhouse(async () => Response.json({ jobs: [
      { id: 1, title: job.title, location: { name: "Pune" }, absolute_url: job.applyUrl, content: "Java and SQL" },
      { id: 2, title: "Senior Developer", location: { name: "Delhi" }, absolute_url: job.applyUrl },
    ] })),
    lever: lever(async () => Response.json([{
      id: "b", text: job.title, categories: { location: "Pune" }, country: "IN",
      applyUrl: "https://jobs.lever.co/example-inc/b/apply",
    }])),
    ashby: ashby(async () => new Response(null, { status: 503 })),
    workable: workable(unused), smartrecruiters: smartrecruiters(unused), recruitee: recruitee(unused),
  }, line => lines.push(line))
  assert.deepEqual(result.counts, { fetched: 3, afterFilter: 2, afterDedupe: 1 })
  assert.deepEqual(result.errors, ["ashby/other failed: HTTP 503"])
  assert.deepEqual(lines, [
    "greenhouse/example returned 2, listed 2", "lever/example-inc returned 1, listed 1",
    "ashby/other failed: HTTP 503",
    "greenhouse fetched: 2, failed boards: 0", "lever fetched: 1, failed boards: 0",
    "ashby fetched: 0, failed boards: 1", "Fetched: 3", "After filter: 2", "After dedupe: 1",
  ])
  const [first] = result.jobs
  assert.ok(first)
  assert.equal(first.alternatives[0]?.source, "lever")
  assert.deepEqual(match({ userId: "test", skills: ["java"] }, first), {
    matchedSkills: ["Java"], missingSkills: ["SQL"], score: 50,
  })
})

async function unused(): Promise<Response> {
  assert.fail("Unexpected board request")
}

test("all six built-in boards run with injected offline responses", async () => {
  const lines: string[] = []
  const result = await runPipeline(undefined, {
    greenhouse: greenhouse(async () => Response.json({ jobs: [
      { id: 1, title: "Software Developer", location: { name: "India" }, absolute_url: job.applyUrl },
    ] })),
    lever: lever(async () => Response.json([{
      id: "b", text: "SDE", categories: { location: "Remote" }, country: "IN",
      applyUrl: "https://jobs.lever.co/example/b/apply",
    }])),
    ashby: ashby(async () => Response.json({ jobs: [
      { isListed: false },
      {
        title: "Software Engineer I", location: "Remote", address: { postalAddress: { addressCountry: "India" } },
        jobUrl: "https://jobs.ashbyhq.com/example/c", applyUrl: "https://jobs.ashbyhq.com/example/c/application",
      },
    ] })),
    workable: workable(async () => Response.json({ jobs: [
      { shortcode: "d", title: job.title, location: { city: "Pune" }, url: "https://apply.workable.com/example/j/d/" },
    ] })),
    smartrecruiters: smartrecruiters(async () => Response.json({
      totalFound: 1, content: [{ id: "123", name: job.title, location: { country: "in" } }],
    })),
    recruitee: recruitee(async () => Response.json({ offers: [
      { id: 6, title: job.title, country: "India", careers_url: "https://example.recruitee.com/o/dev" },
    ] })),
  }, line => lines.push(line))
  assert.deepEqual(result.counts, { fetched: 6, afterFilter: 6, afterDedupe: 6 })
  assert.deepEqual(result.errors, [])
  const sources = ["greenhouse", "lever", "ashby", "workable", "smartrecruiters", "recruitee"]
  assert.deepEqual(result.jobs.map(row => row.source), sources)
  for (const source of sources) assert.ok(lines.includes(source + " fetched: 1, failed boards: 0"))
})
