import assert from "node:assert/strict"
import { test } from "node:test"
import { basicResumeProvider } from "../src/index.ts"
import type { Job } from "@jobsmith/core"

const job: Job = { source: "lever", slug: "sample", company: "Sample", title: "Dev",
  location: "India", description: "", skills: [], externalId: "1", applyUrl: "https://jobs.lever.co/sample/1/apply" }

test("Basic returns only the authenticated user's usable upload", async () => {
  const file = { name: "cv.pdf", mediaType: "application/pdf", path: "/private/upload" }
  const provide = basicResumeProvider({ userId: "a", file })
  assert.deepEqual(await provide("a", job), { ok: true, file })
  assert.equal((await provide("b", job)).ok, false)
  assert.equal((await basicResumeProvider(null)("a", job)).ok, false)
  assert.equal((await basicResumeProvider({ userId: "a", file: { ...file, path: "" } })("a", job)).ok, false)
})
