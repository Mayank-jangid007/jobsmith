import type { Adapter } from "./types.ts";
import { fillCombobox } from "./combobox.ts";

// Chips multi-select: combobox loop per value. Never Escape after a value.
export const multiselectAdapter: Adapter = {
  kinds: ["multiselect"],
  async fill(page, el, _field, value) {
    const wanted = Array.isArray(value) ? value : [value];
    const done: string[] = [];
    try {
      for (const w of wanted) {
        const r = await fillCombobox(page, el, w);
        if (!r.ok) return { ok: false, reason: r.reason, optionsSeen: r.optionsSeen,
          detail: `filled so far: ${done.join(", ")}` };
        done.push(r.selected);
      }
      return { ok: true, readBack: done.join(", ") };
    } catch (e) { return { ok: false, reason: "not_interactable", detail: String(e) }; }
  },
  async readBack(el) { return el.inputValue().catch(() => ""); },
};
