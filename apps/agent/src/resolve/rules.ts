// Canonical keys, specific first, anchored where ambiguity is likely
// ("name" must not match "company name"). Two matches = ambiguous -> ask.
export const CANONICAL: Array<{ key: string; re: RegExp }> = [
  { key: "first_name", re: /^(first|given) name$/ },
  { key: "last_name", re: /^(last|family|sur) ?name$/ },
  { key: "full_name", re: /^(full )?name$|^your name$|^candidate name$/ },
  { key: "email", re: /e-?mail/ },
  { key: "phone", re: /(phone|mobile|contact) ?(number|no)?/ },
  { key: "resume", re: /\b(resume|cv)\b/ },
  { key: "cover_letter", re: /cover letter/ },
  { key: "linkedin", re: /linkedin/ },
  { key: "github", re: /github/ },
  { key: "portfolio", re: /(portfolio|personal (site|website))/ },
  { key: "current_ctc", re: /current (ctc|salary|compensation)/ },
  { key: "expected_ctc", re: /(expected|desired) (ctc|salary|compensation)/ },
  { key: "notice", re: /notice period|availability to join|earliest start/ },
  { key: "location", re: /^(current )?(city|location)$|where are you (based|located)/ },
  { key: "skills", re: /^(skills|tech stack|technologies)$/ },
  { key: "experience_years", re: /years? of (total )?experience/ },
];

export const normalizeLabel = (s: string) =>
  s.toLowerCase().replace(/[*?:]/g, " ").replace(/\s+/g, " ").trim();

export function canonicalKey(label: string): string | null {
  const l = normalizeLabel(label);
  const hits = CANONICAL.filter(c => c.re.test(l));
  return hits.length === 1 ? hits[0]!.key : null;
}
