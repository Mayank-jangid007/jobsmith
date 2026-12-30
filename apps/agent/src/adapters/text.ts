import type { Adapter } from "./types.ts";
import { norm } from "./types.ts";

// text/email/tel/url/textarea/number/date/richtext. Masked inputs break on
// fill(): number uses pressSequentially. React controlled inputs sometimes
// ignore fill(): verify, retry by typing.
export const textAdapter: Adapter = {
  kinds: ["text", "email", "tel", "url", "textarea", "number", "date", "richtext"],
  async fill(_page, el, field, value) {
    const v = Array.isArray(value) ? value.join(", ") : value;
    try {
      await el.scrollIntoViewIfNeeded();
      if (field.kind === "richtext") {
        await el.click(); await el.pressSequentially(v);
      } else if (field.kind === "number") {
        await el.click(); await el.fill("");
        await el.pressSequentially(v.replace(/[^0-9.]/g, ""), { delay: 30 });
      } else {
        await el.fill(v);
        const back = await this.readBack(el, field);
        if (norm(back) !== norm(v)) {
          await el.click(); await el.fill("");
          await el.pressSequentially(v, { delay: 20 });
        }
      }
      await el.blur().catch(() => {});
      const readBack = await this.readBack(el, field);
      const ok = field.kind === "number"
        ? readBack.replace(/[^0-9.]/g, "") === v.replace(/[^0-9.]/g, "")
        : norm(readBack).includes(norm(v).slice(0, 40)) || norm(v).includes(norm(readBack));
      return ok ? { ok: true, readBack }
        : { ok: false, reason: "verify_failed", detail: readBack };
    } catch (e) {
      return { ok: false, reason: "not_interactable", detail: String(e) };
    }
  },
  async readBack(el, field) {
    if (field.kind === "richtext") return (await el.innerText().catch(() => "")).trim();
    return el.inputValue().catch(() => "");
  },
};
