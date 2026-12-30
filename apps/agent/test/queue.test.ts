import assert from "node:assert/strict"
import test from "node:test"
import { config, limits, poll } from "../src/queue-worker.ts"

test("missing queue configuration fails before polling", () => {
  assert.throws(() => config({}), /AGENT_WORKER_SECRET/)
  assert.throws(() => config({ AGENT_WORKER_SECRET: "private" }), /JOBSMITH_URL/)
})

test("six isolated runs drain on stop, with safe logs and interrupted claims held for review", async () => {
  const stop = new AbortController()
  const logs: string[] = []
  const outcomes: string[] = []
  let running = 0, peak = 0, claimed = 0
  const queue: typeof fetch = async (url, init) => {
    const body = JSON.parse(String(init?.body))
    if (String(url).endsWith("complete")) {
      outcomes.push(body.outcome.state)
      return Response.json({ ok: true })
    }
    assert.equal(body.busy.length, running)
    assert.equal(body.activeRunIds.length, running)
    claimed++
    if (claimed === 7) stop.abort()
    return Response.json({ run: { id: claimed, userId: "private-" + claimed } })
  }
  await poll({ secret: "private", baseUrl: "https://queue.test" }, stop.signal, async () => {
    peak = Math.max(peak, ++running)
    await new Promise(resolve => setTimeout(resolve, 15))
    running--
    throw new Error("private")
  }, queue, line => logs.push(line))
  assert.equal(peak, 6)
  assert.equal(claimed, 7)
  assert.equal(running, 0)
  assert.deepEqual(outcomes, Array(7).fill("unconfirmed"))
  assert.doesNotMatch(logs.join(""), /private/)
  assert.ok(JSON.parse(logs.at(-1)!).lastClaim)
  assert.equal(JSON.parse(logs.at(-1)!).lastOutcome, "unconfirmed")
  assert.ok(limits.includes("MemoryMax=1G") && limits.includes("RuntimeMaxSec=300"))
})

test("a user keeps only the initial tab", async () => {
  const { restrictTabs } = await import("../src/index.ts")
  const { EventEmitter } = await import("node:events")
  const events = new EventEmitter()
  let closed = 0
  const page = { addInitScript: async () => {}, close: async () => { closed++ } }
  await restrictTabs(events as never, page as never)
  events.emit("page", page)
  events.emit("page", { ...page })
  assert.equal(closed, 1)
})

test("container runner executes the real child and preserves PlanGate without systemd", async () => {
  const { containerRun } = await import("../src/queue-worker.ts")
  const outcome = await containerRun({
    entitlement: { plan: "free", active: true },
    run: { id: "1", userId: "u", jobId: "j", source: "lever", slug: "fixture", externalId: "1",
      company: "Fixture", title: "Developer", location: "India", applyUrl: "https://example.invalid", skills: [] },
  })
  assert.deepEqual(outcome, { state: "failed", reason: "Unavailable on this plan" })
})
