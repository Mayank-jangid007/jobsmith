import assert from "node:assert/strict"
import { test } from "node:test"
import {
  geminiStuckInstruction, stuckPrompt, validateFieldLabel, validateStuckInstruction,
} from "../src/stuck.ts"

const labels = ["Accept all cookies", "Apply now", "Verify", "Submit application"]

test("stuck prompt: job, reason, labels and guardrails are in the prompt", () => {
  const p = stuckPrompt("Backend Developer", "Acme",
    "No application form was found", labels, "We use cookies")
  assert.match(p, /Backend Developer at Acme/)
  assert.match(p, /No application form was found/)
  assert.match(p, /Accept all cookies/)
  assert.match(p, /NEVER choose a CAPTCHA/)
  // Mode 1 (form samajhna) is named in the prompt itself, with the
  // conditional-field and Loading/dial-code warnings (2 Jan 2027).
  assert.match(p, /MODE 1 - UNDERSTAND THE FORM/)
  assert.match(p, /Passport Expiry Date/)
  assert.match(p, /\(\+1\)/)
})

test("field understanding prompt: mode 2 named, conditional + Loading explained", () => {
  const p = fieldUnderstandingPrompt({
    jobTitle: "Front-End Developer", company: "Sisco Jobs",
    label: "(+1) Loading", fieldType: "tel",
    candidates: ["Mobile", "Passport Expiry Date"],
    facts: { phone: "8875705668", passportExpiry: "2030-08-07" } })
  assert.match(p, /MODE 2 - ANSWER THE QUESTION/)
  assert.match(p, /Conditional fields count/)
  assert.match(p, /spinner caption/)
  // "(+1) Loading" can never come back as the question label.
  assert.equal(validateFieldUnderstanding(
    { label: "(+1) Loading", value: "8875705668", factKey: "phone" },
    { label: "Mobile", candidates: ["Mobile", "(+1) Loading"],
      facts: { phone: "8875705668" } }), null)
})

test("validate: exact visible label click passes, invented label rejected", () => {
  assert.deepEqual(
    validateStuckInstruction(
      { action: "click", targetLabel: "Apply now", reason: "opens form" }, labels),
    { action: "click", targetLabel: "Apply now", reason: "opens form", fills: [], askUser: [] })
  assert.equal(validateStuckInstruction(
    { action: "click", targetLabel: "Start here", reason: "x" }, labels), null)
})

test("validate: captcha/verify/submit clicks are forbidden even if visible", () => {
  for (const targetLabel of ["Verify", "Submit application"])
    assert.equal(validateStuckInstruction(
      { action: "click", targetLabel, reason: "x" }, labels), null)
  assert.deepEqual(validateStuckInstruction(
    { action: "give_up", targetLabel: "", reason: "captcha wall" }, labels),
    { action: "give_up", targetLabel: "", reason: "captcha wall", fills: [], askUser: [] })
})

test("gemini stuck: screenshot + redacted text sent, instruction validated", async () => {
  process.env.GEMINI_API_KEY = "test-key"
  let body = ""
  const fetchFn = (async (_url: string, init: { body: string }) => {
    body = init.body
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [
      { text: JSON.stringify({ action: "click",
        targetLabel: "Accept all cookies", reason: "cookie card covers form" }) },
    ] } }] }) }
  }) as unknown as typeof fetch
  const got = await geminiStuckInstruction({
    jobTitle: "Backend Developer", company: "Acme",
    reason: "cookie popup", labels,
    pageText: "We use cookies. Contact a@b.com or +91 8875705668",
    screenshotJpeg: Buffer.from([0xff, 0xd8, 0xff]),
  }, fetchFn)
  assert.equal(got?.targetLabel, "Accept all cookies")
  assert.match(body, /inline_data/)
  assert.match(body, /image\/jpeg/)
  assert.doesNotMatch(body, /a@b\.com|8875705668/)
  delete process.env.GEMINI_API_KEY
})

