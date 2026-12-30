// Gemini structured decision. Evidence quote MUST literally exist in the
// facts sent; otherwise unconfirmed and never filled.
export type AiDecision =
  | { decision: "answer"; optionIndex?: number; text?: string;
      evidence: { profileKey: string; quote: string } }
  | { decision: "unknown"; reason: string };

export function verifyAiDecision(d: AiDecision, facts: string,
  options?: readonly string[]): { ok: true; value: string } | { ok: false; reason: string } {
  if (d.decision === "unknown") return { ok: false, reason: d.reason };
  if (!d.evidence?.quote || !facts.includes(d.evidence.quote))
    return { ok: false, reason: "evidence_quote_not_in_facts" };
  if (d.optionIndex !== undefined) {
    if (!options || d.optionIndex < 0 || d.optionIndex >= options.length)
      return { ok: false, reason: "option_index_out_of_range" };
    return { ok: true, value: options[d.optionIndex]! };
  }
  if (!d.text) return { ok: false, reason: "empty_answer" };
  return { ok: true, value: d.text };
}

export const confirmSubmitted = (pageText: string, quote: string) =>
  quote.length > 3 && pageText.includes(quote);
