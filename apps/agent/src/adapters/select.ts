import type { Adapter } from "./types.ts";
import { bestOption } from "./types.ts";

export const selectAdapter: Adapter = {
  kinds: ["select"],
  async fill(_page, el, field, value) {
    const v = Array.isArray(value) ? value[0]! : value;
    try {
      await el.scrollIntoViewIfNeeded();
      const texts = await el.evaluate((s: Element) =>
        [...(s as HTMLSelectElement).options].map(o => o.text.trim()));
      const best = bestOption(texts, v);
      if (!best) return { ok: false, reason: "no_confident_match", optionsSeen: texts };
      await el.selectOption({ label: best.text });
      const readBack = await this.readBack(el, field);
      return readBack ? { ok: true, readBack } : { ok: false, reason: "verify_failed" };
    } catch (e) { return { ok: false, reason: "not_interactable", detail: String(e) }; }
  },
  async readBack(el) {
    return el.evaluate((s: Element) => {
      const sel = s as HTMLSelectElement;
      return sel.options[sel.selectedIndex]?.text.trim() ?? "";
    }).catch(() => "");
  },
};