test("field label recovery: Gemini may only pick an exact visible candidate", () => {
  const candidates = ["First Name", "Willing to Work Abroad", "Passport Status"]
  assert.equal(validateFieldLabel({ label: "Passport Status" }, candidates), "Passport Status")
  assert.equal(validateFieldLabel({ label: "passport status" }, candidates), "Passport Status")
  assert.equal(validateFieldLabel({ label: "Invented Label" }, candidates), null)
  assert.equal(validateFieldLabel({ label: "rec-form_696108000000063542" },
    ["rec-form_696108000000063542"]), null)
  assert.equal(validateFieldLabel({ label: "" }, candidates), null)
})

import {
  fieldUnderstandingPrompt, geminiFieldUnderstanding,
  validateFieldUnderstanding,
} from "../src/stuck.ts"

const facts = {
  firstName: "Mayank", lastName: "Jangid", location: "Gurugram, Haryana",
  willingToRelocate: "Yes", passportStatus: "Yes",
  "resume line 1": "Frontend Developer Intern at Nscon Engineering LLP",
}
const understandInput = {
  label: "rec-form_696108000000063542", fieldType: "text",
  candidates: ["First Name", "Current Location", "Willing to Work Abroad"],
  facts,
}

test("field understanding: value copied from a fact passes, label from candidates", () => {
  assert.deepEqual(
    validateFieldUnderstanding(
      { label: "First Name", value: "Mayank", factKey: "firstName" },
      understandInput),
    { label: "First Name", value: "Mayank", factKey: "firstName" })
  // Employer name copied out of a resume line is grounded.
  assert.equal(
    validateFieldUnderstanding(
      { label: "Current Location", value: "Nscon Engineering LLP",
        factKey: "resume line 1" }, understandInput)?.value,
    "Nscon Engineering LLP")
})

test("field understanding: invented value or missing fact rejected (user asked instead)", () => {
  assert.equal(validateFieldUnderstanding(
    { label: "First Name", value: "Rahul", factKey: "firstName" },
    understandInput), null)
  assert.equal(validateFieldUnderstanding(
    { label: "First Name", value: null, factKey: "" }, understandInput), null)
  assert.equal(validateFieldUnderstanding(
    { label: "First Name", value: "Mayank", factKey: "fatherName" },
    understandInput), null)
})

test("field understanding: option must be exact and backed by the fact", () => {
  const withOptions = { ...understandInput, options: ["Yes", "No"] }
  assert.equal(validateFieldUnderstanding(
    { label: "Willing to Work Abroad", value: "Yes",
      factKey: "willingToRelocate" }, withOptions)?.value, "Yes")
  assert.equal(validateFieldUnderstanding(
    { label: "Willing to Work Abroad", value: "No",
      factKey: "willingToRelocate" }, withOptions), null)
  const passport = { ...understandInput, options: ["Have Passport", "No Passport"] }
  assert.equal(validateFieldUnderstanding(
    { label: "Willing to Work Abroad", value: "Have Passport",
      factKey: "passportStatus" }, passport), null)
})

test("field understanding prompt: screenshot task, facts, no-guess rule", () => {
  const p = fieldUnderstandingPrompt({
    jobTitle: "Frontend Developer", company: "Sisco", ...understandInput })
  assert.match(p, /screenshot/)
  assert.match(p, /Do not guess/)
  assert.match(p, /Mayank/)
  assert.match(p, /First Name/)
})

test("gemini field understanding: screenshot + facts sent, answer validated", async () => {
  process.env.GEMINI_API_KEY = "test-key"
  let body = ""
  const fetchFn = (async (_url: string, init: { body: string }) => {
    body = init.body
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [
      { text: JSON.stringify({ label: "Current Location",
        value: "Gurugram, Haryana", factKey: "location" }) },
    ] } }] }) }
  }) as unknown as typeof fetch
  const got = await geminiFieldUnderstanding({
    jobTitle: "Frontend Developer", company: "Sisco", ...understandInput,
    screenshotJpeg: Buffer.from([0xff, 0xd8, 0xff]),
  }, fetchFn)
  assert.equal(got?.value, "Gurugram, Haryana")
  assert.match(body, /inline_data/)
  assert.match(body, /Gurugram/)
  delete process.env.GEMINI_API_KEY
})

