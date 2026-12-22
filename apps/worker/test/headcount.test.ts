import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import test from "node:test"
import { localStorage } from "@jobsmith/core/storage"
import { headcount } from "@jobsmith/sources"
import { refreshHeadcount } from "../src/headcount.ts"
import { saveResults } from "../src/snapshot.ts"
import { fixtureRun } from "./fixtures.ts"

const wrap = (value: unknown) => ({ state: "known", value })
const row = {
  job_id: "one", currentness: "current", employer_name: wrap(" TEST Greenhouse "), title: wrap("Frontend Developer"),
  locations: [wrap({ country: "IN", city: "Bangalore" })],
  postings: [{ posting_status: "listed", application_url: wrap("https://jobs.ashbyhq.com/new-board/one") }],
}
function source(data: unknown[], cursor: string | null = null, used = 0) {
  const calls: URL[] = []
  const connector = headcount(async input => {
    const url = new URL(String(input))
    calls.push(url)
    const count = url.pathname.endsWith("/count")
    const charged = count ? 0 : data.length
    return Response.json(count ? { count: data.length } : { data, next_cursor: cursor }, { headers: {
      "X-Data-Records-Used": String(used + charged), "X-Data-Records-Remaining": String(100000 - used - charged),
      "X-Data-Records-Charged": String(charged),
    } })
  }, async () => {})
  return { calls, connector }
}

test.beforeEach(() => {
  process.env.HEADCOUNT_API_KEY = "fixture"
  delete process.env.HEADCOUNT_MONTHLY_CAP
})

const start = Date.UTC(2026, 11, 1)
test("ATS plus Headcount dedupes by company, title and city and persists the other references", async t => {
  const dir = mkdtempSync(join(tmpdir(), "merge-"))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, "state.sqlite")
  const { feed } = await refreshHeadcount(path, source([row, {
    ...row, job_id: "two", locations: [wrap({ city: "Pune", country: "IN" })],
  }]).connector, start)
  assert.ok(feed)
  const result = await fixtureRun(() => {}, feed)
  assert.deepEqual(result.counts, {
    boardsAttempted: 6, boardsFetched: 6, sourcesFetched: 7, returned: 13, fetched: 12,
    india: 11, developers: 10, afterFilter: 9, afterDedupe: 7,
    headcount: { returned: 2, status: "complete", invalid: 0, loginWalls: 0, directAts: 2, companySites: 0,
      eligible: 2, cached: 0, expired: 0, addedBoards: 1, merged: 9 },
  })
  const store = localStorage()
  t.after(() => store.close())
  const url = pathToFileURL(join(dir, "jobs.json"))
  assert.ok(await saveResults(result, store, url))
  const data = JSON.parse(readFileSync(url, "utf8"))
  assert.equal(data.jobs.length, 7)
  assert.equal(data.jobs.at(-1).linkType, "direct-ats")
  assert.equal(data.jobs.at(-1).location, "Pune")
  assert.ok(!JSON.stringify(data).includes("monthlyUsed"))
  const stored = await store.getJob("greenhouse/fixture/1")
  assert.deepEqual(stored?.alternatives.map(j => j.source), ["greenhouse", "headcount"])
  const second = source([])
  const next = await refreshHeadcount(path, second.connector, start + 1000)
  assert.equal(second.calls[0]?.searchParams.get("first_seen_since"), new Date(start).toISOString())
  assert.equal(next.boards.filter(b => b.slug === "new-board").length, 1)
  const cached = await fixtureRun(() => {}, next.feed)
  assert.equal(cached.counts.headcount?.cached, 2)
  assert.equal(cached.jobs.length, 7)
  const expired = await refreshHeadcount(path, source([]).connector, start + 31 * 86_400_000)
  assert.equal(expired.feed?.expired, 2)
  assert.equal(expired.feed?.jobs.length, 0)
})

test("a capped walk resumes the same window after rollover and a failed read keeps the checkpoint", async t => {
  const dir = mkdtempSync(join(tmpdir(), "resume-"))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, "state.sqlite")
  process.env.HEADCOUNT_MONTHLY_CAP = "1"
  const first = await refreshHeadcount(path, source([row], "resume").connector, start)
  assert.ok(first.feed?.result.stopped)
  const failed = await refreshHeadcount(path, headcount(async () => new Response(null, { status: 503 })), start + 1)
  assert.equal(failed.feed?.result.ok, false)
  assert.equal(failed.feed?.jobs.length, 1)
  const second = source([])
  const resumed = await refreshHeadcount(path, second.connector, start + 2)
  assert.equal(second.calls[1]?.searchParams.get("cursor"), "resume")
  assert.equal(second.calls[1]?.searchParams.get("first_seen_until"), new Date(start).toISOString())
  assert.equal(second.calls[1]?.searchParams.get("limit"), "1")
  assert.equal(resumed.feed?.result.stopped, false)
})

test("a worker without a key skips all Headcount HTTP calls", async t => {
  const dir = mkdtempSync(join(tmpdir(), "disabled-"))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  delete process.env.HEADCOUNT_API_KEY
  const stub = source([])
  const result = await refreshHeadcount(join(dir, "state.sqlite"), stub.connector, start)
  assert.equal(result.feed, undefined)
  assert.equal(stub.calls.length, 0)
})

test("a competing worker cannot request records during a local quota check", async t => {
  const dir = mkdtempSync(join(tmpdir(), "lock-"))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, "state.sqlite")
  const stub = source([])
  const only = refreshHeadcount(path, stub.connector, start)
  await assert.rejects(refreshHeadcount(path, stub.connector, start), /locked/)
  assert.ok((await only).feed?.result.ok)
  assert.equal(stub.calls.length, 2)
})
