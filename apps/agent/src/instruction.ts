import { rulePrompt, type RuleContext } from "./rules/retrieve.ts"
import { geminiModelName } from "./stuck.ts"

// User instruction parsing (1 Jan 2027). The user may write e.g.
// "dont click verify, click first row second column then third row
// second and third column then send screenshot again dont click
// verify". The agent must understand it exactly: grid positions are
// parsed, "dont click verify" is a hard guard, and a fresh
// screenshot is sent back. CAPTCHA tiles themselves are clicked by
// the user on the official form (agent never solves a captcha);
// the parsed positions are echoed in the tracker so the user sees
// the instruction was understood, and Verify is never clicked.
export interface ParsedInstruction {
  raw: string
  gridClicks: { row: number; column: number }[]
  dontClickVerify: boolean
  clickVerify: boolean
  retry: boolean
  screenshotAgain: boolean
  mentionsCaptcha: boolean
}
const ORDINAL: Record<string, number> = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5,
  "1st": 1, "2nd": 2, "3rd": 3, "4th": 4, "5th": 5,
}
const num = (w: string) => ORDINAL[w.toLowerCase()] ?? Number(w)
export function parseInstruction(raw: string): ParsedInstruction {
  const text = ` ${raw.toLowerCase().replace(/’/g, "'")} `
  const gridClicks: { row: number; column: number }[] = []
  // "first row second column", "third row second and third column",
  // "row 1 column 2", "r1c2"
  const rowRe = /(first|second|third|fourth|fifth|\d+(?:st|nd|rd|th)?)\s+row\s+((?:(?:first|second|third|fourth|fifth|\d+(?:st|nd|rd|th)?)\s*(?:and|,|&)?\s*)+?)\s*columns?\b/g
  for (const m of text.matchAll(rowRe)) {
    const row = num(m[1]!)
    for (const c of m[2]!.matchAll(/first|second|third|fourth|fifth|\d+(?:st|nd|rd|th)?/g))
      gridClicks.push({ row, column: num(c[0]) })
  }
  for (const m of text.matchAll(/row\s*(\d+)\s*(?:,|and)?\s*col(?:umn)?\s*(\d+)/g))
    gridClicks.push({ row: Number(m[1]), column: Number(m[2]) })
  for (const m of text.matchAll(/\br(\d+)c(\d+)\b/g))
    gridClicks.push({ row: Number(m[1]), column: Number(m[2]) })
  const dontClickVerify = /(?:don'?t|do not|never|mat|nahi|nhi|bina)\s+(?:click|press|dabao|dabana)?\s*(?:the\s+)?verify/.test(text)
    || /verify\s+(?:mat|nahi|nhi|don'?t|do not)/.test(text)
  return {
    raw,
    gridClicks,
    dontClickVerify,
    // Verify tabhi click hoga jab user khud bole "click verify";
    // "dont click verify" hamesha jeetega. Apne se kabhi nahi.
    clickVerify: !dontClickVerify && /(?:click|press|dabao|dabana)\s+(?:the\s+)?verify\b/.test(text),
    retry: !/(?:don'?t|do not|never|no) retry|retry (?:mat|nahi|nhi)/.test(text)
      && /\bretry\b|phir se (?:try|karo)|dobara (?:try|karo)/.test(text),
    screenshotAgain: !/(?:don'?t|do not|never|no) (?:send |take )?(?:a )?(?:screenshot|ss|photo)|(?:ss|photo|screenshot) (?:mat|nahi|nhi)/.test(text)
      && /screenshot|ss\s+(?:bhejo|again|wapas)|photo\s+(?:bhejo|again)/.test(text),
    mentionsCaptcha: /captcha|verify|grid|row|column/.test(text),
  }
}
export function latestInstruction(
  saved: readonly { question: string; value: string }[],
  company: string, title: string): ParsedInstruction | null {
  const key = ("Instruction: " + company + " — " + title).toLowerCase()
  const last = saved.findLast(item => item.question.toLowerCase() === key)
  return last ? parseInstruction(last.value) : null
}
export function instructionNote(p: ParsedInstruction): string {
  const parts = ["Your instruction was read exactly:"]
  if (p.gridClicks.length)
    parts.push("tiles " + p.gridClicks.map(g =>
      `row ${g.row} column ${g.column}`).join(", ")
      + " — click these tiles yourself on the official form; the agent does not solve CAPTCHAs.")
  if (p.dontClickVerify) parts.push("Verify was NOT clicked, as you said.")
  else if (p.clickVerify) parts.push("You said click Verify — that happens only on your word, never on the agent's own.")
  else parts.push("Verify is never clicked unless you say so.")
  if (p.retry) parts.push("Retry will run as you said.")
  if (p.screenshotAgain) parts.push("Fresh screenshot attached, as you asked.")
  return parts.join(" ")
}

// Retrieval may help explain a request in the tracker. It has no action
// channel. Only the parser above and the user's own retry button authorize
// anything. Never send grid coordinates, cover letters or codes to the model.
export async function interpretInstruction(p: ParsedInstruction, context: RuleContext = {}) {
  const key = (process.env.GEMINI_API_KEY ?? "").trim().replace(/^["']|["']$/g, "").replace(/\s+/g, "")
  if (!key || !process.env.DATABASE_URL) return
  try {
    const words = p.raw.toLowerCase().replace(/’/g, "'").match(/\b(?:do|not|no|don't|dont|never|mat|nahi|nhi|bina|click|press|verify|retry|screenshot|again|send|photo|ss|bhejo|captcha|grid|cover|letter|resume|upload|skip|dobara|try|karo|fill|field|dropdown|option|select|check|submit)\b/g)
    const instruction = words?.slice(0, 60).join(" ") || "Unrecognized tracker instruction"
    const rules = await rulePrompt("instruction", instruction, context)
    if (!rules) return
    const prompt = rules + 'Classify the main explicit user request. Return only JSON {"intent":"avoidVerify"|"screenshot"|"retry"|"manualVerify"|"unknown"}. Never authorize actions. User words: ' + instruction
    const model = geminiModelName(process.env.GEMINI_MODEL)
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" +
      encodeURIComponent(model) + ":generateContent", {
      method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0, responseMimeType: "application/json" } }),
      signal: AbortSignal.timeout(3500),
    })
    if (!response.ok) return
    const data = await response.json() as { candidates?: { content?: { parts?: { text?: string }[] } }[] }
    const intent = JSON.parse(data.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}").intent
    const detail = intent === "avoidVerify" && p.dontClickVerify ? "Leave Verify untouched."
      : intent === "manualVerify" && p.clickVerify && !p.dontClickVerify ? "Verification stays on the official form."
      : intent === "screenshot" && p.screenshotAgain ? "Show a fresh screenshot."
      : intent === "retry" && p.retry ? "Retry requested." : null
    if (detail) context.onEvent?.("diagnostic", "User instruction understood", detail)
  } catch { /* The original parsed instruction remains authoritative. */ }
}