test("gemini API check: 429 quota retries fallback model, status reported", async () => {
  process.env.GEMINI_API_KEY = "test-key"
  const urls: string[] = []
  const statuses: string[] = []
  const fetchFn = (async (url: string) => {
    urls.push(url)
    if (urls.length === 1) return { ok: false, status: 429 }
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [
      { text: JSON.stringify({ action: "click",
        targetLabel: "Apply now", reason: "opens form" }) },
    ] } }] }) }
  }) as unknown as typeof fetch
  const got = await geminiStuckInstruction({
    jobTitle: "Developer", company: "Sisco", reason: "form closed",
    labels, pageText: "Apply now",
    screenshotJpeg: Buffer.from([0xff, 0xd8, 0xff]),
    onStatus: status => statuses.push(status.detail),
  }, fetchFn)
  assert.equal(got?.targetLabel, "Apply now")
  assert.match(urls[0]!, /gemini-3\.5-flash-lite/)
  assert.match(urls[1]!, /gemini-3\.5-flash:/)
  assert.match(statuses.join(" "), /429.*quota\/rate limit/)
  assert.match(statuses.join(" "), /Gemini answered/)
  delete process.env.GEMINI_API_KEY
})

test("gemini API check: missing key is reported, never silent", async () => {
  delete process.env.GEMINI_API_KEY
  const statuses: string[] = []
  const got = await geminiStuckInstruction({
    jobTitle: "Developer", company: "Sisco", reason: "form closed",
    labels, pageText: "Apply now",
    screenshotJpeg: Buffer.from([0xff, 0xd8, 0xff]),
    onStatus: status => statuses.push(status.detail),
  }, (async () => { throw new Error("must not fetch") }) as unknown as typeof fetch)
  assert.equal(got, null)
  assert.match(statuses.join(" "), /GEMINI_API_KEY is not set/)
})

