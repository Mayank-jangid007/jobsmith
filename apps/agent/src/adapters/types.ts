import type { Locator, Page } from "playwright";
import type { FieldDescriptor, FieldKind } from "../scan/types.ts";

export type FillResult =
  | { ok: true; readBack: string }
  | { ok: false; reason: "no_options" | "no_confident_match" | "verify_failed"
      | "not_interactable" | "timeout"; optionsSeen?: string[]; detail?: string };

export interface Adapter {
  kinds: FieldKind[];
  fill(page: Page, el: Locator, field: FieldDescriptor,
       value: string | string[]): Promise<FillResult>;
  readBack(el: Locator, field: FieldDescriptor): Promise<string>;
}

export const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
export function optionSimilarity(a: string, b: string): number {
  const x = norm(a), y = norm(b);
  if (x === y) return 1;
  if (x.startsWith(y) || y.startsWith(x)) return 0.9;
  if (x.includes(y) || y.includes(x)) return 0.8;
  const A = new Set(x.split(" ")), B = new Set(y.split(" "));
  const inter = [...A].filter(t => B.has(t)).length;
  return inter / new Set([...A, ...B]).size;
}
export function bestOption(texts: string[], wanted: string, min = 0.6) {
  let idx = -1, score = 0;
  texts.forEach((t, i) => { const s = optionSimilarity(t, wanted);
    if (s > score) { score = s; idx = i; } });
  return idx >= 0 && score >= min ? { idx, score, text: texts[idx]! } : null;
}
