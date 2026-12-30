import assert from "node:assert/strict"
import { createHmac } from "node:crypto"
import test from "node:test"
import {
  headcountWindow, isPaidActive, isOfficialBoardJob, mergeListings, queueDecision, summarizeListings,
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

test("a direct Headcount link resolves to a tenant the engine can check again", async () => {
  const { officialBoard } = await import("@jobsmith/core")
  const listing = job({ source: "headcount", slug: "india", linkType: "direct-ats",
    applyUrl: "https://boards.eu.greenhouse.io/acme/jobs/12" })
  const board = officialBoard(listing)!
  assert.deepEqual([board.source, board.slug], ["greenhouse", "acme"])
  assert.ok(officialBoard({ ...listing, ...board, linkType: undefined }))
  for (const applyUrl of ["https://jobs.lever.co/", "https://other.jobs.lever.co/acme/1", "https://acme.recruitee.com.evil.test/o/job"]) {
    assert.equal(officialBoard({ ...listing, applyUrl }), null)
  }
  assert.equal(officialBoard(job({ applyUrl: "https://jobs.lever.co/other/acme/1" })), null)
})

test("demo payment only runs with the queue and stays separate from KYC checkout", async () => {
  const { checkoutMode, checkoutReady, demoPaymentReady } = await import("../lib/paid/readiness.ts")
  const env = { AGENT_QUEUE_ENABLED: "true", AGENT_WORKER_SECRET: "worker" }
  assert.equal(checkoutMode({}), "unavailable")
  assert.equal(checkoutMode({ DEMO_PAYMENT_ENABLED: "true" }), "unavailable")
  assert.equal(checkoutMode(env), "demo")
  assert.equal(checkoutReady(env), false)
  assert.equal(checkoutMode({ ...env, DEMO_PAYMENT_ENABLED: "false" }), "unavailable")
  const approved = { ...env, DEMO_PAYMENT_ENABLED: "true", RAZORPAY_KYC_APPROVED: "true" }
  assert.equal(demoPaymentReady(approved), false)
  assert.equal(checkoutMode(approved), "unavailable")
  assert.equal(checkoutMode({ ...approved, RAZORPAY_KEY_ID: "id", RAZORPAY_KEY_SECRET: "key", RAZORPAY_WEBHOOK_SECRET: "hook" }), "razorpay")
})

test("demo grants are bounded, distinguishable and immediately disabled at switch-over", async () => {
  const { demoSubscription } = await import("../lib/paid/logic.ts")
  const now = new Date("2026-12-29T00:00Z")
  const grant = demoSubscription("me", now)
  assert.equal(grant.provider, "demo")
  assert.equal(grant.providerSubscriptionId, null)
  assert.equal(grant.currentPeriodEnd.toISOString(), "2027-01-28T00:00:00.000Z")
  assert.equal(isPaidActive(grant, now, true), true)
  assert.equal(isPaidActive(grant, now, false), false)
  assert.equal(isPaidActive({ ...grant, currentPeriodEnd: null }, now, true), false)
  assert.equal(isPaidActive(grant, grant.currentPeriodEnd, true), false)
  assert.equal(isPaidActive({ ...grant, provider: "razorpay" }, now, false), true)
})

test("approval resolves only current server listings and never truncates a batch", async () => {
  const { approvedJobs } = await import("../lib/paid/logic.ts")
  const feed = job({ source: "headcount", slug: "india", id: "headcount/india/9", linkType: "direct-ats" })
  const runs = approvedJobs([feed.id, feed.id], [feed])
  assert.equal(runs.length, 1)
  const alias = job({ title: "Different display title" })
  assert.equal(approvedJobs([feed.id, alias.id], [feed, alias]).length, 1)
  assert.deepEqual([runs[0]?.jobId, runs[0]?.source, runs[0]?.slug], [feed.id, "lever", "acme"])
  assert.throws(() => approvedJobs([feed.id, "missing"], [feed]), /no longer/)
  assert.throws(() => approvedJobs([feed.id], [{ ...feed, linkType: "company-site" }]), /official/)
  assert.throws(() => approvedJobs(Array(11).fill(feed.id), [feed]), /1 to 10/)
})

test("requeue accepts only the pending question and an exact allowed choice", async () => {
  const { screeningAnswer } = await import("../lib/paid/logic.ts")
  const text = "Preferred shift?"
  const run = { status: "paused", stopReason: "question", pendingQuestion: text,
    proof: { state: "paused", pending: { kind: "question", text, options: ["Day", "Night"] } } }
  assert.equal(screeningAnswer(run, text, " Day "), "Day")
  assert.equal(screeningAnswer(run, text, "Yes"), null)
  assert.equal(screeningAnswer(run, "Another question?", "Day"), null)
  for (const status of ["claimed", "submitted", "unconfirmed", "queued"])
    assert.equal(screeningAnswer({ ...run, status }, text, "Day"), null)
  for (const stopReason of ["captcha", "otp", "login", "review", "resume"])
    assert.equal(screeningAnswer({ ...run, stopReason }, text, "Day"), null)
  // A review pause also gets a tracker answer box; answering re-queues it.
  const review = { status: "paused", stopReason: "review", pendingQuestion: text,
    proof: { state: "paused", pending: { kind: "review", text } } }
  assert.equal(screeningAnswer(review, text, "retry"), "retry")
})

test("demo checkout requires an authenticated explicit confirmation and ignores client identity", async () => {
  const { demoCheckout } = await import("../lib/paid/demo.ts")
  const env = { AGENT_QUEUE_ENABLED: "true", AGENT_WORKER_SECRET: "worker" }
  const activated: string[] = []
  const deps = {
    currentUser: async () => ({ id: "session-user" }),
    activateDemo: async (id: string) => { activated.push(id); return new Date("2027-01-28T00:00Z") },
  }
  const request = (confirmDemo = true) => new Request("https://example.test/api/billing/demo", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ confirmDemo, userId: "other", amount: 29900 }),
  })
  assert.equal((await demoCheckout(request(), deps, { ...env, DEMO_PAYMENT_ENABLED: "false" })).status, 403)
  assert.equal((await demoCheckout(request(), { ...deps, currentUser: async () => null }, env)).status, 401)
  assert.equal((await demoCheckout(request(false), deps, env)).status, 400)
  assert.deepEqual(activated, [])
  const response = await demoCheckout(request(), deps, env)
  assert.deepEqual(await response.json(), {
    mode: "demo", amountCharged: 0, plan: "paid", currentPeriodEnd: "2027-01-28T00:00:00.000Z",
  })
  assert.deepEqual(activated, ["session-user"])
  assert.equal((await demoCheckout(request(), { ...deps, activateDemo: async () => null }, env)).status, 409)
})

