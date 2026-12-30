import { findSavedAnswer, type SavedAnswerLite } from "../../../../packages/answers/src/match.ts";
import type { FieldDescriptor } from "../scan/types.ts";
import { canonicalKey } from "./rules.ts";

// Ladder: fixed rules -> answer bank -> AI (caller) -> ask user.
// Never guesses: unresolved required fields come back as needs_input batch.
export type Resolution =
  | { field: FieldDescriptor; kind: "hit"; value: string; source: "profile" | "saved" }
  | { field: FieldDescriptor; kind: "needs_input"; reason: string }
  | { field: FieldDescriptor; kind: "skip"; reason: string };

export function resolveField(field: FieldDescriptor,
  profileValues: Record<string, string | undefined>,
  bank: readonly SavedAnswerLite[],
  ctx: { company?: string; country?: string } = {}): Resolution {
  if (field.currentValue) return { field, kind: "skip", reason: "already_filled" };
  const key = canonicalKey(field.label);
  if (key && profileValues[key])
    return { field, kind: "hit", value: profileValues[key]!, source: "profile" };
  const m = findSavedAnswer(bank, { question: field.label, fieldKind: field.kind,
    options: field.options, company: ctx.company, country: ctx.country });
  if (m.kind === "hit") return { field, kind: "hit", value: m.answer, source: "saved" };
  if (!field.required) return { field, kind: "skip", reason: "optional_unknown" };
  return { field, kind: "needs_input", reason: m.reason };
}

export const resolveAll = (fields: FieldDescriptor[],
  profileValues: Record<string, string | undefined>,
  bank: readonly SavedAnswerLite[],
  ctx: { company?: string; country?: string } = {}) =>
  fields.map(f => resolveField(f, profileValues, bank, ctx));
