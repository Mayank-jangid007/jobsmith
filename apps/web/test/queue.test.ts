import assert from "node:assert/strict"
import test from "node:test"
import { approveJobs, mergeRuns, type QueuedRun } from "../lib/paid/approval.ts"
import { QueueError, requireQueueProfile } from "../lib/paid/logic.ts"
import { queueApproval } from "../lib/paid/queue.ts"

const env = { AGENT_QUEUE_ENABLED: "true", AGENT_WORKER_SECRET: "fixture" }
const user = async () => ({ id: "signed-in" })
const run: QueuedRun = {
  id: "run1", jobId: "lever/acme/1", status: "queued", title: "Developer", company: "Acme",
  location: "India", applyUrl: "https://jobs.lever.co/acme/1/apply",
}
const receipt = { queued: 1, duplicates: 0, capacity: 9, runs: [run] }
const request = (body = JSON.stringify({ jobIds: [run.jobId], userId: "other" }), type = "application/json") =>
  new Request("https://example.test/api/paid/queue", { method: "POST", headers: { "content-type": type }, body })

test("queue POST uses the session and returns the inserted tracker row", async () => {
  const calls: unknown[] = []
  const response = await queueApproval(request(), {
    currentUser: user,
    enqueueJobs: async (id, ids) => { calls.push([id, ids]); return receipt },
  }, env)
  assert.deepEqual(calls, [["signed-in", [run.jobId]]])
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { ok: true, ...receipt })
})

test("queue rejects signed-out, disabled, malformed and oversized requests before writing", async () => {
  let calls = 0
  const deps = { currentUser: user, enqueueJobs: async () => { calls++; return receipt } }
  const denied = await queueApproval(request(), { ...deps, currentUser: async () => null }, env)
  assert.equal(denied.status, 401)
  assert.match((await denied.json()).error, /sign in/i)
  assert.equal((await queueApproval(request(), deps, {})).status, 503)
  assert.equal((await queueApproval(request("{}", "text/plain"), deps, env)).status, 415)
  for (const body of ["{", "null", "{}", ...[[], [" "], [1], Array(11).fill("id")].map(jobIds => JSON.stringify({ jobIds }))]) {
    const response = await queueApproval(request(body), deps, env)
    assert.equal(response.status, 400)
    assert.match((await response.json()).error, /select/i)
  }
  assert.equal(calls, 0)
})

test("missing profile and missing upload produce distinct actionable UI errors", async () => {
  for (const [profile, message] of [[undefined, /save your profile/i], [{ ready: false }, /no resume file/i]] as const) {
    const result = await approveJobs([run.jobId], async () => queueApproval(request(), {
      currentUser: user, enqueueJobs: async () => { requireQueueProfile(profile); return receipt },
    }, env))
    assert.equal(result.kind, "error")
    assert.equal(result.profile, true)
    assert.match(result.message, message)
  }
  assert.doesNotThrow(() => requireQueueProfile({ ready: true }))
})

test("queue shows plan and capacity errors and hides unexpected storage or auth details", async () => {
  for (const [status, message] of [[403, "Paid plan is not active"], [409, "0 remain today"]] as const) {
    const response = await queueApproval(request(), {
      currentUser: user, enqueueJobs: async () => { throw new QueueError(message, status) },
    }, env)
    assert.equal(response.status, status)
    assert.equal((await approveJobs([run.jobId], async () => response)).message, message)
  }
  const fail = async () => { throw new Error("private database detail") }
  for (const currentUser of [user, fail]) {
    const response = await queueApproval(request(), { currentUser, enqueueJobs: fail }, env)
    assert.equal(response.status, 503)
    const { error } = await response.json()
    assert.match(error, /tracker/i)
    assert.doesNotMatch(error, /private/i)
  }
})

test("approval posts selected IDs once and immediately merges the receipt into the tracker", async () => {
  const calls: unknown[] = []
  const result = await approveJobs([run.jobId], async (url, options) => {
    calls.push([url, options?.method, JSON.parse(String(options?.body))])
    return queueApproval(new Request("https://example.test" + url, options), {
      currentUser: user, enqueueJobs: async () => receipt,
    }, env)
  })
  assert.deepEqual(calls, [["/api/paid/queue", "POST", { jobIds: [run.jobId] }]])
  assert.equal(result.kind, "queued")
  assert.match(result.message, /1 application queued/i)
  const previous = { id: "previous", status: "submitted", proof: "receipt" }
  const rows = mergeRuns([previous], result.runs)
  assert.deepEqual(rows, [run, previous])
  assert.deepEqual(mergeRuns(rows, result.runs), rows)
})

