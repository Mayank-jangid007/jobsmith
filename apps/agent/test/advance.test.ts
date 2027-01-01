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

test("tailored resume rules: JD analyse, summary, project skills, swap, report", async () => {
  const { analyseJd, tailorLines, tailorReport, tailoredSummary } =
    await import("../src/tailor.ts")
  const profile = { name: "Mayank Jangid", headline: "Full Stack Developer",
    skills: ["React", "PostgreSQL", "TypeScript", "Node.js"],
    education: "BCA 2026, Lucky Institute" }
  const job = { title: "Backend Developer", company: "X",
    skills: ["Node.js", "MongoDB"],
    description: "Must have Node.js and MongoDB. Kubernetes preferred. " +
      "Build APIs. BCA degree, 1 years of experience, remote." }
  const a = analyseJd(job, profile.skills)
  assert.equal(a.role, "Backend Developer")
  assert.ok(a.mustHave.includes("MongoDB"))
  assert.ok(a.goodToHave.includes("Kubernetes"))
  assert.ok(a.missing.includes("Kubernetes")) // listed, not invented
  assert.ok(!a.missing.includes("MongoDB")) // named swap covers it
  const base = ["Mayank Jangid", "Full Stack Developer",
    "mayankjangid0007@gmail.com | Gurugram",
    "PROFESSIONAL SUMMARY", "Old summary line.",
    "TECHNICAL SKILLS", "React, PostgreSQL, TypeScript, Node.js",
    "EXPERIENCE", "Frontend Developer Intern, Nscon, Apr-Sep 2026",
    "PROJECTS", "Splitza marketplace with 50+ users",
    "Stack: React, PostgreSQL, TypeScript",
    "Built with PostgreSQL storage.",
    "EDUCATION", "Lucky Institute, BCA 2026, CGPA 7.2"]
  const out = tailorLines(base, profile, job)
  assert.equal(out[1], "Backend Developer") // rule 2 exact role
  const summary = tailoredSummary(profile, job, base)
  assert.match(summary, /BCA 2026/); assert.match(summary, /Node\.js/)
  assert.match(summary, /Splitza/); assert.doesNotMatch(summary, /Total Experience/i)
  assert.ok(out.some(l => l.includes("BCA 2026"))) // rule 3 in place
  const skillsLine = out.find(l => l.startsWith("Node.js"))!
  assert.ok(skillsLine.indexOf("MongoDB") < skillsLine.indexOf("React")) // JD first + swap
  assert.ok(!skillsLine.includes("PostgreSQL"))
  assert.ok(out.includes("Stack: Node.js, MongoDB, React, TypeScript")) // rule 5
  assert.ok(out.includes("Built with MongoDB storage.")) // rule 7 swap in bullet
  assert.ok(out.includes("Frontend Developer Intern, Nscon, Apr-Sep 2026")) // verbatim
  const report = tailorReport(base, out, profile, job)
  assert.equal(report.onlyAllowedChanged, true) // rule 12
  assert.ok(report.missing.includes("Kubernetes"))
  assert.ok(report.keywordMatch > 0 && report.keywordMatch < 100) // rule 13
  assert.ok(report.changes.length >= 4 && report.diff.length > 0)
})

test("instruction: grid positions, dont click verify, screenshot again", async () => {
  const { parseInstruction, instructionNote } = await import("../src/instruction.ts")
  const p = parseInstruction("dont click verify, click first row second column then third row second and third column then send screenshot again dont click verify")
  assert.deepEqual(p.gridClicks, [
    { row: 1, column: 2 }, { row: 3, column: 2 }, { row: 3, column: 3 }])
  assert.equal(p.dontClickVerify, true)
  assert.equal(p.screenshotAgain, true)
  assert.match(instructionNote(p), /Verify was NOT clicked/)
  assert.match(instructionNote(p), /row 3 column 3/)
})

test("instruction rules: verify only when user says, retry, screenshot", async () => {
  const { parseInstruction } = await import("../src/instruction.ts")
  assert.equal(parseInstruction("click verify").clickVerify, true)
  assert.equal(parseInstruction("dont click verify").clickVerify, false)
  assert.equal(parseInstruction("send screenshot").clickVerify, false)
  assert.equal(parseInstruction("retry karo").retry, true)
  assert.equal(parseInstruction("screenshot bhejo bina verify").screenshotAgain, true)
  assert.equal(parseInstruction("screenshot bhejo bina verify").clickVerify, false)
})
