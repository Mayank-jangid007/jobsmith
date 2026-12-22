import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { localStorage, openStorage, type StoredJob } from "@jobsmith/core/storage"

const job: StoredJob = {
  id: "lever/test/1", company: "O'Brien", source: "lever", slug: "test", externalId: "1",
  title: "Developer", location: "Pune", description: "Java", skills: ["Java"],
  applyUrl: "https://jobs.lever.co/test/1", alternatives: [],
}

test("storage round-trips jobs, profiles and entitlements and enforces unique application proof", async t => {
  const store = localStorage()
  t.after(() => store.close())
  const user = { id: "u", authSubject: "sub", plan: "basic", active: true } as const
  const profile = { userId: user.id, skills: ["SQL"], resumeRef: "private/resume" }
  const app = { userId: user.id, jobId: job.id, id: "a" }
  assert.equal(await store.getJob(job.id), null)
  await assert.rejects(store.saveProfile(profile))
  await store.saveUser(user)
  assert.deepEqual(await store.getUser(user.id), user)
  await store.saveUser({ ...user, active: false })
  assert.equal((await store.getUser(user.id))?.active, false)
  await store.saveProfile(profile)
  assert.deepEqual(await store.getProfile(user.id), profile)
  await assert.rejects(store.createApplication(app))
  await store.saveJob(job, new Date().toISOString())
  await store.createApplication(app)
  assert.deepEqual(await store.getApplication(app), app)
  await assert.rejects(store.createApplication({ ...app, id: "duplicate" }))
  const entry = { runId: "r", outcome: { state: "submitted", confirmation: "received" } } as const
  await assert.rejects(store.appendTracker(app.id, { ...entry, outcome: { state: "submitted", confirmation: " " } }))
  await store.appendTracker(app.id, entry)
  await assert.rejects(store.appendTracker(app.id, entry))
  assert.deepEqual(await store.history(app.id), [entry])
  assert.deepEqual(await store.history("other"), [])
})

test("file storage persists job replacements across a restart", async t => {
  const dir = mkdtempSync(join(tmpdir(), "storage-"))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, "jobs.sqlite")
  const first = localStorage(path)
  await first.saveJob(job, new Date().toISOString())
  const changed = { ...job, title: "Developer I" }
  await first.saveJob(changed, new Date().toISOString())
  await first.close()
  const second = localStorage(path)
  t.after(() => second.close())
  assert.deepEqual(await second.getJob(job.id), changed)
})

test("a malformed DATABASE_URL fails without printing its contents or falling back to local storage", () => {
  const previous = process.env.DATABASE_URL
  try {
    process.env.DATABASE_URL = "invalid-value"
    assert.throws(() => openStorage(), { message: "Invalid DATABASE_URL" })
  } finally {
    if (previous === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = previous
  }
})
