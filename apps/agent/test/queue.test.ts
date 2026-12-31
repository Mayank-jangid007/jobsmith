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
  assert.ok(limits.includes("MemoryMax=1G") && limits.includes("RuntimeMaxSec=900"))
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

test("screenshot event lands before complete, never overtaken by it", async () => {
  const stop = new AbortController()
  const order: string[] = []
  let claimed = false
  const queue: typeof fetch = async (url, init) => {
    const body = JSON.parse(String(init?.body))
    if (String(url).endsWith("event")) {
      // Slow screenshot post: fire-and-forget used to let complete win,
      // claimedBy cleared, and the screenshot append matched no row.
      if (body.step === "screenshot") await new Promise(r => setTimeout(r, 40))
      order.push("event:" + body.step)
      return Response.json({ ok: true })
    }
    if (String(url).endsWith("complete")) { order.push("complete"); return Response.json({ ok: true }) }
    if (claimed) { stop.abort(); return Response.json({ run: null }) }
    claimed = true
    return Response.json({ run: { id: "r1", userId: "u1" } })
  }
  await poll({ secret: "s", baseUrl: "https://queue.test" }, stop.signal,
    async (_claim, onEvent) => {
      onEvent?.({ step: "submitting", label: "Submitting application" })
      onEvent?.({ step: "screenshot", label: "Screenshot proof", screenshot: "data:image/jpeg;base64,x" })
      return { state: "submitted", confirmation: "ok" } as never
    }, queue, () => {})
  assert.deepEqual(order, ["event:agent-started", "event:submitting", "event:screenshot", "complete"])
})

test("huge screenshot EVENT line split across pipe chunks is reassembled, not dropped", async () => {
  // Live AiPrise captcha run (30 Dec 2026): agent captured the screenshot,
  // but the ~800k base64 EVENT line arrived in 64k pipe chunks and the
  // supervisor JSON-parsed each fragment, silently dropping the proof.
  const { lineBuffer } = await import("../src/queue-worker.ts")
  const lines: string[] = []
  const buffer = lineBuffer(line => lines.push(line))
  const event = "EVENT:" + JSON.stringify({ step: "screenshot",
    label: "Page after submit (CAPTCHA blocked)",
    screenshot: "data:image/jpeg;base64," + "A".repeat(800_000) })
  const wire = "STAGE:filling\n" + event + "\nEVENT:{\"step\":\"check\"}\n"
  for (let at = 0; at < wire.length; at += 65_536) buffer.push(wire.slice(at, at + 65_536))
  buffer.flush()
  assert.equal(lines.length, 3)
  assert.equal(lines[0], "STAGE:filling")
  const parsed = JSON.parse(lines[1]!.slice(6))
  assert.equal(parsed.step, "screenshot")
  assert.equal(parsed.screenshot.length, "data:image/jpeg;base64,".length + 800_000)
  assert.equal(JSON.parse(lines[2]!.slice(6)).step, "check")
  // A final line with no trailing newline still flushes on child close.
  const tail: string[] = []
  const last = lineBuffer(line => tail.push(line))
  last.push("EVENT:{\"step\":\"paused\"}")
  last.flush()
  assert.deepEqual(tail, ["EVENT:{\"step\":\"paused\"}"])
})

test("events post in order; screenshot proof is never overtaken", async () => {
  const { eventPoster } = await import("../src/queue-worker.ts")
  const sent: string[] = []
  let release!: () => void
  const gate = new Promise<void>(r => { release = r })
  const poster = eventPoster(async event => {
    const step = (event as { step: string }).step
    if (step === "agent-started") await gate
    sent.push(step + ((event as { n?: number }).n ?? ""))
  })
  poster.push({ step: "agent-started" })
  poster.push({ step: "check", n: 1 })
  poster.push({ step: "check", n: 2 })
  poster.push({ step: "screenshot" })
  release()
  await poster.drain()
  assert.deepEqual(sent, ["agent-started", "check1", "check2", "screenshot"])
})

test("failed screenshot post retries, never silently dropped (Task 95)", async () => {
  const { eventPoster } = await import("../src/queue-worker.ts")
  let tries = 0
  const sent: string[] = []
  const poster = eventPoster(async event => {
    const step = (event as { step: string }).step
    if (step === "screenshot" && ++tries < 3) throw new Error("timeout")
    sent.push(step)
  }, () => {}, async () => {})
  poster.push({ step: "check" })
  poster.push({ step: "screenshot", screenshot: "data:image/jpeg;base64,AAAA" })
  await poster.drain()
  assert.equal(tries, 3)
  assert.deepEqual(sent, ["check", "screenshot"])
})
