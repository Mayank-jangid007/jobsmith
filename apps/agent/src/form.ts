import type { FormQuestion } from "@jobsmith/answers"
import type { Pending } from "@jobsmith/core/tracker"

interface Field extends FormQuestion {
  index: number
  type: string
  required: boolean
  name?: string
  id?: string
  // Custom div controls (role=radio/checkbox/switch, contenteditable
  // rich text) have no native input to check()/fill(); the filler
  // clicks/types on the element itself.
  custom?: boolean
  // File input accept list, so planning can pause exactly when the
  // provided resume/cover file type is not accepted instead of
  // uploading and failing registration.
  accept?: string
}

export interface Form {
  action: string
  fields: Field[]
  // No submit control identified at preflight. Filling still proceeds:
  // boards render/enable the button late (Lever Hevo live, 30 Dec 2026:
  // blue SUBMIT APPLICATION visible in the screenshot, fields blank,
  // run paused "Identify the application submit button" before filling
  // anything). The final pre-click inspection re-checks; only if it is
  // still missing after filling does the run pause with that reason.
  submitMissing?: boolean
  // Multi-step wizard: no submit yet, but a visible Next/Continue
  // button. Prepare fills this step, clicks Next, and plans the next
  // step on the same page instead of pausing "identify submit".
  nextStep?: boolean
}

type Inspection =
  // values = what the DOM currently shows per field (identity order of
  // form.fields), so the agent can emit a pre-submit check listing exactly
  // what is on the form before clicking submit.
  | { kind: "ready"; form: Form; values: string[];
      // Files the board UI shows as uploaded, by field label. Greenhouse
      // removes the file input from the DOM while/after uploading to S3
      // and shows a filename chip in its place, so the field itself is
      // gone from form.fields - without this map a registered upload
      // read as blank and the run paused "did not register" (Tailscale
      // live, 30 Dec 2026). uploading = labels still showing a progress
      // bar with no filename yet.
      uploads: Record<string, string>; uploading: string[] }
  | { kind: "paused"; pending: Pending }
  | { kind: "clicked" }
  // Final check passed, submit tagged data-jobsmith-submit for a REAL
  // Playwright click. Synthetic el.click() is untrusted (isTrusted
  // false); Lever's JS btn-submit handler (invisible-captcha execute +
  // submit) can ignore it - Hevo live 30 Dec 2026: resume + 9/11
  // filled, question answered, pre-submit 10/10, "submit clicked", no
  // submit request captured, form still open, Unconfirmed.
  | { kind: "readyToSubmit"; submitText: string }

