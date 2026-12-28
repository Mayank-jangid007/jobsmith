import assert from "node:assert/strict"
import test from "node:test"
import { match, planGate } from "../src/index.ts"

const profile = { userId: "test", skills: [" java ", "SQL", "React"] }

test("match explains a rounded percentage without double-counting skills", () => {
  const job = { skills: ["Java", "JavaScript", " sql ", "JAVA", ""] }
  assert.deepEqual(match(profile, job), {
    matchedSkills: ["Java", "sql"], missingSkills: ["JavaScript"], score: 67,
  })
})

test("unknown requirements give no evidence for a match", () => {
  assert.deepEqual(match(profile, { skills: [] }), {
    matchedSkills: [], missingSkills: [], score: 0,
  })
})

test("only Paid allows auto-apply and tailoring is unavailable", () => {
  const free = { plan: "free", active: true } as const
  const paid = { plan: "paid", active: true } as const
  assert.equal(planGate(free, "match").allowed, true)
  assert.equal(planGate(free, "autoApply").allowed, false)
  assert.equal(planGate(paid, "autoApply").allowed, true)
  assert.equal(planGate(paid, "tailorResume").allowed, false)
})

test("unknown and inactive entitlements grant no capabilities", () => {
  for (const entitlement of [null, { plan: "paid", active: false }] as const) {
    const decision = planGate(entitlement, "match")
    assert.equal(decision.allowed, false)
    assert.deepEqual(decision.capabilities, [])
    assert.ok(decision.reason)
  }
})