test("instruction plan: user instruction + screenshot + facts, grounded fills only", async () => {
  const { instructionPlanPrompt, validateInstructionPlan, geminiInstructionPlan } =
    await import("../src/stuck.ts")
  const fields = [
    { text: "Current Location", type: "text" },
    { text: "Passport Status", type: "select-one", options: ["Have Passport", "No Passport"] },
    { text: "Current Salary", type: "text" },
    { text: "Terms & Conditions", type: "checkbox",
      options: ["By submitting this application, I agree to the Terms and Conditions."] },
  ]
  const facts = { location: "Gurugram, Haryana", passportStatus: "No Passport",
    currentCtc: "25000", willingToRelocate: "Yes" }
  const p = instructionPlanPrompt({ jobTitle: "Front-End Developer",
    company: "Sisco Jobs",
    instruction: "agent ko fields samajh nahi aa raha profile dekh kar batao kidhar kya jawab dena hai",
    fields, facts, labels: ["Submit Application", "Apply now"] })
  assert.match(p, /USER INSTRUCTION/)
  assert.match(p, /profile dekh kar/)
  assert.match(p, /No Passport means Passport Expiry/)
  const plan = validateInstructionPlan({ reply: "Samajh gaya, profile se bhar raha hoon.",
    fills: [
      { field: "Current Location", value: "Gurugram, Haryana", factKey: "location" },
      { field: "Passport Status", value: "No Passport", factKey: "passportStatus" },
      { field: "Current Salary", value: "No Passport", factKey: "passportStatus" },
      { field: "Terms & Conditions", value: "Yes", factKey: "willingToRelocate" },
      { field: "Invented Field", value: "Gurugram, Haryana", factKey: "location" },
    ], clicks: ["Submit Application", "Apply now"] },
    { fields, facts, labels: ["Submit Application", "Apply now"] })
  // Salary got the passport value in the live screenshot: shape
  // guard drops it; invented field and submit click die too.
  assert.deepEqual(plan?.fills.map(f => f.field),
    ["Current Location", "Passport Status", "Terms & Conditions"])
  assert.deepEqual(plan?.clicks, ["Apply now"])
  // Proof the question reaches Gemini and the reply/status return:
  // mock fetch captures prompt + screenshot part, 429 then answer.
  process.env.GEMINI_API_KEY = "test-key"
  const bodies: string[] = []
  const statuses: string[] = []
  let calls = 0
  const fetchFn = (async (_url: string, init: { body: string }) => {
    bodies.push(init.body); calls++
    if (calls === 1) return { ok: false, status: 429 }
    return { ok: true, status: 200, json: async () => ({ candidates: [
      { content: { parts: [{ text: JSON.stringify({ reply: "Ho gaya.",
        fills: [{ field: "Current Location", value: "Gurugram, Haryana",
          factKey: "location" }], clicks: [] }) }] } }] }) }
  }) as unknown as typeof fetch
  const got = await geminiInstructionPlan({ jobTitle: "Front-End Developer",
    company: "Sisco Jobs", instruction: "fields samajh nahi aa raha",
    fields, facts, labels: [], screenshotJpeg: Buffer.from([0xff, 0xd8, 0xff]),
    onStatus: s => statuses.push(s.detail) }, fetchFn)
  assert.equal(got?.reply, "Ho gaya.")
  assert.match(bodies[0]!, /fields samajh nahi aa raha/)
  assert.match(bodies[0]!, /inline_data/)
  assert.match(statuses.join(" "), /429.*quota/)
  assert.match(statuses.join(" "), /Gemini answered/)
  delete process.env.GEMINI_API_KEY
})

test("stop loop: screenshot to tracker+Gemini, grounded fill, after screenshot, ask user when data missing", async () => {
  const { stuckRecovery } = await import("../src/stuck.ts")
  const events: { step: string; label: string; shot?: string }[] = []
  const asked: string[] = []
  let evals = 0
  const page = {
    evaluate: async () => (++evals === 1
      ? { labels: ["Apply now"], text: "Passport Status" } : "Apply now"),
    screenshot: async () => Buffer.from([0xff, 0xd8, 0xff]),
    waitForTimeout: async () => {},
  } as never
  const moved = await stuckRecovery(page, {
    jobTitle: "Frontend Developer", company: "Sisco", reason: "field blocked",
    facts: { passportStatus: "No Passport" },
    fields: [{ text: "Passport Status", type: "select-one",
      options: ["Have Passport", "No Passport"] }],
    applyFills: async fills => fills[0]?.value === "No Passport",
    onAskUser: qs => asked.push(...qs.map(q => q.text)),
    onEvent: (step, label, _d, shot) => events.push({ step, label, shot }),
    ask: async input => {
      assert.equal(input.facts?.passportStatus, "No Passport")
      assert.ok(input.screenshotJpeg.length)
      return { action: "give_up", targetLabel: "", reason: "fill from profile",
        fills: [{ field: "Passport Status", value: "No Passport", factKey: "passportStatus" }],
        askUser: [{ text: "Father Name" }] }
    },
  })
  assert.equal(moved, true)
  assert.deepEqual(asked, ["Father Name"])
  const shots = events.filter(e => e.step === "screenshot" && e.shot)
  assert.equal(shots.length, 2)
  assert.match(shots[0]!.label, /Gemini solve/)
  assert.match(shots[1]!.label, /solve ke baad/)
  // Prompt carries facts + askUser rule; invented fill rejected.
  const p = stuckPrompt("Dev", "Sisco", "blocked", labels, "text",
    { passportStatus: "No Passport" },
    [{ text: "Passport Status", type: "select-one", options: ["No Passport"] }])
  assert.match(p, /askUser/)
  assert.match(p, /No Passport/)
  assert.equal(validateStuckInstruction(
    { action: "give_up", reason: "x",
      fills: [{ field: "Passport Status", value: "Have Passport", factKey: "passportStatus" }],
      askUser: ["(+1) Loading", "Father Name"] }, labels,
    { facts: { passportStatus: "No Passport" },
      fields: [{ text: "Passport Status", type: "select-one",
        options: ["Have Passport", "No Passport"] }] })?.fills.length, 0)
})