// Serialized by Playwright. Keep the final DOM check and click in one browser task.
export function inspect(expected: { url: string; form?: Form; values?: string[]; click?: boolean; allowCaptcha?: boolean }): Inspection {
  const pause = (pending: Pending): Inspection => ({ kind: "paused", pending })
  const review = (text: string) => pause({ kind: "review", text })
  // Only pause for a VISIBLE captcha challenge. Boards (Lever Hevo live,
  // 30 Dec 2026: empty form in the screenshot, CAPTCHA pause one second
  // after page check, nothing filled or submitted) embed invisible
  // reCAPTCHA/hCaptcha/Turnstile: a sitekey element, a 0x0 iframe, a
  // hidden response textarea and a floating badge/footer. None of that
  // is a challenge the user can see or act on - it resolves itself on
  // submit, and if the board then rejects the submit with a CAPTCHA
  // error that post-submit response is the captcha pause. A widget
  // container/sitekey by itself therefore never pauses, however it is
  // sized: only a rendered, on-page challenge (sized captcha iframe,
  // visible robot checkbox/control, visible captcha input, or visible
  // challenge text) does.
  const shown = (element: Element, minWidth = 1, minHeight = 1): boolean => {
    const rect = element.getBoundingClientRect()
    if (rect.width < minWidth || rect.height < minHeight) return false
    // Horizontally off-page (the -9999px hiding trick) is not shown.
    // Below-the-fold is fine: the user can scroll to a real challenge.
    if (rect.right <= 0 || rect.left >= document.documentElement.clientWidth) return false
    let node: Element | null = element
    while (node) {
      if (node.hasAttribute("hidden") || node.getAttribute("aria-hidden") === "true") return false
      const style = getComputedStyle(node)
      if (style.display === "none" || style.visibility === "hidden" ||
          style.visibility === "collapse" || Number(style.opacity) === 0) return false
      node = node.parentElement
    }
    return true
  }
  const captchaFrame = (element: Element): boolean =>
    element.tagName === "IFRAME" &&
    /captcha|recaptcha|hcaptcha|turnstile|challenges\.cloudflare/i.test(
      (element.getAttribute("src") ?? "") + " " + (element.getAttribute("title") ?? "")) &&
    // Checkbox widgets render ~300x65-78; invisible ones are 0x0 (or a
    // few px). A sized, shown frame is the challenge itself.
    shown(element, 150, 40)
  const visibleChallenge = (element: Element): boolean => {
    if (element.getAttribute("data-size") === "invisible") return false
    if ((element as HTMLInputElement).type === "hidden") return false
    // The reCAPTCHA badge and hidden response/token fields are not a
    // challenge the user can act on.
    if (/g-recaptcha-response|h-captcha-response|cf-turnstile-response/i.test(
      element.getAttribute("name") ?? "")) return false
    if (element.closest(".grecaptcha-badge")) return false
    if (element.tagName === "IFRAME") return captchaFrame(element)
    // A visible captcha answer input is a real challenge.
    if (element.tagName === "INPUT" &&
        /captcha/i.test((element.getAttribute("name") ?? "") + " " +
          (element.id ?? "") + " " + (element.getAttribute("aria-label") ?? "")))
      return shown(element, 40, 15)
    // Container/wrapper: pause only for what actually rendered inside
    // it - a sized captcha frame or a visible robot checkbox/control.
    // The empty/invisible widget Lever embeds renders neither.
    if (Array.from(element.querySelectorAll("iframe")).some(captchaFrame)) return true
    return Array.from(element.querySelectorAll('input[type="checkbox"], button')).some(control =>
      shown(control, 10, 10) &&
      /not a robot|verify (?:that )?you(?:'re| are) human|captcha/i.test(
        (control.getAttribute("aria-label") ?? "") + " " +
        (control.closest("label")?.textContent ?? "") + " " +
        (control.textContent ?? "")))
  }
  const captchaElements = Array.from(document.querySelectorAll(
    '[data-sitekey], [class*="captcha" i], [id*="captcha" i], iframe[src*="captcha" i], iframe[title*="captcha" i], iframe[src*="recaptcha" i], iframe[title*="recaptcha" i], iframe[src*="hcaptcha" i], iframe[title*="hcaptcha" i], iframe[src*="turnstile" i], iframe[src*="challenges.cloudflare" i], [name*="captcha" i], .cf-turnstile, .g-recaptcha, .h-captcha'))
  // Visible challenge text only: a shown text node asking the user to
  // verify. The invisible-captcha footer/badge ("protected by
  // reCAPTCHA", Privacy/Terms), script/style text and visually hidden
  // (opacity/off-page/aria-hidden) text never pause.
  const challengeText = (() => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    let node: Node | null
    while ((node = walker.nextNode())) {
      const parent = node.parentElement
      const text = (node.textContent ?? "").trim()
      if (!parent || !text || parent.closest(".grecaptcha-badge, script, style, noscript")) continue
      if (/protected by (?:re)?captcha/i.test(text)) continue
      if (!/verify (?:that )?you(?:'re| are) human|not a robot|complete the captcha|solve the captcha|enter the captcha|i'?m not a robot|^\s*captcha\s*(?:required)?\s*$/i.test(text)) continue
      if (shown(parent)) return true
    }
    return false
  })()
  // allowCaptcha stays false in production (30 Dec 2026): a visible
  // challenge stops the agent at once; the tracker shows the captcha
  // screenshot plus the filled-form link for the user to finish.
  if (!expected.allowCaptcha && (challengeText || captchaElements.some(visibleChallenge))) {
    return pause({ kind: "captcha", text: "Complete the CAPTCHA on the company board." })
  }
  // Login/OTP pause only on a visible credential control or an explicit
  // prompt. A "Sign in" nav link, footer text or a hidden honeypot field on
  // an otherwise open application form must not pause the run.
  // shown() also rejects opacity-0 / aria-hidden / off-page controls:
  // a hidden login modal or honeypot password field in the DOM must
  // not pause an otherwise open application form (audit, 30 Dec 2026).
  const visibleControl = (selector: string) =>
    Array.from(document.querySelectorAll(selector)).some(el => shown(el, 20, 10))
  const visibleOtpText = (() => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    let node: Node | null
    while ((node = walker.nextNode())) {
      const parent = node.parentElement
      const value = (node.textContent ?? "").trim()
      if (!parent || !value || parent.closest("script, style, noscript")) continue
      if (/enter (?:the )?(?:\d+-character )?(?:otp|one[- ]time|security|verification|authentication) code|(?:security|verification) code was sent/i.test(value) &&
          shown(parent)) return true
    }
    return false
  })()
  if (visibleControl('input[autocomplete="one-time-code"], input[name*="otp" i], input[id*="otp" i], input[aria-label*="verification code" i], input[aria-label*="security code" i], input[aria-label*="one-time" i]') ||
      visibleOtpText) {
    // Greenhouse emailed security code (1 Jan 2027 screenshot): the
    // board says "enter the 8-character code to confirm you're a
    // human" - that is a security-code step, NOT a CAPTCHA. Name it
    // exactly so the tracker shows a code field, never a CAPTCHA box.
    return pause({ kind: "otp", text:
      "The board sent a security code to your email. Enter that code in the tracker field and the agent will fill it on this same page and submit. Nothing is submitted until the code is entered." })
  }
  if (visibleControl('input[type="password"], input[autocomplete*="password"]')) {
    // Login/signup wall (Mayank, 30 Dec 2026): some boards demand an
    // account before the application form. Say exactly which wall it is
    // - login, signup, or both options - so the tracker can ask the
    // user which one they want. The agent never asks for, receives or
    // stores the id/password: credentials go only on the official form,
    // and a login in the user's browser does not transfer to the agent
    // session, so resuming would only loop back to this wall.
    const passwordFields = Array.from(document.querySelectorAll(
      'input[type="password"], input[autocomplete*="password"]'))
    const wallText = Array.from(document.querySelectorAll("button, a, h1, h2, h3, label"))
      .map(el => el.textContent ?? "").join(" ")
    const signup = passwordFields.some(el =>
        /new-password/i.test(el.getAttribute("autocomplete") ?? "") ||
        /confirm|repeat|re-?enter/i.test(
          (el.getAttribute("name") ?? "") + " " + (el.id ?? "") + " " +
          (el.getAttribute("aria-label") ?? "") + " " + (el.getAttribute("placeholder") ?? ""))) ||
      /create (?:an |your )?account|sign ?up|register|new user|don'?t have an account|no account/i.test(wallText)
    const login = passwordFields.some(el =>
        /current-password/i.test(el.getAttribute("autocomplete") ?? "")) ||
      /sign ?in|log ?in|already have an account|forgot (?:your )?password|welcome back/i.test(wallText)
    const wall = signup && login ? "login or signup — both options are available"
      : signup ? "signup (a new account is required)"
      : "login (an existing account is required)"
    return pause({ kind: "login", text:
      `The board asks for ${wall} first; the application form opens after that. ` +
      "The application was not submitted. Choose login or signup on the official form — " +
      "enter your id/password only on the official form; the agent will never ask for your password." })
  }

  // Closed / already-applied pages have no form; a generic "no form
  // found" pause invites a retry that can never work or duplicates.
  const pageText = document.body?.innerText ?? ""
  if (/position (?:has been |is )?filled|no longer accepting (?:applications|candidates)|applications? (?:are )?closed|this job (?:posting )?(?:has expired|is no longer available)|job (?:has )?expired/i.test(pageText))
    return review("This job is closed or the position is filled on the company board. Nothing was submitted; do not retry this job.")
  if (/you (?:have )?already applied|already submitted (?:an|your) application|application already (?:exists|submitted|received)/i.test(pageText))
    return review("The board says you already applied to this job. Nothing was submitted again; do not reapply.")
  // Exact stop-states instead of a generic no-form pause the user
  // cannot act on (edge sweep, 1 Jan 2027). Each names what happened,
  // that nothing was submitted, and the one next step; the tracker
  // always offers Retry agent + an instruction field beside these.
  if (/session (?:has )?(?:timed out|expired)|your session (?:has )?expired|page (?:has )?expired,? (?:please )?(?:refresh|reload)/i.test(pageText))
    return review("The board session timed out before the form could be filled. Nothing was submitted. Press Retry agent and it will open a fresh session.")
  if (/too many requests|rate limit(?:ed)?|slow down|try again in (?:a )?(?:few|\d+) (?:minutes|seconds)/i.test(pageText))
    return review("The board rate-limited the agent (too many requests). Nothing was submitted. Wait a few minutes, then press Retry agent.")
  if (/email (?:address )?(?:is )?already (?:registered|in use|exists)|account (?:with this email )?already exists/i.test(pageText))
    return review("The board says an account with this email already exists, so it wants a login instead of a new application. Nothing was submitted. Log in on the official form, or add an instruction and retry.")
  if (/file (?:is )?too (?:large|big)|exceeds? (?:the )?(?:maximum )?(?:file )?size|file type not (?:allowed|supported)|invalid file (?:type|format)|only (?:pdf|docx?) files? (?:are )?allowed/i.test(pageText))
    return review("The board rejected the uploaded file (size or type). Nothing was submitted. Upload a smaller PDF resume in your profile, then press Retry agent.")
  // Boards redirect (trailing slash, Lever posting -> /apply); compare the
  // normalized path, not the exact href.
  const normalize = (href: string) => {
    const parsed = new URL(href)
    return parsed.origin + parsed.pathname.replace(/\/+$/, "")
  }
  if (normalize(location.href) !== normalize(expected.url)) {
    return review("Review the application page. The form page did not load as expected.")
  }
  // Lever/Greenhouse pages carry extra forms (search, LinkedIn apply, EEO).
  // Pick the application form: the one with an email/resume field and the
  // most controls, instead of requiring exactly one form on the page.
  // Newsletter / job-alert / search boxes are NOT the application
  // (31 Dec 2026 screenshot: "LATEST JOBS - Receive an email every
  // week" + Subscribe in the footer was picked as the form because it
  // held the only email input, the agent typed the candidate email
  // there and the board said "Invalid email address" - while the real
  // form sat behind an "Apply again" button above). A form whose own
  // wording/button says subscribe/newsletter/job alerts/search, with
  // no resume file and no name field, can never be the application.
  const nonApplication = (candidate: HTMLFormElement) => {
    const text = (candidate.textContent ?? "").replace(/\s+/g, " ")
    const identity = candidate.id + " " + candidate.className + " " +
      (candidate.getAttribute("action") ?? "")
    const buttons = Array.from(candidate.querySelectorAll("button, input[type=submit]"))
      .map(el => ((el as HTMLElement).innerText || (el as HTMLInputElement).value || "").trim())
    const decoy = /newsletter|subscribe|job alerts?|latest jobs|email (?:me|alerts)|search jobs/i
      .test(text + " " + identity) ||
      buttons.some(b => /^(?:subscribe|sign up for (?:job )?alerts|search)$/i.test(b))
    const real = !!candidate.querySelector('input[type="file"]') ||
      /application-form|apply/i.test(identity)
    return decoy && !real
  }
  const score = (candidate: HTMLFormElement) => {
    if (nonApplication(candidate)) return -100
    // A display:none form is not the form on screen: boards keep the
    // real application hidden behind Apply/Apply again, and keep the
    // previous step's form hidden in a multi-step flow. Picking the
    // hidden one planned a resume upload into an invisible form
    // instead of following the Apply button (Task 96).
    const rect = candidate.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return -50
    const controls = Array.from(candidate.querySelectorAll("input, textarea, select, [contenteditable]:not([contenteditable=false]), [role=radio], [role=checkbox], [role=switch]"))
    let points = Math.min(controls.length, 8)
    if (candidate.querySelector('input[type="email"], input[name*="email" i], input[id*="email" i], input[autocomplete="email"], input[placeholder*="email" i], input[aria-label*="email" i]')) points += 6
    if (candidate.querySelector('input[type="file"]')) points += 6
    if (/application-form|apply/i.test(candidate.id + " " + candidate.className)) points += 4
    return points
  }
  const forms = Array.from(document.forms).sort((a, b) => score(b) - score(a))
  let form = forms[0]
  // Ashby (jobs.ashbyhq.com) is a React SPA: the application is rendered as
  // divs with no <form> element at all, so document.forms is empty even
  // though a live form is on screen. Fall back to the page itself when it
  // clearly holds an application (email + resume/name controls).
  const decoyBox = (el: Element) => !!el.closest(
    "footer, header, nav, [class*='newsletter' i], [id*='newsletter' i], " +
    "[class*='subscribe' i], [id*='subscribe' i], [class*='job-alert' i], [id*='job-alert' i]")
  const pageControls = Array.from(document.querySelectorAll(
    "input, textarea, select, [contenteditable]:not([contenteditable=false]), [role=radio], [role=checkbox], [role=switch]"))
    .filter(el => !decoyBox(el))
  const ashbyLike = /ashbyhq\.com$/i.test(location.hostname) ||
    !!document.querySelector('[class*="ashby" i], [data-testid*="application" i]')
  if ((!form || score(form) < 6) && pageControls.length >= 3 &&
      pageControls.some(el => { const r = el.getBoundingClientRect()
        return r.width > 0 && r.height > 0 &&
          el.matches('input[type="email"], input[name*="email" i], input[id*="email" i], input[autocomplete="email"], input[placeholder*="email" i], input[aria-label*="email" i]') }) &&
      (ashbyLike || pageControls.some(el => el.matches('input[type="file"]')))) {
    form = document.body as unknown as HTMLFormElement
  }
  if (!form || (form !== (document.body as unknown) && (score(form) < 6 ||
      !form.querySelector('input[type="email"], input[name*="email" i], input[id*="email" i], input[autocomplete="email"], input[placeholder*="email" i], input[aria-label*="email" i], input[type="file"]')))) {
    return review("Review the application page. No application form was found.")
  }
  const synthetic = form === (document.body as unknown)
  // Shadow-DOM controls stay a review pause (Playwright locators here
  // cannot address them by the field index); contenteditable rich
  // text and role=radio/checkbox/switch are handled as fields below.
  if (!synthetic && Array.from(form.querySelectorAll("*")).some(element =>
        element.shadowRoot?.querySelector("input, textarea, select"))) {
    return review("Review embedded or custom application controls on the company board.")
  }
  // Submit control detection. Lever's real button is not reliably a
  // form-owned type=submit: it can be type=button (JS + invisible
  // captcha execute on click), sit outside the <form> element, or carry
  // its identity in id/class/data-qa ("btn-submit",
  // "template-btn-submit") rather than only its text. Searching only
  // form.elements for type=submit missed the visible blue
  // "SUBMIT APPLICATION" button on Hevo Lever (30 Dec 2026) and paused
  // with every field still blank. Rank every visible clickable on the
  // page by wording + identity + type + form ownership instead.
  const visibleEl = (el:Element) => { const r=el.getBoundingClientRect(), s=getComputedStyle(el); return r.width>0&&r.height>0&&s.display!=="none"&&s.visibility!=="hidden"&&Number(s.opacity)!==0&&!el.closest("[hidden]") }
  const submitText = (el:Element) => ((el as HTMLElement).innerText || (el as HTMLInputElement).value ||
    el.getAttribute("aria-label") || el.textContent || "").replace(/\s+/g," ").trim()
  const pool = Array.from(document.querySelectorAll(
    "button, input[type='submit'], input[type='button'], input[type='image'], [role='button'], a, " +
    "div[class*='submit' i], span[class*='submit' i], div[id*='submit' i], [data-qa*='submit' i]"))
  const soleFormSubmit = pool.filter(el =>
    (el as HTMLButtonElement).type === "submit" &&
    (synthetic || (el as HTMLButtonElement).form === form)).length === 1
  const scored = pool.flatMap((el, order) => {
    if (!visibleEl(el)) return []
    const owner = (el as HTMLButtonElement).form
    // A control owned by a different form (search, LinkedIn apply) is
    // never ours; an unowned button beside the form can be (Lever).
    if (!synthetic && owner && owner !== form) return []
    const text = submitText(el)
    if (/\bverify\b/i.test(text + " " + (el.getAttribute("aria-label") ?? ""))) return []
    if (/linkedin|indeed|google|facebook|search|save|draft|sign in|log in|subscribe|newsletter|job alerts?/i.test(text)) return []
    // Multi-step Next/Continue (often type=submit) is never the final
    // submit: clicking it as submit ended email-gate steps as a fake
    // submission attempt. It is handled as nextStep below.
    if (/^(?:next|continue|save (?:and|&) continue|continue application|continue to (?:next step|application)|next step|proceed|proceed to apply)$/i.test(text)) return []
    // A plain link only counts with submit identity or a same-page
    // target; an "Apply" nav link to another page is not a submitter.
    const identity = [el.id, el.className, el.getAttribute("data-qa"),
      el.getAttribute("name"), el.getAttribute("aria-label")].join(" ")
    if (el.tagName === "A") {
      const href = (el as HTMLAnchorElement).href
      const samePage = !href || href.split("#")[0] === location.href.split("#")[0]
      if (!samePage && !/submit/i.test(identity)) return []
    }
    let points = 0
    if (/^(?:submit(?: (?:your |my )?application)?|apply(?: now| again| for this (?:job|role|position))?|send(?: (?:my|your))? application|complete application|finish application|submit application now)$/i.test(text)) points += 100
    else if (/submit (?:your |my )?application/i.test(text)) points += 80
    else if (/\bsubmit\b/i.test(text)) points += 60
    else if (/apply (?:now|for this)/i.test(text)) points += 50
    else if (/\bapply\b/i.test(text)) points += 30
    if (/btn-submit|submit-application|application-submit|template-btn-submit/i.test(identity)) points += 70
    else if (/submit/i.test(identity)) points += 40
    if ((el as HTMLButtonElement).type === "submit") points += 20
    if (!synthetic && owner === form) points += 15
    if (soleFormSubmit && (el as HTMLButtonElement).type === "submit" &&
        (synthetic || owner === form)) points += 30
    // Disabled at preflight still identifies the button: filling the
    // form is often what enables it. The final click check refuses a
    // still-disabled button.
    if ((el as HTMLButtonElement).disabled) points -= 5
    return points >= 50 ? [{ el: el as HTMLElement, points, order }] : []
  })
  // Highest score wins; ties go to the later element (form footer).
  scored.sort((a, b) => b.points - a.points || b.order - a.order)
  const submit = scored[0]?.el
  // Multi-step wizard (audit, 30 Dec 2026): step 1 has Next/Continue,
  // no submit. That is not a missing submit button - prepare fills
  // this step, clicks Next, and plans the following step. Only the
  // final step's submit click can submit anything.
  const nextStep = !submit && pool.some(el => visibleEl(el) &&
    !((el as HTMLButtonElement).form && !synthetic &&
      (el as HTMLButtonElement).form !== form) &&
    /^(?:next|continue|save (?:and|&) continue|continue application|continue to (?:next step|application)|next step|proceed|proceed to apply)$/i
      .test(submitText(el)))
  if (!submit && expected.values)
    return review(nextStep
      ? "This is a multi-step form and the final submit step was not reached."
      : "Identify the application submit button on the company board.")
  const submitMissing = !submit
  const action = synthetic || !submit ? (synthetic ? location.href : form.action) :
    submit.hasAttribute("formaction") ? (submit as HTMLButtonElement).formAction : form.action
  if (new URL(action).origin !== location.origin ||
      (!synthetic && (form.target || (submit as HTMLButtonElement | undefined)?.formTarget))) {
    return review("Verify the application destination on the company board.")
  }

  const fields: Field[] = []
  const values: string[] = []
  const groups = new Map<string, Field>()
  // Native controls plus custom div controls boards actually use:
  // contenteditable rich text (cover letter) and role=radio/checkbox/
  // switch choice cards. Field.index counts this exact selector, and
  // the filler locates by the same selector, so indexes stay aligned.
  const controls = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
    "input, textarea, select, [contenteditable]:not([contenteditable=false]), " +
    "[role=radio], [role=checkbox], [role=switch]",
  )
  const clean = (value: string | null | undefined) =>
    value?.replace(/\s+/g, " ")
      // "(+1) Loading" (Sisco live, 2 Jan 2027): the phone country
      // selector's dial code plus a spinner caption became the field
      // label and then a tracker question nobody could understand.
      // Dial codes and board status words are never label text, at
      // either edge or alone.
      .replace(/\(\+\d{1,4}\)/g, " ")
      .replace(/^(?:loading|please wait|processing|uploading|analy[sz]ing)[.…]*\s+/i, " ")
      .replace(/\s+(?:loading|please wait|processing|uploading|analy[sz]ing)[.…]*$/i, " ")
      // Zoho placeholder option text ("-None-") rides along in the
      // container text and renamed First Name / dropdown fields, so
      // no profile or saved answer matched (1 Jan 2027 screenshot).
      .replace(/(?:^|\s)-?\s*none\s*-?(?=\s|$)/gi, " ")
      .replace(/[✱*]+\s*$/, "").trim() || undefined
  // A currency symbol alone ("₹" prefix box beside Zoho salary
  // inputs) is never a label/question: it became the tracker
  // question "₹" twice while Current/Expected Salary stayed empty.
  const hasWords = (value: string | undefined) => !!value && /[a-z0-9]/i.test(value)
  // Placeholder / prompt text ("Select...", "Choose an option") is never
  // the question. Robinhood's combobox container text was exactly
  // "Select...", so the field was named that, no saved answer matched
  // the real question, and the run died "Could not fill required
  // field: Select..." with no exact question or options shown.
  // Board status text ("Loading", spinner captions) is never a field
  // label: Zoho Sisco live (1 Jan 2027) the First Name input read as
  // "Loading", stayed empty, and the tracker asked "Loading" as a
  // question while the real label sat right above the box.
  const weakName = /^(?:attach|upload|choose file|browse|select file|field|input|answer|response|loading[.…]*|please wait[.…]*|processing[.…]*|uploading[.…]*|analy[sz]ing[.…]*|enter.*|type.*|select(?:\s+(?:an?\s+)?(?:option|one|value))?[.…]*|choose(?:\s+(?:an?\s+)?(?:option|one|value))?[.…]*|please (?:select|choose).*)$/i
  const stripWeak = (value: string | undefined) => {
    if (!value) return undefined
    const stripped = value
      .replace(/\b(?:please\s+)?(?:select|choose)(?:\s+(?:an?\s+)?(?:option|one|value))?\s*[.…]*\s*$/i, "")
      .trim()
    return stripped && !weakName.test(stripped) ? stripped : undefined
  }
  // Greenhouse react-select labels embed an emotion <style> tag; its CSS
  // text became the field label ("Phone — .remix-css-...{...}"), so no
  // saved/profile answer ever matched and the run paused on Phone.
  // Label text must never include style/script/control subtrees.
  const textOf = (el: Element | null | undefined) => {
    if (!el || el.matches("style, script")) return undefined
    const copy = el.cloneNode(true) as HTMLElement
    // Board validation errors render inside the label after a failed
    // submit; keeping them renamed the field ("Expected salaryPlease
    // enter a valid number") and the resubmit paused as a new question.
    // React-select's chosen value / placeholder inside the container is
    // the ANSWER, not the question: keeping it renamed the field to
    // "No, I need sponsorship" after a correct pick, so pre-submit
    // verify could not find the question and paused forever.
    copy.querySelectorAll("style, script, input, textarea, select, svg, " +
      "[class*='loading' i], [class*='spinner' i], [aria-busy='true'], " +
      '[role="alert"], [class*="error" i], [class*="invalid" i], ' +
      "[class*='singleValue' i], [class*='single-value' i], " +
      "[class*='multiValue' i], [class*='multi-value' i], " +
      "[class*='placeholder' i]").forEach(child => child.remove())
    return copy.textContent ?? undefined
  }
  for (const [index, control] of controls.entries()) {
    const role = control.getAttribute("role")
    const custom = !(control instanceof HTMLInputElement ||
      control instanceof HTMLTextAreaElement || control instanceof HTMLSelectElement)
    let type = custom
      ? role === "radio" ? "radio"
      : role === "checkbox" || role === "switch" ? "checkbox"
      : "richtext"
      : control.type
    if (type === "hidden" || type === "submit" || type === "button" || type === "reset") continue
    if (/g-recaptcha-response|h-captcha-response|cf-turnstile-response|captcha/i.test((control.name||"")+" "+control.id)) continue
    // React-select renders an aria-hidden dummy "requiredInput" beside
    // every combobox so browser validation fires. It is not a field:
    // treating it as one made "Phone — Country" fail to fill forever
    // (the real combobox beside it was never the failing control).
    if (control.getAttribute("aria-hidden") === "true" ||
        /requiredInput/.test(control.className || "")) continue
    const rect0 = control.getBoundingClientRect(), style0 = getComputedStyle(control)
    // Custom radio/checkbox boards hide the real input behind a styled
    // label; skipping it left required consent boxes forever unchecked
    // and submit silently blocked. Their label still names the field.
    // Ancestor-hidden too: boards park internal fields inside an
    // opacity-0 / display-none wrapper while the input itself looks
    // normal (Zoho Recruit internal fields, 1 Jan 2027).
    const ancestorHidden = (() => {
      let node: Element | null = control
      while (node) {
        if (node.hasAttribute("hidden") || node.getAttribute("aria-hidden") === "true") return true
        const style = getComputedStyle(node)
        if (style.display === "none" || style.visibility === "hidden" ||
            Number(style.opacity) === 0) return true
        node = node.parentElement
      }
      return false
    })()
    if ((rect0.width===0||rect0.height===0||ancestorHidden) &&
        type!=="file" && type!=="radio" && type!=="checkbox") continue
    // Honeypot / off-page trap fields: sized but parked at -9999px, or
    // named as a bot trap. Filling one marks the application as spam;
    // pausing to identify it blocks a real form (audit, 30 Dec 2026).
    if (type!=="file" && type!=="radio" && type!=="checkbox" &&
        (rect0.right <= 0 || rect0.left >= document.documentElement.clientWidth ||
         /honeypot|bot[-_ ]?trap|spam[-_ ]?trap|leave (?:this|it) (?:field )?blank|do not fill/i
           .test((control.name||"")+" "+control.id+" "+
             (control.getAttribute("aria-label")??"")))) continue
    if (control.getAttribute("role")==="combobox" || control.getAttribute("aria-haspopup")==="listbox") type="combobox"
    // Newsletter/subscribe/search decoy controls are never application
    // fields, even inside a synthetic body-wide form (footer email box).
    if (synthetic && decoyBox(control)) continue
    if (type === "search") continue
    // Controls in other forms (search, LinkedIn apply) are not ours.
    if (!synthetic && !custom && control.form !== form) continue
    if (!synthetic && custom && !form.contains(control)) continue
    const labels = Array.from(control.labels ?? []).map(label => textOf(label)?.trim())
    const labelledBy = control.getAttribute("aria-labelledby")?.split(/\s+/)
      .map(id => textOf(document.getElementById(id))).join(" ")
    // Lever renders labels as plain divs (.application-label), not <label>.
    const block = control.closest("li, .application-question, .field") ?? control.closest("div")
    const blockLabel = textOf(block?.querySelector(".application-label, [class*='label' i]"))
    // Zoho Recruit (1 Jan 2027 live): fields carry internal names
    // like rec_form_696108000000063542 and the real label sits in a
    // table cell / plain div, not a <label>. The internal id became
    // the "question" ("rec form 696108...") for First Name, Last
    // Name, Email, Mobile and Current Location, so the agent paused
    // asking ids while the whole form stayed empty. An internal id
    // is never a label or a question.
    const internalId = (value: string | null | undefined) => !!value &&
      /(?:rec[_-]?form|field|input|question|answer|form)[_-]?\d{4,}|\d{6,}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}/i.test(value)
    // Table-layout boards: label text is the cell before the control's
    // cell in the same row (or the row's first cell).
    let rowRequired = false
    const rowLabel = (() => {
      const row = control.closest("tr")
      if (!row) return undefined
      const cell = control.closest("td, th")
      const cells = Array.from(row.querySelectorAll(":scope > td, :scope > th"))
      const before = cell ? cells.slice(0, cells.indexOf(cell as HTMLTableCellElement)) : cells
      for (const candidate of [...before].reverse()) {
        if (candidate.querySelector("input, textarea, select")) continue
        const raw = textOf(candidate) ?? ""
        const value = clean(raw)
        if (hasWords(value) && value!.length <= 160 && !internalId(value)) {
          if (/[✱*]/.test(raw)) rowRequired = true
          return value
        }
      }
      return undefined
    })()
    const names = [labels.join(" "), labelledBy, control.getAttribute("aria-label"), rowLabel,
      custom && (type === "radio" || type === "checkbox") ? clean(textOf(control)) : undefined,
      type === "radio" || type === "checkbox" ? undefined : blockLabel,
      control.getAttribute("placeholder")]
      .map(clean).filter(Boolean)
      // A weak prompt name never wins over the real question nearby;
      // radio/checkbox option labels are kept as-is (they are options).
      .filter(name => type === "radio" || type === "checkbox" || !weakName.test(name ?? ""))
      .filter(name => !internalId(name) && hasWords(name)) as string[]
    // Universal semantic scan (Mayank, 30 Dec 2026: every form has a
    // different design; the agent must understand all fields and all
    // submit buttons). A field's identity comes from every signal the
    // board gives - label, aria, placeholder, name, id, type, role,
    // title, data-testid/data-qa, autocomplete, described-by help text
    // and nearby heading/question text - not one board's markup.
    const describedBy = control.getAttribute("aria-describedby")?.split(/\s+/)
      .map(id => textOf(document.getElementById(id))).join(" ")
    const hint = [control.id, control.name, control.getAttribute("autocomplete"),
      control.getAttribute("data-testid"), control.getAttribute("data-qa"),
      control.getAttribute("aria-label"), control.getAttribute("title"),
      control.getAttribute("placeholder"), control.getAttribute("role"),
      type, describedBy].join(" ").toLowerCase()
    const ancestorLabel = (() => {
      let node: Element | null = control
      for (let depth = 0; depth < 6 && node; depth++) {
        node = node.parentElement
        const found = node?.querySelector(":scope > label, :scope > [class*='label' i], :scope > legend, :scope > h1, :scope > h2, :scope > h3, :scope > h4, :scope > p")
        const value = stripWeak(clean(textOf(found)))
        if (hasWords(value) && value!.length <= 160) return value
        // Question text often sits in a plain div right before the
        // select container, with no label element at all (Robinhood).
        let prevEl = node?.previousElementSibling
        for (let hops = 0; hops < 3 && prevEl; hops++) {
          if (prevEl.querySelector("input, textarea, select")) break
          // React-select's single-value/placeholder sibling is the
          // chosen answer, never the question (see textOf above).
          if (prevEl.matches("[class*='singleValue' i], [class*='single-value' i], " +
              "[class*='multiValue' i], [class*='multi-value' i], [class*='placeholder' i]")) {
            prevEl = prevEl.previousElementSibling; continue
          }
          const prev = stripWeak(clean(textOf(prevEl)))
          if (hasWords(prev) && prev!.length >= 3 && prev!.length <= 200) return prev
          prevEl = prevEl.previousElementSibling
        }
      }
      return undefined
    })()
    // Nearby question text: the closest container holding only this
    // control, minus option/help noise. Workable/generic boards put the
    // question in a plain div beside the input with no label element.
    const nearby = (() => {
      let node: Element | null = control
      for (let depth = 0; depth < 4 && node?.parentElement; depth++) {
        node = node.parentElement
        if (node.querySelectorAll("input, textarea, select, [contenteditable]:not([contenteditable=false]), [role=radio], [role=checkbox], [role=switch]").length > 1) break
        // Container text "Select..." alone is the placeholder, not the
        // question: keep climbing until real question text appears.
        const value = stripWeak(clean(textOf(node)))
        if (hasWords(value) && value!.length >= 3 && value!.length <= 200) return value
      }
      return undefined
    })()
    const semantic = hint + " " + (ancestorLabel ?? "") + " " + (nearby ?? "")
    // Zoho div layout (Sisco live): salutation select (-None-/Mr/Mrs)
    // and the first-name text box share one row under a "First Name"
    // label div. The text box beside a salutation picker IS the first
    // name, whatever status text ("Loading") the row also carries.
    const salutationSibling = type === "text" && (() => {
      let node: Element | null = control
      for (let depth = 0; depth < 4 && node?.parentElement; depth++) {
        node = node.parentElement
        const selects = Array.from(node.querySelectorAll("select"))
        if (selects.some(sel => {
          const opts = Array.from(sel.options).map(o => o.label.trim())
            .filter(o => o && !/^-?\s*none\s*-?$/i.test(o))
          return opts.length >= 2 &&
            opts.every(o => /^(?:mr|mrs|ms|miss|dr|mx)\.?$/i.test(o))
        })) return true
        if (node.querySelectorAll("input, textarea, select").length > 3) break
      }
      return false
    })()
    const inferred =
      type === "file" ? (/cover/.test(semantic)
        ? "Cover Letter"
        : fields.some(field => field.type === "file") ? "Additional file" : "Resume") :
      type === "email" || /e-?mail/.test(hint) ? "Email" :
      type === "tel" || /phone|mobile|telephone|whatsapp/.test(hint) ? "Phone" :
      /cover.?letter/.test(hint) ? "Cover Letter" :
      /resume|\bcv\b/.test(hint) ? "Resume" :
      salutationSibling ? "First Name" :
      /first.?name/.test(hint) ? "First name" :
      /last.?name|surname/.test(hint) ? "Last name" :
      /full.?name|your name|candidate.?name/.test(hint) ? "Name" :
      /linkedin/.test(hint) ? "LinkedIn" :
      /github/.test(hint) ? "GitHub" :
      /portfolio|website/.test(hint) ? "Portfolio" :
      /current.?company|employer|organisation|organization/.test(hint) ? "Current company" :
      /expected.?(ctc|salary|compensation)|salary.?expect/.test(hint) ? "Expected CTC" :
      /current.?(ctc|salary|compensation)/.test(hint) ? "Current CTC" :
      /notice.?period/.test(hint) ? "Notice period" :
      /years?.?(of )?experience|experience.?years|total.?experience/.test(hint) ? "Years of experience" :
      /location|city|address/.test(hint) ? "Location" :
      ancestorLabel ?? nearby ??
      (type === "text" && !fields.some(field => /^(?:full )?name$/i.test(field.text)) ? "Name" : undefined)
    // Greenhouse file labels read just "Attach": the field is the resume
    // (id=resume) or cover letter, and planning keys off that name.
    // Taking "Attach" literally skipped the resume upload entirely and
    // submit then failed "Resume/CV is required".
    const weak = weakName
    // A placeholder is an example value ("you@example.com"), not the
    // question: when it is the only name and semantics identified the
    // field, the semantic name wins.
    const placeholderOnly = names[0] && names[0] === clean(control.getAttribute("placeholder"))
    const humanName = internalId(control.name) || internalId(control.id) ? undefined
      : clean((control.name ?? "").replace(/^(?:urls|cards)\[(.+)\]$/, "$1")
          .replace(/[_-]+/g, " "))
    const rawLabel = ((weak.test(names[0] ?? "") || placeholderOnly) ? inferred : undefined) ?? names[0] ??
      inferred ?? nearby ?? (humanName && !weak.test(humanName) ? humanName : undefined)
    // File labels are unstable board status, not a question. Lever
    // rewrites the upload block after parsing (Hevo live, 30 Dec 2026:
    // resume uploaded with filename proof, then the label read
    // "Resume/CV <filename> ATTACH Couldn't auto-read resume ...
    // Analyzing... Success!"). That renamed the field mid-fill, so it
    // looked like a brand-new required field and the agent paused
    // asking the label itself as a text question; every retry looped.
    // Strip filename + attach/parse status and keep the stable field
    // name, so the same field keeps the same identity before and
    // after upload.
    const label = type !== "file" && rawLabel && type !== "radio" && type !== "checkbox"
      ? clean(rawLabel.replace(/[₹$€£]/g, " ")) ?? rawLabel
      : type !== "file" || !rawLabel ? rawLabel : (() => {
      const stripped = rawLabel
        .replace(/(^|\s)[^\s/\\]+\.(?:pdf|docx?|txt|rtf)\b/gi, " ")
        .replace(/\battach(?:\s+(?:resume\/?cv|resume|cv|cover letter|file))?\b/gi, " ")
        .replace(/couldn'?t auto-?read[^.!]*(?:[.!]|$)/gi, " ")
        .replace(/please fill in the fields below\.?/gi, " ")
        .replace(/\b(?:analy[sz]ing|parsing|processing|uploading|uploaded|success|done|complete|completed|reading your (?:resume|cv)|auto-?read(?:ing)?)\b[.!…]*/gi, " ")
        .replace(/[✱*]+/g, " ")
        .replace(/\s+/g, " ").replace(/^[\s—–:|-]+|[\s—–:|-]+$/g, "").trim()
      if (/cover letter/i.test(stripped) || /cover/.test(semantic)) return "Cover Letter"
      if (/resume\s*\/\s*cv/i.test(stripped)) return "Resume/CV"
      if (/resume|\bcv\b/i.test(stripped)) return "Resume"
      return stripped || inferred || "Resume"
    })()
    if (!label) {
      // An unlabelled internal/optional control is board plumbing,
      // not a question for the user.
      const requiredEarly = control.required || control.getAttribute("aria-required") === "true"
      if (!requiredEarly) continue
      return review("Identify application field " + (index + 1) + ".")
    }
    const legend = clean(textOf(control.closest("fieldset")?.querySelector("legend"))) ??
      clean(control.closest('[role="radiogroup"], [role="group"]')?.getAttribute("aria-label")) ??
      (type === "radio" || type === "checkbox" ? clean(blockLabel) : undefined)
    // Playwright serializes inspect, so this mirrors protectedQuestion in core.
    const identity = [label, legend, control.name, control.id].join(" ")
    if (/password/i.test(identity)) return pause({ kind: "login", text: "Enter credentials only on the official form." })
    if (/passcode|(?:^|[^a-z])otp(?:[^a-z]|$)|one[-_ ]?time|(?:security|verification|authentication)[-_ ]?code/i.test(identity))
      return pause({ kind: "otp", text: "Complete verification only on the official form. Never send a code to Jobsmith." })
    if (/captcha/i.test(identity)) return pause({ kind: "captcha", text: "Complete the CAPTCHA on the official form." })
    const starRequired = (() => {
      let node: Element | null = control
      for (let depth = 0; depth < 4 && node?.parentElement; depth++) {
        node = node.parentElement
        if (node.querySelectorAll("input, textarea, select").length > 1) break
        if (/[✱*]/.test(textOf(node) ?? "")) return true
      }
      return false
    })()
    const required = control.required || rowRequired || starRequired ||
      // Terms/consent checkbox: boards mark it required only in the
      // statement text, so it read optional and stayed unticked.
      (type === "checkbox" && /terms|consent|i agree|privacy/i.test(
        label + " " + (legend ?? "") + " " + (blockLabel ?? ""))) ||
      control.getAttribute("aria-required") === "true" ||
      /[✱*]\s*$/.test((blockLabel ?? label).trim()) ||
      /[✱*]/.test(ancestorLabel ?? "") ||
      !!block?.querySelector(".required, [class*='required' i]")
    // Date/month/week/time/datetime/range, native datalist text and
    // select-multiple are fillable designs, not review pauses: the
    // filler normalizes the provided answer to the control's format.
    if (!["text", "email", "tel", "url", "number", "textarea", "select-one",
          "select-multiple", "file", "radio", "checkbox", "combobox", "search",
          "date", "month", "week", "time", "datetime-local", "range", "richtext"].includes(type) ||
        control.matches(":disabled, [readonly]") ||
        control.getAttribute("aria-disabled") === "true") {
      // An unsupported OPTIONAL control (date picker, readonly prefill) must
      // not block the whole application; a required one pauses for the user.
      if (!required) continue
      return review("Complete this field on the company board: " + label)
    }
    if (type === "radio" || type === "checkbox") {
      // One question per group, options are the choice labels (Lever cards/EEO).
      const key = type + ":" + (control.name || legend || label)
      const existing = groups.get(key)
      const option = label
      if (existing) {
        existing.options = [...(existing.options ?? []), option]
        existing.required = existing.required || required
        if ((control as HTMLInputElement).checked ||
            control.getAttribute("aria-checked") === "true") {
          const at = fields.indexOf(existing)
          // Checkbox groups can hold several checked options (skills);
          // read back all of them or the mismatch check false-pauses.
          values[at] = type === "checkbox" && values[at] ? values[at] + ", " + option : option
        }
        continue
      }
      const field: Field = { index, type, required, name: control.name, id: control.id || undefined,
        ...(custom && { custom: true }),
        text: legend && legend !== option ? legend : label, options: [option] }
      groups.set(key, field)
      fields.push(field)
      values.push((control as HTMLInputElement).checked ||
        control.getAttribute("aria-checked") === "true" ? option : "")
      continue
    }
    const field: Field = { index, type, required, name: control.name || undefined, id: control.id || undefined,
      ...(custom && { custom: true }),
      ...(type === "file" && control.getAttribute("accept") &&
        { accept: control.getAttribute("accept")! }),
      text: type !== "file" && legend && legend !== label ? legend + " — " + label : label }
    if (type==="combobox") {
      // Options ONLY from this control's own listbox. Falling back to every
      // [role=option] in the document handed Yes/No questions the Phone
      // Country dial-code list (the one listbox Greenhouse keeps rendered),
      // so the tracker forced a country-code "answer" and the run looped.
      // A closed combobox has no listbox yet: no options is correct - the
      // question is asked as free text and click-type-select matches it.
      const ownId = control.getAttribute("aria-controls") || control.getAttribute("aria-owns")
      const lb = ownId ? document.getElementById(ownId) : null
      const container = control.closest("[class*='select' i], [class*='combobox' i]")
      const scope = lb ?? (container && container.querySelectorAll('input[role="combobox"], input[aria-haspopup="listbox"]').length <= 1
        ? container.querySelector('[role="listbox"]') : null)
      const opts = scope ? Array.from(scope.querySelectorAll('[role="option"]'))
        .map(o=>o.textContent?.trim()??"").filter(Boolean) : []
      const unique = [...new Set(opts)]
      if (unique.length) field.options = unique
    }
    if (control instanceof HTMLSelectElement) {
      field.options = Array.from(control.options).filter(option => !option.matches(":disabled") && option.value)
        .map(option => option.label)
      // Zoho salutation select ("-None-/Mr/Mrs/Ms") sits inside the
      // First Name cell and stole its label; it is a Title picker,
      // never the first-name field, and must not pause the run.
      const salutations = field.options.filter(o =>
        /^(?:mr|mrs|ms|miss|dr|mx)\.?$/i.test(o.trim()))
      if (salutations.length >= 2 && salutations.length === field.options.length) {
        field.text = "Title"; field.required = false
      }
    }
    fields.push(field)
    // React-select comboboxes clear the input after picking; the chosen
    // option lives in a sibling single/multi-value element. Typed search
    // text left in the input is NOT a selection: counting it let an
    // unselected Phone — Country pass the read-back check ("india" is a
    // prefix of "india 91") and submit with no country chosen.
    // Climb ancestors for the value element: on real Greenhouse the input
    // is nested in .select__input-container and the single-value is its
    // sibling, so closest("[class*='select']") never sees the chosen
    // option and read-back reported empty after a correct pick (Task 44).
    // Stop before an ancestor holding a second combobox.
    let comboValue = ""
    if (type === "combobox") {
      let node: Element | null = control
      for (let depth = 0; depth < 8 && node && !comboValue; depth++) {
        node = node.parentElement
        if (!node) break
        if (node.querySelectorAll('input[role="combobox"], input[aria-haspopup="listbox"]').length > 1) break
        comboValue = Array.from(node.querySelectorAll(
          "[class*='multiValue' i], [class*='multi-value' i], [class*='singleValue' i], [class*='single-value' i]"))
          .map(el => el.textContent?.trim() ?? "").filter(Boolean).join(", ")
      }
    }
    // File value from the board UI, not only the input: Greenhouse
    // uploads to S3 and may clear the input while showing the filename
    // in the field container. Counting the input alone (or counting a
    // planned upload as verified) let "Resume/CV is required" reach
    // submit while pre-submit said 18/18 (Tailscale, 30 Dec 2026).
    let fileValue = ""
    if (type === "file") {
      fileValue = (control as HTMLInputElement).files?.[0]?.name ?? ""
      if (!fileValue) {
        let node: Element | null = control
        for (let depth = 0; depth < 6 && node?.parentElement && !fileValue; depth++) {
          node = node.parentElement
          if (node.querySelectorAll('input[type="file"]').length > 1) break
          const match = (node.textContent ?? "").match(/[\w][\w .()-]*\.(?:pdf|docx?|txt|rtf)\b/i)
          if (match) fileValue = match[0].trim()
        }
      }
    }
    values.push(type === "file" ? fileValue :
      type === "richtext" ? (control.textContent ?? "").trim() :
      control instanceof HTMLSelectElement
        ? Array.from(control.selectedOptions).map(o => o.label).join(", ") :
      type === "combobox" ? comboValue : control.value)
  }
  const uploads: Record<string, string> = {}
  const uploading: string[] = []
  for (const box of Array.from(document.querySelectorAll(
      ".file-upload, [class*='file-upload' i], [class*='uploaded-file' i]"))) {
    if (box.parentElement?.closest(".file-upload, [class*='file-upload' i], [class*='uploaded-file' i]")) continue
    const labelText = clean(textOf(box.querySelector(
      ".upload-label, .label, legend, [class*='label' i]"))) ?? ""
    const label = /cover/i.test(labelText) ? "Cover Letter"
      : /resume|\bcv\b/i.test(labelText) ? "Resume" : labelText.replace(/\*$/, "").trim()
    if (!label) continue
    const match = (box.textContent ?? "").match(/[\w][\w .()-]*\.(?:pdf|docx?|txt|rtf)\b/i)
    if (match) uploads[label] = match[0].trim()
    else if (box.querySelector('[role="progressbar"], [class*="progressbar" i], [class*="progress" i]'))
      uploading.push(label)
  }
  if (!fields.length && !Object.keys(uploads).length)
    return review("Check the empty application form.")
  const current = { action, fields, ...(submitMissing && { submitMissing: true }), ...(nextStep && { nextStep: true }) }
  if (!expected.form) return { kind: "ready", form: current, values, uploads, uploading }
  if (JSON.stringify(current) !== JSON.stringify(expected.form)) {
    // A file field is never a text question: once a filename is shown
    // (or planned) the upload is done, and board parse status around
    // it ("Couldn't auto-read ... Analyzing... Success!") must not
    // pause the run. A renamed field with the same id+type is the
    // same field, not a new one either.
    const added = fields.find((field, at) => field.type !== "file" &&
      !expected.form?.fields.some(old => old.text === field.text ||
        (!!field.id && old.id === field.id && old.type === field.type)) &&
      !(values[at] && /\.(?:pdf|docx?|txt|rtf)$/i.test(values[at]!)))
    // A field that appears mid-fill (required or not) shifts control indexes;
    // stop and ask instead of filling the wrong control. The saved answer
    // lets the next run plan the whole form from the start.
    if (added && !expected.values) return pause({ kind: "question", text: added.text, ...(added.options && { options: added.options }) })
    if (added?.required) return pause({ kind: "question", text: added.text, ...(added.options && { options: added.options }) })
    if (!expected.values) return { kind: "ready", form: current, values, uploads, uploading }
    // Re-render/index/option changes during filling are normal on SPA boards.
  }
  if (!expected.values) return { kind: "ready", form: current, values, uploads, uploading }
  // An empty expected value means an optional field deliberately left blank;
  // a select may still show its default option label.
  // Greenhouse phone-country single-value shows only "+91" after picking
  // "India (+91)": a chosen token subset (dial code or name alone) of the
  // expected answer is the same selection, not a mismatch (Task 45).
  const normV=(v:string)=>v.toLowerCase().replace(/[^a-z0-9]+/g," ").trim()
  // Compare by field identity, not position: controls appear/disappear
  // while filling (intl-tel-input search box, react-select dummies), so
  // positional comparison compared one field's value with another
  // field's expected answer and paused a correctly filled form.
  const mismatched = expected.form.fields.flatMap((oldField,i)=>{
    const exp=expected.values![i]!; if(!exp||oldField.type==="file") return []
    const at=oldField.id ? fields.findIndex(f=>f.id===oldField.id) : fields.findIndex(f=>f.text===oldField.text&&f.type===oldField.type)
    if(at<0) return [oldField.text+" (missing)"]
    const value=values[at]!
    if(value===exp||normV(value)===normV(exp)) return []
    // Phone boards reformat "+918875705668" as "+91 88757 05668".
    const digits=(v:string)=>v.replace(/\D/g,"")
    if(digits(value).length>=7&&digits(value)===digits(exp)) return []
    if((oldField.type==="combobox"||oldField.type==="checkbox"||oldField.type==="select-multiple")&&value){
      const chosen=value.split(",").map(normV).filter(Boolean)
      const wanted=exp.split(",").map(normV).filter(Boolean)
      const subset=(a:string,b:string)=>{const at2=a.split(" ").filter(Boolean),bt=b.split(" ").filter(Boolean);return at2.length>0&&at2.every(t=>bt.includes(t))}
      // Board Yes/No wording differs from the saved answer: "No" picks
      // "I haven't used it, but I'm excited to learn more!" on Tailscale
      // Greenhouse. That correct pick is not a mismatch.
      const semantic=(part:string,w:string)=>
        (["no","false","never","not yet","none"].includes(w)&&
          /^(?:no\b|not\b|never\b|none\b|i haven|haven t|have not|i have not|i don t|don t have)/.test(part))||
        (["yes","true"].includes(w)&&/^yes\b/.test(part)&&!/^yes\b.*\b(?:live|based|located)\b/.test(part))
      // Whole value first: option text can contain commas.
      if(wanted.some(w=>semantic(normV(value),w))) return []
      if(chosen.length&&chosen.every(part=>wanted.some(w=>w===part||w.startsWith(part+" ")||part.startsWith(w+" ")||subset(part,w)||subset(w,part)||semantic(part,w)))) return []
    }
    return [oldField.text+" (got \""+value.slice(0,40)+"\")"]
  })
  if (mismatched.length || !submit || (submit as HTMLButtonElement).disabled) {
    return review("Review the completed application and correct any invalid fields: " +
      (mismatched.join("; ") || "submit disabled"))
  }
  if (expected.click === false) {
    submit.setAttribute("data-jobsmith-submit", "1")
    return { kind: "readyToSubmit", submitText: submitText(submit).slice(0, 80) }
  }
  submit.click()
  return { kind: "clicked" }
}

