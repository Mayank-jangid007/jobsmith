import type { AiDecision } from "./schema.ts";
import { verifyAiDecision } from "./schema.ts";
import { protectedQuestion } from "@jobsmith/core";
import { rulePrompt, type RuleContext } from "../rules/retrieve.ts";
import { FORM_FILL_PLAYBOOK, geminiModelName } from "../stuck.ts";

// Gemini only when rules + answer bank fail. Only needed facts sent;
// never password/OTP/captcha/cookies. Key from env, never logged.
export function buildPrompt(label: string, kind: string,
  options: readonly string[] | undefined, facts: string): string {
  return [
    "You fill a job application form field using ONLY the provided facts.",
    'If the facts do not contain the answer, return {"decision":"unknown","reason":"not_in_facts"}.',
    "Never guess. Never infer salary, visa, demographic or legal answers.",
    "Return JSON matching the schema. Quote the exact fact used in evidence.quote.",
    FORM_FILL_PLAYBOOK,
    `FIELD: ${label}  KIND: ${kind}  OPTIONS: ${JSON.stringify(options ?? [])}`,
    `FACTS: ${facts}`,
  ].join("\n");
}

export async function geminiDecide(label: string, kind: string,
  options: readonly string[] | undefined, facts: string,
  fetchFn: typeof fetch = fetch, context: RuleContext = {})
  : Promise<{ ok: true; value: string } | { ok: false; reason: string }> {
  const key = (process.env.GEMINI_API_KEY ?? "").trim().replace(/^["']|["']$/g, "").replace(/\s+/g, "");
  if (!key) return { ok: false, reason: "gemini_not_configured" };
  if (protectedQuestion(label, kind)) return { ok: false, reason: "protected_field" };
  const model = geminiModelName(process.env.GEMINI_MODEL);
  try {
    const rules = await rulePrompt("field", JSON.stringify({ label, kind, options }), context);
    const res = await fetchFn(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ parts: [{ text: rules + buildPrompt(label, kind, options, facts) }] }],
          generationConfig: { temperature: 0, responseMimeType: "application/json" } }) });
    if (!res.ok) return { ok: false, reason: `gemini_http_${res.status}` };
    const data = await res.json() as
      { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    const decision = JSON.parse(text) as AiDecision;
    const result = verifyAiDecision(decision, facts, options);
    if (rules && result.ok && (decision.decision !== "answer" || result.value !== decision.evidence.quote))
      return { ok: false, reason: "answer_not_in_evidence" };
    return result;
  } catch { return { ok: false, reason: "gemini_error" }; }
}
