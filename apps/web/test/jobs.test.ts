import assert from "node:assert/strict"
import test from "node:test"
import type { JobsSnapshot, Listing } from "@jobsmith/core"
import { defaults, explain, findJobs, parseSkills, publicSnapshot, readTracker, track } from "../app/jobs/data.ts"
import data from "../data/jobs.json" with { type: "json" }

const first: Listing = {
  id: "greenhouse/example/1", company: "Test A", title: "Front-end Developer", source: "greenhouse",
  externalId: "1", slug: "example", location: "Bengaluru / Pune", skills: ["React", "C++", "SQL"],
  remote: false, applyUrl: "https://example.invalid/1", postedAt: "2026-01-02T00:00:00.000Z",
}
const second = {
  ...first, company: "Test B", title: "Backend Developer Intern", id: "lever/example/1", source: "lever",
  skills: ["Java", "Spring Boot"], location: "Remote, Gurgaon", remote: true, postedAt: "2026-01-04T00:00:00.000Z",
} satisfies Listing
const third = { ...first, id: "third", title: "Software Engineer", skills: [], postedAt: undefined }
const jobs = [first, third, second]

test("the web snapshot has consistent counts, safe links, unique IDs and explicit provenance", () => {
  const snapshot = data as JobsSnapshot
  assert.ok(["live", "fixture"].includes(snapshot.origin))
  assert.ok(Date.parse(snapshot.generatedAt))
  assert.equal(snapshot.jobs.length, snapshot.counts.afterDedupe)
  assert.equal(snapshot.failedBoards.length + snapshot.counts.boardsFetched, snapshot.counts.boardsAttempted)
  assert.equal(new Set(snapshot.jobs.map(job => job.id)).size, snapshot.jobs.length)
  for (const job of snapshot.jobs) {
    assert.ok(job.company && job.title && job.location && job.source && job.id)
    assert.equal(typeof job.remote, "boolean")
    assert.ok(job.skills.every(skill => typeof skill === "string"))
    assert.equal(new URL(job.applyUrl).protocol, "https:")
    if (job.postedAt) assert.equal(new Date(job.postedAt).toISOString(), job.postedAt)
  }
  assert.equal(publicSnapshot({ ...snapshot, origin: "fixture" }), null)
  assert.deepEqual(publicSnapshot({ ...snapshot, origin: "live", jobs: [] })?.jobs, [])
})

test("newest first, undated last, with case-insensitive search over multiple fields", () => {
  assert.deepEqual(findJobs(jobs, defaults, {}), [second, first, third])
  assert.deepEqual(findJobs(jobs, { ...defaults, query: " TEST c++   greenHOUSE " }, {}), [first])
  assert.deepEqual(findJobs(jobs, { ...defaults, query: "spring intern" }, {}), [second])
  assert.deepEqual(findJobs(jobs, { ...defaults, query: "React Java" }, {}), [])
  assert.deepEqual(findJobs([], defaults, {}), [])
})

test("city aliases, role, remote and tracker filters combine without hiding other jobs by default", () => {
  const tracker = track({}, second.id, "Saved")
  assert.deepEqual(findJobs(jobs, { ...defaults, role: "Frontend", city: "Bangalore" }, tracker), [first])
  assert.deepEqual(findJobs(jobs, { ...defaults, city: "Pune", remote: true }, tracker), [])
  assert.deepEqual(findJobs(jobs, { ...defaults, city: "gurugram", role: "Internship", remote: true, status: "Saved" }, tracker), [second])
  assert.deepEqual(findJobs(jobs, { ...defaults, role: "Backend", status: "Applied" }, tracker), [])
  assert.equal(findJobs(jobs, defaults, tracker).length, 3)
})

test("typed skills explain coverage without assigning a score to unknown requirements", () => {
  const skills = parseSkills(" REACT, c++, react, , Spring Boot")
  assert.deepEqual(skills, ["react", "c++", "spring boot"])
  assert.deepEqual(explain(first, skills), { score: 67, matchedSkills: ["React", "C++"], missingSkills: ["SQL"] })
  assert.deepEqual(explain(second, skills), { score: 50, matchedSkills: ["Spring Boot"], missingSkills: ["Java"] })
  assert.equal(explain(third, skills), null)
  assert.equal(explain(first, []), null)
})