// Invisible-captcha token state, serialized: present = widget/token
// field exists, filled = token value arrived. After a real click the
// board handler executes the invisible captcha first and only then
// sends the submit request, so an empty token means "still working",
// not "click failed" - wait for it before any fallback trigger.
export function captchaTokenState(): { present: boolean; filled: boolean } {
  const fields = Array.from(document.querySelectorAll(
    "textarea[name='h-captcha-response'], textarea[name='g-recaptcha-response'], " +
    "input[name='cf-turnstile-response'], textarea[name='cf-turnstile-response']")) as HTMLTextAreaElement[]
  const widget = !!document.querySelector(
    ".h-captcha[data-sitekey], .g-recaptcha[data-sitekey], .cf-turnstile[data-sitekey]")
  return { present: widget || fields.length > 0,
    filled: fields.some(f => (f.value ?? "").trim().length > 10) }
}

// Fallback submit trigger, serialized: the real click produced no
// request, no validation, no captcha error (Lever JS handler may be
// bound to the form submit event, or the button click was swallowed).
// form.requestSubmit() runs native validation and fires the submit
// event exactly like a user submit; only called when NO submit
// request was captured, so it cannot duplicate a sent application.
export function requestSubmitFallback(): string {
  const submit = document.querySelector("[data-jobsmith-submit='1']") as HTMLButtonElement | null
  const form = submit?.form ?? submit?.closest("form") ?? document.forms[0]
  if (!form) return "no form element to requestSubmit"
  try {
    if (submit && submit.type === "submit" && submit.form === form) form.requestSubmit(submit)
    else form.requestSubmit()
    return "form.requestSubmit() fired"
  } catch (error) {
    return "requestSubmit failed: " + String(error).slice(0, 120)
  }
}

