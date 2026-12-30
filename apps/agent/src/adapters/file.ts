import type { Adapter } from "./types.ts";

// Hidden file inputs: setInputFiles directly, never click the pretty button.
export const fileAdapter: Adapter = {
  kinds: ["file"],
  async fill(page, el, _field, value) {
    const path = Array.isArray(value) ? value[0]! : value;
    try {
      const isInput = await el.evaluate((n: Element) => n.tagName === "INPUT").catch(() => false);
      const input = isInput ? el : page.locator('input[type="file"]').first();
      await input.setInputFiles(path);
      const name = path.split("/").pop() ?? path;
      const readBack = await input.evaluate((n: Element) =>
        (n as HTMLInputElement).files?.[0]?.name ?? "").catch(() => "");
      return readBack === name ? { ok: true, readBack }
        : { ok: false, reason: "verify_failed", detail: readBack };
    } catch (e) { return { ok: false, reason: "not_interactable", detail: String(e) }; }
  },
  async readBack(el) {
    return el.evaluate((n: Element) =>
      (n as HTMLInputElement).files?.[0]?.name ?? "").catch(() => "");
  },
};
