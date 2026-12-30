import type { Locator, Page } from "playwright";
import type { Adapter } from "./types.ts";
import { bestOption } from "./types.ts";

const OPTION_SEL = "[role=option], [role=listbox] li, .select__option, [data-value]";

export async function fillCombobox(page: Page, input: Locator, wanted: string,
  opts: { minScore?: number; timeoutMs?: number } = {}) {
  const { minScore = 0.6, timeoutMs = 4000 } = opts;
  await input.scrollIntoViewIfNeeded();
  await input.click();
  await input.fill("").catch(() => {});
  await input.pressSequentially(wanted.slice(0, 12), { delay: 40 });
  const options = page.locator(OPTION_SEL);
  try { await options.first().waitFor({ state: "visible", timeout: timeoutMs }); }
  catch { return { ok: false as const, reason: "no_options" as const, optionsSeen: [] as string[] }; }
  const texts = (await options.allInnerTexts()).map(t => t.trim()).filter(Boolean);
  const best = bestOption(texts, wanted, minScore);
  if (!best) return { ok: false as const, reason: "no_confident_match" as const, optionsSeen: texts };
  await options.nth(best.idx).click();
  return { ok: true as const, selected: best.text };
}

export const comboboxAdapter: Adapter = {
  kinds: ["combobox"],
  async fill(page, el, _field, value) {
    const v = Array.isArray(value) ? value[0]! : value;
    try {
      const r = await fillCombobox(page, el, v);
      return r.ok ? { ok: true, readBack: r.selected }
        : { ok: false, reason: r.reason, optionsSeen: r.optionsSeen };
    } catch (e) { return { ok: false, reason: "not_interactable", detail: String(e) }; }
  },
  async readBack(el) { return el.inputValue().catch(() => ""); },
};