test("captcha resume accepts only a paused captcha run", async () => {
  const { captchaResume } = await import("../lib/paid/logic.ts")
  const run = { status: "paused", stopReason: "captcha",
    proof: { state: "paused", pending: { kind: "captcha", text: "Complete the CAPTCHA on the company board." } } }
  assert.equal(captchaResume(run), true)
  assert.equal(captchaResume({ ...run, status: "claimed" }), false)
  assert.equal(captchaResume({ ...run, stopReason: "question" }), false)
})

test("batch pause accepts all answers at once, rejects partial (Task 47)", async () => {
  const { screeningAnswers, validateWorkerOutcome } = await import("../lib/paid/logic.ts")
  const questions = [{ text: "Relatives here?", options: ["Yes", "No"] }, { text: "Other offers?", options: ["Yes", "No"] }]
  const proof = validateWorkerOutcome({ state: "paused", pending: { kind: "question", text: questions[0]!.text, options: ["Yes", "No"], questions } })
  assert.equal(proof?.state, "paused")
  const run = { status: "paused", stopReason: "question", pendingQuestion: questions[0]!.text, proof }
  assert.deepEqual(screeningAnswers(run, [
    { question: "Relatives here?", answer: "No" }, { question: "Other offers?", answer: "No" }]),
    [{ question: "Relatives here?", answer: "No" }, { question: "Other offers?", answer: "No" }])
  assert.equal(screeningAnswers(run, [{ question: "Relatives here?", answer: "No" }]), null)
  assert.equal(screeningAnswers(run, [
    { question: "Relatives here?", answer: "India+91" }, { question: "Other offers?", answer: "No" }]), null)
})

