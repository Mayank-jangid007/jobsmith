import assert from "node:assert/strict"
import test from "node:test"
import { matches, track } from "../app/demo/data.ts"

test("demo jobs have distinct IDs and explain partial and complete matches", () => {
  assert.equal(new Set(matches.map(({ job }) => job.externalId)).size, matches.length)
  assert.deepEqual(matches.map(({ result }) => result.score), [100, 75, 67, 50])
  assert.deepEqual(matches[1]?.result, {
    score: 75, matchedSkills: ["React", "Node", "TypeScript"], missingSkills: ["SQL"],
  })
})

test("statuses can be replaced and undone without changing other jobs", () => {
  const initial = track({}, "a", "Saved")
  const both = track(initial, "b", "Skipped")
  const applied = track(both, "a", "Applied")
  assert.deepEqual(initial, { a: "Saved" })
  assert.deepEqual(applied, { a: "Applied", b: "Skipped" })
  assert.deepEqual(track(applied, "a", "Applied"), { b: "Skipped" })
})
