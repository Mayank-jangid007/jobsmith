import { textAdapter } from "./text.ts";
import type { Adapter } from "./types.ts";
export const richtextAdapter: Adapter = {
  kinds: ["richtext"],
  fill: (p, el, f, v) => textAdapter.fill(p, el, f, v),
  readBack: (el, f) => textAdapter.readBack(el, f),
};