test("live waiting run accepts tracker answers for same-page resume (Task 61)", async () => {
  const { screeningAnswers, isLiveWaiting, validateWorkerOutcome } = await import("../lib/paid/logic.ts")
  const questions = [{ text: "Relocate to US/CA?", options: ["Yes", "No"] }]
  const proof = validateWorkerOutcome({ state: "paused", pending: { kind: "question", text: questions[0]!.text, options: ["Yes", "No"], questions } })
  const live = { status: "claimed", stopReason: "question", pendingQuestion: questions[0]!.text, proof,
    claimedBy: "worker-1", waitingQuestion: questions, waitingAnswers: null,
    waitingUntil: new Date(Date.now() + 60_000) }
  assert.equal(isLiveWaiting(live), true)
  assert.deepEqual(screeningAnswers(live, [{ question: "Relocate to US/CA?", answer: "Yes" }]),
    [{ question: "Relocate to US/CA?", answer: "Yes" }])
  // Expired wait is a dead session: live delivery must not accept.
  const expired = { ...live, waitingUntil: new Date(Date.now() - 1000) }
  assert.equal(isLiveWaiting(expired), false)
  assert.equal(screeningAnswers(expired, [{ question: "Relocate to US/CA?", answer: "Yes" }]), null)
  // Already answered: second delivery rejected.
  assert.equal(isLiveWaiting({ ...live, waitingAnswers: [{ question: "x", answer: "y" }] }), false)
})

test("review pause: bare text rejected, structured questions accepted (5 LPA dead button)", async () => {
  const { screeningAnswers, validateWorkerOutcome } = await import("../lib/paid/logic.ts")
  // Playpower 30 Dec: salary mismatch paused as "review", tracker showed an
  // answer box, server rejected every save - button looked dead.
  const bare = validateWorkerOutcome({ state: "paused", pending: { kind: "review",
    text: "Pre-submit check failed, nothing was submitted. Form value does not match for: Expected salary (in LPA)" } })
  const bareRun = { status: "paused", stopReason: "review", pendingQuestion: "x", proof: bare }
  assert.equal(screeningAnswers(bareRun, [{ question: "x", answer: "5" }]), null)
  const questions = [{ text: "Expected salary (in LPA)" }]
  const structured = validateWorkerOutcome({ state: "paused", pending: { kind: "review", text: questions[0]!.text, questions } })
  const run = { status: "paused", stopReason: "review", pendingQuestion: questions[0]!.text, proof: structured }
  assert.deepEqual(screeningAnswers(run, [{ question: "Expected salary (in LPA)", answer: "5" }]),
    [{ question: "Expected salary (in LPA)", answer: "5" }])
})

test("agent check and diagnostic events are accepted for the tracker", async () => {
  const { cleanActivityEvent } = await import("../lib/paid/activity.ts")
  // Regression: the agent emitted diagnostic/check proof for weeks while
  // the server rejected unknown steps, so the tracker showed no evidence.
  const check = cleanActivityEvent({ step: "check", label: "Pre-submit check",
    detail: "✓ Email = a@b.test (your profile)\n".repeat(60) })
  assert.ok(check)
  assert.ok(check!.detail!.length > 500, "field list is not cut at 500 chars")
  assert.ok(cleanActivityEvent({ step: "diagnostic", label: "Combobox check", detail: "wanted India" }))
  assert.equal(cleanActivityEvent({ step: "bogus", label: "x" }), null)
})

