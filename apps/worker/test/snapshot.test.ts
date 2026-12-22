import assert from "node:assert/strict"
import { mkdtemp, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { pathToFileURL } from "node:url"
import { boards } from "../src/boards.ts"
import { publish, snapshot } from "../src/snapshot.ts"
import { fixtureRun } from "./fixtures.ts"

test("the curated list covers all sources with unique board keys", () => {
  assert.equal(new Set(boards.map(b => b.source)).size, 6)
  assert.equal(new Set(boards.map(b => b.source + "/" + b.slug.toLowerCase())).size, boards.length)
})

test("all six fixture boards count every stage and produce compact, newest-first listings", async () => {
  const lines: string[] = []
  const result = await fixtureRun(line => lines.push(line))
  assert.deepEqual(result.errors, [])
  assert.deepEqual(result.counts, {
    boardsAttempted: 6, boardsFetched: 6, sourcesFetched: 6, returned: 11,
    fetched: 10, india: 9, developers: 8, afterFilter: 7, afterDedupe: 6,
  })
  const data = snapshot(result, "fixture")
  assert.equal(data.origin, "fixture")
  assert.ok(Date.parse(data.generatedAt))
  assert.equal(new Set(data.jobs.map(job => job.id)).size, 6)
  assert.deepEqual(data.jobs.map(job => job.source),
    ["smartrecruiters", "lever", "workable", "greenhouse", "ashby", "recruitee"])
  assert.deepEqual(data.jobs.map(job => job.remote), [true, true, false, false, false, false])
  assert.equal(data.jobs.at(-1)?.postedAt, undefined)
  for (const job of data.jobs) {
    assert.ok(lines.includes(job.source + " fetched: " + (job.source === "greenhouse" ? 5 : 1) + ", failed boards: 0"))
    assert.ok(job.company && job.location && job.title && Array.isArray(job.skills))
    assert.equal(new URL(job.applyUrl).protocol, "https:")
    assert.ok(!("description" in job) && !("alternatives" in job))
  }
  assert.deepEqual(data.jobs[3], {
    id: "greenhouse/fixture/1", source: "greenhouse", externalId: "1", slug: "fixture",
    company: "Test greenhouse", title: "Frontend Developer", location: "Bengaluru, India",
    postedAt: "2026-01-02T00:00:00.000Z", remote: false, skills: ["React", "TypeScript"],
    applyUrl: "https://example.invalid/jobs/1",
  })
})

test("failed refreshes preserve the last file and a complete empty result clears it", async t => {
  const dir = await mkdtemp(join(tmpdir(), "jobsmith-"))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const target = pathToFileURL(join(dir, "jobs.json"))
  const data = snapshot(await fixtureRun(() => {}), "fixture")
  assert.equal(await publish(data, target), true)
  const prior = await readFile(target, "utf8")
  assert.deepEqual(JSON.parse(prior), JSON.parse(JSON.stringify(data)))
  data.jobs = []
  data.counts.afterDedupe = 0
  data.counts.boardsFetched = 0
  assert.equal(await publish(data, target), false)
  assert.equal(await readFile(target, "utf8"), prior)
  data.counts.boardsFetched = 6
  assert.equal(await publish(data, target), true)
  assert.deepEqual(JSON.parse(await readFile(target, "utf8")).jobs, [])
})
