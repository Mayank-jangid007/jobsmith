import assert from "node:assert/strict"
import { createHmac } from "node:crypto"
import test from "node:test"
import {
  isPaidActive, isOfficialBoardJob, mergeListings, queueDecision, summarizeListings,
  validateWorkerOutcome, verifyRazorpayCheckout, verifyRazorpayWebhook,
} from "../lib/paid/logic.ts"
import type { Listing } from "@jobsmith/core"

const job = (change: Partial<Listing> = {}): Listing => ({
  id: "lever/acme/1", source: "lever", slug: "acme", externalId: "1", company: "Acme",
  title: "Frontend Developer", location: "Bengaluru", remote: false, skills: ["React"],
  applyUrl: "https://jobs.lever.co/acme/1/apply", ...change,
})

test("Paid entitlement requires active unexpired Paid", () => {
  assert.equal(isPaidActive({ plan: "paid", status: "active", currentPeriodEnd: new Date(Date.now() + 1000) }), true)
  assert.equal(isPaidActive({ plan: "paid", status: "active", currentPeriodEnd: new Date(Date.now() - 1000) }), false)
  assert.equal(isPaidActive({ plan: "free", status: "active" }), false)
})

test("Paid has one monthly price and stops at ten approvals per day", async () => {
  const { PAID_PRICE_PAISE, PAID_DAILY_CAP } = await import("../lib/paid/logic.ts")
  assert.equal(PAID_PRICE_PAISE, 29900)
  assert.equal(PAID_DAILY_CAP, 10)
  assert.equal(queueDecision({ entitled: true, requested: 1, usedToday: 10, alreadyQueued: 0 }).allowed, false)
  assert.equal(isPaidActive({ plan: "unknown", status: "active" }), false)
  assert.equal(isPaidActive({ plan: "paid", status: "inactive" }), false)
})

test("Razorpay checkout and webhook signatures verify", () => {
  const checkout = createHmac("sha256", "secret").update("order_1|pay_1").digest("hex")
  assert.equal(verifyRazorpayCheckout("order_1", "pay_1", checkout, "secret"), true)
  assert.equal(verifyRazorpayCheckout("order_1", "pay_2", checkout, "secret"), false)
  const body = JSON.stringify({ event: "payment.captured" })
  const webhook = createHmac("sha256", "hook").update(body).digest("hex")
  assert.equal(verifyRazorpayWebhook(body, webhook, "hook"), true)
  assert.equal(verifyRazorpayWebhook(body + " ", webhook, "hook"), false)
})

test("queue enforces entitlement, daily cap and duplicates", () => {
  assert.equal(queueDecision({ entitled: false, requested: 1, usedToday: 0, alreadyQueued: 0 }).allowed, false)
  assert.equal(queueDecision({ entitled: true, requested: 3, usedToday: 8, alreadyQueued: 0 }).allowed, false)
  assert.equal(queueDecision({ entitled: true, requested: 3, usedToday: 8, alreadyQueued: 1 }).allowed, true)
})

test("only official ATS forms can enter Paid queue", () => {
  assert.equal(isOfficialBoardJob(job()), true)
  assert.equal(isOfficialBoardJob(job({ applyUrl: "https://acme.example/apply" })), false)
  // Headcount rows store slug "india"; a direct-ats link on an official
  // board host is still an official form the agent may fill.
  assert.equal(isOfficialBoardJob(job({ source: "headcount", slug: "india", linkType: "direct-ats" })), true)
  assert.equal(isOfficialBoardJob(job({ source: "headcount", slug: "india", linkType: "company-site" })), false)
  assert.equal(isOfficialBoardJob(job({ source: "headcount", slug: "india", linkType: "direct-ats", applyUrl: "https://acme.example/apply" })), false)
})

test("refresh merge dedupes and prefers direct ATS", () => {
  const merged = mergeListings(
    [job({ id: "headcount/india/9", source: "headcount", slug: "india", linkType: "company-site" })],
    [job()],
  )
  assert.equal(merged.length, 1)
  assert.equal(merged[0]?.source, "lever")
})

test("listing summary counts the jobs actually served", () => {
  const summary = summarizeListings([
    job(),
    job({ id: "headcount/x/2", source: "headcount", slug: "x", location: "Remote", remote: true }),
    job({ id: "ashby/y/3", source: "ashby", slug: "y", location: "Berlin, Germany" }),
  ])
  assert.deepEqual(summary, { total: 3, india: 1, remote: 1, foreign: 1, sources: 3, boards: 3 })
})

test("worker completion requires proof or a real stop", () => {
  assert.equal(validateWorkerOutcome({ state: "submitted", confirmation: "" }), null)
  assert.deepEqual(validateWorkerOutcome({ state: "submitted", confirmation: "Application received" }),
    { state: "submitted", confirmation: "Application received" })
  assert.equal(validateWorkerOutcome({ state: "paused", pending: { kind: "captcha", text: "Verify you are human" } })?.state, "paused")
})

test("a long backlog cannot hide another user or monopolize successive claims", async () => {
  const { nextUserJob } = await import("../lib/paid/logic.ts")
  const backlog = Array.from({ length: 30 }, () => ({ userId: "a", last: new Date(10) }))
  const rows = [...backlog, { userId: "b", last: new Date(5) }]
  assert.equal(nextUserJob(rows, [])?.userId, "b")
  assert.equal(nextUserJob(rows, ["b"])?.userId, "a")
  assert.equal(nextUserJob(rows, ["b", "a"]), undefined)
})

test("payment keys alone cannot open checkout or queueing", async () => {
  const { checkoutReady, queueReady } = await import("../lib/paid/readiness.ts")
  const env = { RAZORPAY_KEY_ID: "id", RAZORPAY_KEY_SECRET: "key", RAZORPAY_WEBHOOK_SECRET: "hook" }
  assert.equal(checkoutReady(env), false)
  assert.equal(queueReady(env), false)
  assert.equal(checkoutReady({ ...env, RAZORPAY_KYC_APPROVED: "true" }), false)
  const ready = { ...env, AGENT_QUEUE_ENABLED: "true", AGENT_WORKER_SECRET: "worker" }
  assert.equal(queueReady(ready), true)
  assert.equal(checkoutReady(ready), false)
  assert.equal(checkoutReady({ ...ready, RAZORPAY_KYC_APPROVED: "true" }), true)
})
