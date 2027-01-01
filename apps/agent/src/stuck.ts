import type { Page } from "playwright"

// Stuck recovery (Mayank, 1 Jan 2027): jab agent question ke alawa
// kisi bhi reason se atke - cookie card, popup, form alag tareeke se
// khula ho, koi button samajh na aaye - to screenshot + page text
// Gemini ko jaye is prompt ke saath: "job par apply kar raha hai, ye
// aa raha hai, kaha click karu ki ye hat jaye / solve ho jaye, form
// khul jaye aur submit ho jaye". Gemini ek instruction deta hai,
// agent wahi follow karta hai.
//
// Guardrails (code me, Gemini ki marzi nahi):
// - CAPTCHA / OTP / security code / password / login kabhi solve ya
//   click nahi hota - wo pause user ke liye hi rehta hai.
// - Gemini sirf unhi clickable labels me se chun sakta hai jo page
//   par sach me visible hain (exact label match), khud se koi label
//   invent nahi kar sakta.
// - Submit / final apply button Gemini kabhi click nahi karta -
//   submit hamesha deterministic pre-submit check ke baad hi hota hai.
// - Page text se email/phone redact hote hain; profile/resume data
//   kabhi nahi bheja jata, sirf board ka apna page + screenshot.

export interface StuckInstruction {
  action: "click" | "scroll" | "wait" | "give_up"
  targetLabel: string
  reason: string
}

const FORBIDDEN_LABEL =
  /captcha|verify|verification|security code|\botp\b|one[- ]time|password|sign ?in|log ?in|submit|send application|complete application|pay|payment|delete|withdraw/i

export function stuckPrompt(jobTitle: string, company: string,
  reason: string, labels: readonly string[], pageText: string): string {
  return [
    "You are helping an automated agent that is applying to a job on a company board.",
    `Job: ${jobTitle}${company ? " at " + company : ""}.`,
    `The agent is stuck. Reason: ${reason}`,
    "The attached screenshot and the page text below show what is on screen right now.",
    "Tell the agent the ONE next step so this obstacle goes away, the application form opens, and the application can be submitted.",
    'Reply ONLY JSON {"action":"click"|"scroll"|"wait"|"give_up","targetLabel":string,"reason":string}.',
    "For click, targetLabel must be EXACTLY one of the visible clickable labels listed below, copied verbatim. Never invent a label.",
    "Typical fixes: dismiss/accept a cookie or newsletter popup, close a modal, click Apply / Apply now / Continue / Next / Proceed, open the application form.",
    "NEVER choose a CAPTCHA, verify, OTP/security-code, password, login, payment or submit button - those are forbidden; if the only way forward is one of those, return give_up.",
    "scroll: the needed control is probably below the fold. wait: the page is still loading. give_up: no safe click can fix this.",
    "Reason: one short sentence grounded in the screenshot/page text.",
    `VISIBLE CLICKABLE LABELS: ${JSON.stringify(labels)}`,
    `PAGE TEXT: ${pageText}`,
  ].join("\n")
}

export function validateStuckInstruction(raw: unknown,
  labels: readonly string[]): StuckInstruction | null {
  if (!raw || typeof raw !== "object") return null
  const r = raw as { action?: unknown; targetLabel?: unknown; reason?: unknown }
  if (r.action !== "click" && r.action !== "scroll" &&
      r.action !== "wait" && r.action !== "give_up") return null
  const reason = typeof r.reason === "string" ? r.reason.trim().slice(0, 300) : ""
  if (r.action !== "click")
    return { action: r.action, targetLabel: "", reason }
  const wanted = typeof r.targetLabel === "string" ? r.targetLabel.trim() : ""
  if (!wanted || FORBIDDEN_LABEL.test(wanted)) return null
  const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
  const hit = labels.find(l => l === wanted) ??
    labels.find(l => norm(l) === norm(wanted))
  if (!hit || FORBIDDEN_LABEL.test(hit)) return null
  return { action: "click", targetLabel: hit, reason }
}

export async function geminiStuckInstruction(input: {
  jobTitle: string; company: string; reason: string
  labels: readonly string[]; pageText: string; screenshotJpeg: Buffer
}, fetchFn: typeof fetch = fetch): Promise<StuckInstruction | null> {
  const key = process.env.GEMINI_API_KEY
  if (!key) return null
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash-lite"
  const text = input.pageText
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]")
    .replace(/\+?\d[\d\s-]{7,}\d/g, "[phone]")
    .slice(0, 6000)
  try {
    const res = await fetchFn(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [
          { text: stuckPrompt(input.jobTitle, input.company, input.reason,
              input.labels, text) },
          { inline_data: { mime_type: "image/jpeg",
              data: input.screenshotJpeg.toString("base64") } },
        ] }],
          generationConfig: { temperature: 0, responseMimeType: "application/json" } }),
        signal: AbortSignal.timeout(25_000),
      })
    if (!res.ok) return null
    const data = await res.json() as
      { candidates?: { content?: { parts?: { text?: string }[] } }[] }
    const raw = data.candidates?.[0]?.content?.parts?.map(p => p.text ?? "").join("") ?? ""
    return validateStuckInstruction(JSON.parse(raw), input.labels)
  } catch { return null }
}