test("tracker groups: running on top, submitted separate", async () => {
  const { groupRuns } = await import("../lib/paid/approval.ts")
  const run = (id: string, status: string) => ({ id, status })
  const groups = groupRuns([
    run("done1", "submitted"), run("wait1", "paused"), run("live1", "claimed"),
    run("queue1", "queued"), run("done2", "submitted"), run("bad1", "unconfirmed"),
    run("live2", "submitting"), run("odd1", "mystery"),
  ])
  assert.deepEqual(groups.running.map(r => r.id), ["live1", "queue1", "live2"])
  assert.deepEqual(groups.attention.map(r => r.id), ["wait1", "bad1", "odd1"])
  assert.deepEqual(groups.submitted.map(r => r.id), ["done1", "done2"])
  assert.deepEqual(groupRuns([]), { running: [], attention: [], submitted: [] })
})

test("agent emails: only first question pause and submitted, two per application", async () => {
  const { emailKindForOutcome, agentEmail } = await import("../lib/paid/email-rule.ts")
  // First pause emails once; every later pause on the same application is silent.
  assert.equal(emailKindForOutcome("paused", "question", false), "question")
  assert.equal(emailKindForOutcome("paused", "captcha", false), "captcha")
  assert.equal(emailKindForOutcome("paused", "question", true), null)
  assert.equal(emailKindForOutcome("paused", "captcha", true), null)
  // Failed / unconfirmed never email; submitted always does.
  assert.equal(emailKindForOutcome("failed", null, false), null)
  assert.equal(emailKindForOutcome("unconfirmed", null, false), null)
  assert.equal(emailKindForOutcome("submitted", null, false), "submitted")
  assert.equal(emailKindForOutcome("submitted", null, true), "submitted")
  const mail = agentEmail(
    { userId: "u1", company: "Acme", title: "Frontend Developer", kind: "submitted", detail: "Thank you for applying" },
    "Mayank",
  )
  assert.match(mail.subject, /submitted/)
  assert.match(mail.html, /Thank you for applying/)
})

test("captcha pause tells the user to apply themselves, with the link", async () => {
  const { captchaNotice } = await import("../lib/paid/approval.ts")
  const { agentEmail } = await import("../lib/paid/email-rule.ts")
  const notice = captchaNotice("Acme", "Frontend Developer")
  assert.match(notice.heading, /apply yourself/)
  assert.match(notice.body, /was not submitted/)
  assert.match(notice.body, /Apply yourself using the link below/)
  assert.match(notice.linkLabel, /Apply yourself/)
  const mail = agentEmail(
    { userId: "u1", company: "Acme", title: "Frontend Developer", kind: "captcha",
      detail: "Complete the CAPTCHA on the company board.",
      applyUrl: "https://jobs.example.com/acme/1/application" },
    "Mayank",
  )
  assert.match(mail.html, /not submitted/)
  assert.match(mail.html, /apply yourself/i)
  assert.match(mail.html, /https:\/\/jobs\.example\.com\/acme\/1\/application/)
  assert.doesNotMatch(mail.html, /agent will resume/)
  // A non-https applyUrl never becomes a mail link.
  const bad = agentEmail(
    { userId: "u1", company: "Acme", title: "Frontend Developer", kind: "captcha",
      applyUrl: "javascript:alert(1)" },
    "Mayank",
  )
  assert.doesNotMatch(bad.html, /javascript:/)
})

