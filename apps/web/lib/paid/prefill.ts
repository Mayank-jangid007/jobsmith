// Prefilled official apply link (Mayank, 30 Dec 2026): alternative to
// the live captcha takeover - open the official board form with the
// fields the agent filled carried in URL parameters, solve the captcha
// there, submit. Boards differ in which parameters they honour, so the
// tracker says exactly which fields were put in the link and that the
// resume file can never travel in a URL (user uploads it there).
// Only official board hosts, only the signed-in owner's own profile /
// saved answers (built server-side in the queue route).
export interface PrefillProfile {
  name?: string | null; email?: string | null; phone?: string | null
  location?: string | null; links?: string[] | null
  resumeFileName?: string | null
}
export interface PrefilledLink {
  url: string; board: string; fields: string[]
  resumeFileName: string | null
}

interface PrefillValues {
  name: string; firstName: string; lastName: string; email: string
  phone: string; location: string; company: string; linkedin: string
  github: string; portfolio: string
}
const BOARDS: { host: RegExp; board: string;
  params: (v: PrefillValues) => [string, string, string][] }[] = [
  { host: /(^|\.)lever\.co$/i, board: "Lever", params: v => [
    ["name", v.name, "Full name"], ["email", v.email, "Email"],
    ["phone", v.phone, "Phone"], ["location", v.location, "Current location"],
    ["org", v.company, "Current company"],
    ["urls[LinkedIn]", v.linkedin, "LinkedIn URL"],
    ["urls[GitHub]", v.github, "GitHub URL"],
    ["urls[Portfolio]", v.portfolio, "Portfolio URL"],
  ] },
  { host: /(^|\.)greenhouse\.io$/i, board: "Greenhouse", params: v => [
    ["first_name", v.firstName, "First name"], ["last_name", v.lastName, "Last name"],
    ["email", v.email, "Email"], ["phone", v.phone, "Phone"],
    ["location", v.location, "Location"],
    ["linkedin_profile", v.linkedin, "LinkedIn URL"],
  ] },
  { host: /(^|\.)ashbyhq\.com$/i, board: "Ashby", params: v => [
    ["name", v.name, "Name"], ["email", v.email, "Email"],
    ["phone", v.phone, "Phone"],
    ["_systemfield_name", v.name, "Name"], ["_systemfield_email", v.email, "Email"],
    ["_systemfield_phone", v.phone, "Phone"],
    ["linkedinUrl", v.linkedin, "LinkedIn URL"],
    ["githubUrl", v.github, "GitHub URL"],
  ] },
  { host: /(^|\.)workable\.com$/i, board: "Workable", params: v => [
    ["firstname", v.firstName, "First name"], ["lastname", v.lastName, "Last name"],
    ["email", v.email, "Email"], ["phone", v.phone, "Phone"],
    ["address", v.location, "Address"],
  ] },
  { host: /(^|\.)smartrecruiters\.com$/i, board: "SmartRecruiters", params: v => [
    ["firstName", v.firstName, "First name"], ["lastName", v.lastName, "Last name"],
    ["email", v.email, "Email"], ["phoneNumber", v.phone, "Phone"],
    ["location", v.location, "Location"],
  ] },
  { host: /(^|\.)recruitee\.com$/i, board: "Recruitee", params: v => [
    ["name", v.name, "Full name"], ["email", v.email, "Email"],
    ["phone", v.phone, "Phone"],
  ] },
  { host: /(^|\.)headcountlabs\.com$/i, board: "Headcount", params: v => [
    ["name", v.name, "Full name"], ["email", v.email, "Email"],
    ["phone", v.phone, "Phone"], ["linkedin", v.linkedin, "LinkedIn URL"],
  ] },
]

function savedValue(saved: { question: string; value: string }[],
  pattern: RegExp): string {
  // Newest saved answer wins (rows arrive newest-first from the route,
  // but do not depend on it for a single match).
  return saved.find(item => pattern.test(item.question))?.value.trim() ?? ""
}

export function prefilledApplyUrl(applyUrl: string, profile: PrefillProfile,
  saved: { question: string; value: string }[] = []): PrefilledLink | null {
  let url: URL
  try { url = new URL(applyUrl) } catch { return null }
  if (url.protocol !== "https:") return null
  const board = BOARDS.find(b => b.host.test(url.hostname))
  if (!board) return null
  const links = (profile.links ?? []).map(link =>
    /^https?:\/\//i.test(link) ? link : "https://" + link)
  const name = (profile.name ?? "").trim()
  const [firstName, ...rest] = name.split(/\s+/)
  const values: PrefillValues = {
    name, firstName: firstName ?? "", lastName: rest.join(" "),
    email: (profile.email ?? "").trim(),
    phone: (profile.phone ?? "").trim(),
    location: (profile.location ?? "").trim() ||
      savedValue(saved, /current location|where (?:are you|do you) (?:based|live)/i),
    company: savedValue(saved, /current (?:company|employer|organization|organisation)/i),
    linkedin: links.find(l => /linkedin\.com/i.test(l)) ??
      savedValue(saved, /linkedin/i),
    github: links.find(l => /github\.com/i.test(l)) ??
      savedValue(saved, /github/i),
    portfolio: links.find(l => !/linkedin\.com|github\.com/i.test(l)) ??
      savedValue(saved, /portfolio|personal (?:website|site)/i),
  }
  const fields: string[] = []
  for (const [param, value, label] of board.params(values)) {
    if (!value) continue
    url.searchParams.set(param, value)
    if (!fields.includes(label)) fields.push(label)
  }
  if (!fields.length) return null
  return { url: url.href, board: board.board, fields,
    resumeFileName: profile.resumeFileName?.trim() || null }
}

// Owner-only resume download so the user can upload the exact file the
// agent used on the prefilled official form. Filename is sanitized for
// the Content-Disposition header; bytes come from the saved base64.
export function resumeDownload(profile: {
  resumeFileName?: string | null; resumeData?: string | null
  resumeMediaType?: string | null
}): { fileName: string; mediaType: string; bytes: Buffer } | null {
  if (!profile.resumeData) return null
  let bytes: Buffer
  try { bytes = Buffer.from(profile.resumeData, "base64") } catch { return null }
  if (!bytes.length) return null
  const fileName = (profile.resumeFileName ?? "resume.pdf")
    .replace(/[^\w .()-]+/g, "_").trim() || "resume.pdf"
  return { fileName, bytes,
    mediaType: profile.resumeMediaType?.trim() || "application/pdf" }
}
