// CAPTCHA detection + monitoring module (1 Jan 2027).
//
// Modular, configurable, removable: delete this file and its two call
// sites in index.ts (pre-submit / post-submit captcha paths) and the
// agent returns to the previous stop-immediately behaviour.
//
// What it does on a REAL board challenge:
// - detects the challenge state from DOM signals + page text,
// - sends ONE informational screenshot update (not an approval
//   request; the agent does not wait for a reply to it),
// - keeps the SAME browser session/page open and polls for a
//   configurable window: an invisible challenge may self-clear or its
//   token may fill, and then the workflow auto-resumes from the same
//   filled form - no restart, no resume re-upload,
// - asks Gemini (page TEXT only, repo rule: no screenshot/vision AI)
//   to classify the workflow state for the tracker log; Gemini never
//   receives the screenshot and never returns solving instructions,
// - if the challenge is still there when the window ends, reports
//   exact metrics (waiting time, polls, verification status) and the
//   caller pauses as `captcha` exactly as before: the user solves it
//   on the official form (extension/bookmarklet route) and submits.
//
// What it never does: solve, click, tick or bypass a real CAPTCHA,
// read OTP/password fields, or send a screenshot to any AI.
//
// Authorized sandbox evaluation: `runSandboxEvaluation` measures
// detection accuracy/timing on Jobsmith's OWN simulated challenge
// page (hardcoded `jobsmith-sim-*` element ids, about:blank only).
// It refuses any real URL, so it cannot be pointed at a board.

import { geminiModelName } from "./stuck.ts"
export type WorkflowState =
  | "captcha_visible" | "captcha_cleared" | "security_code"
  | "login_wall" | "confirmation" | "form_ready" | "unknown"

export interface CaptchaSignals {
  /** Visible challenge wording/element text, when detected. */
  challengeText?: string | null
  /** Invisible-captcha widget/token field present on the page. */
  tokenPresent?: boolean
  /** Token field filled: the board's own check passed. */
  tokenFilled?: boolean
  pageText?: string
}

export interface CaptchaMonitorConfig {
  enabled: boolean
  /** How long the session stays open polling for a self-clear. */
  waitMs: number
  pollMs: number
  /** Gemini workflow-state classification (text only). */
  geminiState: boolean
}

export function captchaMonitorConfig(
  env: Record<string, string | undefined> = process.env,
): CaptchaMonitorConfig {
  const num = (raw: string | undefined, fallback: number, min: number, max: number) => {
    const n = Number(raw)
    return Number.isFinite(n) && raw?.trim() ? Math.min(max, Math.max(min, n)) : fallback
  }
  return {
    enabled: env.CAPTCHA_MONITOR_ENABLED !== "0",
    waitMs: num(env.CAPTCHA_MONITOR_WAIT_MS, 10_000, 0, 120_000),
    pollMs: num(env.CAPTCHA_MONITOR_POLL_MS, 1_000, 100, 10_000),
    geminiState: env.CAPTCHA_MONITOR_GEMINI !== "0",
  }
}

