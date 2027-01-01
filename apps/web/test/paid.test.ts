import assert from "node:assert/strict"
import { createHmac } from "node:crypto"
import test from "node:test"
import {
  headcountWindow, isPaidActive, isOfficialBoardJob, isAgentEligibleJob, mergeListings, queueDecision, summarizeListings,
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

test("official board detection stays, but every job can enter Paid queue", () => {
  assert.equal(isOfficialBoardJob(job()), true)
  assert.equal(isOfficialBoardJob(job({ applyUrl: "https://acme.example/apply" })), false)
  // Headcount rows store slug "india"; a direct-ats link on an official
  // board host is still an official form the agent may fill.
  assert.equal(isOfficialBoardJob(job({ source: "headcount", slug: "india", linkType: "direct-ats" })), true)
  assert.equal(isOfficialBoardJob(job({ source: "headcount", slug: "india", linkType: "company-site" })), false)
  assert.equal(isOfficialBoardJob(job({ source: "headcount", slug: "india", linkType: "direct-ats", applyUrl: "https://acme.example/apply" })), false)
  assert.equal(isAgentEligibleJob(job({ applyUrl: "https://acme.example/apply" })), true)
  assert.equal(isAgentEligibleJob(job({ source: "headcount", slug: "india", linkType: "login-wall", applyUrl: "https://www.naukri.com/job/1" })), true)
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
  assert.equal(approvedJobs([feed.id], [{ ...feed, linkType: "company-site", applyUrl: "https://acme.example/careers/1" }]).length, 1)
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
  const { splitSubmitted } = await import("../lib/paid/approval.ts")
  const split = splitSubmitted([{ id: "a" }, { id: "b" }], new Set(["b"]))
  assert.deepEqual(split.unseen.map(r => r.id), ["a"]) // big thread first
  assert.deepEqual(split.completed.map(r => r.id), ["b"]) // then small card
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

test("captcha pause: agent stopped, Open official form, remove job (Task 78)", async () => {
  const { captchaNotice } = await import("../lib/paid/approval.ts")
  const { agentEmail } = await import("../lib/paid/email-rule.ts")
  const notice = captchaNotice("Acme", "Frontend Developer")
  assert.match(notice.heading, /agent stopped, nothing submitted/)
  assert.match(notice.body, /was not submitted/)
  assert.match(notice.body, /Open filled form/)
  assert.equal(notice.linkLabel, "Open official form")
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

test("security code run is never captcha and every stopped run is retryable", async () => {
  const { captchaBlocked, retryableRun, securityCodeRun } =
    await import("../lib/paid/approval.ts")
  const run = { status: "unconfirmed", stopReason: "otp",
    pendingQuestion: "Board sent a security code to your email after submit.",
    activity: [{ label: "Security code screenshot — enter the code from your email",
      detail: "enter the 8-character code to confirm you're a human" }] }
  assert.equal(securityCodeRun(run), true)
  assert.equal(captchaBlocked(run), false)
  for (const status of ["paused", "failed", "unconfirmed"])
    assert.equal(retryableRun({ status }), true, status)
  for (const status of ["queued", "claimed", "submitting", "submitted"])
    assert.equal(retryableRun({ status }), false, status)
})

test("unapproved URL run asks for no answer or instruction", async () => {
  const { unapprovedUrl } = await import("../lib/paid/approval.ts")
  assert.equal(unapprovedUrl({ status: "failed",
    proof: { reason: "Unapproved application URL — not submitted. The agent stopped before opening the link (careers.example.test)." } }), true)
  assert.equal(unapprovedUrl({ status: "failed", proof: { reason: "Error opening form" } }), false)
  assert.equal(unapprovedUrl({ status: "submitted",
    proof: { reason: "Unapproved application URL" } }), false)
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
  // OTP/security-code resumes via the tracker code field.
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

test("captcha notice: agent stopped, screenshot, Open official form, remove job (Task 78)", async () => {
  const { captchaNotice } = await import("../lib/paid/approval.ts")
  const notice = captchaNotice("Hevo Data", "SDE I")
  assert.match(notice.heading, /agent stopped, nothing submitted/)
  assert.match(notice.body, /CAPTCHA screenshot/)
  assert.match(notice.body, /Open filled form/)
  assert.match(notice.body, /remove this job below/)
  assert.equal(notice.linkLabel, "Open official form")
})

test("official form autofill bookmarklet fills a Lever fixture (Task 77)", async () => {
  const { prefilledApplyUrl, resumeDownload } = await import("../lib/paid/prefill.ts")
  const profile = { name: "Sam Example", email: "sam@example.test",
    phone: "+91 99999 99999", location: "Gurugram, Haryana",
    links: ["https://www.linkedin.com/in/sam", "https://github.com/sam",
      "https://sam.dev"], resumeFileName: "Sam_Resume.pdf",
    expectedCtc: "5 LPA", availability: "Immediate" }
  const saved = [
    { question: "Current company", value: "Nscon" },
    { question: "Current CTC", value: "25000" },
    { question: "Are you comfortable working 5 days from office in HSR Layout, Bangalore?",
      value: "Yes, I am comfortable working 5 days from office in HSR Layout, Bangalore." },
    { question: "Instruction: Hevo — SDE I", value: "secret instruction" },
  ]
  const lever = prefilledApplyUrl(
    "https://jobs.lever.co/hevodata/abc/apply?lever-source=Jobsmith", profile, saved)!
  assert.equal(lever.board, "Lever")
  // Honest link: plain official URL, NO field values in it (Lever
  // ignores URL fields - the form opens empty until autofill runs).
  const leverUrl = new URL(lever.url)
  assert.equal(leverUrl.searchParams.get("name"), null)
  assert.equal(leverUrl.searchParams.get("email"), null)
  assert.equal(leverUrl.searchParams.get("lever-source"), "Jobsmith")
  assert.ok(lever.bookmarklet.startsWith("javascript:"))
  assert.equal("script" in lever, false)
  const leverScript = decodeURIComponent(lever.bookmarklet.slice("javascript:".length))
  assert.ok(!leverScript.includes("secret instruction"))
  assert.equal(lever.filledFormHere, true)
  // Any https official form (company site included) gets the
  // extension/bookmarklet pair; only known boards open filled
  // inside Jobsmith (Task 99: non-board jobs showed neither).
  const company = prefilledApplyUrl(
    "https://careers.example.com/jobs/123/apply", profile, saved)!
  assert.equal(company.board, "careers.example.com")
  assert.equal(company.filledFormHere, false)
  assert.ok(company.bookmarklet.startsWith("javascript:"))
  assert.equal(prefilledApplyUrl("http://jobs.lever.co/a/b/apply", profile), null)
  assert.equal(prefilledApplyUrl("not a url", profile), null)

  // Lever-shaped fixture in a minimal fake DOM (no Chromium on this
  // machine): same field names/labels as the live Hevo Lever form.
  type El = Record<string, any>
  const mk = (props: El): El => ({ tagName: "INPUT", type: "text", value: "",
    name: "", id: "", checked: false, label: "", wrap: "", question: "",
    getAttribute(k: string) { return this[k] ?? null },
    closest(sel: string) {
      if (sel === "label") return this.wrap ? { textContent: this.wrap } : null
      return this.question ? { textContent: this.question } : null
    },
    dispatchEvent() { return true },
    click() { this.checked = !this.checked },
    ...props })
  const els: El[] = [
    mk({ name: "resume", type: "file", label: "Resume/CV" }),
    mk({ name: "name", label: "Full name ✱" }),
    mk({ name: "email", type: "email", label: "Email ✱" }),
    mk({ name: "phone", type: "tel", label: "Phone ✱" }),
    mk({ name: "location", label: "Current location" }),
    mk({ name: "org", label: "Current company" }),
    mk({ name: "urls[LinkedIn]", label: "LinkedIn URL" }),
    mk({ name: "urls[GitHub]", label: "GitHub URL" }),
    mk({ name: "urls[Portfolio]", label: "Portfolio URL" }),
    mk({ name: "cards[abc][field0]", label: "Current CTC ✱" }),
    mk({ name: "cards[abc][field2]", label: "Expected CTC ✱" }),
    mk({ name: "cards[abc][field3]", label: "Notice Period ✱" }),
    mk({ name: "cards[abc][field1]", type: "radio", value: "Yes",
      wrap: "Yes", question: "Are you comfortable working 5 days from office in HSR Layout, Bangalore? Yes No" }),
    mk({ name: "cards[abc][field1]", type: "radio", value: "No",
      wrap: "No", question: "Are you comfortable working 5 days from office in HSR Layout, Bangalore? Yes No" }),
    mk({ name: "password", type: "password", label: "Password" }),
    mk({ name: "captcha", label: "CAPTCHA verification code" }),
    mk({ name: "already", label: "Email (already typed)", value: "keep@me.test" }),
  ]
  const byName = (n: string) => els.find(el => el.name === n)!
  const banner: El = { children: [] as El[], setAttribute() {},
    appendChild(c: El) { this.children.push(c) }, remove() {} }
  const fakeDocument = {
    querySelectorAll: () => els,
    querySelector: (sel: string) => {
      const m = sel.match(/label\[for="([^"]+)"\]/)
      const el = m && els.find(e => e.id === m[1])
      return el ? { textContent: el.label } : null
    },
    getElementById: () => null,
    createElement: () => ({ ...banner, children: [] }),
    body: { appendChild(box: El) { (fakeDocument as El).banner = box } },
  }
  // labelOf reads wrap/question text; expose the label as question text.
  for (const el of els) if (!el.question) el.question = el.label
  const fakeWindow: El = { HTMLInputElement: class {}, HTMLTextAreaElement: class {} }
  const run = new Function("document", "window", "Event",
    `return ${leverScript}`)
  const summary = run(fakeDocument, fakeWindow, class { type: string; constructor(type: string) { this.type = type } })
  assert.equal(byName("name").value, "Sam Example")
  assert.equal(byName("email").value, "sam@example.test")
  assert.equal(byName("phone").value, "+91 99999 99999")
  assert.equal(byName("location").value, "Gurugram, Haryana")
  assert.equal(byName("org").value, "Nscon")
  assert.equal(byName("urls[LinkedIn]").value, "https://www.linkedin.com/in/sam")
  assert.equal(byName("urls[GitHub]").value, "https://github.com/sam")
  assert.equal(byName("urls[Portfolio]").value, "https://sam.dev")
  // Hevo custom cards (Task 88): all four required fields fill from
  // profile + saved answers, none left empty for submit to fail.
  assert.equal(byName("cards[abc][field0]").value, "25000")
  assert.equal(byName("cards[abc][field2]").value, "5 LPA")
  assert.equal(byName("cards[abc][field3]").value, "0")
  assert.equal(els[12]!.checked, true)   // Yes radio (5-day office)
  assert.equal(els[13]!.checked, false)  // No radio untouched
  assert.equal(byName("password").value, "")
  assert.equal(byName("captcha").value, "")
  assert.equal(byName("resume").value, "")
  assert.equal(byName("already").value, "keep@me.test")
  assert.ok(summary.filled.includes("Full name"))
  assert.ok(summary.filled.length >= 9, JSON.stringify(summary))
  assert.ok((fakeDocument as El).banner.textContent.includes("Nothing was submitted"))

  const file = resumeDownload({ resumeFileName: 'Sam "Resume".pdf',
    resumeData: Buffer.from("pdf-bytes").toString("base64"),
    resumeMediaType: "application/pdf" })!
  assert.equal(file.fileName, "Sam _Resume_.pdf")
  assert.equal(file.bytes.toString(), "pdf-bytes")
  assert.equal(resumeDownload({ resumeData: null }), null)
})

test("filled form inside Jobsmith: official host only, form posts to board, resume injected (Task 80)", async () => {
  const { officialFormUrl, rewriteOfficialHtml, filledFormCsp,
    framingAllowed } = await import("../lib/paid/filled-form.ts")
  // Task 91: direct official embed keeps board origin so CAPTCHA
  // hostname check passes; board framing headers decide, never
  // stripped. No headers = allowed; DENY/SAMEORIGIN/frame-ancestors
  // 'none'/'self' = blocked for Jobsmith; explicit origin or
  // wildcard host = allowed.
  const headers = (map: Record<string, string>) =>
    ({ get: (name: string) => map[name.toLowerCase()] ?? null })
  const parent = "https://jobsmith-roan.vercel.app"
  const board = "https://jobs.lever.co"
  assert.equal(framingAllowed(headers({}), parent, board), true)
  assert.equal(framingAllowed(
    headers({ "x-frame-options": "DENY" }), parent, board), false)
  assert.equal(framingAllowed(
    headers({ "x-frame-options": "SAMEORIGIN" }), parent, board), false)
  assert.equal(framingAllowed(headers(
    { "content-security-policy": "frame-ancestors 'none'" }),
    parent, board), false)
  assert.equal(framingAllowed(headers(
    { "content-security-policy": "frame-ancestors 'self'" }),
    parent, board), false)
  assert.equal(framingAllowed(headers(
    { "content-security-policy":
      "default-src 'self'; frame-ancestors https://jobsmith-roan.vercel.app" }),
    parent, board), true)
  assert.equal(framingAllowed(headers(
    { "content-security-policy": "frame-ancestors https://*.vercel.app" }),
    parent, board), true)
  assert.equal(framingAllowed(headers(
    { "content-security-policy": "frame-ancestors https://evil.example" }),
    parent, board), false)
  const official = officialFormUrl("https://jobs.lever.co/hevodata/abc/apply")!
  assert.equal(official.hostname, "jobs.lever.co")
  assert.equal(officialFormUrl("https://evil.example/apply"), null)
  assert.equal(officialFormUrl("https://jobs.lever.co.evil.example/apply"), null)
  assert.equal(officialFormUrl("http://jobs.lever.co/a/apply"), null)
  assert.equal(officialFormUrl("https://user:pass@jobs.lever.co/a/apply"), null)
  const html = `<html><head><meta http-equiv="Content-Security-Policy" content="frame-ancestors 'none'"><script src="/js/app.js"></script></head>
  <body><form id="application-form" method="POST" enctype="multipart/form-data">
  <input name="name"><input type="file" name="resume"></form>
  <form action="https://evil.example/steal"><input name="x"></form>
  <form action="/hevodata/abc/apply"><input name="y"></form></body></html>`
  const out = rewriteOfficialHtml(html, official, "window.__filled=1",
    { fileName: "Sam_Resume.pdf", mediaType: "application/pdf",
      base64: Buffer.from("%PDF-fake").toString("base64") })
  assert.ok(!out.includes("frame-ancestors"))
  assert.match(out, /<base href="https:\/\/jobs\.lever\.co\/">/)
  // No-action and evil-action forms are pinned to the official URL;
  // same-board relative action resolves on the board.
  assert.equal((out.match(/action="https:\/\/jobs\.lever\.co\/hevodata\/abc\/apply"/g) ?? []).length, 3)
  assert.ok(!out.includes("evil.example"))
  // Submit root causes (Task 88): storage shim before board scripts
  // (opaque-origin localStorage throws), form target pinned to the
  // iframe (sandbox blocks _top), watchdog with official link.
  assert.match(out, /__js_probe/)
  assert.ok(out.indexOf("__js_probe") < out.indexOf("/js/app.js"))
  assert.equal((out.match(/target="_self"/g) ?? []).length, 3)
  assert.match(out, /Submit did not go through inside Jobsmith/)
  // Task 90: hCaptcha host=jobs.lever.co domain check means no
  // challenge and no submit inside Jobsmith - watchdog says so
  // exactly in 5s, sticky, with required-field names first.
  assert.match(out, /CAPTCHA cannot run inside Jobsmith/)
  assert.match(out, /required fields are empty/)
  assert.match(out, /jobsmith-submit-note/)
  assert.match(out, /\},5000\);/)
  assert.match(out, /__jobsmithFilledForm/)
  // Late-rendered custom cards: autofill re-runs as the board page
  // settles instead of one early pass (Task 88).
  assert.match(out, /MutationObserver/)
  assert.match(out, /runAgain/)
  assert.match(out, /Sam_Resume\.pdf/)
  assert.match(out, /DataTransfer/)
  const csp = filledFormCsp(official)
  assert.match(csp, /form-action https:\/\/jobs\.lever\.co/)
  assert.match(csp, /worker-src blob:/)
  assert.match(csp, /frame-ancestors 'self'/)
  assert.ok(!/connect-src[^;]*'self'/.test(csp))
})

test("autofill extension: filled + submit on board origin (Task 92)", async () => {
  const { extensionFiles, buildExtensionZip } =
    await import("../lib/paid/extension.ts")
  const manifest = JSON.parse(extensionFiles
    .find(f => f.name.endsWith("manifest.json"))!.content)
  assert.equal(manifest.manifest_version, 3)
  assert.deepEqual(manifest.permissions, ["storage"])
  const script = manifest.content_scripts[0]
  // all_frames: fills the official embed iframe inside Jobsmith too,
  // where the board CAPTCHA hostname check passes and submit works.
  assert.equal(script.all_frames, true)
  // Any https official form (Task 99); content script gates itself
  // to application-like pages and syncs only on Jobsmith.
  assert.ok(script.matches.includes("https://*/*"))
  assert.ok(script.matches.some((m: string) =>
    m.includes("jobsmith-roan.vercel.app")))
  const content = extensionFiles
    .find(f => f.name.endsWith("content.js"))!.content
  assert.match(content, /attachResume/)
  assert.match(content, /syncFromTracker/)
  assert.match(content, /applicationLike/)
  assert.match(content, /never touches CAPTCHA|Never submits/)
  assert.ok(!/\.submit\(\)|requestSubmit/.test(content),
    "extension must never submit")
  assert.ok(!/eval\(|new Function/.test(content), "no remote/eval code")
  // Repo copy under apps/extension stays identical to the zip source.
  const { readFileSync } = await import("node:fs")
  for (const file of extensionFiles) {
    const name = file.name.split("/")[1]
    assert.equal(readFileSync(
      new URL(`../../extension/${name}`, import.meta.url), "utf8"),
      file.content, name)
  }
  const zip = buildExtensionZip()
  assert.equal(zip.readUInt32LE(0), 0x04034b50)
  assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50)
  assert.equal(zip.readUInt16LE(zip.length - 22 + 10), 3)
})

test("tailored resume download is per-job, JD skills first, real PDF", async () => {
  const { orderSkills, tailoredFileName, tailoredResumePdf } =
    await import("../lib/paid/tailored-resume.ts")
  const profile = { name: "Mayank Jangid", email: "m@example.com",
    skills: ["CSS", "React", "Node.js", "Python"],
    summary: "Full stack developer.", education: "BCA" }
  const job = { title: "Frontend Developer", company: "Hevo Data",
    skills: ["React"], description: "We use Node.js daily." }
  assert.deepEqual(orderSkills(profile.skills, job),
    ["React", "Node.js", "CSS", "Python"])
  assert.equal(tailoredFileName(profile, job),
    "Mayank_Jangid_Resume_Hevo_Data.pdf")
  const bytes = await tailoredResumePdf(profile, job)
  assert.equal(Buffer.from(bytes.slice(0, 4)).toString(), "%PDF")
  assert.ok(bytes.length > 500)
})

test("tailored resume: words only replaced, garbage never printed", async () => {
  const { cleanResumeLines, tailorLines, tailoredResumePdf } =
    await import("../lib/paid/tailored-resume.ts")
  const original = ["Mayank Jangid", "Full Stack Developer",
    "mayankjangid0007@gmail.com | Gurugram",
    "PROFESSIONAL SUMMARY",
    "Built Splitza, a subscription cost-sharing marketplace used by 50+ users.",
    "TECHNICAL SKILLS", "Languages: JavaScript, TypeScript, Python, SQL",
    "EXPERIENCE", "Frontend Developer Intern, Nscon Engineering LLP",
    "PROJECTS", "Splitza marketplace, www.splitza.in",
    "EDUCATION", "Lucky Institute, BCA, CGPA 7.2"]
  const job = { title: "Frontend Developer (f/m/d)", company: "Hevo",
    skills: ["Python"], description: "" }
  const out = tailorLines(original, { headline: "Full Stack Developer" }, job)
  assert.equal(out[1], "Frontend Developer") // headline word replaced
  assert.ok(out.includes("Languages: Python, JavaScript, TypeScript, SQL"))
  assert.match(out[4]!, /Frontend Developer/) // rule 3 summary rewritten
  assert.doesNotMatch(out.join("\n"), /Total Experience/i)
  assert.ok(out.includes(original[9]!)) // projects verbatim
  // Old stored garbage is unusable as a resume source.
  assert.deepEqual(cleanResumeLines(
    "opensourcemailto:a@b.comtel:+91 b+~wAo6 endstream /FontName /X /Type /FontDescriptor"), [])
  const bytes = await tailoredResumePdf(
    { name: "Mayank Jangid", headline: "Full Stack Developer",
      resumeText: original.join("\n") }, job)
  assert.equal(Buffer.from(bytes.slice(0, 4)).toString(), "%PDF")
})

test("tailored resume edits original PDF same template, words only", async () => {
  const { tailoredResumePdf } = await import("../lib/paid/tailored-resume.ts")
  const { extractResumeText } = await import("../lib/profile/extract.ts")
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib")
  const doc = await PDFDocument.create()
  const page = doc.addPage([595, 842])
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const center = (text: string, y: number, size: number, f: typeof font) =>
    page.drawText(text, { x: 297.5 - f.widthOfTextAtSize(text, size) / 2,
      y, size, font: f, color: rgb(0.1, 0.2, 0.35) })
  center("Mayank Jangid", 790, 20, bold)
  center("Full Stack Developer", 770, 10.5, font)
  page.drawText("PROFESSIONAL SUMMARY", { x: 44, y: 730, size: 10, font: bold })
  page.drawText("Built Splitza subscription marketplace, 50+ users.",
    { x: 44, y: 714, size: 8.8, font })
  page.drawText("TECHNICAL SKILLS", { x: 44, y: 690, size: 10, font: bold })
  page.drawText("Languages: JavaScript, TypeScript, Python, SQL",
    { x: 44, y: 674, size: 8.8, font })
  page.drawText("EXPERIENCE", { x: 44, y: 650, size: 10, font: bold })
  page.drawText("Frontend Developer Intern, Nscon Engineering LLP",
    { x: 44, y: 634, size: 8.8, font })
  page.drawText("EDUCATION", { x: 44, y: 90, size: 10, font: bold })
  page.drawText("Lucky Institute of Professional Studies, Jodhpur",
    { x: 44, y: 74, size: 8.8, font })
  const original = await doc.save()
  const bytes = await tailoredResumePdf(
    { name: "Mayank Jangid", headline: "Full Stack Developer",
      resumeData: Buffer.from(original).toString("base64"),
      resumeFileName: "resume.pdf" },
    { title: "Backend Developer", company: "Hevo",
      skills: ["Python"], description: "" })
  const out = await PDFDocument.load(bytes)
  assert.equal(out.getPageCount(), 1) // same template, 1 page
  assert.deepEqual(out.getPage(0).getSize(), { width: 595, height: 842 })
  const text = extractResumeText(Buffer.from(bytes), "resume.pdf")
  assert.match(text, /Backend Developer/) // headline replaced
  assert.doesNotMatch(text, /Full Stack Developer/) // old gone, clean
  assert.match(text, /Languages: Python, JavaScript, TypeScript, SQL/)
  assert.match(text, /Built Splitza, a subscription cost-sharing/) // rule 3 summary
  assert.match(text, /Nscon Engineering LLP/)
  assert.doesNotMatch(text, /FontDescriptor|opensource/)
  // Overlap regression (1 Jan 2027): in-place ops once left Tj with
  // no operand and displaced name/contact onto Education. Header
  // and bottom section must both survive, name exactly once.
  assert.match(text, /Mayank Jangid/)
  assert.equal(text.match(/Mayank Jangid/g)?.length, 1)
  assert.match(text, /EDUCATION/)
  assert.match(text, /Lucky Institute of Professional Studies/)
})

test("tracker security-code field is allowed once; other protected questions blocked", async () => {
  const { screeningAnswer, screeningAnswers } = await import("../lib/paid/logic.ts")
  for (const text of ["Verification code", "OTP", "Password", "CAPTCHA"]) {
    const question = { text, type: "text" }
    const proof = { state: "paused", pending: { kind: "question", ...question, questions: [question] } }
    const run = { status: "paused", stopReason: "question", pendingQuestion: text, proof }
    assert.equal(validateWorkerOutcome(proof), null)
    assert.equal(screeningAnswer(run, text, "test"), null)
    assert.equal(screeningAnswers(run, [{ question: text, answer: "test" }]), null)
  }
  // Mayank's tracker code field: type security-code is the one
  // explicit exception (filled once on the same page, never saved).
  const question = { text: "Security code from your email", type: "security-code" }
  const proof = { state: "paused", pending: { kind: "question", ...question, questions: [question] } }
  const run = { status: "paused", stopReason: "question",
    pendingQuestion: question.text, proof }
  assert.notEqual(validateWorkerOutcome(proof), null)
  assert.deepEqual(screeningAnswers(run,
    [{ question: question.text, answer: "ABCD1234" }]),
    [{ question: question.text, answer: "ABCD1234" }])
})