// Receipt detection, serialized by Playwright: self-contained, no closure.
//
// Live failure (NICE, Greenhouse, 30 Dec 2026): submit was clicked, the run
// ended "Submission attempted without a verified receipt" after exactly the
// old 10s wait. Three gaps made a real confirmation easy to miss:
// 1. Whole-line anchoring. Greenhouse confirmation pages
//    (/<company>/jobs/<id>/confirmation, heading "Thank you for applying")
//    carry company-written body text, so the proof sentence shares a line
//    with more text or uses a variant the anchored regex rejected:
//    "Thank you for your application!", "Thank you for applying to NiCE!",
//    "Your application has successfully been received. We appreciate...",
//    "We've received your application—thank you...", "✅ Thank You for
//    Applying!", "You have successfully submitted an application for...".
// 2. Exact-origin check. A board may redirect within its own family
//    (job-boards.eu.greenhouse.io -> another greenhouse.io host); the old
//    check then rejected every line on the confirmation page.
// 3. The /confirmation URL itself is board proof once we have clicked
//    submit (pre-submit, a receipt here fails the run, so a form URL that
//    already points at a confirmation page can never become proof).
// Generic thank-you text alone is still not proof, and explicit negation
// ("Application not submitted.") never matches.
export function receipt(origin: string): string | undefined {
  const family = (host: string) =>
    host.toLowerCase().match(/(ashbyhq\.com|lever\.co|greenhouse\.io|smartrecruiters\.com|recruitee\.com|workable\.com|headcountlabs\.com)$/)?.[1]
  let originHost = ""
  try { originHost = new URL(origin).hostname } catch { return }
  const fam = family(originHost)
  if (location.hostname !== originHost && (!fam || family(location.hostname) !== fam)) return
  const lines = (document.body?.innerText ?? "").split(/\n/)
    .map(line => line.trim().replace(/^[^\p{L}\p{N}]+/u, "")).filter(Boolean)
  const negated = /not (?:yet )?(?:submitted|received|sent)|submission (?:failed|was not)|failed to submit|application (?:was )?not\b/i
  if (lines.some(line => negated.test(line))) return
  const strong = new RegExp([
    "thank(?:s| you) for (?:applying|your application)\\b",
    "(?:your )?application (?:has been |have been |was |is )?(?:successfully )?(?:submitted|received|sent|complete|completed)\\b",
    "(?:your )?application has successfully been (?:submitted|received)\\b",
    "(?:your )?application successfully (?:submitted|received)\\b",
    "(?:we|we've|we’ve|we have) received your application\\b",
    "received your application\\b",
    "you(?:'ve|’ve| have) successfully submitted (?:an|your) application\\b",
    "you(?:'ve|’ve| have) (?:successfully )?applied\\b",
    "successfully applied\\b",
    "submitted successfully\\b",
    "your application is (?:in|complete)\\b",
    "application confirmation(?: number| id)?[:#]?\\s*\\S+",
  ].join("|"), "i")
  const weak = /^(?:we will (?:be )?in touch|application (?:is )?complete)[.!]?$/i
  const line = lines.find(l => strong.test(l) || weak.test(l))
  if (line) return line.slice(0, 200)
  if (/\/(?:confirmation|thank-you|thanks|success)\/?$/i.test(location.pathname))
    return (lines.find(l => /thank|application|submitted|received/i.test(l)) ??
      "Application submitted (confirmation page)").slice(0, 200)
}

