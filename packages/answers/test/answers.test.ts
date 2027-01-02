import assert from "node:assert/strict"
import { test } from "node:test"
import { paidAnswerProvider as answer } from "../src/index.ts"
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

test("profile location, links and years ranges answer common ATS fields", async () => {
  const rich = { ...profile, yearsExperience: 1, location: "Gurugram, Haryana",
    links: ["https://linkedin.com/in/sam", "https://github.com/sam", "https://sam.dev"] }
  assert.equal((await answer(rich, [], job, { text: "Current location *" })).kind, "answer")
  assert.deepEqual(await answer(rich, [], job, { text: "LinkedIn URL" }),
    { kind: "answer", value: "https://linkedin.com/in/sam", source: "profile" })
  assert.deepEqual(await answer(rich, [], job, { text: "Portfolio" }),
    { kind: "answer", value: "https://sam.dev", source: "profile" })
  assert.deepEqual(await answer(rich, [], job, { text: "Total experience", options: ["0-1 years", "2-4 years"] }),
    { kind: "answer", value: "0-1 years", source: "profile" })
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

test("legacy saved codes never become answers to protected fields", async () => {
  for (const text of ["Security code", "verificationCode", "Authentication code", "OTP", "CAPTCHA", "Password"]) {
    const result = await answer(profile, [{ ...saved, question: text }], job, { text })
    assert.equal(result.kind, "input")
  }
})

test("same saved answer in different spellings is not a conflict (Phone Country loop)", async () => {
  const rich = { ...profile, phone: "8875705668", location: "Gurugram, Haryana" }
  const variants = [
    { userId: "a", question: "Phone — Country", value: "India (+91)" },
    { userId: "a", question: "Phone - Country", value: "India+91" },
  ]
  // Board offers "India +91": that exact spelling must be chosen, no pause.
  // Saved answer wins over profile derivation (Task 42), hence source saved.
  assert.deepEqual(await answer(rich, variants, job,
    { text: "Phone — Country", options: ["India +91", "United States +1"] }),
    { kind: "answer", value: "India +91", source: "saved" })
  // No options (closed combobox): still one answer, never re-asks.
  assert.equal((await answer(rich, variants, job, { text: "Phone — Country" })).kind, "answer")
  // Genuinely different saved answers still conflict and pause.
  assert.equal((await answer(rich, [...variants,
    { userId: "a", question: "Phone — Country", value: "United States +1" }],
    job, { text: "Phone — Country" })).kind, "input")
})

test("broad labels never borrow a different profile fact", async () => {
  const rich = { ...profile, fullName: "Sam Example", phone: "+91 99999", location: "Gurugram, Haryana", yearsExperience: 1 }
  for (const text of ["Manager email", "Emergency contact phone", "Years of experience with React",
    "Years of relevant experience", "Are you based in India?", "Can you join immediately?"])
    assert.equal((await answer(rich, [], job, { text })).kind, "input", text)
  assert.deepEqual(await answer(rich, [], job, { text: "Gender", options: ["Male", "Female"] }),
    { kind: "input", question: { text: "Gender", options: ["Male", "Female"] } })
  assert.deepEqual(await answer({ ...rich }, [{ userId: "a", question: "Gender", value: "Male" }], job,
    { text: "Gender", options: ["Male", "Female"] }),
    { kind: "answer", value: "Male", source: "saved" })
})

test("all provided resume/profile data answers first, asks only missing (Task 41)", async () => {
  const rich = { ...profile, skills: ["React", "Node.js"], yearsExperience: 1,
    location: "Gurugram, Haryana", availability: "Immediate", expectedCtc: "5 LPA",
    education: "BCA, Lucky Institute of Professional Studies, Jodhpur 2026, CGPA 7.2",
    targetRoles: ["Full Stack Developer"], preferredCities: ["Pune", "Bengaluru"], workMode: "Any",
    resumeText: ["Mayank Jangid", "Frontend Developer Intern at Nscon Engineering LLP",
      "BCA, Lucky Institute of Professional Studies, Jodhpur, 2026, CGPA 7.2",
      "Projects", "Splitza marketplace"].join("\n") }
  const val = async (text: string, options?: string[]) =>
    (await answer(rich, [], job, { text, options }) as { value?: string }).value
  assert.equal(await val("Current Employer Name"), "Nscon Engineering LLP")
  assert.equal(await val("Degree"), "BCA")
  assert.match(await val("College Name") ?? "", /Lucky Institute/)
  assert.equal(await val("Graduation Year"), "2026")
  assert.equal(await val("CGPA"), "7.2")
  assert.equal(await val("Preferred Location"), "Pune, Bengaluru")
  assert.equal(await val("Work Mode"), "Any")
  assert.equal(await val("Notice Period in days"), "0")
  assert.equal(await val("Expected Compensation", ["0-3 LPA", "3-6 LPA", "6-10 LPA"]), "3-6 LPA")
  assert.equal(await val("Do you have experience with React?", ["Yes", "No"]), "Yes")
  assert.equal(await val("Are you willing to relocate?", ["Yes", "No"]), "Yes")
  // Not in provided data: still asks, never invents.
  assert.equal((await answer(rich, [], job, { text: "Do you have any first degree relatives working here?" })).kind, "input")
  assert.equal((await answer(rich, [], job, { text: "Current Compensation" })).kind, "input")
})

test("saved answer wins over resume extraction and reworded question (employer loop)", async () => {
  const rich = { ...profile, headline: "Full Stack Developer",
    resumeText: "Frontend Developer Intern at Nscon Engineering" }
  // User typed the full legal name; resume extraction differs. Asking again
  // after every answer was the loop - saved must win, no conflict pause.
  assert.deepEqual(await answer(rich,
    [{ userId: "a", question: "Current Employer Name", value: "Nscon Engineering LLP" }],
    job, { text: "Current Employer Name" }),
    { kind: "answer", value: "Nscon Engineering LLP", source: "saved" })
  // Board rewords employer->company and adds a legend prefix next run.
  assert.equal((await answer(rich,
    [{ userId: "a", question: "Current Employer Name", value: "Nscon Engineering LLP" }],
    job, { text: "Employment \u2014 Current Company Name *" })).kind, "answer")
  // Newest saved value wins when timestamps are present.
  assert.deepEqual(await answer(rich, [
    { userId: "a", question: "Current Employer Name", value: "Old Co", updatedAt: "2026-12-29T10:00:00Z" },
    { userId: "a", question: "Current Employer Name", value: "Nscon Engineering LLP", updatedAt: "2026-12-29T11:00:00Z" },
  ], job, { text: "Current Employer Name" }),
    { kind: "answer", value: "Nscon Engineering LLP", source: "saved" })
  // Employer without "Name" still extracts from resume (chain shadow bug).
  assert.equal((await answer(rich, [], job, { text: "Current Employer" }) as { value?: string }).value,
    "Nscon Engineering")
})

test("skills and common variants automate from provided profile (Task 43)", async () => {
  const rich = { ...profile, skills: ["React", "Next.js", "Node.js"], yearsExperience: 1,
    availability: "Immediate", expectedCtc: "5 LPA" }
  const val = async (text: string, options?: string[]) =>
    (await answer(rich, [], job, { text, options }) as { value?: string }).value
  for (const text of ["Skills", "Technical Skills", "Key Skills", "Skill Set",
    "Tech Stack", "Programming Languages", "What are your skills?"])
    assert.equal(await val(text), "React, Next.js, Node.js", text)
  assert.equal(await val("Primary Skill"), "React")
  assert.equal(await val("Total Experience in months"), "12")
  assert.equal(await val("Total relevant experience (in Months)"), "12")
  assert.equal(await val("Total relevant experience"), undefined)
  assert.equal(await val("How many years of experience do you have?"), "1")
  assert.equal(await val("Notice Period", ["0 days", "15 days", "30 days"]), "0 days")
  assert.equal(await val("CTC Expectation"), "5 LPA")
  // Skill-specific years are not total years: still asks.
  assert.equal((await answer(rich, [], job, { text: "Years of experience with React" })).kind, "input")
})

test("common ATS dropdown/radio/checkbox fields automate, never stuck (Task 43)", async () => {
  const rich = { ...profile, fullName: "Mayank Jangid", skills: ["React", "Node.js"],
    location: "Gurugram, Haryana", workAuthorization: "Authorized to work in India",
    workMode: "Any", education: "BCA, Lucky Institute, Jodhpur 2026" }
  const indiaJob = { ...job, location: "Pune, India" }
  const val = async (text: string, options?: string[]) =>
    (await answer(rich, [], indiaJob, { text, options }) as { value?: string }).value
  assert.equal(await val("Preferred Name"), "Mayank")
  assert.equal(await val("Candidate Location"), "Gurugram, Haryana")
  assert.equal(await val("Phone Type", ["Home", "Mobile", "Work"]), "Mobile")
  assert.equal(await val("Field of Study"), "Computer Applications")
  assert.equal(await val("How did you hear about this job?", ["LinkedIn", "Job board", "Other"]), "Job board")
  assert.equal(await val("Gender", ["Male", "Female", "Decline to self-identify"]), "Decline to self-identify")
  assert.equal(await val("I consent to data processing", ["I consent to data processing"]), "I consent to data processing")
  assert.equal(await val("Are you legally authorized to work in India?", ["Yes", "No"]), "Yes")
  assert.equal(await val("Are you legally authorized to work in the United States?", ["Yes", "No"]), "No")
  assert.equal(await val("Will you now or in the future require sponsorship?", ["Yes", "No"]), "No")
  // Robinhood phrasing: profile already answers, never ask (Task 85).
  assert.equal(await val("Are you authorized to work in the country where this job is located?", ["Yes", "No"]), "Yes")
  assert.equal(await val("Will you require visa sponsorship to work in India?", ["Yes", "No"]), "No")
  assert.equal(await val("Are you currently based in Pune?", ["Yes", "No"]), "No")
  assert.equal(await val("Are you currently based in Gurugram?", ["Yes", "No"]), "Yes")
  assert.equal(await val("Skills", ["React", "Python", "Node.js"]), "React, Node.js")
  // Genuinely personal/unknown still asks once, then saved answer is reused.
  assert.equal((await answer(rich, [], indiaJob, { text: "Do you have relatives working here?", options: ["Yes", "No"] })).kind, "input")
  assert.equal((await answer(rich, [{ userId: "a", question: "Gender", value: "Male" }], indiaJob,
    { text: "Gender", options: ["Male", "Female", "Decline to self-identify"] }) as { value?: string }).value, "Male")
})

test("start-in-days derives from availability, unit suffix never loops (Playpower)", async () => {
  const rich = { ...profile, availability: "Immediate" }
  const q = "Please enter how quickly you would be able to start (in days)"
  // Profile already says Immediate: derive 0, do not pause to ask.
  assert.deepEqual(await answer(rich, [], job, { text: q }),
    { kind: "answer", value: "0", source: "profile" })
  // Saved answer for the exact unit-suffixed question must match itself:
  // label key strips "(in days)", saved canon kept it, so it re-asked
  // forever even after the user answered 0 and then "0 days".
  assert.deepEqual(await answer({ ...profile }, [
    { userId: "a", question: q, value: "0", updatedAt: "2026-12-30T10:22:00Z" },
    { userId: "a", question: q, value: "0 days", updatedAt: "2026-12-30T10:24:00Z" },
  ], job, { text: q }), { kind: "answer", value: "0", source: "saved" })
  // Notice asked in days is a number, never the word "Immediate".
  const val = async (text: string, availability = "Immediate") =>
    (await answer({ ...profile, availability }, [], job, { text }) as { value?: string }).value
  assert.equal(await val("Notice Period (days)"), "0")
  assert.equal(await val("Notice period (in days)", "15 days"), "15")
  assert.equal(await val("How soon can you join (in days)?", "1 month"), "30")
  assert.equal(await val("Notice Period"), "Immediate")
  // No availability provided: still asks, never invents a start date.
  assert.equal((await answer(profile, [], job, { text: q })).kind, "input")
})

test("common profile fields answer without asking (Task 89)", async () => {
  const rich = { ...profile, sponsorshipRequired: "Yes", willingToRelocate: "Yes",
    noticePeriod: "0 days", currentCtc: "25000", gender: "Male",
    disabilityStatus: "No, I do not have a disability",
    veteranStatus: "I am not a veteran" }
  const val = async (text: string, options?: string[]) =>
    (await answer(rich, [], job, { text, options }) as { value?: string }).value
  assert.equal(await val("Will you require sponsorship?", ["Yes", "No"]), "Yes")
  assert.equal(await val("Are you willing to relocate?", ["Yes", "No"]), "Yes")
  assert.equal(await val("Notice Period"), "0 days")
  assert.equal(await val("Current CTC"), "25000")
  assert.equal(await val("Gender", ["Male", "Female", "Decline to self-identify"]), "Male")
  assert.equal(await val("Disability status",
    ["Yes, I have a disability", "No, I do not have a disability", "Prefer not to say"]),
    "No, I do not have a disability")
  assert.equal(await val("Veteran status",
    ["I am a veteran", "I am not a veteran", "Prefer not to say"]), "I am not a veteran")
})

test("raw field-name labels answer from profile/resume, ask only missing", async () => {
  const rich = { ...profile, fullName: "Sam Example", phone: "9999999999",
    location: "Gurugram, Haryana" }
  for (const [text, value] of [["emailAddress", "a@example.test"], ["phoneNumber", "9999999999"],
    ["fullName", "Sam Example"], ["currentLocation", "Gurugram, Haryana"]] as const)
    assert.deepEqual(await answer(rich, [], job, { text }),
      { kind: "answer", value, source: "profile" }, text)
  // Profile field empty: resume text still answers before asking.
  const resumeOnly = { userId: "a", skills: [], yearsExperience: 0,
    resumeText: "Sam Example\nsam@example.test | 9876543210" }
  assert.equal((await answer(resumeOnly, [], job, { text: "emailAddress" }) as { value?: string }).value,
    "sam@example.test")
  assert.equal((await answer(resumeOnly, [], job, { text: "phone_number" }) as { value?: string }).value,
    "9876543210")
  // Genuinely missing / guess-required still asks.
  assert.equal((await answer(rich, [], job, { text: "Why this company?" })).kind, "input")
})

test("Zoho labels: -None- stripped, abroad from relocate, passport status", async () => {
  const rich = { ...profile, firstName: "Mayank", willingToRelocate: "Yes",
    passportStatus: "Yes" }
  assert.deepEqual(await answer(rich, [], job, { text: "First Name -None-" }),
    { kind: "answer", value: "Mayank", source: "profile" })
  assert.deepEqual(await answer(rich, [], job,
    { text: "Willing to Work Abroad -None-", options: ["Yes", "No"] }),
    { kind: "answer", value: "Yes", source: "profile" })
  assert.deepEqual(await answer(rich, [], job,
    { text: "Passport Status -None-", options: ["Have Passport", "No Passport"] }),
    { kind: "answer", value: "Have Passport", source: "profile" })
})

test("Zoho Sisco: saved relocate/passport answer board wording", async () => {
  const saved = [
    { userId: profile.userId, question: "Willing to relocate", value: "Yes" },
    { userId: profile.userId, question: "Passport", value: "Yes" },
    { userId: profile.userId, question: "Current CTC", value: "25000/month" },
  ]
  assert.deepEqual(await answer(profile, saved, job,
    { text: "Willing to Work Abroad", options: ["Yes", "No"] }),
    { kind: "answer", value: "Yes", source: "saved" })
  assert.deepEqual(await answer(profile, saved, job,
    { text: "Passport Status", options: ["Have Passport", "No Passport"] }),
    { kind: "answer", value: "Have Passport", source: "saved" })
  assert.deepEqual(await answer(profile, saved, job, { text: "Current Salary" }),
    { kind: "answer", value: "25000/month", source: "saved" })
})

test("Sisco shifted saves never fill wrong field: location/salary/expiry", async () => {
  // Live screenshot 2 Jan 2027: Current Location held the phone
  // number, Passport Expiry and Current Salary held "No Passport".
  const rich = { ...profile, location: "Gurugram, Haryana",
    currentCtc: "25000", passportStatus: "No Passport" }
  const polluted = [
    { userId: profile.userId, question: "Current Location", value: "8875705668" },
    { userId: profile.userId, question: "Current Salary", value: "No Passport" },
    { userId: profile.userId, question: "Passport Status", value: "No Passport" },
  ]
  assert.deepEqual(await answer(rich, polluted, job, { text: "Current Location" }),
    { kind: "answer", value: "Gurugram, Haryana", source: "profile" })
  assert.deepEqual(await answer(rich, polluted, job, { text: "Current Salary" }),
    { kind: "answer", value: "25000", source: "profile" })
  // Status answer must not answer expiry; no expiry fact = ask/skip.
  assert.equal((await answer(rich, polluted, job,
    { text: "Passport Expiry Date" })).kind, "input")
  assert.deepEqual(await answer(rich, polluted, job,
    { text: "Passport Status", options: ["Have Passport", "No Passport"] }),
    { kind: "answer", value: "No Passport", source: "saved" })
})