// Deterministic workflow-state classification. A security-code step
// wins over every captcha wording (Greenhouse "confirm you're a
// human" + emailed code is OTP, never CAPTCHA - 1 Jan 2027).
export function classifyWorkflowState(signals: CaptchaSignals): WorkflowState {
  const text = signals.pageText ?? ""
  if (/(?:security|verification) code was sent|enter the (?:\d+-character )?(?:security|verification) code/i.test(text))
    return "security_code"
  if (signals.tokenFilled && !signals.challengeText) return "captcha_cleared"
  if (signals.challengeText) return "captcha_visible"
  if (/verify (?:that )?you(?:'re| are) human|not a robot|complete the captcha|solve the captcha/i.test(text))
    return "captcha_visible"
  if (/application (?:was )?(?:successfully )?(?:submitted|received)|thank you for applying/i.test(text))
    return "confirmation"
  if (/sign in|log in|create (?:an )?account/i.test(text) &&
      /password/i.test(text)) return "login_wall"
  if (signals.tokenPresent) return "form_ready"
  return "unknown"
}

// Gemini workflow-state read: page text in, state label out. The
// prompt forbids solving instructions and the reply is validated
// against the state enum, so nothing actionable can come back.
export async function geminiWorkflowState(
  pageText: string,
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<{ state: WorkflowState; reason: string } | null> {
  const key = env.GEMINI_API_KEY
  if (!key || !pageText.trim()) return null
  const model = geminiModelName(env.GEMINI_MODEL)
  const prompt =
    "Classify the workflow state of this job-application page from its text only. " +
    "Reply ONLY JSON {\"state\": string, \"reason\": string}. state must be exactly one of " +
    "captcha_visible, captcha_cleared, security_code, login_wall, confirmation, form_ready, unknown. " +
    "reason is one short sentence grounded in the text. Never give instructions for solving " +
    "any CAPTCHA, security code or login.\n" + pageText.slice(0, 6000)
  try {
    const res = await fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,
      { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0, responseMimeType: "application/json" } }),
        signal: AbortSignal.timeout(15_000) })
    if (!res.ok) return null
    const data = await res.json() as { candidates?: { content?: { parts?: { text?: string }[] } }[] }
    const raw = data.candidates?.[0]?.content?.parts?.map(p => p.text ?? "").join("") ?? ""
    const parsed = JSON.parse(raw) as { state?: unknown; reason?: unknown }
    const states: WorkflowState[] = ["captcha_visible", "captcha_cleared", "security_code",
      "login_wall", "confirmation", "form_ready", "unknown"]
    if (!states.includes(parsed.state as WorkflowState)) return null
    return { state: parsed.state as WorkflowState,
      reason: typeof parsed.reason === "string" ? parsed.reason.slice(0, 240) : "" }
  } catch { return null }
}

export interface CaptchaMonitorResult {
  /** Challenge cleared inside the window: caller may auto-resume. */
  resumed: boolean
  state: WorkflowState
  waitedMs: number
  polls: number
  verification: "cleared" | "still_visible" | "monitor_disabled"
  gemini: { state: WorkflowState; reason: string } | null
}

export interface CaptchaMonitorHooks {
  /** Re-read the live page signals (same session, same page). */
  probe: () => Promise<CaptchaSignals>
  /** Informational screenshot update; never an approval request. */
  screenshot: (label: string, detail: string) => Promise<unknown>
  onEvent?: (step: string, label: string, detail?: string) => void
  config?: CaptchaMonitorConfig
  sleep?: (ms: number) => Promise<void>
  now?: () => number
  gemini?: (pageText: string) => Promise<{ state: WorkflowState; reason: string } | null>
}

// Monitor a detected challenge on the already-open page. The first
// screenshot is informational: monitoring continues in the background
// of this run without waiting for any user response. Permitted
// background work (polling, state classification, metrics) proceeds;
// only the submit boundary waits for the challenge to clear.
export async function monitorCaptcha(
  initial: CaptchaSignals,
  hooks: CaptchaMonitorHooks,
): Promise<CaptchaMonitorResult> {
  const config = hooks.config ?? captchaMonitorConfig()
  const sleep = hooks.sleep ?? ((ms: number) => new Promise(r => setTimeout(r, ms)))
  const now = hooks.now ?? Date.now
  const startedAt = now()
  let state = classifyWorkflowState(initial)
  if (!config.enabled)
    return { resumed: false, state, waitedMs: 0, polls: 0,
      verification: "monitor_disabled", gemini: null }

  hooks.onEvent?.("check", "CAPTCHA detected — monitoring the same page",
    "Screenshot below is an informational update, not an approval request. " +
    "The agent keeps this filled form open and watches for the challenge to " +
    "clear for up to " + Math.round(config.waitMs / 1000) + "s; if it clears, " +
    "the application resumes from here. Nothing was submitted.")
  await hooks.screenshot("CAPTCHA screenshot — informational update",
    initial.challengeText ?? "CAPTCHA challenge on the filled form").catch(() => {})

  // Gemini state read runs alongside polling, never blocking recovery.
  const geminiPromise = config.geminiState && initial.pageText
    ? (hooks.gemini ?? ((text: string) => geminiWorkflowState(text)))(initial.pageText)
        .catch(() => null)
    : Promise.resolve(null)

  let polls = 0
  let signals = initial
  while (state === "captcha_visible" && now() - startedAt < config.waitMs) {
    await sleep(Math.min(config.pollMs, Math.max(0, config.waitMs - (now() - startedAt))))
    polls++
    signals = await hooks.probe().catch(() => signals)
    state = classifyWorkflowState(signals)
    if (state === "captcha_cleared" || (state !== "captcha_visible" && !signals.challengeText))
      break
  }
  const gemini = await geminiPromise
  const waitedMs = now() - startedAt
  const resumed = state !== "captcha_visible"
  hooks.onEvent?.("diagnostic", "CAPTCHA monitor result",
    "state=" + state + " verification=" + (resumed ? "cleared" : "still_visible") +
    " waited=" + waitedMs + "ms polls=" + polls +
    (gemini ? " geminiState=" + gemini.state +
      (gemini.reason ? " (\"" + gemini.reason + "\")" : "") : " geminiState=unavailable"))
  return { resumed, state, waitedMs, polls,
    verification: resumed ? "cleared" : "still_visible", gemini }
}

