import type { Adapter } from "./types.ts";
import { textAdapter } from "./text.ts";

export function formatDate(iso: string, hint: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso;
  const [, y, mo, d] = m;
  if (/dd\s*[/.-]\s*mm/i.test(hint)) return `${d}/${mo}/${y}`;
  if (/mm\s*[/.-]\s*dd/i.test(hint)) return `${mo}/${d}/${y}`;
  return iso;
}
export const dateAdapter: Adapter = {
  kinds: ["date"],
  async fill(page, el, field, value) {
    const v = Array.isArray(value) ? value[0]! : value;
    const type = await el.getAttribute("type").catch(() => null);
    const hint = `${await el.getAttribute("placeholder").catch(() => "")} ${field.label}`;
    return textAdapter.fill(page, el, { ...field, kind: "text" },
      type === "date" ? v : formatDate(v, hint));
  },
  readBack: (el, field) => textAdapter.readBack(el, field),
};
