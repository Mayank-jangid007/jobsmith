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
})

test("validate: exact visible label click passes, invented label rejected", () => {
  assert.deepEqual(
    validateStuckInstruction(
      { action: "click", targetLabel: "Apply now", reason: "opens form" }, labels),
    { action: "click", targetLabel: "Apply now", reason: "opens form" })
  assert.equal(validateStuckInstruction(
    { action: "click", targetLabel: "Start here", reason: "x" }, labels), null)
})

test("validate: captcha/verify/submit clicks are forbidden even if visible", () => {
  for (const targetLabel of ["Verify", "Submit application"])
    assert.equal(validateStuckInstruction(
      { action: "click", targetLabel, reason: "x" }, labels), null)
  assert.deepEqual(validateStuckInstruction(
    { action: "give_up", targetLabel: "", reason: "captcha wall" }, labels),
    { action: "give_up", targetLabel: "", reason: "captcha wall" })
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
