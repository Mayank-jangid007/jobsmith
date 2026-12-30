import type { Page, Frame, Locator } from "playwright";
import type { FieldDescriptor, FieldKind } from "./types.ts";

const hash = (s: string) => {
  let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h).toString(36);
};

export function kindOf(tag: string, type: string, role: string): FieldKind {
  if (role === "combobox" || role === "listbox") return "combobox";
  if (role === "radiogroup") return "radio";
  if (tag === "select") return "select";
  if (tag === "textarea") return "textarea";
  if (tag === "div") return "richtext";
  switch (type) {
    case "email": case "tel": case "number": case "url": case "date":
    case "radio": case "checkbox": case "file": return type;
    default: return "text";
  }
}

async function describe(el: Locator, frame: Frame, i: number, step: number)
  : Promise<FieldDescriptor | null> {
  const info = await el.evaluate((node: Element) => {
    const e = node as HTMLInputElement;
    const labelEl = e.id ? document.querySelector(`label[for="${CSS.escape(e.id)}"]`) : null;
    const legend = e.closest("fieldset")?.querySelector("legend")?.textContent ?? "";
    const label = (legend || labelEl?.textContent || e.getAttribute("aria-label") ||
      e.placeholder || e.name || "").replace(/\s+/g, " ").trim();
    const options = e.tagName === "SELECT"
      ? [...(e as unknown as HTMLSelectElement).options].map(o => o.text.trim()).filter(Boolean)
      : undefined;
    return { tag: e.tagName.toLowerCase(), type: (e.type ?? "").toLowerCase(),
      role: e.getAttribute("role") ?? "", label,
      required: e.required || e.getAttribute("aria-required") === "true" || /\*/.test(label),
      options, value: e.value ?? "" };
  }).catch(() => null);
  if (!info || !info.label) return null;
  const kind = kindOf(info.tag, info.type, info.role);
  return { id: hash(`${frame.url()}|${info.label}|${kind}|${i}`),
    label: info.label.replace(/\*$/, "").trim(), kind, required: info.required,
    options: info.options, currentValue: info.value || undefined,
    frameUrl: frame.url(), locatorHint: `getByLabel(${JSON.stringify(info.label)})`,
    visible: true, step };
}

const HONEYPOT = /^(website|url2|honeypot|fax)$/i;

export async function scanPage(page: Page, step = 0): Promise<FieldDescriptor[]> {
  const out: FieldDescriptor[] = [];
  for (const frame of page.frames()) {
    const cands = frame.locator(
      "input:not([type=hidden]):not([type=submit]):not([type=button]), textarea, select, " +
      "[role=combobox], [role=radiogroup], [contenteditable=true]");
    const n = await cands.count().catch(() => 0);
    for (let i = 0; i < n; i++) {
      const el = cands.nth(i);
      if (!(await el.isVisible().catch(() => false))) continue;
      const name = await el.getAttribute("name").catch(() => null);
      if (name && HONEYPOT.test(name)) continue;
      const d = await describe(el, frame, i, step);
      if (d) out.push(d);
    }
  }
  const seen = new Set<string>();
  return out.filter(f => !seen.has(f.id) && seen.add(f.id));
}

// Conditional fields: rescan until no new field appears (max 5 rounds).
export async function fixpointScan(page: Page, step: number,
  fillNew: (fields: FieldDescriptor[]) => Promise<void>, maxRounds = 5) {
  const seen = new Set<string>();
  for (let round = 0; round < maxRounds; round++) {
    const fields = await scanPage(page, step);
    const fresh = fields.filter(f => !seen.has(f.id));
    fresh.forEach(f => seen.add(f.id));
    if (!fresh.length) return fields;
    await fillNew(fresh);
  }
  return scanPage(page, step);
}

export const NEXT_RE = /^(next|continue|save (and|&) continue|proceed)/i;
export const SUBMIT_RE = /(submit|apply|send application)/i;
