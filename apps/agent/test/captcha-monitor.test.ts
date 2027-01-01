import assert from "node:assert/strict"
import { test } from "node:test"
import {
  captchaMonitorConfig, classifyWorkflowState, geminiWorkflowState,
  monitorCaptcha, runSandboxEvaluation, sandboxUrlAllowed,
  type CaptchaSignals,
} from "../src/captcha-monitor.ts"

test("workflow state: security code wins over captcha wording", () => {
  assert.equal(classifyWorkflowState({
    challengeText: "Complete the CAPTCHA",
    pageText: "Confirm you're a human. Enter the 8-character security code was sent to your email.",
  }), "security_code")
  assert.equal(classifyWorkflowState({ challengeText: "Verify you are human" }),
    "captcha_visible")
  assert.equal(classifyWorkflowState({ tokenPresent: true, tokenFilled: true }),
    "captcha_cleared")
  assert.equal(classifyWorkflowState({ tokenPresent: true }), "form_ready")
  assert.equal(classifyWorkflowState({
    pageText: "Thank you for applying. Application submitted." }), "confirmation")
})

test("config: env overrides clamp, disable flag works", () => {
  const cfg = captchaMonitorConfig({
    CAPTCHA_MONITOR_WAIT_MS: "999999", CAPTCHA_MONITOR_POLL_MS: "5",
    CAPTCHA_MONITOR_ENABLED: "0", CAPTCHA_MONITOR_GEMINI: "0",
  })
  assert.equal(cfg.waitMs, 120_000)
  assert.equal(cfg.pollMs, 100)
  assert.equal(cfg.enabled, false)
  assert.equal(cfg.geminiState, false)
  assert.equal(captchaMonitorConfig({}).waitMs, 10_000)
})

test("monitor: informational screenshot first, auto-resume when challenge clears", async () => {
  const events: string[] = []
  let probes = 0
  let clock = 0
  const result = await monitorCaptcha(
    { challengeText: "Verify you are human", pageText: "Verify you are human" },
    { probe: async (): Promise<CaptchaSignals> =>
        ++probes >= 2 ? { tokenPresent: true, tokenFilled: true } : { challengeText: "Verify you are human" },
      screenshot: async label => { events.push("shot:" + label) },
      onEvent: (step, label) => events.push(step + ":" + label),
      config: { enabled: true, waitMs: 5_000, pollMs: 1_000, geminiState: true },
      sleep: async ms => { clock += ms },
      now: () => clock,
      gemini: async () => ({ state: "captcha_visible", reason: "Challenge text on page." }),
    })
  assert.equal(result.resumed, true)
  assert.equal(result.verification, "cleared")
  assert.equal(result.polls, 2)
  assert.equal(result.gemini?.state, "captcha_visible")
  assert.match(events[1]!, /informational update/)
})

test("monitor: still visible after window pauses with exact metrics, never solves", async () => {
  let clock = 0
  const result = await monitorCaptcha(
    { challengeText: "Complete the CAPTCHA", pageText: "Complete the CAPTCHA" },
    { probe: async () => ({ challengeText: "Complete the CAPTCHA" }),
      screenshot: async () => {},
      config: { enabled: true, waitMs: 3_000, pollMs: 1_000, geminiState: false },
      sleep: async ms => { clock += ms },
      now: () => clock })
  assert.equal(result.resumed, false)
  assert.equal(result.verification, "still_visible")
  assert.equal(result.waitedMs, 3_000)
  assert.equal(result.polls, 3)
})

test("monitor: disabled config returns immediately without screenshot", async () => {
  let shots = 0
  const result = await monitorCaptcha({ challengeText: "CAPTCHA" },
    { probe: async () => ({}), screenshot: async () => { shots++ },
      config: { enabled: false, waitMs: 10_000, pollMs: 1_000, geminiState: false } })
  assert.equal(result.verification, "monitor_disabled")
  assert.equal(shots, 0)
})

test("gemini state: text-only classification, invalid state rejected", async () => {
  const fetchImpl = (async () => new Response(JSON.stringify({
    candidates: [{ content: { parts: [{ text:
      JSON.stringify({ state: "captcha_visible", reason: "Challenge shown." }) }] } }],
  }), { status: 200 })) as typeof fetch
  const read = await geminiWorkflowState("Verify you are human",
    { GEMINI_API_KEY: "test" }, fetchImpl)
  assert.equal(read?.state, "captcha_visible")
  const bad = (async () => new Response(JSON.stringify({
    candidates: [{ content: { parts: [{ text:
      JSON.stringify({ state: "click_top_left", reason: "x" }) }] } }],
  }), { status: 200 })) as typeof fetch
  assert.equal(await geminiWorkflowState("x", { GEMINI_API_KEY: "test" }, bad), null)
  assert.equal(await geminiWorkflowState("x", {}, fetchImpl), null)
})

test("sandbox evaluation refuses real URLs, runs only simulated page", async () => {
  assert.equal(sandboxUrlAllowed("about:blank"), true)
  assert.equal(sandboxUrlAllowed("https://jobs.lever.co/fixture/123/apply"), false)
  const refused = await runSandboxEvaluation({
    url: () => "https://jobs.lever.co/fixture/123/apply",
    setContent: async () => { throw new Error("must not load") },
    evaluate: async () => { throw new Error("must not evaluate") },
    screenshot: async () => Buffer.alloc(0),
  })
  assert.equal(refused.verified, false)
  assert.match(refused.errors[0]!, /Refused/)

  // Minimal fake DOM page: only the simulated ids exist.
  const state = { checked: false, result: "" }
  const shots: string[] = []
  const fakePage = {
    url: () => "about:blank",
    setContent: async () => {},
    evaluate: async <T>(fn: () => T): Promise<T> => {
      const g = globalThis as Record<string, unknown>
      const prev = g.document
      g.document = { getElementById: (id: string) =>
        id === "jobsmith-sim-checkbox"
          ? { get checked() { return state.checked },
              click: () => { state.checked = true } }
          : id === "jobsmith-sim-verify"
            ? { click: () => { state.result = state.checked
                ? "Simulated verification passed" : "Simulated verification failed" } }
            : id === "jobsmith-sim-result"
              ? { get textContent() { return state.result } }
              : null }
      try { return fn() } finally { g.document = prev }
    },
    screenshot: async () => Buffer.from("jpeg"),
  }
  const run = await runSandboxEvaluation(fakePage,
    { screenshot: label => shots.push(label) })
  assert.equal(run.detected, true)
  assert.equal(run.verified, true)
  assert.equal(run.accuracy, 1)
  assert.equal(shots.length, 3)
})