// Greenhouse spam protection can answer a submit click with an emailed
// security code instead of a confirmation: "A verification code was sent
// to <email>. To submit your application, enter the 8-character code...".
// The application is NOT submitted until that code is entered on the form
// and submitted again, and each new submit sends a new code (older codes
// stop working). That is an OTP pause for the user, never a receipt and
// never a generic unconfirmed. Serialized by Playwright: self-contained.
export function securityCodePrompt(origin: string): boolean {
  const family = (host: string) =>
    host.toLowerCase().match(/(ashbyhq\.com|lever\.co|greenhouse\.io|smartrecruiters\.com|recruitee\.com|workable\.com|headcountlabs\.com)$/)?.[1]
  let originHost = ""
  try { originHost = new URL(origin).hostname } catch { return false }
  const fam = family(originHost)
  if (location.hostname !== originHost && (!fam || family(location.hostname) !== fam)) return false
  const text = document.body?.innerText ?? ""
  if (Array.from(document.querySelectorAll('input[autocomplete="one-time-code"], input[aria-label*="security code" i], input[aria-label*="verification code" i]'))
    .some(el => el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0)) return true
  return /(?:security|verification) code was sent|sent (?:you )?(?:a )?(?:security|verification) code|enter the (?:\d+-character )?(?:security|verification) code/i.test(text)
}

