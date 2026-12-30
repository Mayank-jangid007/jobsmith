import assert from "node:assert/strict"
import test from "node:test"
import { parseRemoteFeed } from "../src/remote.ts"
test("remote feed rows normalize to India-eligible developer jobs", () => {
  const jobs = parseRemoteFeed("himalayas", { jobs: [{ id: "1", title: "Frontend Developer", companyName: "Acme", applicationLink: "https://acme.example/apply", locationRestrictions: ["India"], description: "React TypeScript", categories: ["Engineering"] }] })
  assert.equal(jobs.length, 1); assert.equal(jobs[0]?.source, "remote"); assert.ok(jobs[0]?.skills.includes("React"))
})
import { filterGlobalStages } from "@jobsmith/core/eligibility"
test("foreign junior jobs are kept and counted, senior and core-Java removed transparently", () => {
  const base = { source: "remote" as const, slug: "x", company: "Acme", externalId: "1", location: "Berlin, Germany", description: "React", skills: ["React"], applyUrl: "https://acme.example/apply" }
  const result = filterGlobalStages([
    { ...base, title: "Frontend Developer" },
    { ...base, externalId: "2", title: "Senior Frontend Developer" },
    { ...base, externalId: "3", title: "Java Developer", description: "Spring Boot" },
  ])
  assert.equal(result.foreign, 3); assert.equal(result.jobs.length, 1)
  assert.equal(result.seniorRemoved, 1); assert.equal(result.coreJavaRemoved, 1)
})

test("epoch-second feed dates become ISO postedAt", () => {
  const jobs = parseRemoteFeed("arbeitnow", { data: [{ slug: "x", title: "Frontend Developer", company_name: "Acme", url: "https://acme.example/apply", location: "Berlin", created_at: 1798612813, description: "React" }] })
  assert.equal(jobs[0]?.postedAt, new Date(1798612813 * 1000).toISOString())
})