test("duplicates report the count and never invent a new tracker row", async () => {
  const duplicate = await approveJobs([run.jobId], async () =>
    Response.json({ ok: true, queued: 0, duplicates: 1, runs: [] }))
  assert.equal(duplicate.kind, "duplicate")
  assert.deepEqual(duplicate.runs, [])
  assert.match(duplicate.message, /No new applications queued.*1 already/)
  const mixed = await approveJobs([run.jobId, "another"], async () =>
    Response.json({ ok: true, ...receipt, duplicates: 1 }))
  assert.equal(mixed.kind, "queued")
  assert.match(mixed.message, /1 application queued. 1 duplicate skipped/)
  assert.deepEqual(mixed.runs, [run])
})

test("lost, empty, non-JSON and inconsistent receipts never look successful or auto-retry", async () => {
  for (const response of [undefined, new Response("bad gateway", { status: 502 }), Response.json({}),
    Response.json({ error: "" }, { status: 400 }), Response.json({ ok: true, ...receipt, runs: [] }),
    Response.json({ ok: true, ...receipt, runs: [{ ...run, jobId: "unselected" }] })]) {
    let calls = 0
    const result = await approveJobs([run.jobId], async () => {
      calls++
      if (!response) throw new Error("network")
      return response
    })
    assert.equal(calls, 1)
    assert.equal(result.kind, "error")
    assert.match(result.message, /check your application tracker/i)
  }
})

import { approveLink } from "../lib/paid/approval.ts"
import { userLinkJob } from "../lib/paid/logic.ts"

test("user link validation: https public links only, honest labels", () => {
  const lever = userLinkJob({ url: "https://jobs.lever.co/acme/abc-123" })
  assert.equal(lever.applyUrl, "https://jobs.lever.co/acme/abc-123/apply")
  assert.equal(lever.source, "lever")
  assert.equal(lever.company, "Acme")
  assert.equal(lever.title, "Job from your link")
  const site = userLinkJob({ url: "https://careers.example.com/jobs/42#apply",
    title: "Frontend Developer", company: "Example" })
  assert.equal(site.source, "user-link")
  assert.equal(site.applyUrl, "https://careers.example.com/jobs/42")
  assert.equal(site.title, "Frontend Developer")
  // Same link -> same jobId, so the tracker duplicate guard holds.
  assert.equal(userLinkJob({ url: site.applyUrl }).jobId, site.jobId)
  for (const bad of ["", "not a link", "http://example.com/job",
    "https://user:pass@example.com/job", "https://localhost/job",
    "https://127.0.0.1/job", "https://192.168.1.5/job",
    "https://metadata.google.internal/job"]) {
    assert.throws(() => userLinkJob({ url: bad }), QueueError, bad)
  }
})

test("queue POST queues a pasted link through enqueueLink only", async () => {
  const calls: unknown[] = []
  const linkRun = { ...run, id: "run2", jobId: "user-link/abc" }
  const response = await queueApproval(
    request(JSON.stringify({ link: { url: "https://jobs.lever.co/acme/1", title: "Dev" } })), {
      currentUser: user,
      enqueueJobs: async () => { throw new Error("must not run") },
      enqueueLink: async (id, link) => { calls.push([id, link]);
        return { queued: 1, duplicates: 0, capacity: 9, runs: [linkRun] } },
    }, env)
  assert.equal(response.status, 200)
  assert.deepEqual(calls, [["signed-in", { url: "https://jobs.lever.co/acme/1", title: "Dev" }]])
  const result = await approveLink({ url: "https://jobs.lever.co/acme/1" }, async () =>
    Response.json({ ok: true, queued: 1, duplicates: 0, capacity: 9, runs: [linkRun] }))
  assert.equal(result.kind, "queued")
  const duplicate = await approveLink({ url: "https://jobs.lever.co/acme/1" }, async () =>
    Response.json({ ok: true, queued: 0, duplicates: 1, capacity: 9, runs: [] }))
  assert.equal(duplicate.kind, "duplicate")
})