// Post-submit field validation, serialized by Playwright: self-contained.
//
// Edge case (Mayank, 30 Dec 2026): submit is clicked, the board does NOT
// submit - it points out a field that is missing or wrongly filled
// ("Expected salary is required", red border + message under the box).
// The old flow waited 30s for a confirmation that could never come and
// reported "Submission attempted without a verified receipt", even
// though the board had clearly said what to fix. This reads exactly
// which fields the board flagged (aria-invalid, native :invalid, or a
// visible error message tied to the control) so the agent can refill
// those fields and submit again, or ask the user about that exact field.
export interface FieldError { label: string; message: string; id?: string; name?: string }
export function validationErrors(): FieldError[] {
  // Same label hygiene as inspect(): "(+1) Loading" is a dial code
  // plus spinner caption, never the field's name (Sisco, 2 Jan 2027).
  const clean = (v: string) => v.replace(/\s+/g, " ")
    .replace(/\(\+\d{1,4}\)/g, " ")
    .replace(/^(?:loading|please wait|processing|uploading)[.…]*\s+/i, " ")
    .replace(/\s+(?:loading|please wait|processing|uploading)[.…]*$/i, " ")
    .trim()
  const visible = (el: Element) => {
    const rect = el.getBoundingClientRect()
    const style = getComputedStyle(el)
    return rect.width > 0 && rect.height > 0 &&
      style.display !== "none" && style.visibility !== "hidden"
  }
  const errorWords = /required|invalid|please|must|missing|error|valid|format|at least|at most|too (?:short|long|small|large)|select|choose|enter|cannot|does not|isn'?t/i
  const out: FieldError[] = []
  const seen = new Set<string>()
  for (const control of Array.from(document.querySelectorAll("input, textarea, select"))) {
    const el = control as HTMLInputElement
    const type = (el.type ?? "").toLowerCase()
    if (["hidden", "submit", "button", "reset", "image"].includes(type)) continue
    if (/g-recaptcha-response|h-captcha-response|cf-turnstile-response/i.test(el.name ?? "")) continue
    if (el.getAttribute("aria-hidden") === "true") continue
    // Honeypot/off-page traps are not board field errors to fix.
    const rect = el.getBoundingClientRect()
    if (rect.right <= 0 || rect.left >= document.documentElement.clientWidth ||
        /honeypot|bot[-_ ]?trap|spam[-_ ]?trap/i.test((el.name ?? "") + " " + el.id)) continue
    // Error text tied to this control: aria-describedby target, or a
    // visible error element in the field's own container (never past an
    // ancestor holding a second control - that message is not ours).
    const messages: string[] = []
    for (const id of (el.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean)) {
      const target = document.getElementById(id)
      const text = clean(target?.textContent ?? "")
      if (target && visible(target) && text) messages.push(text)
    }
    let node: Element | null = el
    for (let depth = 0; depth < 4 && node?.parentElement; depth++) {
      node = node.parentElement
      if (node.querySelectorAll("input, textarea, select").length > 1) break
      for (const err of Array.from(node.querySelectorAll(
        '[role="alert"], [class*="error" i], [class*="invalid" i], [id*="error" i]'))) {
        const text = clean(err.textContent ?? "")
        if (text && visible(err) && errorWords.test(text)) messages.push(text)
      }
      if (messages.length) break
    }
    const flagged = el.getAttribute("aria-invalid") === "true" ||
      (typeof el.checkValidity === "function" && !el.checkValidity() &&
        (el.required || el.value !== ""))
    if (!flagged && !messages.length) continue
    // A message alone on an unflagged control can be leftover help text;
    // require error wording (already filtered) plus the control being
    // empty or flagged, so a correctly filled field is not "fixed".
    if (!flagged && el.value) continue
    const labelEl = el.id ? document.querySelector(`label[for=${JSON.stringify(el.id)}]`) : null
    // Zoho Recruit again (1 Jan 2027, 4 PM screenshot): the error
    // label fell back to the internal control name
    // "rec-form_696108000000063542" and the tracker asked that id as
    // a question. An internal id is never a label: read the table
    // row / nearby label text exactly like inspect() does.
    const internalId = (v: string) =>
      /(?:rec[_-]?form|field|input|question|answer|form)[_-]?\d{4,}|\d{6,}|[0-9a-f]{8}-[0-9a-f]{4}/i.test(v)
    const rowLabel = (() => {
      const row = el.closest("tr")
      if (!row) return ""
      const cell = el.closest("td, th")
      const cells = Array.from(row.querySelectorAll(":scope > td, :scope > th"))
      const before = cell ? cells.slice(0, cells.indexOf(cell as HTMLTableCellElement)) : cells
      for (const candidate of [...before].reverse()) {
        if (candidate.querySelector("input, textarea, select")) continue
        const value = clean(candidate.textContent ?? "").replace(/[✱*]+\s*$/, "").trim()
        if (/[a-z]/i.test(value) && value.length <= 120 && !internalId(value)) return value
      }
      return ""
    })()
    const nearLabel = (() => {
      let node: Element | null = el
      for (let depth = 0; depth < 5 && node?.parentElement; depth++) {
        node = node.parentElement
        const found = node.querySelector(":scope > label, :scope > [class*='label' i], :scope > legend")
        const value = clean(found?.textContent ?? "").replace(/[✱*]+\s*$/, "").trim()
        if (/[a-z]/i.test(value) && value.length <= 120 && !internalId(value)) return value
        const prev = node.previousElementSibling
        if (prev && !prev.querySelector("input, textarea, select")) {
          const pv = clean(prev.textContent ?? "").replace(/[✱*]+\s*$/, "").trim()
          if (/[a-z]/i.test(pv) && pv.length >= 3 && pv.length <= 120 && !internalId(pv)) return pv
        }
      }
      return ""
    })()
    // Greenhouse file labels read "Attach"; the id names the field, and
    // the board message itself ("Resume/CV is required", "Cover Letter
    // is required") identifies it when the container holds several
    // controls (file + textarea + buttons) and the climb above stops.
    const idLabel = /cover/i.test(el.id) ? "Cover Letter"
      : /resume|cv/i.test(el.id) ? "Resume/CV" : ""
    const rawLabel = idLabel || clean(labelEl?.textContent ?? "") ||
      clean(el.closest("label")?.textContent ?? "") ||
      clean(el.getAttribute("aria-label") ?? "") || rowLabel || nearLabel ||
      clean(el.placeholder ?? "")
    const statusLabel = /^(?:loading|please wait|processing|uploading)[.…]*$/i
    const label = (rawLabel && !internalId(rawLabel) && !statusLabel.test(rawLabel.trim()) ? rawLabel : "") ||
      (rowLabel && !statusLabel.test(rowLabel.trim()) ? rowLabel : "") ||
      (nearLabel && !statusLabel.test(nearLabel.trim()) ? nearLabel : "") ||
      // "First Name cannot be empty" names the field even when the
      // control's own label read as board status text ("Loading").
      (messages.join(" ").match(/^(.{2,60}?)\s+(?:cannot be empty|is required|is invalid)/i)?.[1] ?? "") ||
      type || "field"
    const message = (messages[0] ?? el.validationMessage ?? "This field is required or invalid.").slice(0, 200)
    // The error div often sits inside the wrapping label, so the label
    // text carries the message too ("Expected salaryPlease enter...").
    const cleanLabel = clean(label.replace(message, "")) || label
    const key = cleanLabel + "|" + message
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ label: cleanLabel, message, ...(el.id && { id: el.id }), ...(el.name && { name: el.name }) })
    if (out.length >= 10) break
  }
  // Standalone board messages: "Resume/CV is required" / "Cover Letter
  // is required" rendered in a section whose container holds several
  // controls, so the per-control climb never reaches the error element.
  // The message names the field - classify it as a field error so the
  // agent refills/asks on the same page instead of generic unconfirmed.
  for (const err of Array.from(document.querySelectorAll(
    '[role="alert"], [aria-live="assertive"], [class*="error" i], [class*="invalid" i], ' +
    '[class*="toast" i], [class*="banner" i], [class*="alert" i]'))) {
    const text = clean(err.textContent ?? "")
    if (!text || text.length > 400 || !visible(err)) continue
    if (/protected by recaptcha|privacy policy|terms of (?:service|use)/i.test(text)) continue
    const match = text.match(/^(.{2,60}?)\s+is required\.?$/i)
    if (match) {
      const label = clean(match[1]!)
      const key = label + "|" + text
      if (!seen.has(key)) { seen.add(key); out.push({ label, message: text.slice(0, 200) }) }
    } else {
      // "First Name cannot be empty" / "Please enter a valid Mobile"
      // / "Please accept Terms & Conditions" name their field: use
      // that name. Anything else is a banner the per-control pass
      // already covers - it must never become a tracker question
      // called "Board message" (Zoho live, 1 Jan 2027 4 PM).
      const named = text.match(/^(.{2,60}?)\s+(?:cannot be empty|is required|is invalid)\.?$/i)?.[1] ??
        text.match(/^please (?:enter|select|provide) (?:a |an |the |your )?(.{2,60}?)(?:\.|$)/i)?.[1] ??
        (/please accept/i.test(text) ? "Terms & Conditions" : undefined)
      const label = named ? clean(named).replace(/^(?:a\s+)?valid\s+/i, "")
        .replace(/[✱*]+\s*$/, "").trim() : ""
      if (!label && /correct[^.]*highlighted|highlighted fields/i.test(text)) {
        const key = "Highlighted fields|" + text
        if (!seen.has(key)) { seen.add(key)
          out.push({ label: "Highlighted fields", message: text.slice(0, 200) }) }
      } else if (label && /[a-z]/i.test(label) &&
          !/(?:rec[_-]?form|field|input)[_-]?\d{4,}|\d{6,}/i.test(label)) {
        const key = label + "|" + text
        if (!seen.has(key)) { seen.add(key); out.push({ label, message: text.slice(0, 200) }) }
      }
    }
    if (out.length >= 10) break
  }
  return out
}