// One recovery attempt on the live page: collect visible clickable
// labels, screenshot + page text to Gemini, follow its one
// instruction. Returns true only when something was actually done
// (click/scroll/wait), so the caller re-inspects the page.
export async function stuckRecovery(page: Page, input: {
  jobTitle: string; company: string; reason: string
  onEvent?: (step: string, label: string, detail: string, screenshot?: string) => void
  ask?: typeof geminiStuckInstruction
}): Promise<boolean> {
  const seen = await page.evaluate(() => {
    const els = Array.from(document.querySelectorAll(
      "button, a, [role=button], input[type=button], input[type=submit]"))
      .filter(el => { const r = el.getBoundingClientRect()
        const s = getComputedStyle(el)
        return r.width > 0 && r.height > 0 && s.display !== "none" &&
          s.visibility !== "hidden" && !(el as HTMLButtonElement).disabled })
    const label = (el: Element) => (((el as HTMLElement).innerText ||
        (el as HTMLInputElement).value || el.getAttribute("aria-label") ||
        el.getAttribute("title") || el.textContent || "")
      .replace(/\s+/g, " ").trim().slice(0, 80))
    return { labels: [...new Set(els.map(label).filter(Boolean))].slice(0, 60),
      text: (document.body?.innerText ?? "").slice(0, 8000) }
  }).catch(() => null)
  if (!seen) return false
  // A captcha/OTP/login wall is never a Gemini-click problem.
  if (/complete the captcha|solve the captcha|enter the (?:\d+-character )?(?:security|verification) code|security code was sent/i
      .test(seen.text)) return false
  let shot = await page.screenshot({ type: "jpeg", quality: 45, scale: "css" })
    .catch(() => null)
  if (shot && shot.length > 450_000)
    shot = await page.screenshot({ type: "jpeg", quality: 18, scale: "css" })
      .catch(() => null)
  if (!shot) return false
  // Wahi screenshot tracker me user ko bhi (1 Jan 2027): neeche likha
  // aaye Gemini solve kar raha hai, agent ko bataye.
  input.onEvent?.("screenshot", "Agent stuck — Gemini solve kar raha hai",
    "Agent yaha atka: " + input.reason.slice(0, 300) +
    " · Ye screenshot Gemini ko bheja gaya hai; Gemini agent ko batayega kaha click karna hai taaki ye hat jaye, form khul jaye aur submit ho jaye.",
    "data:image/jpeg;base64," + shot.toString("base64"))
  const instruction = await (input.ask ?? geminiStuckInstruction)({
    jobTitle: input.jobTitle, company: input.company, reason: input.reason,
    labels: seen.labels, pageText: seen.text, screenshotJpeg: shot })
  if (!instruction || instruction.action === "give_up") {
    input.onEvent?.("diagnostic", "Stuck check (Gemini)",
      "Gemini could not find a safe click to clear this" +
      (instruction?.reason ? ": " + instruction.reason : "."))
    return false
  }
  // Solve ho jaye to uska screenshot bhi tracker me (1 Jan 2027).
  const afterShot = async (did: string) => {
    let after = await page.screenshot({ type: "jpeg", quality: 45, scale: "css" })
      .catch(() => null)
    if (after && after.length > 450_000)
      after = await page.screenshot({ type: "jpeg", quality: 18, scale: "css" })
        .catch(() => null)
    if (after) input.onEvent?.("screenshot",
      "Gemini ne bataya — solve ke baad ka screenshot",
      did + (instruction.reason ? " · Gemini: " + instruction.reason : ""),
      "data:image/jpeg;base64," + after.toString("base64"))
  }
  if (instruction.action === "wait") {
    input.onEvent?.("diagnostic", "Stuck check (Gemini)",
      "Page still loading - waiting. " + instruction.reason)
    await page.waitForTimeout(3_000)
    await afterShot("Gemini ne wait karne ko kaha, agent ne wait kiya.")
    return true
  }
  if (instruction.action === "scroll") {
    input.onEvent?.("diagnostic", "Stuck check (Gemini)",
      "Scrolling to find the control. " + instruction.reason)
    await page.evaluate(() =>
      window.scrollBy(0, Math.round(window.innerHeight * 0.8))).catch(() => {})
    await page.waitForTimeout(1_000)
    await afterShot("Gemini ne scroll karne ko kaha, agent ne scroll kiya.")
    return true
  }
  const clicked = await page.evaluate((wanted: string) => {
    const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
    const els = Array.from(document.querySelectorAll(
      "button, a, [role=button], input[type=button], input[type=submit]"))
      .filter(el => { const r = el.getBoundingClientRect()
        return r.width > 0 && r.height > 0 &&
          !(el as HTMLButtonElement).disabled })
    const label = (el: Element) => (((el as HTMLElement).innerText ||
        (el as HTMLInputElement).value || el.getAttribute("aria-label") ||
        el.getAttribute("title") || el.textContent || "")
      .replace(/\s+/g, " ").trim().slice(0, 80))
    const el = els.find(e => label(e) === wanted) ??
      els.find(e => norm(label(e)) === norm(wanted))
    if (!el) return ""
    el.scrollIntoView({ block: "center" })
    ;(el as HTMLElement).click()
    return label(el)
  }, instruction.targetLabel).catch(() => "")
  if (!clicked) return false
  input.onEvent?.("diagnostic", "Stuck check (Gemini)",
    "Clicked \"" + clicked + "\" to clear the obstacle. " + instruction.reason)
  await page.waitForTimeout(2_500)
  await afterShot("Gemini ne \"" + clicked +
    "\" click karne ko kaha, agent ne wahi click kiya.")
  return true
}
