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


// Gemini API health, surfaced in the tracker instead of swallowed:
// no key on the agent host, quota/rate-limit (429), or a model error
// all read as "Gemini did nothing" live (1 Jan 2027). Every call now
// reports its exact status, and a 429/503 on the primary model
// retries once on the fallback model (separate free quota).
export type GeminiStatus = { ok: boolean; detail: string }
// gemini-2.5-flash-lite / 2.5-flash / 2.0-flash-lite are closed to
// new users: a fresh key gets 404 "no longer available to new
// users" (live 2 Jan 2027, key was valid). Replacement named by
// Google: gemini-3.5-flash-lite, fallback gemini-3.5-flash. An env
// still holding a retired name is mapped, never sent as-is.
export const GEMINI_MODEL = "gemini-3.5-flash-lite"
export const GEMINI_FALLBACK_MODEL = "gemini-3.5-flash"
export function geminiModelName(raw?: string): string {
  const m = (raw ?? "").trim().replace(/^models\//, "")
  if (!m || /^gemini-(?:2\.5|2\.0|1\.5)-flash(?:-lite)?$/.test(m))
    return GEMINI_MODEL
  return m
}
export function geminiFallbackName(raw?: string): string {
  const m = (raw ?? "").trim().replace(/^models\//, "")
  if (!m || /^gemini-(?:2\.5|2\.0|1\.5)-flash(?:-lite)?$/.test(m) ||
      m === GEMINI_MODEL)
    return GEMINI_FALLBACK_MODEL
  return m
}
export async function geminiGenerate(parts: unknown[],
  fetchFn: typeof fetch = fetch,
  onStatus?: (status: GeminiStatus) => void): Promise<string | null> {
  // Railway paste can carry quotes/space/newline around the key;
  // Google answers 401 for that while the key itself is fine
  // (live 2 Jan 2027). Clean before every call.
  const key = (process.env.GEMINI_API_KEY ?? "").trim()
    .replace(/^["']|["']$/g, "").replace(/\s+/g, "")
  if (!key) {
    onStatus?.({ ok: false, detail:
      "GEMINI_API_KEY is not set on the agent host, so Gemini was not called. " +
      "Set it on Railway and redeploy; deterministic profile/saved answers still run." })
    return null
  }
  const primary = geminiModelName(process.env.GEMINI_MODEL)
  const models = [...new Set([primary,
    geminiFallbackName(process.env.GEMINI_FALLBACK_MODEL)])]
  for (const [at, model] of models.entries()) {
    try {
      const res = await fetchFn(
        "https://generativelanguage.googleapis.com/v1beta/models/" +
          encodeURIComponent(model) + ":generateContent", {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify({ contents: [{ parts }],
            generationConfig: { temperature: 0, responseMimeType: "application/json" } }),
          signal: AbortSignal.timeout(25_000),
        })
      if (!res.ok) {
        const quota = res.status === 429
        // Google's own error message (never the key) so a 401 says
        // WHY - bad key, restricted key, or wrong format.
        const why = await (typeof res.text === "function"
          ? res.text() : Promise.resolve("")).then(t => {
          try { return String(JSON.parse(t)?.error?.message ?? "") }
          catch { return "" }
        }).catch(() => "")
        onStatus?.({ ok: false, detail:
          "Gemini API " + res.status + " on " + model +
          (quota ? " (quota/rate limit reached)" : "") +
          (why ? ": " + why.slice(0, 200) : "") +
          (at + 1 < models.length ? "; retrying fallback model " + models[at + 1] : "") + "." })
        // 404 = model retired for this key/project: fallback model
        // is a different name, so retry it instead of giving up.
        if ((quota || res.status === 503 || res.status === 404) &&
            at + 1 < models.length) continue
        return null
      }
      const data = await res.json() as
        { candidates?: { content?: { parts?: { text?: string }[] } }[] }
      const raw = data.candidates?.[0]?.content?.parts?.map(x => x.text ?? "").join("") ?? ""
      onStatus?.({ ok: true, detail: "Gemini answered (" + model + ")." })
      return raw
    } catch (error) {
      onStatus?.({ ok: false, detail:
        "Gemini call failed on " + model + ": " +
        (error instanceof Error ? error.message.slice(0, 160) : "network error") })
      return null
    }
  }
  return null
}

// Form-fill playbook (Mayank, 2 Jan 2027): "Gemini ka form bharne
// wala prompt hona chahiye - atke to dropdown me India wala select
// karke number dalna hai, sab batana hai, kahi atke to kese resolve
// karna hai". The screenshot prompts named the modes but never told
// Gemini HOW to resolve the common stuck points, so it could only
// say generic things. This block goes in every Gemini form prompt.
export const FORM_FILL_PLAYBOOK = [
  "FORM-FILL PLAYBOOK - resolve stuck points exactly like this, and say so in your reply/reason:",
  "1. Dropdown/select stuck, empty, or showing -None- / Select / Choose: the agent must click the visible dropdown trigger and pick EXACTLY the option backed by the candidate facts, then check the displayed value really changed. A hidden native select set behind a custom dropdown while the screen still shows -None- means NOT done - use the visible custom list item with the exact option text.",
  "2. Phone/mobile invalid or country dropdown stuck: FIRST set the country-code dropdown/flag selector to the candidate country from the facts - India (+91) for an Indian number; a (+1) or US flag beside an Indian number is the bug - THEN fill the 10-digit mobile number without +91 and without a leading 0.",
  "3. Board validation error after submit: read the error text in the screenshot, fix ONLY the named field from the facts (format, country code, or a dropdown that was never really selected), keep every other filled field as it is, then the agent resubmits. The same error twice means a different cause - check format/country/shown value, do not repeat the same fill.",
  "4. Salary/CTC: plain number only - no commas, no rupee symbol, no LPA, no /month. Current location: city/state from facts, never the phone number. Terms/consent checkbox: tick it. Date fields: use the format the form shows.",
  "6. Decide from the screenshot plus the candidate facts (profile and resume lines are in the facts). After a fill, the shown value must match; if the same field errors again after an answer was filled, do NOT ask the same question again - change the cause (format, country code, dropdown really selected, checkbox ticked) or ask only a genuinely new missing detail.",
  "5. Fill every required field from the facts first (name, email, mobile with country, location, dropdowns, terms), upload the saved tailored resume when a resume field exists, and only then move to Next/submit. A field whose answer is not in the facts goes in askUser - never invent, never leave a required field silently empty.",
].join("\n")

export interface StuckInstruction {
  action: "click" | "scroll" | "wait" | "give_up"
  targetLabel: string
  reason: string
  // Stop-flow loop (2 Jan 2027): Gemini screenshot + profile/resume
  // facts dekh kar ya to grounded fills deta hai, ya jo detail facts
  // me nahi hai wo askUser me deta hai taaki user se pucha jaye.
  fills: { field: string; value: string; factKey: string }[]
  // Same format as the board (Mayank, 2 Jan 2027): dropdown hai to
  // dropdown options, tick hai to tick. A bare text question lost
  // the control type/options, so the tracker showed a text box for
  // a dropdown/checkbox field.
  askUser: { text: string; type?: string; options?: string[] }[]
}

const FORBIDDEN_LABEL =
  /captcha|verify|verification|security code|\botp\b|one[- ]time|password|sign ?in|log ?in|submit|send application|complete application|pay|payment|delete|withdraw/i

export function stuckPrompt(jobTitle: string, company: string,
  reason: string, labels: readonly string[], pageText: string,
  facts: Record<string, string> = {},
  fields: readonly { text: string; type: string; options?: readonly string[] }[] = []): string {
  return [
    "You are helping an automated agent that is applying to a job on a company board.",
    "MODE 1 - UNDERSTAND THE FORM: your job is to read the screenshot and say where the agent should click so the application form opens or moves to the next step.",
    "MODE 2 - ANSWER FROM CANDIDATE DATA: if a field blocks progress, match it to the candidate facts below and return it in fills. If the needed detail is NOT in the facts, return the exact question in askUser so the user is asked - never invent.",
    "askUser entries must use the EXACT field text from FIELDS below, so the user is asked in the same format as the board: dropdown with its options, checkbox as a tick, radio with its choices.",
    FORM_FILL_PLAYBOOK,
    `Job: ${jobTitle}${company ? " at " + company : ""}.`,
    `The agent is stuck. Reason: ${reason}`,
    "The attached screenshot and the page text below show what is on screen right now. Resolve what is stuck so the agent can move forward.",
    'Reply ONLY JSON {"action":"click"|"scroll"|"wait"|"give_up","targetLabel":string,"reason":string,"fills":[{"field":string,"value":string,"factKey":string}],"askUser":[string]}.',
    "fills: field must be EXACTLY one field text below; value copied exactly from the fact named by factKey, or exactly one of that field's options backed by that fact.",
    `FIELDS: ${JSON.stringify(fields)}`,
    `CANDIDATE FACTS: ${JSON.stringify(facts)}`,
    "For click, targetLabel must be EXACTLY one of the visible clickable labels listed below, copied verbatim. Never invent a label.",
    "Typical fixes: dismiss/accept a cookie or newsletter popup, close a modal, click Apply / Apply now / Continue / Next / Proceed, open the application form.",
    "Some forms reveal extra fields only after an earlier choice (for example Passport Status = Have Passport reveals a Passport Expiry Date field). Fill such a field from the candidate facts in fills; if the fact is missing, put its exact label in askUser.",
    "A spinner caption such as Loading, or a phone dial code such as (+1), is never a button or a question - ignore it.",
    "NEVER choose a CAPTCHA, verify, OTP/security-code, password, login, payment or submit button - those are forbidden; if the only way forward is one of those, return give_up.",
    "scroll: the needed control is probably below the fold. wait: the page is still loading. give_up: no safe click can fix this.",
    "Reason: one short sentence grounded in the screenshot/page text.",
    `VISIBLE CLICKABLE LABELS: ${JSON.stringify(labels)}`,
    `PAGE TEXT: ${pageText}`,
  ].join("\n")
}

export function validateStuckInstruction(raw: unknown,
  labels: readonly string[],
  context: { facts?: Record<string, string>
    fields?: readonly { text: string; type: string; options?: readonly string[] }[] } = {}):
    StuckInstruction | null {
  if (!raw || typeof raw !== "object") return null
  const r = raw as { action?: unknown; targetLabel?: unknown; reason?: unknown
    fills?: unknown; askUser?: unknown }
  if (r.action !== "click" && r.action !== "scroll" &&
      r.action !== "wait" && r.action !== "give_up") return null
  const reason = typeof r.reason === "string" ? r.reason.trim().slice(0, 300) : ""
  // Grounded fills only - same validator as the instruction plan.
  const plan = validateInstructionPlan(
    { reply: reason, fills: r.fills, clicks: [] },
    { fields: context.fields ?? [], facts: context.facts ?? {}, labels })
  const fills = plan?.fills ?? []
  const askNorm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
  const askUser = (Array.isArray(r.askUser) ? r.askUser : [])
    .map(q => typeof q === "string" ? q
      : q && typeof q === "object" && typeof (q as { text?: unknown }).text === "string"
        ? (q as { text: string }).text : "")
    .map(q => q.trim().slice(0, 200))
    .filter(q => q.length >= 3 &&
      !/captcha|password|\botp\b|security code|verification code/i.test(q) &&
      !/^\(?\+?\d{0,4}\)?\s*(?:loading|please wait|processing)[.…]*$/i.test(q))
    .slice(0, 10)
    // Attach the board control format: exact field match carries its
    // type + options into the tracker question.
    .map(text => {
      const field = (context.fields ?? []).find(f => f.text === text) ??
        (context.fields ?? []).find(f => askNorm(f.text) === askNorm(text))
      return field
        ? { text: field.text, type: field.type,
            ...(field.options?.length && { options: [...field.options] }) }
        : { text }
    })
  if (r.action !== "click")
    return { action: r.action, targetLabel: "", reason, fills, askUser }
  const wanted = typeof r.targetLabel === "string" ? r.targetLabel.trim() : ""
  if (!wanted || FORBIDDEN_LABEL.test(wanted)) return null
  const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
  const hit = labels.find(l => l === wanted) ??
    labels.find(l => norm(l) === norm(wanted))
  if (!hit || FORBIDDEN_LABEL.test(hit)) return null
  return { action: "click", targetLabel: hit, reason, fills, askUser }
}

export async function geminiStuckInstruction(input: {
  jobTitle: string; company: string; reason: string
  labels: readonly string[]; pageText: string; screenshotJpeg: Buffer
  facts?: Record<string, string>
  fields?: readonly { text: string; type: string; options?: readonly string[] }[]
  onStatus?: (status: GeminiStatus) => void
}, fetchFn: typeof fetch = fetch): Promise<StuckInstruction | null> {
  const text = input.pageText
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]")
    .replace(/\+?\d[\d\s-]{7,}\d/g, "[phone]")
    .slice(0, 6000)
  const raw = await geminiGenerate([
    { text: stuckPrompt(input.jobTitle, input.company, input.reason,
        input.labels, text, input.facts ?? {}, input.fields ?? []) },
    { inline_data: { mime_type: "image/jpeg",
        data: input.screenshotJpeg.toString("base64") } },
  ], fetchFn, input.onStatus)
  if (!raw) return null
  try { return validateStuckInstruction(JSON.parse(raw), input.labels,
    { facts: input.facts, fields: input.fields }) }
  catch { return null }
}

// One recovery attempt on the live page: collect visible clickable
// labels, screenshot + page text to Gemini, follow its one
// instruction. Returns true only when something was actually done
// (click/scroll/wait), so the caller re-inspects the page.
export async function stuckRecovery(page: Page, input: {
  jobTitle: string; company: string; reason: string
  facts?: Record<string, string>
  fields?: readonly { text: string; type: string; options?: readonly string[] }[]
  applyFills?: (fills: StuckInstruction["fills"]) => Promise<boolean>
  onAskUser?: (questions: StuckInstruction["askUser"]) => void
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
  if (!seen) {
    input.onEvent?.("diagnostic", "Screenshot check",
      "Page padh nahi paya, isliye stop ka screenshot/Gemini check nahi ho paya: " +
      input.reason.slice(0, 200))
    return false
  }
  let shot = await page.screenshot({ type: "jpeg", quality: 45, scale: "css" })
    .catch(() => null)
  if (shot && shot.length > 450_000)
    shot = await page.screenshot({ type: "jpeg", quality: 18, scale: "css" })
      .catch(() => null)
  if (!shot) {
    input.onEvent?.("diagnostic", "Screenshot check",
      "Stop ka screenshot nahi ban paya, isliye Gemini ko bhi nahi gaya: " +
      input.reason.slice(0, 200))
    return false
  }
  // Jaha bhi ruke screenshot tracker me (2 Jan 2027) - captcha/OTP
  // par bhi. Gemini use solve nahi karega, wo user ka step hai.
  if (/complete the captcha|solve the captcha|enter the (?:\d+-character )?(?:security|verification) code|security code was sent/i
      .test(seen.text)) {
    input.onEvent?.("screenshot", "Agent yaha ruka — tumhara step hai",
      "Agent yaha atka: " + input.reason.slice(0, 300) +
      " · Ye CAPTCHA/security-code step hai, Gemini ise solve nahi karega.",
      "data:image/jpeg;base64," + shot.toString("base64"))
    return false
  }
  // Wahi screenshot tracker me user ko bhi (1 Jan 2027): neeche likha
  // aaye Gemini solve kar raha hai, agent ko bataye.
  input.onEvent?.("screenshot", "Agent stuck — Gemini solve kar raha hai",
    "Agent yaha atka: " + input.reason.slice(0, 300) +
    " · Ye screenshot Gemini ko bheja gaya hai; Gemini agent ko batayega kaha click karna hai taaki ye hat jaye, form khul jaye aur submit ho jaye.",
    "data:image/jpeg;base64," + shot.toString("base64"))
  const instruction = await (input.ask ?? geminiStuckInstruction)({
    jobTitle: input.jobTitle, company: input.company, reason: input.reason,
    labels: seen.labels, pageText: seen.text, screenshotJpeg: shot,
    facts: input.facts, fields: input.fields,
    onStatus: status => input.onEvent?.("diagnostic", "Gemini API check", status.detail) })
  if (instruction?.askUser.length) input.onAskUser?.(instruction.askUser)
  // Grounded fills pehle: Gemini ne profile/resume se jawab diya to
  // agent wahi bhare, phir resolve screenshot, phir aage.
  let filled = false
  if (instruction?.fills.length && input.applyFills) {
    filled = await input.applyFills(instruction.fills).catch(() => false)
    input.onEvent?.("diagnostic", "Gemini ne profile se jawab diya",
      instruction.fills.map(f => f.field + " = " + f.value.slice(0, 60) +
        " (" + f.factKey + ")").join("; ") +
      (filled ? " — agent ne bhar diya." : " — bhar nahi paya."))
  }
  if (!instruction || instruction.action === "give_up") {
    input.onEvent?.("diagnostic", "Stuck check (Gemini)",
      (instruction?.askUser.length
        ? "Gemini ko profile/resume me ye detail nahi mili, tumse puchenge: " +
          instruction.askUser.map(q => q.text).join(" · ")
        : "Gemini could not find a safe click to clear this") +
      (instruction?.reason ? ": " + instruction.reason : "."))
    if (filled) {
      let after = await page.screenshot({ type: "jpeg", quality: 45, scale: "css" })
        .catch(() => null)
      if (after) input.onEvent?.("screenshot",
        "Gemini ne bataya — solve ke baad ka screenshot",
        "Profile/resume se field bhar diya, agent aage badhega.",
        "data:image/jpeg;base64," + after.toString("base64"))
      return true
    }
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
  if (!clicked) {
    input.onEvent?.("diagnostic", "Stuck check (Gemini)",
      "Gemini ne \"" + instruction.targetLabel +
      "\" click karne ko kaha lekin wo page par nahi mila, click nahi hua.")
    if (filled) await afterShot("Profile/resume se field bhar diya.")
    return filled
  }
  input.onEvent?.("diagnostic", "Stuck check (Gemini)",
    "Clicked \"" + clicked + "\" to clear the obstacle. " + instruction.reason)
  await page.waitForTimeout(2_500)
  await afterShot("Gemini ne \"" + clicked +
    "\" click karne ko kaha, agent ne wahi click kiya.")
  return true
}

// Field-label recovery (Mayank, 1 Jan 2027): "samajh nahi aa raha
// to Gemini screenshot se form bharne me madad kare". When a field's
// label is garbage/internal ("rec-form_6961...", "Board message",
// "Select...") the screenshot + visible label candidates go to
// Gemini, which may ONLY pick one exact candidate label visible on
// the page. The picked label then goes through the normal profile /
// saved-answer provider - Gemini never invents the answer itself.
export function validateFieldLabel(raw: unknown,
  candidates: readonly string[]): string | null {
  if (!raw || typeof raw !== "object") return null
  const wanted = typeof (raw as { label?: unknown }).label === "string"
    ? ((raw as { label: string }).label).trim() : ""
  if (!wanted) return null
  const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
  const hit = candidates.find(c => c === wanted) ??
    candidates.find(c => norm(c) === norm(wanted))
  if (!hit) return null
  if (/(?:rec[_-]?form|field|input|question)[_-]?\d{4,}|\d{6,}/i.test(hit)) return null
  if (/captcha|password|otp|security code|verification code/i.test(hit)) return null
  return hit
}

export async function geminiFieldLabel(input: {
  jobTitle: string; company: string; fieldType: string
  options?: readonly string[]; candidates: readonly string[]
  pageText: string; screenshotJpeg: Buffer
  onStatus?: (status: GeminiStatus) => void
}, fetchFn: typeof fetch = fetch): Promise<string | null> {
  if (!input.candidates.length) return null
  const text = input.pageText
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]")
    .replace(/\+?\d[\d\s-]{7,}\d/g, "[phone]")
    .slice(0, 6000)
  const prompt = [
    "You are helping an automated agent applying to a job on a company board.",
    `Job: ${input.jobTitle}${input.company ? " at " + input.company : ""}.`,
    `One form field (type ${input.fieldType}` +
      (input.options?.length ? `, options ${JSON.stringify(input.options)}` : "") +
      ") has an unreadable internal label, so the agent cannot tell what it asks.",
    "The attached screenshot and page text show the form. Which visible label belongs to that field?",
    'Reply ONLY JSON {"label":string}. label must be EXACTLY one of the candidate labels below, copied verbatim. Never invent a label. If unsure, reply {"label":""}.',
    `CANDIDATE LABELS: ${JSON.stringify(input.candidates)}`,
    `PAGE TEXT: ${text}`,
  ].join("\n")
  const raw = await geminiGenerate([
    { text: prompt },
    { inline_data: { mime_type: "image/jpeg",
        data: input.screenshotJpeg.toString("base64") } },
  ], fetchFn, input.onStatus)
  if (!raw) return null
  try { return validateFieldLabel(JSON.parse(raw), input.candidates) }
  catch { return null }
}

// Collect visible label-like texts, screenshot to Gemini, return the
// exact candidate label it picked (tracker gets the same screenshot).
export async function fieldLabelRecovery(page: Page, input: {
  jobTitle: string; company: string; fieldType: string
  options?: readonly string[]
  onEvent?: (step: string, label: string, detail: string, screenshot?: string) => void
  ask?: typeof geminiFieldLabel
}): Promise<string | null> {
  const seen = await page.evaluate(() => {
    const texts = Array.from(document.querySelectorAll(
      "label, legend, td, th, [class*='label' i], h1, h2, h3, h4"))
      .filter(el => { const r = el.getBoundingClientRect()
        const s = getComputedStyle(el)
        return r.width > 0 && r.height > 0 && s.display !== "none" &&
          s.visibility !== "hidden" && !el.querySelector("input, textarea, select") })
      .map(el => (el.textContent ?? "").replace(/\s+/g, " ")
        .replace(/[✱*]+\s*$/, "").trim())
      .filter(t => /[a-z]/i.test(t) && t.length >= 3 && t.length <= 80 &&
        !/(?:rec[_-]?form|field|input)[_-]?\d{4,}|\d{6,}/i.test(t))
    return { candidates: [...new Set(texts)].slice(0, 80),
      text: (document.body?.innerText ?? "").slice(0, 8000) }
  }).catch(() => null)
  if (!seen?.candidates.length) return null
  if (/complete the captcha|solve the captcha/i.test(seen.text)) return null
  let shot = await page.screenshot({ type: "jpeg", quality: 45, scale: "css" })
    .catch(() => null)
  if (shot && shot.length > 450_000)
    shot = await page.screenshot({ type: "jpeg", quality: 18, scale: "css" })
      .catch(() => null)
  if (!shot) return null
  input.onEvent?.("screenshot", "Field samajh nahi aaya — Gemini screenshot dekh raha hai",
    "Ek field ka label padh nahi paya, isliye ye screenshot Gemini ko bheja gaya hai; Gemini batayega ye field kya puch raha hai, phir jawab profile se bharega.",
    "data:image/jpeg;base64," + shot.toString("base64"))
  const label = await (input.ask ?? geminiFieldLabel)({
    jobTitle: input.jobTitle, company: input.company,
    fieldType: input.fieldType, options: input.options,
    candidates: seen.candidates, pageText: seen.text, screenshotJpeg: shot,
    onStatus: status => input.onEvent?.("diagnostic", "Gemini API check", status.detail) })
  if (!label) input.onEvent?.("diagnostic", "Gemini field label check",
    "Gemini could not name this field from the screenshot (see Gemini API check above); the exact question will be asked instead.")
  if (label) input.onEvent?.("diagnostic", "Gemini ne field pehchana",
    "Gemini screenshot dekh kar bola ye field \"" + label + "\" hai; jawab profile/saved answers se bharega.")
  return label
}

// Field understanding (Mayank, 1 Jan 2027): "kai bar agent ko samajh
// nahi ata yaha name mang rahe hai ya kya - Gemini involve ho, wo
// screenshot + profile/resume details dekh kar agent ko bataye kya
// bharna hai, agent fill kare; jo detail profile/resume me nahi sirf
// wahi user se puche."
//
// Guardrails (code me):
// - Gemini sirf diye gaye facts me se value chun sakta hai; value
//   kisi fact se exact match na kare to reject - invent kabhi nahi.
// - Options hon to value exact option ho, aur wo option kisi fact
//   se backed ho (Yes/No bhi fact se hi).
// - Label sirf original label ya page par visible exact candidate.
// - Caller facts minimize karta hai: email/phone sirf contact field
//   par, gender/disability/veteran sirf jab label wahi puche,
//   resume text se email/phone redact. Protected field
//   (captcha/OTP/password/login) caller pehle hi rokta hai.
export interface FieldUnderstanding {
  label: string
  value: string
  factKey: string
}

const normText = (v: string) =>
  v.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()

export function fieldUnderstandingPrompt(input: {
  jobTitle: string; company: string; label: string; fieldType: string
  options?: readonly string[]; candidates: readonly string[]
  facts: Record<string, string>
}): string {
  return [
    "You are helping an automated agent applying to a job on a company board.",
    "MODE 2 - ANSWER THE QUESTION FROM CANDIDATE DATA: read the screenshot, understand what this field asks, then tell the agent exactly which candidate fact goes in it and what to fill or select. You do not navigate or click in this mode.",
    FORM_FILL_PLAYBOOK,
    `Job: ${input.jobTitle}${input.company ? " at " + input.company : ""}.`,
    "The agent could not tell what this form field asks, or which candidate detail belongs in it.",
    "Conditional fields count: a field may exist only because an earlier answer revealed it (Passport Status = Have Passport reveals Passport Expiry Date; willing to relocate reveals visa type). Understand it from the screenshot and the fields around it, then match it to the facts.",
    "A label that reads like a spinner caption (Loading) or a phone dial code ((+1)) is not the question - find the real field beside it in the screenshot (usually the phone/mobile box) and name that.",
    "Look at the attached screenshot: find this field on the form and understand what it asks (for example first name, current city, willing to relocate, passport status, current salary).",
    `Field label as read by the agent: ${JSON.stringify(input.label)} (type ${input.fieldType}` +
      (input.options?.length ? `, options ${JSON.stringify(input.options)}` : "") + ").",
    "Then pick the value ONLY from the candidate facts below. Copy the fact value exactly; never invent, estimate or rephrase a fact.",
    "If the facts do not contain what this field asks, return value null - the user will be asked. Do not guess.",
    'Reply ONLY JSON {"label":string,"value":string|null,"factKey":string}.',
    "label must be the field label above or EXACTLY one candidate label below, copied verbatim.",
    "factKey must be the key of the fact you copied the value from.",
    input.options?.length
      ? "value must be EXACTLY one of the options, and that option must match the fact you picked."
      : "value must be copied exactly from the fact named by factKey.",
    `CANDIDATE LABELS: ${JSON.stringify(input.candidates)}`,
    `CANDIDATE FACTS: ${JSON.stringify(input.facts)}`,
  ].join("\n")
}

export function validateFieldUnderstanding(raw: unknown, input: {
  label: string; options?: readonly string[]
  candidates: readonly string[]; facts: Record<string, string>
}): FieldUnderstanding | null {
  if (!raw || typeof raw !== "object") return null
  const r = raw as { label?: unknown; value?: unknown; factKey?: unknown }
  const value = typeof r.value === "string" ? r.value.trim() : ""
  const factKey = typeof r.factKey === "string" ? r.factKey.trim() : ""
  if (!value || !factKey) return null
  const fact = input.facts[factKey]
  if (typeof fact !== "string" || !fact.trim()) return null
  // Value grounded: copied from the named fact, or an exact board
  // option that the named fact backs. Anything else is invention.
  let grounded = ""
  if (normText(fact) === normText(value)) grounded = fact.trim()
  // A value copied out of a resume/summary line is still grounded in
  // provided text (employer, college, project names live inside lines).
  else if (/^(resume|summary|education|skills)/.test(factKey) &&
      normText(value).length >= 3 && normText(fact).includes(normText(value)))
    grounded = value
  else if (input.options?.length) {
    const option = input.options.find(o => o === value) ??
      input.options.find(o => normText(o) === normText(value))
    if (option && normText(option) === normText(fact)) grounded = option
    // Board wording differs from fact wording ("Have Passport" vs
    // fact "Yes"): accept only when the fact is a plain Yes/No and
    // the option clearly carries that meaning.
    else if (option && /^(yes|no)$/i.test(fact.trim()) &&
        new RegExp(`\\b${fact.trim()}\\b`, "i").test(option)) grounded = option
  }
  if (!grounded) return null
  const wantedLabel = typeof r.label === "string" ? r.label.trim() : ""
  const label = [input.label, ...input.candidates]
    .find(c => c === wantedLabel) ??
    [input.label, ...input.candidates]
      .find(c => normText(c) === normText(wantedLabel)) ?? input.label
  if (/(?:rec[_-]?form|field|input|question)[_-]?\d{4,}|\d{6,}/i.test(label) &&
      label !== input.label) return null
  if (/captcha|password|\botp\b|security code|verification code/i.test(label))
    return null
  // "(+1) Loading" is never a question label (Sisco, 2 Jan 2027).
  if (/^\(?\+?\d{0,4}\)?\s*(?:loading|please wait|processing|uploading)[.…]*$/i.test(label.trim()))
    return null
  return { label, value: grounded.slice(0, 2000), factKey }
}

export async function geminiFieldUnderstanding(input: {
  jobTitle: string; company: string; label: string; fieldType: string
  options?: readonly string[]; candidates: readonly string[]
  facts: Record<string, string>; screenshotJpeg: Buffer
  onStatus?: (status: GeminiStatus) => void
}, fetchFn: typeof fetch = fetch): Promise<FieldUnderstanding | null> {
  if (!Object.keys(input.facts).length) return null
  const raw = await geminiGenerate([
    { text: fieldUnderstandingPrompt(input) },
    { inline_data: { mime_type: "image/jpeg",
        data: input.screenshotJpeg.toString("base64") } },
  ], fetchFn, input.onStatus)
  if (!raw) return null
  try { return validateFieldUnderstanding(JSON.parse(raw), input) }
  catch { return null }
}

// Visible label-like texts on the page (shared by label recovery and
// field understanding so Gemini only ever picks a real label).
export async function visibleLabelCandidates(page: Page):
    Promise<{ candidates: string[]; text: string } | null> {
  return page.evaluate(() => {
    const texts = Array.from(document.querySelectorAll(
      "label, legend, td, th, [class*='label' i], h1, h2, h3, h4"))
      .filter(el => { const r = el.getBoundingClientRect()
        const s = getComputedStyle(el)
        return r.width > 0 && r.height > 0 && s.display !== "none" &&
          s.visibility !== "hidden" && !el.querySelector("input, textarea, select") })
      .map(el => (el.textContent ?? "").replace(/\s+/g, " ")
        .replace(/[✱*]+\s*$/, "").trim())
      .filter(t => /[a-z]/i.test(t) && t.length >= 3 && t.length <= 80 &&
        !/(?:rec[_-]?form|field|input)[_-]?\d{4,}|\d{6,}/i.test(t))
    return { candidates: [...new Set(texts)].slice(0, 80),
      text: (document.body?.innerText ?? "").slice(0, 8000) }
  }).catch(() => null)
}

// Screenshot + label + minimized facts to Gemini; tracker gets the
// same screenshot and, on success, what Gemini understood. Returns
// null when Gemini cannot ground a value - caller then asks user.
export async function fieldUnderstanding(page: Page, input: {
  jobTitle: string; company: string; label: string; fieldType: string
  options?: readonly string[]; facts: Record<string, string>
  onEvent?: (step: string, label: string, detail: string, screenshot?: string) => void
  ask?: typeof geminiFieldUnderstanding
}): Promise<FieldUnderstanding | null> {
  const seen = await visibleLabelCandidates(page)
  if (!seen) return null
  if (/complete the captcha|solve the captcha/i.test(seen.text)) return null
  let shot = await page.screenshot({ type: "jpeg", quality: 45, scale: "css" })
    .catch(() => null)
  if (shot && shot.length > 450_000)
    shot = await page.screenshot({ type: "jpeg", quality: 18, scale: "css" })
      .catch(() => null)
  if (!shot) return null
  input.onEvent?.("screenshot", "Field samajh nahi aaya — Gemini dekh raha hai",
    "Agent ko samajh nahi aaya \"" + input.label.slice(0, 120) +
    "\" field kya mang raha hai. Ye screenshot Gemini ko bheja gaya hai; Gemini profile/resume details dekh kar agent ko batayega kya bharna hai. Jo detail profile/resume me nahi hogi, sirf wahi tumse puchenge.",
    "data:image/jpeg;base64," + shot.toString("base64"))
  const got = await (input.ask ?? geminiFieldUnderstanding)({
    jobTitle: input.jobTitle, company: input.company, label: input.label,
    fieldType: input.fieldType, options: input.options,
    candidates: seen.candidates, facts: input.facts, screenshotJpeg: shot,
    onStatus: status => input.onEvent?.("diagnostic", "Gemini API check", status.detail) })
  if (!got) input.onEvent?.("diagnostic", "Gemini field check",
    "Gemini could not ground a value for \"" + input.label.slice(0, 120) +
    "\" in your profile/resume (see Gemini API check above); only this missing detail will be asked.")
  if (got) input.onEvent?.("diagnostic", "Gemini ne field samjha",
    "Gemini screenshot dekh kar bola ye field \"" + got.label +
    "\" hai; jawab tumhare profile/resume (" + got.factKey + ") se bhara jayega.")
  return got
}

// User instruction -> Gemini (Mayank, 2 Jan 2027): "maine instruction
// di agent ko samajh nahi aa raha fields, usko batao kidhar click
// karna hai aur kidhar kya jawab dena hai mera profile/resume dekh
// kar - usne wapas same screenshot bhej diya, matlab kuch kiya hi
// nahi". The old path only keyword-classified the instruction; it
// never reached Gemini with the screenshot/profile and never acted.
// Now: screenshot + the user's exact instruction + field list +
// profile/resume facts go to Gemini; Gemini replies with a plan
// (which field gets which fact, any safe click); the tracker shows
// Gemini's reply; the agent fills exactly that plan.
// Guardrails: fills only for fields on the form, values grounded in
// facts (exact copy or exact option backed by a fact), clicks only
// exact visible labels and never captcha/verify/OTP/login/submit.
export interface InstructionPlan {
  reply: string
  fills: { field: string; value: string; factKey: string }[]
  clicks: string[]
}

export function instructionPlanPrompt(input: {
  jobTitle: string; company: string; instruction: string
  fields: readonly { text: string; type: string; options?: readonly string[] }[]
  facts: Record<string, string>; labels: readonly string[]
}): string {
  return [
    "You are helping an automated agent applying to a job on a company board.",
    "The USER gave this instruction because the agent was not understanding the form fields. Read the screenshot, the field list and the candidate facts, then tell the agent exactly where to click and what answer goes in which field, from the candidate profile/resume.",
    `Job: ${input.jobTitle}${input.company ? " at " + input.company : ""}.`,
    `USER INSTRUCTION: ${JSON.stringify(input.instruction)}`,
    FORM_FILL_PLAYBOOK,
    'Reply ONLY JSON {"reply":string,"fills":[{"field":string,"value":string,"factKey":string}],"clicks":[string]}.',
    "reply: one or two short sentences to the user saying what you understood and what the agent will now do, grounded in the screenshot.",
    "fills: one entry per field you can answer. field must be EXACTLY one field text from the list below. value must be copied exactly from the fact named by factKey, or be EXACTLY one of that field's options backed by that fact. Never invent a value; leave fields you cannot ground out of fills.",
    "Conditional fields count: Passport Status = No Passport means Passport Expiry Date needs nothing; Have Passport reveals an expiry field that needs the passportExpiry fact.",
    "A spinner caption (Loading) or dial code ((+1)) is never a field or a question.",
    "clicks: only exact visible clickable labels below, only if a click is needed to open/advance the form. NEVER captcha, verify, OTP/security-code, password, login, payment or submit.",
    `FIELDS: ${JSON.stringify(input.fields)}`,
    `CANDIDATE FACTS: ${JSON.stringify(input.facts)}`,
    `VISIBLE CLICKABLE LABELS: ${JSON.stringify(input.labels)}`,
  ].join("\n")
}

export function validateInstructionPlan(raw: unknown, input: {
  fields: readonly { text: string; type: string; options?: readonly string[] }[]
  facts: Record<string, string>; labels: readonly string[]
}): InstructionPlan | null {
  if (!raw || typeof raw !== "object") return null
  const r = raw as { reply?: unknown; fills?: unknown; clicks?: unknown }
  const reply = typeof r.reply === "string" ? r.reply.trim().slice(0, 500) : ""
  const fills: InstructionPlan["fills"] = []
  if (Array.isArray(r.fills)) for (const item of r.fills.slice(0, 40)) {
    if (!item || typeof item !== "object") continue
    const f = item as { field?: unknown; value?: unknown; factKey?: unknown }
    const fieldText = typeof f.field === "string" ? f.field.trim() : ""
    const value = typeof f.value === "string" ? f.value.trim() : ""
    const factKey = typeof f.factKey === "string" ? f.factKey.trim() : ""
    const field = input.fields.find(x => x.text === fieldText) ??
      input.fields.find(x => normText(x.text) === normText(fieldText))
    const fact = input.facts[factKey]
    if (!field || !value || typeof fact !== "string" || !fact.trim()) continue
    if (/captcha|password|\botp\b|security code|verification code/i.test(field.text)) continue
    let grounded = ""
    if (normText(fact) === normText(value)) grounded = fact.trim()
    else if (/^(resume|summary|education|skills)/.test(factKey) &&
        normText(value).length >= 3 && normText(fact).includes(normText(value)))
      grounded = value
    else if (field.options?.length) {
      const option = field.options.find(o => o === value) ??
        field.options.find(o => normText(o) === normText(value))
      if (option && (normText(option) === normText(fact) ||
          (/^(yes|no)$/i.test(fact.trim()) &&
            new RegExp(`\\b${fact.trim()}\\b`, "i").test(option)) ||
          (/^(no passport|have passport)$/i.test(fact.trim()) &&
            normText(option) === normText(fact))))
        grounded = option
    }
    // Consent checkbox: fact Yes picks the sole statement option.
    if (!grounded && field.type === "checkbox" && field.options?.length === 1 &&
        /^(yes|true|agree)$/i.test(fact.trim()) &&
        (normText(value) === normText(field.options[0]!) || /^(yes|true|agree)$/i.test(value)))
      grounded = field.options[0]!
    // Shape guard: a grounded value can still belong to another
    // field ("No Passport" inside Current Salary, live screenshot).
    if (/salary|ctc|compensation/i.test(field.text) && !/\d/.test(grounded)) grounded = ""
    if (/passport/i.test(field.text) && /(expir|valid)/i.test(field.text) &&
        !/\d{4}|\d{1,2}[/-]\d{1,2}/.test(grounded)) grounded = ""
    // "Current Location *" - the required star broke the anchored
    // regex live, phone landed in location again (2 Jan 2027).
    if (/(?:location|city|address)/i.test(field.text) &&
        /^\+?[\d\s-]{7,}$/.test(grounded)) grounded = ""
    if (grounded && !fills.some(x => x.field === field.text))
      fills.push({ field: field.text, value: grounded.slice(0, 2000), factKey })
  }
  const clicks: string[] = []
  if (Array.isArray(r.clicks)) for (const c of r.clicks.slice(0, 3)) {
    if (typeof c !== "string" || FORBIDDEN_LABEL.test(c)) continue
    const hit = input.labels.find(l => l === c.trim()) ??
      input.labels.find(l => normText(l) === normText(c))
    if (hit && !FORBIDDEN_LABEL.test(hit) && !clicks.includes(hit)) clicks.push(hit)
  }
  if (!reply && !fills.length && !clicks.length) return null
  return { reply, fills, clicks }
}

export async function geminiInstructionPlan(input: {
  jobTitle: string; company: string; instruction: string
  fields: readonly { text: string; type: string; options?: readonly string[] }[]
  facts: Record<string, string>; labels: readonly string[]
  screenshotJpeg: Buffer
  onStatus?: (status: GeminiStatus) => void
}, fetchFn: typeof fetch = fetch): Promise<InstructionPlan | null> {
  const raw = await geminiGenerate([
    { text: instructionPlanPrompt(input) },
    { inline_data: { mime_type: "image/jpeg",
        data: input.screenshotJpeg.toString("base64") } },
  ], fetchFn, input.onStatus)
  if (!raw) return null
  try { return validateInstructionPlan(JSON.parse(raw), input) }
  catch { return null }
}

// Screenshot + instruction + facts to Gemini on the live page; the
// tracker gets the screenshot, the API status (key/limit/model) and
// Gemini's actual reply - proof the question reached Gemini and
// whether it answered (2 Jan 2027: "sawal Gemini tak pahuch raha
// hai ya nahi, proof do").
export async function instructionGemini(page: Page, input: {
  jobTitle: string; company: string; instruction: string
  fields: readonly { text: string; type: string; options?: readonly string[] }[]
  facts: Record<string, string>
  onEvent?: (step: string, label: string, detail: string, screenshot?: string) => void
  ask?: typeof geminiInstructionPlan
}): Promise<InstructionPlan | null> {
  const labels = await page.evaluate(() => {
    const els = Array.from(document.querySelectorAll(
      "button, a, [role=button], input[type=button], input[type=submit]"))
      .filter(el => { const r = el.getBoundingClientRect()
        return r.width > 0 && r.height > 0 &&
          !(el as HTMLButtonElement).disabled })
    const label = (el: Element) => (((el as HTMLElement).innerText ||
        (el as HTMLInputElement).value || el.getAttribute("aria-label") ||
        el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 80))
    return [...new Set(els.map(label).filter(Boolean))].slice(0, 60)
  }).catch(() => [] as string[])
  let shot = await page.screenshot({ type: "jpeg", quality: 45, scale: "css" })
    .catch(() => null)
  if (shot && shot.length > 450_000)
    shot = await page.screenshot({ type: "jpeg", quality: 18, scale: "css" })
      .catch(() => null)
  if (!shot) {
    input.onEvent?.("diagnostic", "Gemini instruction check",
      "Screenshot nahi ban paya, isliye tumhari instruction Gemini ko nahi gayi.")
    return null
  }
  input.onEvent?.("screenshot", "Tumhari instruction Gemini ko gayi",
    "Instruction: \"" + input.instruction.slice(0, 300) +
    "\" · Ye screenshot + form ke fields + tumhara profile/resume Gemini ko bheja gaya hai. Gemini agent ko batayega kidhar click karna hai aur kidhar kya jawab dena hai.",
    "data:image/jpeg;base64," + shot.toString("base64"))
  let status = ""
  const plan = await (input.ask ?? geminiInstructionPlan)({
    jobTitle: input.jobTitle, company: input.company,
    instruction: input.instruction, fields: input.fields,
    facts: input.facts, labels, screenshotJpeg: shot,
    onStatus: s => { status = s.detail
      input.onEvent?.("diagnostic", "Gemini API check", s.detail) } })
  if (!plan) {
    input.onEvent?.("diagnostic", "Gemini ka jawab nahi aaya",
      "Tumhari instruction Gemini ko bheji gayi thi lekin jawab nahi aaya" +
      (status ? " — " + status : ".") +
      " Agent profile/saved answers se hi aage badhega.")
    return null
  }
  input.onEvent?.("diagnostic", "Gemini ka jawab",
    (plan.reply || "Gemini ne plan bheja.") +
    (plan.fills.length
      ? "\nAgent ab ye bharega: " + plan.fills.map(f =>
          f.field + " = " + f.value.slice(0, 60) + " (" + f.factKey + ")").join("; ")
      : "\nGemini ne koi field bharne ko nahi kaha.") +
    (plan.clicks.length ? "\nClick: " + plan.clicks.join(", ") : ""))
  return plan
}
