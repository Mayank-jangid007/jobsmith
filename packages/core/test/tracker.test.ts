import assert from "node:assert/strict"
import { test } from "node:test"
import { DatabaseSync } from "node:sqlite"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { ApplicationTracker } from "../src/tracker.ts"

const key = { userId: "a", jobId: "j" }

test("claims exclude other workers and retain confirmation across restart", t => {
  const dir = mkdtempSync(join(tmpdir(), "jobsmith-"))
  const open = () => new DatabaseSync(join(dir, "tracker.db"))
  const db = open()
  const other = open()
  t.after(() => { other.close(); rmSync(dir, { recursive: true }) })
  const tracker = new ApplicationTracker(db)
  const second = new ApplicationTracker(other)
  const id = tracker.claim(key)!
  assert.ok(id)
  assert.equal(second.claim(key), null)
  assert.ok(second.claim({ ...key, userId: "b" }))
  assert.ok(second.claim({ ...key, jobId: "k" }))
  assert.throws(() => tracker.finish(id, { state: "submitted", confirmation: " " }))
  const proof = tracker.finish(id, { state: "submitted", confirmation: "Application received" })
  assert.throws(() => tracker.finish(id, { state: "failed", reason: "late" }))
  db.close()
  const reopened = open()
  t.after(() => reopened.close())
  const next = new ApplicationTracker(reopened)
  assert.equal(next.claim(key), null)
  assert.deepEqual(next.history(key), [proof])
})

test("only paused and pre-submit failures allow retry", () => {
  const db = new DatabaseSync(":memory:")
  const tracker = new ApplicationTracker(db)
  tracker.finish(tracker.claim(key)!, { state: "paused", pending: { kind: "login", text: "Sign in" } })
  tracker.finish(tracker.claim(key)!, { state: "failed", reason: "Launch failed" })
  tracker.finish(tracker.claim(key)!, { state: "unconfirmed", reason: "No receipt" })
  assert.equal(tracker.claim(key), null)
  assert.deepEqual(tracker.history(key).map(item => item.state), ["paused", "failed", "unconfirmed"])
  db.close()
})
