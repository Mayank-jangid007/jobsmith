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
  const text = ` ${raw.toLowerCase()} `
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
  return {
    raw,
    gridClicks,
    dontClickVerify: /(?:don'?t|do not|never|mat|nahi|nhi|bina)\s+(?:click|press|dabao|dabana)?\s*(?:the\s+)?verify/.test(text)
      || /verify\s+(?:mat|nahi|nhi|don'?t|do not)/.test(text),
    // Verify tabhi click hoga jab user khud bole "click verify";
    // "dont click verify" hamesha jeetega. Apne se kabhi nahi.
    clickVerify: !/(?:don'?t|do not|never|mat|nahi|nhi|bina)\s+(?:click|press|dabao|dabana)?\s*(?:the\s+)?verify/.test(text)
      && /(?:click|press|dabao|dabana)\s+(?:the\s+)?verify/.test(text),
    retry: /\bretry\b|phir se (?:try|karo)|dobara (?:try|karo)/.test(text),
    screenshotAgain: /screenshot|ss\s+(?:bhejo|again|wapas)|photo\s+(?:bhejo|again)/.test(text),
    mentionsCaptcha: /captcha|verify|grid|row|column/.test(text),
  }
}
export function latestInstruction(
  saved: readonly { question: string; value: string }[],
  company: string, title: string): ParsedInstruction | null {
  const mine = saved.filter(item => /^instruction:/i.test(item.question)
    && item.question.toLowerCase().includes(company.toLowerCase()))
  const last = mine.at(-1) ?? saved.filter(item =>
    /^instruction:/i.test(item.question)).at(-1)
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
