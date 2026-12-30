import type { Adapter } from "./types.ts";
import { bestOption } from "./types.ts";

export const radioAdapter: Adapter = {
  kinds: ["radio"],
  async fill(page, el, _field, value) {
    const v = Array.isArray(value) ? value[0]! : value;
    try {
      const inner = el.locator('input[type="radio"]');
      const scope = (await inner.count()) ? inner
        : page.locator(`input[type="radio"][name="${await el.getAttribute("name")}"]`);
      const labels: string[] = [];
      for (let i = 0; i < await scope.count(); i++)
        labels.push(await scope.nth(i).evaluate((r: Element) => {
          const input = r as HTMLInputElement;
          return document.querySelector(`label[for="${CSS.escape(input.id)}"]`)
            ?.textContent?.trim() || input.value;
        }));
      const best = bestOption(labels, v);
      if (!best) return { ok: false, reason: "no_confident_match", optionsSeen: labels };
      await scope.nth(best.idx).check();
      return (await scope.nth(best.idx).isChecked())
        ? { ok: true, readBack: best.text } : { ok: false, reason: "verify_failed" };
    } catch (e) { return { ok: false, reason: "not_interactable", detail: String(e) }; }
  },
  async readBack(el) { return (await el.isChecked().catch(() => false)) ? "checked" : ""; },
};