test("gemini 401: key cleaned, google error reason in status; location star guard", async () => {
  const { geminiGenerate, validateInstructionPlan } = await import("../src/stuck.ts")
  process.env.GEMINI_API_KEY = '  "test-key-123" \n'
  let sentKey = ""
  const statuses: string[] = []
  const fetchFn = (async (_url: string, init: { headers: Record<string,string> }) => {
    sentKey = init.headers["x-goog-api-key"] ?? ""
    return { ok: false, status: 401,
      text: async () => JSON.stringify({ error: { message: "API key not valid" } }) }
  }) as unknown as typeof fetch
  assert.equal(await geminiGenerate([{ text: "hi" }], fetchFn,
    s => statuses.push(s.detail)), null)
  assert.equal(sentKey, "test-key-123")
  assert.match(statuses.join(" "), /401.*API key not valid/)
  const plan = validateInstructionPlan({ reply: "ok", clicks: [], fills: [
    { field: "Current Location *", value: "8875705668", factKey: "phone" }] },
    { fields: [{ text: "Current Location *", type: "text" }],
      facts: { phone: "8875705668" }, labels: [] })
  assert.deepEqual(plan?.fills, [])
})

test("gemini model: retired 2.x names map to 3.5, 404 retries fallback", async () => {
  const { geminiModelName, geminiFallbackName, geminiGenerate } =
    await import("../src/stuck.ts")
  assert.equal(geminiModelName(undefined), "gemini-3.5-flash-lite")
  assert.equal(geminiModelName("gemini-2.5-flash-lite"), "gemini-3.5-flash-lite")
  assert.equal(geminiModelName("models/gemini-2.0-flash-lite"), "gemini-3.5-flash-lite")
  assert.equal(geminiFallbackName("gemini-2.5-flash"), "gemini-3.5-flash")
  assert.equal(geminiFallbackName(undefined), "gemini-3.5-flash")
  process.env.GEMINI_API_KEY = "test-key"
  process.env.GEMINI_MODEL = "gemini-2.5-flash-lite"
  const urls: string[] = []
  const fetchFn = (async (url: string) => {
    urls.push(url)
    if (urls.length === 1) return { ok: false, status: 404,
      text: async () => JSON.stringify({ error: { message:
        "This model is no longer available to new users" } }) }
    return { ok: true, status: 200, json: async () => ({ candidates: [
      { content: { parts: [{ text: "{}" }] } }] }) }
  }) as unknown as typeof fetch
  const statuses: string[] = []
  const got = await geminiGenerate([{ text: "hi" }], fetchFn,
    s => statuses.push(s.detail))
  assert.equal(got, "{}")
  assert.match(urls[0]!, /gemini-3\.5-flash-lite/)
  assert.match(urls[1]!, /gemini-3\.5-flash:/)
  assert.match(statuses.join(" "), /404.*no longer available/)
  delete process.env.GEMINI_API_KEY
  delete process.env.GEMINI_MODEL
})

