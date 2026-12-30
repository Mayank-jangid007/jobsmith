import type { FieldKind } from "../scan/types.ts";
import type { Adapter } from "./types.ts";
import { textAdapter } from "./text.ts";
import { selectAdapter } from "./select.ts";
import { radioAdapter } from "./radio.ts";
import { checkboxAdapter } from "./checkbox.ts";
import { comboboxAdapter } from "./combobox.ts";
import { multiselectAdapter } from "./multiselect.ts";
import { dateAdapter } from "./date.ts";
import { fileAdapter } from "./file.ts";
import { richtextAdapter } from "./richtext.ts";

// Unknown widget: never fill blind. Caller makes a bug packet + needs_input.
export const unknownAdapter: Adapter = {
  kinds: ["unknown"],
  async fill() { return { ok: false, reason: "not_interactable", detail: "unknown_widget" }; },
  async readBack() { return ""; },
};

const registry = new Map<FieldKind, Adapter>();
for (const a of [textAdapter, selectAdapter, radioAdapter, checkboxAdapter,
  comboboxAdapter, multiselectAdapter, dateAdapter, fileAdapter, richtextAdapter])
  for (const k of a.kinds) registry.set(k, a);

export const getAdapter = (k: FieldKind): Adapter => registry.get(k) ?? unknownAdapter;
export { fillCombobox } from "./combobox.ts";
export type { Adapter, FillResult } from "./types.ts";