// Every visible alert/banner/toast line anywhere on the post-submit
// page, for the tracker proof and the AI confirmation read. Serialized
// by Playwright: self-contained.
export function pageAlerts(): string[] {
  const clean = (v: string) => v.replace(/\s+/g, " ").trim()
  const out: string[] = []
  for (const el of Array.from(document.querySelectorAll(
    '[role="alert"], [role="status"], [aria-live], [class*="error" i], [class*="invalid" i], ' +
    '[class*="toast" i], [class*="banner" i], [class*="alert" i], [class*="success" i], [class*="confirmation" i]'))) {
    const rect = el.getBoundingClientRect()
    const style = getComputedStyle(el)
    if (!rect.width || !rect.height || style.display === "none" || style.visibility === "hidden") continue
    const text = clean(el.textContent ?? "")
    if (!text || text.length > 400) continue
    if (/protected by recaptcha|privacy policy|terms of (?:service|use)/i.test(text)) continue
    if (!out.includes(text)) out.push(text)
    if (out.length >= 10) break
  }
  return out
}

// Expanded captcha challenge after submit, serialized: invisible
// hCaptcha/reCAPTCHA execute on the submit click and can expand into
// a visible image grid ("Touch each animal swimming", Next button -
// Hevo Lever screenshot, 30 Dec 2026). The agent called that
// Unconfirmed because post-submit checks only read error TEXT; the
// grid lives in a cross-origin iframe with no readable text. A
// visible captcha iframe far taller than the ~65px checkbox widget
// is the expanded challenge itself. Never solve it: exact Not
// submitted + apply yourself, screenshot proof.
export function expandedCaptchaChallenge(): string | null {
  const shown = (el: Element) => {
    const r = el.getBoundingClientRect(), st = getComputedStyle(el)
    return r.width > 0 && r.height > 0 && r.right > 0 &&
      r.left < document.documentElement.clientWidth &&
      st.display !== "none" && st.visibility !== "hidden" && Number(st.opacity) !== 0
  }
  for (const frame of Array.from(document.querySelectorAll("iframe"))) {
    const identity = (frame.getAttribute("src") ?? "") + " " +
      (frame.getAttribute("title") ?? "")
    if (!/captcha|recaptcha|hcaptcha|turnstile|challenges\.cloudflare/i.test(identity)) continue
    const r = frame.getBoundingClientRect()
    // Checkbox ~300x65-78, invisible 0x0/badge ~256x60; expanded grid
    // is several hundred px tall.
    if (shown(frame) && r.width >= 200 && r.height >= 140)
      return "Expanded CAPTCHA challenge opened on the board (image grid, " +
        Math.round(r.width) + "x" + Math.round(r.height) + ")."
  }
  const text = document.body?.innerText ?? ""
  const grid = text.match(/touch each [^\n]{2,60}|select all (?:images|squares)[^\n]{0,60}|click (?:on )?each [^\n]{2,60}/i)
  if (grid) return "Expanded CAPTCHA challenge opened on the board: \"" +
    grid[0].replace(/\s+/g, " ").trim().slice(0, 120) + "\""
  return null
}