test("old unconfirmed run with captcha error in thread shows apply-yourself", async () => {
  const { captchaBlocked } = await import("../lib/paid/approval.ts")
  // Playpower/AiPrise 30 Dec 2026: ended unconfirmed, board captcha
  // error only inside the submit-check activity detail.
  assert.equal(captchaBlocked({ status: "unconfirmed",
    stopReason: "Submission attempted without a verified receipt.",
    activity: [{ label: "Submit check \u2014 submit clicked, NO confirmation found on the page",
      detail: "Page said: ERROR | There was a problem verifying this submission with CAPTCHA. Please try turning off your ad blocker or try again later." }] }), true)
  // A plain unconfirmed run and a submitted run never show it.
  assert.equal(captchaBlocked({ status: "unconfirmed", activity: [{ label: "Agent started" }] }), false)
  assert.equal(captchaBlocked({ status: "submitted",
    activity: [{ label: "x", detail: "problem verifying this submission with CAPTCHA" }] }), false)
})

test("login/signup wall asks which one, password only on official form", async () => {
  const { loginNotice } = await import("../lib/paid/approval.ts")
  const { agentEmail, emailKindForOutcome } = await import("../lib/paid/email-rule.ts")
  const { pausedResume } = await import("../lib/paid/logic.ts")
  const notice = loginNotice("Acme", "Frontend Developer")
  assert.match(notice.heading, /which one do you want to do/)
  assert.match(notice.body, /was not submitted/)
  assert.match(notice.body, /Log in if you already have an account/)
  assert.match(notice.body, /signup/)
  assert.match(notice.body, /never enter your password/)
  assert.match(notice.body, /does not transfer/)
  assert.match(notice.linkLabel, /official form/)
  // First login pause emails once, with the link; never "agent will resume".
  assert.equal(emailKindForOutcome("paused", "login", false), "login")
  assert.equal(emailKindForOutcome("paused", "login", true), null)
  const mail = agentEmail(
    { userId: "u1", company: "Acme", title: "Frontend Developer", kind: "login",
      applyUrl: "https://jobs.example.com/acme/1/application" },
    "Mayank",
  )
  assert.match(mail.subject, /login\/signup/)
  assert.match(mail.html, /not submitted/)
  assert.match(mail.html, /never in Jobsmith/)
  assert.match(mail.html, /https:\/\/jobs\.example\.com\/acme\/1\/application/)
  assert.doesNotMatch(mail.html, /agent will resume/)
  // Login/captcha pauses are not resumable (session does not transfer);
  // otp/resume still are.
  const paused = (kind: string) => ({ status: "paused", stopReason: kind,
    proof: { state: "paused", pending: { kind, text: "wall" } } })
  assert.equal(pausedResume(paused("login")), false)
  assert.equal(pausedResume(paused("captcha")), false)
  assert.equal(pausedResume(paused("otp")), true)
  assert.equal(pausedResume(paused("resume")), true)
})

test("worker lease: a live long run is never disconnected, a silent one is", async () => {
  const { cleanActiveRunIds, leaseIsStale, LEASE_STALE_MS } = await import("../lib/paid/lease.ts")
  const now = Date.now()
  const old = new Date(now - LEASE_STALE_MS - 60_000)
  const fresh = new Date(now - 30_000)
  // Claimed 6 minutes ago but heartbeat/activity 30s ago: still alive.
  // (The old claimedAt+300s sweep marked exactly this run disconnected.)
  assert.equal(leaseIsStale({ claimedAt: old, updatedAt: fresh }, now), false)
  assert.equal(leaseIsStale({ claimedAt: fresh, updatedAt: old }, now), false)
  // Both silent past the window: worker really is gone.
  assert.equal(leaseIsStale({ claimedAt: old, updatedAt: old }, now), true)
  assert.equal(leaseIsStale({ claimedAt: old, updatedAt: null }, now), true)
  assert.deepEqual(cleanActiveRunIds([" a ", "a", "", 7, null]), ["a", "7"])
  assert.deepEqual(cleanActiveRunIds("nope"), [])
})

