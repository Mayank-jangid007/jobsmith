import assert from "node:assert/strict"
import { test } from "node:test"
import { basicAnswerProvider as answer } from "../src/index.ts"
import type { Job } from "@jobsmith/core"

const job: Job = { source: "lever", slug: "sample", company: "Sample", title: "Dev",
  location: "India", description: "", skills: [], externalId: "1", applyUrl: "https://jobs.lever.co/sample/1/apply" }
const profile = { userId: "a", skills: ["TS"], yearsExperience: 0, email: "a@example.test" }
const saved = { userId: "a", question: "Can you relocate?", value: "Yes" }

test("only exact, unambiguous profile and saved answers have a source", async () => {
  assert.deepEqual(await answer(profile, [], job, { text: "Years of experience *" }),
    { kind: "answer", value: "0", source: "profile" })
  assert.deepEqual(await answer(profile, [saved], job, { text: saved.question, options: ["Yes", "No"] }),
    { kind: "answer", value: "Yes", source: "saved" })
})

test("unknown, other-user, conflicting, unsupported and sensitive answers request input", async () => {
  for (const question of [
    { text: "Years of experience with TS" }, { text: "Manager email" },
    { text: saved.question, options: ["No"] }, { text: saved.question, options: ["Yes", "Yes"] },
    { text: "Password" }, { text: "OTP" },
  ]) {
    assert.deepEqual(await answer(profile, [saved, { ...saved, question: "Password" }], job, question),
      { kind: "input", question })
  }
  for (const answers of [[{ ...saved, userId: "b" }], [saved, { ...saved, value: "No" }]]) {
    assert.equal((await answer(profile, answers, job, { text: saved.question })).kind, "input")
  }
})
