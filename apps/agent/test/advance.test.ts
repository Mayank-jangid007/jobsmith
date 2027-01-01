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
test("retry reuses stored tailored resume, no re-tailoring steps", async () => {
  const { resumeForRun } = await import("../src/run.ts")
  const stored = Buffer.from("%PDF-stored-tailored")
  const steps: string[] = []
  const claim = { run: { id: "r1", userId: "u1", jobId: "j1", source: "lever",
      slug: "x", externalId: "1", company: "X", title: "Frontend Developer",
      location: "Remote", applyUrl: "https://example.com", skills: ["React"],
      tailoredResumeData: stored.toString("base64"),
      tailoredResumeFileName: "Mayank_Jangid_Resume_X.pdf" },
    profile: { name: "Mayank Jangid", skills: ["React"] } }
  const picked = await resumeForRun(claim as never, (step: string) => { steps.push(step) })
  assert.deepEqual(steps as string[], [])
  assert.equal(picked?.newlyTailored, false)
  assert.ok(picked?.bytes.equals(stored))
  assert.equal(picked?.name, "Mayank_Jangid_Resume_X.pdf")
  // First attempt (nothing stored) tailors once and says so.
  const first = await resumeForRun(
    { ...claim, run: { ...claim.run, tailoredResumeData: undefined as unknown as string } } as never,
    (step: string) => { steps.push(step) })
  assert.deepEqual(steps as string[], ["tailoring-resume", "resume-tailored"])
  assert.equal(first?.newlyTailored, true)
  assert.equal(first?.bytes.subarray(0, 4).toString(), "%PDF")
})