test("tracker steps: submitting shows step 3, submitted step 4 with screenshot", async () => {
  const { runProgress, latestScreenshot } = await import("../lib/paid/approval.ts")
  assert.equal(runProgress({ status: "queued" }), 1)
  assert.equal(runProgress({ status: "claimed" }), 2)
  // Old runs stayed "claimed" through submit; activity must lift the bar.
  assert.equal(runProgress({ status: "claimed", activity: [{ step: "submitting" }] }), 3)
  assert.equal(runProgress({ status: "submitting" }), 3)
  assert.equal(runProgress({ status: "submitted" }), 4)
  assert.equal(runProgress({ status: "claimed", activity: [{ step: "submitted" }] }), 4)
  assert.equal(runProgress({ status: "unconfirmed", activity: [{ step: "submitting" }] }), 3)
  const shot = "data:image/jpeg;base64,abc"
  assert.equal(latestScreenshot({ activity: [{}, { screenshot: shot }] }), shot)
  assert.equal(latestScreenshot({ activity: [] }), undefined)
})

test("headcount window drops a stale cursor so new jobs arrive", () => {
  const now = new Date("2026-12-30T03:30:00.000Z")
  // The live bug: a cursor into a window ending 23 Dec resumed every day,
  // so nothing first seen after 23 Dec ever reached the board.
  const stale = headcountWindow(
    { since: "2026-11-23T00:00:00.000Z", until: "2026-12-23T00:00:00.000Z", cursor: "abc" }, now)
  assert.equal(stale.cursor, undefined)
  assert.equal(stale.since, "2026-12-27T03:30:00.000Z")
  assert.equal(stale.until, now.toISOString())
  // A recent cursor still resumes the same window.
  const recent = { since: "2026-12-29T00:00:00.000Z", until: "2026-12-30T00:00:00.000Z", cursor: "abc" }
  assert.deepEqual(headcountWindow(recent, now), recent)
  // A completed recent window continues incrementally.
  assert.deepEqual(
    headcountWindow({ since: "2026-12-28T00:00:00.000Z", until: "2026-12-29T03:30:00.000Z" }, now),
    { since: "2026-12-29T03:30:00.000Z", until: now.toISOString() })
  // No saved state reads the last three days, not a 30-day backlog.
  assert.equal(headcountWindow(undefined, now).since, "2026-12-27T03:30:00.000Z")
})

test("captcha takeover actions validated and bounded (Task 75)", async () => {
  const { validateTakeoverAction, isLiveTakeover } = await import("../lib/paid/logic.ts")
  assert.deepEqual(validateTakeoverAction({ type: "click", x: 0.5, y: 0.25 }), { type: "click", x: 0.5, y: 0.25 })
  assert.equal(validateTakeoverAction({ type: "click", x: 2, y: 0.5 }), null)
  assert.equal(validateTakeoverAction({ type: "click", x: "0.5", y: 0.5 }), null)
  assert.deepEqual(validateTakeoverAction({ type: "scroll", dy: 99999 }), { type: "scroll", dy: 1200 })
  assert.deepEqual(validateTakeoverAction({ type: "submit" }), { type: "submit" })
  assert.deepEqual(validateTakeoverAction({ type: "cancel" }), { type: "cancel" })
  // No text entry / script through the takeover channel, ever.
  assert.equal(validateTakeoverAction({ type: "type", text: "password" }), null)
  assert.equal(validateTakeoverAction({ type: "eval", code: "1" }), null)
  assert.equal(validateTakeoverAction(null), null)
  const live = { status: "submitting", claimedBy: "w1", takeoverUntil: new Date(Date.now() + 60_000) }
  assert.equal(isLiveTakeover(live), true)
  assert.equal(isLiveTakeover({ ...live, takeoverUntil: new Date(Date.now() - 1000) }), false)
  assert.equal(isLiveTakeover({ ...live, status: "paused" }), false)
  assert.equal(isLiveTakeover({ ...live, claimedBy: null }), false)
  const { takeoverClickPoint } = await import("../lib/paid/approval.ts")
  const rect = { left: 100, top: 200, width: 640, height: 450 }
  assert.deepEqual(takeoverClickPoint(100, 200, rect), { x: 0, y: 0 })
  assert.deepEqual(takeoverClickPoint(420, 425, rect), { x: 0.5, y: 0.5 })
  assert.deepEqual(takeoverClickPoint(740, 650, rect), { x: 1, y: 1 })
  assert.deepEqual(takeoverClickPoint(0, 9999, rect), { x: 0, y: 1 })
  assert.equal(takeoverClickPoint(10, 10, { left: 0, top: 0, width: 0, height: 10 }), null)
})