// Captcha framing for the stop screenshot, serialized: centre the
// largest rendered captcha surface so the proof screenshot shows it.
export function captchaChallengeView(center: boolean): {
  found: boolean; signature: string; scrollY: number
  left: number; top: number; width: number; height: number
  viewportWidth: number; viewportHeight: number; fullyVisible: boolean
} {
  const viewportWidth = document.documentElement.clientWidth
  const viewportHeight = document.documentElement.clientHeight
  const candidates: { el: Element; score: number }[] = []
  const consider = (el: Element, identity: string) => {
    const r = el.getBoundingClientRect(), st = getComputedStyle(el)
    if (r.width < 120 || r.height < 40 || st.display === "none" ||
        st.visibility === "hidden" || Number(st.opacity) === 0) return
    if (el.closest(".grecaptcha-badge")) return
    // Expanded grid first, then the checkbox widget; area breaks ties.
    const expanded = r.height >= 140 ? 1_000_000_000 : 0
    candidates.push({ el, score: expanded + r.width * r.height +
      (/challenge|grid/i.test(identity) ? 1_000_000 : 0) })
  }
  for (const frame of Array.from(document.querySelectorAll("iframe"))) {
    const identity = (frame.getAttribute("src") ?? "") + " " +
      (frame.getAttribute("title") ?? "") + " " + frame.className + " " + frame.id
    if (/captcha|recaptcha|hcaptcha|turnstile|challenges\.cloudflare/i.test(identity))
      consider(frame, identity)
  }
  if (!candidates.length)
    for (const el of Array.from(document.querySelectorAll(
      '[data-sitekey], .h-captcha, .g-recaptcha, .cf-turnstile, [class*="captcha" i], [id*="captcha" i]')))
      consider(el, el.className + " " + el.id)
  candidates.sort((a, b) => b.score - a.score)
  const target = candidates[0]?.el
  if (!target) return { found: false, signature: "", scrollY: Math.round(window.scrollY),
    left: 0, top: 0, width: 0, height: 0, viewportWidth, viewportHeight,
    fullyVisible: false }
  if (center) {
    target.scrollIntoView({ block: "center", inline: "center", behavior: "instant" })
    const r = target.getBoundingClientRect()
    window.scrollBy(r.left + r.width / 2 - viewportWidth / 2,
      r.top + r.height / 2 - viewportHeight / 2)
  }
  const r = target.getBoundingClientRect()
  return { found: true,
    signature: [Math.round(r.width), Math.round(r.height),
      Math.round(r.left + window.scrollX), Math.round(r.top + window.scrollY)].join("x"),
    scrollY: Math.round(window.scrollY),
    left: Math.round(r.left), top: Math.round(r.top),
    width: Math.round(r.width), height: Math.round(r.height),
    viewportWidth, viewportHeight,
    fullyVisible: r.left >= 0 && r.top >= 0 &&
      r.right <= viewportWidth && r.bottom <= viewportHeight }
}
// Fill an emailed security/verification code on the SAME page the
// board is showing (Greenhouse 8 single-character boxes, 1 Jan 2027),
// serialized by Playwright: self-contained. Handles the split-box
// design (one maxlength=1 input per character), a single code input,
// and autocomplete="one-time-code". The code comes from the user via
// the tracker field; the agent never reads mail and never stores it.
// Returns how many boxes were filled (0 = no code field found).
export function enterSecurityCode(code: string): number {
  const clean = code.replace(/[^A-Za-z0-9]/g, "")
  if (!clean) return 0
  const shown = (el: Element) => {
    const r = el.getBoundingClientRect(), st = getComputedStyle(el)
    return r.width > 0 && r.height > 0 && st.display !== "none" &&
      st.visibility !== "hidden" && !(el as HTMLInputElement).disabled
  }
  const setValue = (el: HTMLInputElement, value: string) => {
    const setter = Object.getOwnPropertyDescriptor(
      Object.getPrototypeOf(el), "value")?.set
    if (setter) setter.call(el, value); else el.value = value
    el.dispatchEvent(new Event("input", { bubbles: true }))
    el.dispatchEvent(new Event("change", { bubbles: true }))
  }
  const inputs = Array.from(document.querySelectorAll("input"))
    .filter(el => shown(el) &&
      !/hidden|checkbox|radio|file|submit|button|password/i.test(el.type))
  // Split boxes: several maxlength=1 inputs in a row.
  const boxes = inputs.filter(el => el.maxLength === 1)
  if (boxes.length >= 4) {
    let filled = 0
    boxes.slice(0, clean.length).forEach((box, i) => {
      box.focus(); setValue(box, clean[i]!); filled++
    })
    return filled
  }
  const single = inputs.find(el =>
    el.autocomplete === "one-time-code" ||
    /otp|security.?code|verification.?code|one.?time/i.test(
      el.name + " " + el.id + " " + (el.getAttribute("aria-label") ?? "") +
      " " + (el.placeholder ?? ""))) ??
    // The only empty text box left on a code-prompt page is the code box.
    (inputs.length === 1 ? inputs[0] : undefined)
  if (!single) return 0
  single.focus(); setValue(single, clean)
  return 1
}
