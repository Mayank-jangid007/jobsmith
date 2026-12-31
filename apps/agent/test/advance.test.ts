import test from "node:test"
import assert from "node:assert/strict"
import { orderSkills, tailoredResumePdf } from "../src/tailor.ts"
import { preparedAnswers } from "@jobsmith/answers"

test("tailored skills JD first, none invented", () => {
  const out = orderSkills(["CSS", "React", "Node.js"],
    { title: "Frontend Developer", company: "X", skills: ["React", "TypeScript"] })
  assert.equal(out[0], "React")
  assert.ok(!out.includes("TypeScript"))
  assert.equal(out.length, 3)
})
test("tailored pdf generated with role headline", async () => {
  const pdf = await tailoredResumePdf(
    { name: "Mayank Jangid", email: "m@example.com", skills: ["React", "CSS"],
      summary: "Full stack developer.", education: "BCA" },
    { title: "Frontend Developer", company: "X", skills: ["React"] })
  assert.ok(pdf.length > 500)
  assert.equal(Buffer.from(pdf.slice(0, 4)).toString(), "%PDF")
})
test("prepared answers only from profile evidence", () => {
  const out = preparedAnswers({ name: "Mayank", links: ["https://github.com/x", "https://linkedin.com/in/x"] })
  assert.ok(out.some(a => a.question.includes("GitHub")))
  assert.ok(out.some(a => a.question.includes("LinkedIn")))
  assert.ok(!out.some(a => a.question.includes("CTC")))
})