test("stored statuses survive reload, replacement and undo across board-local ID collisions", () => {
  const initial = track({}, first.id, "Saved")
  const both = readTracker(JSON.stringify(track(initial, second.id, "Skipped")))
  const applied = track(both, first.id, "Applied")
  assert.deepEqual(initial, { [first.id]: "Saved" })
  assert.deepEqual(applied, { [first.id]: "Applied", [second.id]: "Skipped" })
  assert.deepEqual(track(applied, first.id, "Applied"), { [second.id]: "Skipped" })
  assert.deepEqual(readTracker("broken"), {})
  assert.deepEqual(readTracker('{"old":"unsupported"}'), {})
})

import { agentEligible, matchedJobs } from "../app/jobs/data.ts"

test("matched-for-you keeps only overlapping jobs, best score first", () => {
  const skills = parseSkills("React, SQL, Java")
  const matched = matchedJobs(jobs, skills)
  assert.deepEqual(matched.map(item => [item.job.id, item.score]), [[first.id, 67], [second.id, 50]])
  assert.deepEqual(matched[0]?.matchedSkills, ["React", "SQL"])
  assert.deepEqual(matched[0]?.missingSkills, ["C++"])
  assert.deepEqual(matchedJobs(jobs, []), [])
  assert.deepEqual(matchedJobs(jobs, ["rust"]), [])
})

test("Paid agent selection covers every job link", () => {
  assert.equal(agentEligible({ ...first, applyUrl: "https://boards.greenhouse.io/example/jobs/1" }), true)
  assert.equal(agentEligible({ ...first, applyUrl: "https://example.com/jobs/1" }), true)
  assert.equal(agentEligible({ ...first, source: "headcount", linkType: "login-wall", applyUrl: "https://www.linkedin.com/jobs/view/1" }), true)
  assert.equal(agentEligible({ ...first, applyUrl: "http://example.com/jobs/1" }), false)
  assert.equal(agentEligible({ ...first, source: "headcount", linkType: "direct-ats", applyUrl: "https://boards.greenhouse.io/example/jobs/1" }), true)
})

test("New starts at midnight in Kolkata and expires on the next local date", async () => {
  const { newJobIds } = await import("../app/jobs/data.ts")
  const before = { ...first, firstSeenAt: "2026-12-24T18:29:00.000Z" }
  const after = { ...second, firstSeenAt: "2026-12-24T18:31:00.000Z" }
  const now = Date.parse("2026-12-24T18:32:00.000Z")
  assert.deepEqual([...newJobIds([before, after], now)], [after.id])
  assert.equal(newJobIds([after], Date.parse("2026-12-25T18:30:00Z")).size, 0)
  assert.equal(newJobIds([after], now + 86_400_000).size, 0)
})

test("unknown, invalid, future and snapshot dates never invent arrivals", async () => {
  const { newJobIds } = await import("../app/jobs/data.ts")
  const now = Date.parse(first.postedAt!)
  assert.equal(newJobIds([first, { ...second, firstSeenAt: "invalid" },
    { ...third, firstSeenAt: new Date(now + 1).toISOString() }], now).size, 0)
  assert.equal(newJobIds((data as JobsSnapshot).jobs, Date.parse(data.generatedAt)).size, 0)
})

test("new counts follow visible region and skill matches", async () => {
  const { newJobIds, matchedJobs } = await import("../app/jobs/data.ts")
  const now = Date.parse(first.postedAt!)
  const rows = [first, { ...second, location: "Remote" }, { ...third, location: "London" }]
    .map(job => ({ ...job, firstSeenAt: first.postedAt }))
  for (const region of ["india", "remote", "foreign"] as const) {
    const visible = findJobs(rows, { ...defaults, region }, {})
    assert.equal(newJobIds(visible, now).size, 1)
    assert.equal(newJobIds(matchedJobs(visible, ["react"]).map(item => item.job), now).size, region === "india" ? 1 : 0)
  }
})

test("a direct source replacing a duplicate preserves the earliest first-seen date", async () => {
  const { mergeListings } = await import("../lib/paid/logic.ts")
  const previous = { ...first, source: "headcount", linkType: "company-site", firstSeenAt: first.postedAt } as const
  const [job] = mergeListings([previous], [{ ...first, firstSeenAt: second.postedAt }])
  assert.equal(job?.source, first.source)
  assert.equal(job?.firstSeenAt, first.postedAt)
})

test("a snapshot cannot supply a first-seen date even when the field is present", async () => {
  const { newJobIds } = await import("../app/jobs/data.ts")
  const firstSeenAt = "2026-12-25T00:01:00+05:30"
  const snapshot = publicSnapshot({ ...data as JobsSnapshot, origin: "live", jobs: [{ ...first, firstSeenAt }] })
  assert.ok(snapshot)
  assert.equal(snapshot.jobs.length, 1)
  assert.equal(newJobIds(snapshot.jobs, Date.parse(firstSeenAt)).size, 0)
})