test("form-fill playbook in every Gemini form prompt: dropdown India +91, resolve steps", async () => {
  const { FORM_FILL_PLAYBOOK, instructionPlanPrompt } =
    await import("../src/stuck.ts")
  const { buildPrompt } = await import("../src/ai/gemini.ts")
  // Playbook itself: dropdown, phone country first, validation fix.
  assert.match(FORM_FILL_PLAYBOOK, /India \(\+91\)/)
  assert.match(FORM_FILL_PLAYBOOK, /FIRST set the country-code/)
  assert.match(FORM_FILL_PLAYBOOK, /10-digit mobile number without \+91/)
  assert.match(FORM_FILL_PLAYBOOK, /-None-/)
  assert.match(FORM_FILL_PLAYBOOK, /validation error/)
  assert.match(FORM_FILL_PLAYBOOK, /Terms\/consent checkbox: tick it/)
  const prompts = [
    stuckPrompt("Dev", "Sisco", "dropdown stuck", labels, "Mobile (+1)"),
    fieldUnderstandingPrompt({ jobTitle: "Dev", company: "Sisco",
      label: "Mobile", fieldType: "tel", candidates: ["Mobile"],
      facts: { phone: "8875705668", phoneCountry: "India (+91)" } }),
    instructionPlanPrompt({ jobTitle: "Dev", company: "Sisco",
      instruction: "dropdown me atka hai", fields: [], facts: {}, labels }),
    buildPrompt("Mobile", "tel", undefined, "phone 8875705668"),
  ]
  for (const p of prompts) {
    assert.match(p, /FORM-FILL PLAYBOOK/)
    assert.match(p, /India \(\+91\)/)
  }
})

test("understanding facts carry country so India (+91) fill is grounded", async () => {
  const { understandingFacts } = await import("../src/index.ts")
  const profile = { userId: "u1", fullName: "Mayank Jangid",
    email: "mayankjangid0007@gmail.com", phone: "8875705668",
    location: "Gurugram, Haryana", skills: [], links: [],
    targetRoles: [], preferredCities: [], workMode: "any" } as never
  const facts = understandingFacts(profile, [], "Mobile", "tel")
  assert.equal(facts.country, "India")
  assert.equal(facts.phoneCountry, "India (+91)")
  // Gemini returning the country dropdown fill passes the validator.
  const { validateInstructionPlan } = await import("../src/stuck.ts")
  const plan = validateInstructionPlan({ reply: "India select karke number dalo.",
    fills: [{ field: "Country", value: "India", factKey: "country" }],
    clicks: [] },
    { fields: [{ text: "Country", type: "select-one",
        options: ["India", "United States"] }],
      facts, labels: [] })
  assert.deepEqual(plan?.fills.map(f => f.value), ["India"])
})

test("ask user same format: dropdown options and tick carried, not bare text", async () => {
  const fields = [
    { text: "Passport Status", type: "select-one",
      options: ["Have Passport", "No Passport"] },
    { text: "Terms & Conditions", type: "checkbox",
      options: ["By submitting this application, I agree."] },
    { text: "Father Name", type: "text" },
  ]
  const got = validateStuckInstruction(
    { action: "give_up", reason: "data missing", fills: [],
      askUser: ["Passport Status", "terms & conditions", "Father Name"] },
    labels, { facts: {}, fields })
  assert.deepEqual(got?.askUser, [
    { text: "Passport Status", type: "select-one",
      options: ["Have Passport", "No Passport"] },
    { text: "Terms & Conditions", type: "checkbox",
      options: ["By submitting this application, I agree."] },
    { text: "Father Name", type: "text" },
  ])
  const p = stuckPrompt("Dev", "Sisco", "stuck", labels, "text", {}, fields)
  assert.match(p, /same format as the board: dropdown with its options, checkbox as a tick/)
})

test("playbook: decide from screenshot+facts, same question never again after fill", () => {
  const p = stuckPrompt("Dev", "Sisco", "stuck", labels, "text",
    { phone: "8875705668" }, [])
  assert.match(p, /Decide from the screenshot plus the candidate facts/)
  assert.match(p, /do NOT ask the same question again/)
})
