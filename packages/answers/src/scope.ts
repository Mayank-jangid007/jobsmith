import type { AnswerScope } from "./match.ts";
import { normalizeQuestion } from "./match.ts";

// Which answers must not silently reuse across companies/countries.
export function scopeForQuestion(question: string): AnswerScope {
  const q = normalizeQuestion(question);
  if (/why (do you want|us|this company)|cover letter|rejected|terminated|criminal|legal|disability|health|gender|race|ethnic|veteran/.test(q))
    return "NEVER_REUSE";
  if (/authoriz|sponsorship|visa|work permit|right to work/.test(q)) return "PER_COUNTRY";
  if (/ctc|salary|compensation|referral|how did you hear/.test(q)) return "PER_COMPANY";
  return "GLOBAL";
}