// --- Authorized sandbox evaluation (simulated challenge only) ---

// Jobsmith's own simulated challenge. Element ids are hardcoded so
// the evaluator can only ever interact with this page, never a board.
export const SANDBOX_CHALLENGE_HTML = `<!doctype html><html><body>
<h1>Jobsmith simulated challenge (sandbox only)</h1>
<p id="jobsmith-sim-prompt">Tick the box, then press Verify.</p>
<label><input type="checkbox" id="jobsmith-sim-checkbox"> I am human (simulated)</label>
<button id="jobsmith-sim-verify" type="button">Verify</button>
<p id="jobsmith-sim-result"></p>
<script>
document.getElementById("jobsmith-sim-verify").addEventListener("click", () => {
  document.getElementById("jobsmith-sim-result").textContent =
    document.getElementById("jobsmith-sim-checkbox").checked
      ? "Simulated verification passed" : "Simulated verification failed";
});
</script></body></html>`

export function sandboxUrlAllowed(url: string): boolean {
  return url === "about:blank" || url.startsWith("data:text/html")
}

export interface SandboxEvaluation {
  detected: boolean
  verified: boolean
  attempts: number
  durationMs: number
  accuracy: number
  errors: string[]
}

// Fully autonomous interaction is allowed ONLY here: the simulated
// page above, in a blank sandbox tab, behind the caller's flag. Any
// real URL is refused before anything is clicked.
export async function runSandboxEvaluation(
  page: {
    url: () => string
    setContent: (html: string) => Promise<unknown>
    evaluate: <T>(fn: () => T) => Promise<T>
    screenshot: (opts: { type: "jpeg"; quality: number }) => Promise<Buffer>
  },
  hooks: { screenshot?: (label: string, shot: Buffer) => void } = {},
): Promise<SandboxEvaluation> {
  const startedAt = Date.now()
  const errors: string[] = []
  if (!sandboxUrlAllowed(page.url()))
    return { detected: false, verified: false, attempts: 0,
      durationMs: Date.now() - startedAt, accuracy: 0,
      errors: ["Refused: sandbox evaluation only runs on about:blank, never a real page."] }
  await page.setContent(SANDBOX_CHALLENGE_HTML)
  const shot = async (label: string) => {
    const buf = await page.screenshot({ type: "jpeg", quality: 40 }).catch(() => null)
    if (buf) hooks.screenshot?.(label, buf)
  }
  await shot("Sandbox challenge — before interaction")
  const detected = await page.evaluate(() =>
    !!document.getElementById("jobsmith-sim-checkbox")).catch(() => false)
  let attempts = 0
  let verified = false
  if (detected) {
    attempts++
    await page.evaluate(() => {
      const box = document.getElementById("jobsmith-sim-checkbox") as HTMLInputElement | null
      if (box && !box.checked) box.click()
    }).catch(() => { errors.push("Simulated checkbox click failed.") })
    await shot("Sandbox challenge — before Verify")
    await page.evaluate(() => {
      (document.getElementById("jobsmith-sim-verify") as HTMLButtonElement | null)?.click()
    }).catch(() => { errors.push("Simulated Verify click failed.") })
    verified = await page.evaluate(() =>
      /passed/i.test(document.getElementById("jobsmith-sim-result")?.textContent ?? ""))
      .catch(() => false)
    await shot("Sandbox challenge — final result")
  }
  return { detected, verified, attempts, durationMs: Date.now() - startedAt,
    accuracy: detected && verified ? 1 : 0, errors }
}