test("prefilled official link carries agent-filled fields per board (Task 76)", async () => {
  const { prefilledApplyUrl, resumeDownload } = await import("../lib/paid/prefill.ts")
  const profile = { name: "Sam Example", email: "sam@example.test",
    phone: "+91 99999 99999", location: "Gurugram, Haryana",
    links: ["https://www.linkedin.com/in/sam", "https://github.com/sam",
      "https://sam.dev"], resumeFileName: "Sam_Resume.pdf" }
  const saved = [{ question: "Current company", value: "Nscon" }]
  const lever = prefilledApplyUrl(
    "https://jobs.lever.co/hevodata/abc/apply?lever-source=Jobsmith", profile, saved)!
  const leverUrl = new URL(lever.url)
  assert.equal(lever.board, "Lever")
  assert.equal(leverUrl.searchParams.get("name"), "Sam Example")
  assert.equal(leverUrl.searchParams.get("email"), "sam@example.test")
  assert.equal(leverUrl.searchParams.get("org"), "Nscon")
  assert.equal(leverUrl.searchParams.get("urls[LinkedIn]"), "https://www.linkedin.com/in/sam")
  assert.equal(leverUrl.searchParams.get("urls[GitHub]"), "https://github.com/sam")
  assert.equal(leverUrl.searchParams.get("lever-source"), "Jobsmith")
  assert.ok(lever.fields.includes("Current company"))
  assert.equal(lever.resumeFileName, "Sam_Resume.pdf")
  const gh = new URL(prefilledApplyUrl(
    "https://job-boards.greenhouse.io/acme/jobs/1?gh_src=x", profile)!.url)
  assert.equal(gh.searchParams.get("first_name"), "Sam")
  assert.equal(gh.searchParams.get("last_name"), "Example")
  assert.equal(gh.searchParams.get("gh_src"), "x")
  const ashby = new URL(prefilledApplyUrl(
    "https://jobs.ashbyhq.com/acme/abc/application", profile)!.url)
  assert.equal(ashby.searchParams.get("_systemfield_email"), "sam@example.test")
  const workable = new URL(prefilledApplyUrl(
    "https://apply.workable.com/acme/j/ABC/apply", profile)!.url)
  assert.equal(workable.searchParams.get("firstname"), "Sam")
  // Only official board hosts over https; anything else gets no link.
  assert.equal(prefilledApplyUrl("https://evil.example/apply", profile), null)
  assert.equal(prefilledApplyUrl("http://jobs.lever.co/a/b/apply", profile), null)
  assert.equal(prefilledApplyUrl("https://jobs.lever.co.evil.example/a/apply", profile), null)
  assert.equal(prefilledApplyUrl("not a url", profile), null)
  const file = resumeDownload({ resumeFileName: 'Sam "Resume".pdf',
    resumeData: Buffer.from("pdf-bytes").toString("base64"),
    resumeMediaType: "application/pdf" })!
  assert.equal(file.fileName, "Sam _Resume_.pdf")
  assert.equal(file.bytes.toString(), "pdf-bytes")
  assert.equal(resumeDownload({ resumeData: null }), null)
})
