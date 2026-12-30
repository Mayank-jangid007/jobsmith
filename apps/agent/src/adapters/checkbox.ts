import type { Adapter } from "./types.ts";
import { bestOption } from "./types.ts";

const truthy = (v: string) => /^(yes|true|1|checked|agree|accept)$/i.test(v.trim());

export const checkboxAdapter: Adapter = {
  kinds: ["checkbox", "checkbox_group"],
  async fill(_page, el, field, value) {
    try {
      await el.scrollIntoViewIfNeeded();
      if (field.kind === "checkbox") {
        const want = truthy(Array.isArray(value) ? value[0]! : value);
        await el.setChecked(want);
        return (await el.isChecked()) === want
          ? { ok: true, readBack: String(want) } : { ok: false, reason: "verify_failed" };
      }
      const wanted = Array.isArray(value) ? value : [value];
      const boxes = el.locator('input[type="checkbox"]');
      const labels: string[] = [];
      for (let i = 0; i < await boxes.count(); i++)
        labels.push(await boxes.nth(i).evaluate((r: Element) => {
          const input = r as HTMLInputElement;
          return document.querySelector(`label[for="${CSS.escape(input.id)}"]`)
            ?.textContent?.trim() || input.value;
        }));
      const done: string[] = [];
      for (const w of wanted) {
        const best = bestOption(labels, w);
        if (!best) return { ok: false, reason: "no_confident_match", optionsSeen: labels };
        await boxes.nth(best.idx).check();
        if (await boxes.nth(best.idx).isChecked()) done.push(best.text);
      }
      return done.length === wanted.length ? { ok: true, readBack: done.join(", ") }
        : { ok: false, reason: "verify_failed", detail: done.join(", ") };
    } catch (e) { return { ok: false, reason: "not_interactable", detail: String(e) }; }
  },
  async readBack(el) { return (await el.isChecked().catch(() => false)) ? "checked" : ""; },
};
