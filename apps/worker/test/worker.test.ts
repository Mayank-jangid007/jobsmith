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

test("experience ranges use the lower bound, without treating company age as a requirement", () => {
  const eligible = ["1 to 4 years of professional experience", "Founded 12 years ago", "2+ years' experience"]
  const rejected = ["3–5 years of relevant experience", "5+ years of software development experience", "4 years’ experience"]
  const input = [...eligible, ...rejected].map(description => ({ ...job, description }))
  assert.deepEqual(filterJobs(input).jobs.map(row => row.description), eligible)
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
  assert.deepEqual(result.counts, {
    boardsAttempted: 3, boardsFetched: 2, sourcesFetched: 2, returned: 3, fetched: 3,
    india: 3, developers: 3, afterFilter: 2, afterDedupe: 1,
  })
  assert.deepEqual(result.errors, ["ashby/other failed: HTTP 503"])
  assert.deepEqual(lines, [
    "greenhouse/example returned 2, listed 2", "lever/example-inc returned 1, listed 1",
    "ashby/other failed: HTTP 503",
    "greenhouse fetched: 2, failed boards: 0", "lever fetched: 1, failed boards: 0",
    "ashby fetched: 0, failed boards: 1",
    "Boards fetched: 2/3, sources: 2/3", "Returned: 3, listed: 3, India: 3, developer: 3", "After filter: 2", "After dedupe: 1",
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
