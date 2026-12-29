import type { FormQuestion } from "@jobsmith/answers"
import type { Pending } from "@jobsmith/core/tracker"

interface Field extends FormQuestion {
  index: number
  type: string
  required: boolean
}

export interface Form {
  action: string
  fields: Field[]
}

type Inspection =
  | { kind: "ready"; form: Form }
  | { kind: "paused"; pending: Pending }
  | { kind: "clicked" }

// Serialized by Playwright. Keep the final DOM check and click in one browser task.
export function inspect(expected: { url: string; form?: Form; values?: string[] }): Inspection {
  const pause = (pending: Pending): Inspection => ({ kind: "paused", pending })
  const review = (text: string) => pause({ kind: "review", text })
  const hints = Array.from(document.querySelectorAll("input, textarea, select")).map(control =>
    ["aria-label", "placeholder", "autocomplete"].map(name => control.getAttribute(name)).join(" "))
  const text = [document.body.innerText, ...hints].join("\n")
  if (/captcha|verify (?:that )?you(?:'re| are) human|not a robot/i.test(text) ||
      document.querySelector('[data-sitekey], [class*="captcha" i], [id*="captcha" i], iframe[src*="captcha" i], iframe[title*="captcha" i], [name*="captcha" i], .cf-turnstile')) {
    return pause({ kind: "captcha", text: "Complete the CAPTCHA on the company board." })
  }
  if (/\botp\b|one[- ]time[- ](?:code|pass\w*)|verification code|authentication code|passcode/i.test(text) ||
      document.querySelector('input[autocomplete="one-time-code"], input[name*="otp" i], input[id*="otp" i]')) {
    return pause({ kind: "otp", text: "Complete one-time verification directly on the company board." })
  }
  if (/\b(?:sign[ -]?in|log[ -]?in|password)\b/i.test(text) ||
      document.querySelector('input[type="password"], input[autocomplete*="password"], input[name*="password" i]')) {
    return pause({ kind: "login", text: "Sign in directly on the company board." })
  }

  const form = document.forms[0]
  if (location.href !== expected.url || !form || document.forms.length !== 1) {
    return review("Review the application page. A single application form is required.")
  }
  if (Array.from(document.querySelectorAll("*")).some(element => element.shadowRoot) ||
      document.querySelector('iframe, [contenteditable]:not([contenteditable=false]), [role="combobox"]:not(select), [role="radio"], [role="checkbox"], [role="textbox"]:not(input, textarea)')) {
    return review("Review embedded or custom application controls on the company board.")
  }
  const submitters = Array.from(form.elements).filter(
    (el): el is HTMLButtonElement | HTMLInputElement =>
      (el instanceof HTMLButtonElement || el instanceof HTMLInputElement) && el.type === "submit",
  )
  const [submit] = submitters
  if (submitters.length !== 1 || !submit || submit.closest("[hidden]") ||
      getComputedStyle(submit).display === "none" || getComputedStyle(submit).visibility !== "visible" ||
      !/^(?:submit(?: application)?|apply(?: now| for this (?:job|role|position))?|send(?: my)? application|complete application|finish application)$/i.test((submit.innerText || submit.value).trim())) {
    return review("Identify the application submit button on the company board.")
  }
  const action = submit.hasAttribute("formaction") ? submit.formAction : form.action
  if (new URL(action).origin !== location.origin || form.target || submit.formTarget) {
    return review("Verify the application destination on the company board.")
  }

  const fields: Field[] = []
  const values: string[] = []
  const controls = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
    "input, textarea, select",
  )
  for (const [index, control] of controls.entries()) {
    const type = control.type
    if (type === "hidden" || type === "submit" || type === "button" || type === "reset") continue
    const labels = Array.from(control.labels ?? []).map(label => {
      const copy = label.cloneNode(true) as HTMLElement
      copy.querySelectorAll("input, textarea, select").forEach(child => child.remove())
      return copy.textContent?.trim()
    })
    const labelledBy = control.getAttribute("aria-labelledby")?.split(/\s+/)
      .map(id => document.getElementById(id)?.textContent).join(" ")
    const names = [labels.join(" "), labelledBy, control.getAttribute("aria-label")]
      .map(value => value?.replace(/\s+/g, " ").trim()).filter(Boolean)
    const label = names[0]
    if (new Set(names).size > 1) return review("Clarify conflicting field labels: " + names.join(" / "))
    if (!label || control.form !== form) {
      return review("Identify application field " + (index + 1) + (control.name ? " (" + control.name + ")" : "") + ".")
    }
    const legend = control.closest("fieldset")?.querySelector("legend")?.textContent?.trim()
    const required = control.required || control.getAttribute("aria-required") === "true" ||
      /\*\s*$/.test(label)
    const field: Field = { index, type, required, text: legend ? legend + " — " + label : label }
    if (control instanceof HTMLSelectElement) {
      field.options = Array.from(control.options).filter(option => !option.matches(":disabled") && option.value)
        .map(option => option.label)
    }
    if (!["text", "email", "tel", "url", "number", "textarea", "select-one", "file"].includes(type) ||
        control.matches(":disabled, [readonly]") || (control instanceof HTMLInputElement && control.list)) {
      return review("Complete this field on the company board: " + field.text)
    }
    fields.push(field)
    values.push(control instanceof HTMLInputElement && type === "file" ? control.files?.[0]?.name ?? "" :
      control instanceof HTMLSelectElement ? control.selectedOptions[0]?.label ?? "" : control.value)
  }
  if (!fields.length) return review("Check the empty application form.")
  const current = { action, fields }
  if (!expected.form) return { kind: "ready", form: current }
  if (JSON.stringify(current) !== JSON.stringify(expected.form)) {
    const added = fields.find(field => !expected.form?.fields.some(old => old.text === field.text))
    return added ? pause({ kind: "question", text: added.text, ...(added.options && { options: added.options }) }) :
      review("Review the changed application fields and options.")
  }
  if (!expected.values) return { kind: "ready", form: current }
  // An empty expected value means an optional field deliberately left blank;
  // a select may still show its default option label.
  if (values.some((value, i) => expected.values![i] !== "" && value !== expected.values![i]) ||
      submit.matches(":disabled") || !form.matches(":valid")) {
    return review("Review the completed application and correct any invalid fields.")
  }
  submit.click()
  return { kind: "clicked" }
}

// Require a complete, visible receipt line. Generic thank-you text is ambiguous.
export function receipt(origin: string): string | undefined {
  if (location.origin !== origin) return
  return document.body?.innerText.split(/\n/).map(line => line.trim()).find(line =>
    /^(?:(?:your )?application (?:has been )?(?:successfully )?(?:submitted|received|sent|complete)(?: successfully)?|we (?:have )?received your application|(?:thank you|thanks) for applying|you(?:'ve| have) (?:successfully )?applied|application confirmation(?: number| id)?[:#]?\s*\S+)[.!]?$/i.test(line))
}
