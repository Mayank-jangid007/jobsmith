// Learning answer bank matching. Fuzzy match alone is dangerous:
// "require sponsorship" vs "do NOT require", "5+ years" vs "3+ years",
// "authorized in India" vs "in the US" must never reuse. riskyDiff guards.
export const normalizeQuestion = (q: string) =>
  q.toLowerCase().replace(/[*?:()[\]]/g, " ").replace(/\s+/g, " ").trim();

const NEGATIONS = /\b(not|no|never|without|none|n't)\b/;
const COUNTRIES = ["india", "usa", "us", "uk", "canada", "germany", "australia", "singapore", "uae"];
const nums = (s: string) => (s.match(/\d+/g) ?? []).sort().join(",");
const countries = (s: string) =>
  COUNTRIES.filter(c => new RegExp(`\\b${c}\\b`).test(s)).sort().join(",");

export function riskyDiff(a: string, b: string): boolean {
  const x = normalizeQuestion(a), y = normalizeQuestion(b);
  if (NEGATIONS.test(x) !== NEGATIONS.test(y)) return true;
  if (nums(x) !== nums(y)) return true;
  if (countries(x) !== countries(y)) return true;
  return false;
}

export type AnswerScope = "GLOBAL" | "PER_COMPANY" | "PER_COUNTRY" | "NEVER_REUSE";
export type SavedAnswerLite = {
  questionNorm: string; fieldKind: string; optionsNorm?: string[];
  answer: string; scope: AnswerScope;
  company?: string | null; country?: string | null;
};
export type MatchResult =
  | { kind: "hit"; answer: string; score: number }
  | { kind: "ask"; reason: "no_match" | "scope" | "options_mismatch" | "risky_diff" };

// Token-overlap similarity (no new dependency). 1 = identical.
export function similarity(a: string, b: string): number {
  const x = normalizeQuestion(a), y = normalizeQuestion(b);
  if (x === y) return 1;
  if (!x || !y) return 0;
  const A = new Set(x.split(" ")), B = new Set(y.split(" "));
  const inter = [...A].filter(t => B.has(t)).length;
  return inter / new Set([...A, ...B]).size;
}

export function findSavedAnswer(
  bank: readonly SavedAnswerLite[],
  ctx: { question: string; fieldKind: string; options?: readonly string[];
         company?: string; country?: string },
  minSimilarity = 0.8,
): MatchResult {
  const q = normalizeQuestion(ctx.question);
  let best: SavedAnswerLite | undefined, bestScore = 0;
  for (const b of bank) {
    if (b.fieldKind !== ctx.fieldKind) continue;
    const s = similarity(q, b.questionNorm);
    if (s > bestScore) { bestScore = s; best = b; }
  }
  if (!best || bestScore < minSimilarity) return { kind: "ask", reason: "no_match" };
  if (riskyDiff(q, best.questionNorm)) return { kind: "ask", reason: "risky_diff" };
  if (best.scope === "NEVER_REUSE") return { kind: "ask", reason: "scope" };
  if (best.scope === "PER_COMPANY" && best.company !== ctx.company)
    return { kind: "ask", reason: "scope" };
  if (best.scope === "PER_COUNTRY" && best.country !== ctx.country)
    return { kind: "ask", reason: "scope" };
  if (ctx.options?.length) {
    const opts = ctx.options.map(normalizeQuestion);
    if (!opts.includes(normalizeQuestion(best.answer)))
      return { kind: "ask", reason: "options_mismatch" };
  }
  return { kind: "hit", answer: best.answer, score: bestScore };
}