test("an open list rolls over exactly at Kolkata midnight across years", async () => {
  const { newJobIds, nextIndiaMidnight } = await import("../app/jobs/data.ts")
  const midnight = Date.parse("2027-01-01T00:00:00+05:30")
  const matches = [{ ...first, firstSeenAt: new Date(midnight - 1).toISOString() }]
  assert.equal(nextIndiaMidnight(midnight - 1), midnight)
  assert.equal(nextIndiaMidnight(midnight), midnight + 86_400_000)
  assert.equal(newJobIds(matches, midnight - 1).size, 1)
  assert.equal(newJobIds(matches, midnight).size, 0)
})

test("renamed database jobs cannot give a stale snapshot copy a second badge", async () => {
  const { mergeStoredListings } = await import("../lib/paid/logic.ts")
  const { newJobIds, isNewToday } = await import("../app/jobs/data.ts")
  const now = Date.parse("2026-12-25T00:01:00+05:30")
  const live = { ...first, title: "Junior UI Developer", firstSeenAt: new Date(now).toISOString() }
  const visible = mergeStoredListings([live], [first, second])
  assert.equal(visible.length, 2)
  assert.equal(visible.find(job => job.id === first.id)?.title, live.title)
  assert.equal(newJobIds(visible, now).size, 1)
  assert.deepEqual(visible.filter(job => isNewToday(job, now)), [live])
})

test("duplicate timestamps compare instants across offsets before checking the IST date", async () => {
  const { mergeListings } = await import("../lib/paid/logic.ts")
  const { isNewToday } = await import("../app/jobs/data.ts")
  const yesterday = { ...first, firstSeenAt: "2026-12-24T23:59:00+05:30" }
  const today = { ...first, id: "duplicate", firstSeenAt: "2026-12-24T18:31:00Z" }
  const [merged] = mergeListings([today], [yesterday])
  assert.ok(merged)
  assert.equal(merged.firstSeenAt, yesterday.firstSeenAt)
  assert.equal(isNewToday(merged, Date.parse(today.firstSeenAt)), false)
})

test("detail and list agree at the first and last millisecond of an IST day", async () => {
  const { isNewToday, newJobIds } = await import("../app/jobs/data.ts")
  const job = { ...first, firstSeenAt: "2026-12-25T00:00:00.000+05:30" }
  const start = Date.parse(job.firstSeenAt)
  for (const delta of [-1, 0, 86_399_999, 86_400_000]) {
    const expected = delta >= 0 && delta < 86_400_000
    assert.equal(isNewToday(job, start + delta), expected)
    assert.equal(newJobIds([job], start + delta).has(job.id), expected)
  }
})

test("a snapshot link with a different ID cannot take a stored job's New badge", async () => {
  const { mergeStoredListings } = await import("../lib/paid/logic.ts")
  const { newJobIds } = await import("../app/jobs/data.ts")
  const stored = { ...first, id: "headcount/1", source: "headcount", linkType: "company-site",
    applyUrl: "https://example.invalid/careers", firstSeenAt: "2026-12-25T00:01:00+05:30" } as const
  const visible = mergeStoredListings([stored], [first, second])
  assert.equal(visible.length, 2)
  assert.ok(visible.includes(stored))
  assert.deepEqual([...newJobIds(visible, Date.parse(stored.firstSeenAt))], [stored.id])
})

test("new today follows search, tracker and match filters independently of posting date", async () => {
  const { matchedJobs, newJobIds } = await import("../app/jobs/data.ts")
  const now = Date.parse("2026-12-25T11:00:00+05:30")
  const rows = [
    { ...first, firstSeenAt: new Date(now).toISOString() },
    { ...second, firstSeenAt: new Date(now).toISOString() },
    { ...third, postedAt: new Date(now).toISOString(), firstSeenAt: "2026-12-24T23:59:00+05:30" },
  ]
  const saved = findJobs(rows, { ...defaults, status: "Saved" }, { [second.id]: "Saved", [third.id]: "Saved" })
  assert.deepEqual([...newJobIds(saved, now)], [second.id])
  assert.equal(newJobIds(matchedJobs(saved, ["react"]).map(item => item.job), now).size, 0)
  assert.deepEqual([...newJobIds(findJobs(rows, { ...defaults, query: "Test Bengaluru" }, {}), now)], [first.id])
})
