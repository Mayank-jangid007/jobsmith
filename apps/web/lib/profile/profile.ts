export interface CandidateProfile {
  name: string
  headline: string
  email: string
  phone: string
  location: string
  yearsExperience: number | null
  skills: string[]
  links: string[]
  summary: string
  education: string
  targetRoles: string[]
  preferredCities: string[]
  workMode: string
  expectedCtc: string
  availability: string
  workAuthorization: string
  sponsorshipRequired: string
  willingToRelocate: string
  passportStatus: string
  passportExpiry: string
  noticePeriod: string
  currentCtc: string
  gender: string
  disabilityStatus: string
  veteranStatus: string
  resumeFileName: string
  resumeText: string
  resumeData?: string
  resumeMediaType?: string
}

export const emptyProfile: CandidateProfile = {
  name: "", headline: "", email: "", phone: "", location: "",
  yearsExperience: null, skills: [], links: [], summary: "", education: "",
  targetRoles: [], preferredCities: [], workMode: "Any", expectedCtc: "",
  availability: "Immediate", workAuthorization: "India", sponsorshipRequired: "",
  willingToRelocate: "", passportStatus: "", passportExpiry: "", noticePeriod: "", currentCtc: "", gender: "",
  disabilityStatus: "", veteranStatus: "", resumeFileName: "", resumeText: "",
}

const skillAliases: Record<string, string[]> = {
  "JavaScript": ["javascript", "js", "ecmascript"],
  "TypeScript": ["typescript", "ts"],
  "React": ["react", "react.js", "reactjs"],
  "Next.js": ["next.js", "nextjs", "next js"],
  "Node.js": ["node.js", "nodejs", "node js", "node"],
  "Express": ["express", "express.js", "expressjs"],
  "HTML": ["html", "html5"], "CSS": ["css", "css3"],
  "Tailwind CSS": ["tailwind", "tailwindcss", "tailwind css"],
  "Python": ["python"], "Java": ["java"], "Spring Boot": ["spring boot", "springboot"],
  "C++": ["c++", "cpp"], "C#": ["c#", "csharp"], "Go": ["golang", "go"],
  "SQL": ["sql"], "PostgreSQL": ["postgresql", "postgres"],
  "MySQL": ["mysql"], "MongoDB": ["mongodb", "mongo"],
  "Redis": ["redis"], "AWS": ["aws", "amazon web services"],
  "Docker": ["docker"], "Kubernetes": ["kubernetes", "k8s"],
  "Git": ["git", "github", "gitlab"], "REST APIs": ["rest api", "rest apis", "restful"],
  "GraphQL": ["graphql"], "Prisma": ["prisma"], "tRPC": ["trpc"],
  "React Native": ["react native"], "Flutter": ["flutter"],
  "Android": ["android", "kotlin"], "iOS": ["ios", "swift"],
  "Machine Learning": ["machine learning", "ml"], "Data Structures": ["data structures", "dsa"],
  "Playwright": ["playwright"], "Testing": ["jest", "vitest", "unit testing", "testing"],
  "CI/CD": ["ci/cd", "github actions"], "Linux": ["linux"],
  "Vue": ["vue", "vue.js"], "Angular": ["angular"], "PHP": ["php", "laravel"],
  "Ruby": ["ruby", "rails"], "Django": ["django"], "Flask": ["flask"],
  "FastAPI": ["fastapi"], "Firebase": ["firebase"], "Supabase": ["supabase"],
  "Vercel": ["vercel"], "Figma": ["figma"], "Material UI": ["material ui", "mui"],
  "WebSockets": ["websockets", "websocket"], "JWT": ["jwt"], "OAuth 2.0": ["oauth 2.0", "oauth"],
  "OpenAI API": ["openai api", "openai"], "Razorpay": ["razorpay"], "GSAP": ["gsap"],
  "Cloudflare": ["cloudflare"],
}

export function canonicalSkill(value: string) {
  const key = value.trim().toLowerCase()
  for (const [name, aliases] of Object.entries(skillAliases)) {
    if (name.toLowerCase() === key || aliases.includes(key)) return name
  }
  return value.trim()
}

export function uniqueSkills(values: readonly string[]) {
  const seen = new Set<string>()
  return values.map(canonicalSkill).filter(skill => {
    const key = skill.toLowerCase()
    if (!skill || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function splitList(value: string) {
  return uniqueSkills(value.split(/[,;\n|]/).map(item => item.trim()).filter(Boolean))
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

export function extractSkills(text: string) {
  const lower = ` ${text.toLowerCase()} `
  const found: string[] = []
  for (const [name, aliases] of Object.entries(skillAliases)) {
    const hit = aliases.some(alias => {
      const pattern = new RegExp(`(^|[^a-z0-9+#.])${escapeRegExp(alias)}(?=$|[^a-z0-9+#])`, "i")
      return pattern.test(lower)
    })
    if (hit) found.push(name)
  }
  return found
}

function firstMatch(text: string, pattern: RegExp) {
  return text.match(pattern)?.[1]?.trim() ?? ""
}

// Postgres text columns reject NUL (0x00) and invalid UTF-8 (error 22021).
// PDF/DOCX parsers leak raw binary into parsed fields, so strip NUL and other
// C0 control chars (keeping \n and \t) from every text value before storage.
export function stripNullBytes(value: string) {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
}

// resumeData must be base64 text, never raw binary. If a client sends raw
// bytes decoded as a binary string, re-encode them; valid base64 passes through.
export function ensureBase64ResumeData(value: unknown): string | undefined {
  if (typeof value !== "string" || !value || value.length > 7000000) return undefined
  const compact = value.replace(/\s/g, "")
  if (/^[A-Za-z0-9+/]+={0,2}$/.test(compact) && compact.length % 4 === 0) return compact
  try {
    if (typeof Buffer !== "undefined") return Buffer.from(value, "binary").toString("base64")
    let binary = ""
    for (let i = 0; i < value.length; i++) binary += String.fromCharCode(value.charCodeAt(i) & 0xff)
    return btoa(binary)
  } catch { return undefined }
}

const sectionHeadings = /^(professional summary|summary|profile summary|objective|technical skills|skills|core skills|experience|work experience|professional experience|employment history|projects|education|certifications?|achievements?|languages|interests)$/i

function sectionLines(lines: string[], names: RegExp): string[] {
  const out: string[] = []
  let inside = false
  for (const line of lines) {
    if (sectionHeadings.test(line.trim())) { inside = names.test(line.trim()); continue }
    if (inside) out.push(line)
  }
  return out
}

// Union of MM/YYYY - MM/YYYY|Present ranges in the experience section,
// in years rounded to the nearest half. Only ranges actually printed.
function experienceYears(lines: string[]): number | null {
  const months = new Set<number>()
  const now = new Date()
  for (const line of sectionLines(lines, /experience|employment/i)) {
    for (const match of line.matchAll(/(\d{1,2})\/(\d{4})\s*(?:[-\u2013\u2014\u0001]\s*)?(?:(\d{1,2})\/(\d{4})|(present|current))/gi)) {
      const from = Number(match[2]) * 12 + Number(match[1]) - 1
      const to = match[5] ? now.getFullYear() * 12 + now.getMonth()
        : Number(match[4]) * 12 + Number(match[3]) - 1
      for (let month = from; month <= Math.min(to, from + 600); month++) months.add(month)
    }
  }
  if (!months.size) return null
  return Math.max(0.5, Math.round(months.size / 6) / 2)
}

export function parseResumeText(text: string, fileName = ""): CandidateProfile {
  const clean = stripNullBytes(text).replace(/\r/g, "").replace(/[ \t]+/g, " ").trim()
  const lines = clean.split("\n").map(line => line.trim()).filter(Boolean)
  const email = firstMatch(clean, /([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/i)
  const phone = firstMatch(clean, /(\+?91[\s-]?[6-9]\d{9}|\b[6-9]\d{9}\b)/)
  const linkSeen = new Set<string>()
  const links = (clean.match(/(?:https?:\/\/|www\.)[^\s),|]+|(?:github|linkedin)\.com\/[^\s),|]+|\b(?:[a-z0-9-]+\.)+(?:in|io|dev|app|com|co)(?:\/[^\s),|]*)?/gi) ?? [])
    .map(link => link.replace(/[.;]+$/, ""))
    .filter(link => {
      const key = link.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "")
      if (linkSeen.has(key) || key.includes("@") || /^(gmail|yahoo|outlook|hotmail)\.com$/.test(key) || email.toLowerCase().endsWith("@" + key) || /\.(js|ts|tsx|json|md|pdf)$/i.test(key)) return false
      linkSeen.add(key); return true
    }).slice(0, 10)
  const years = clean.match(/(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)(?:\s+of)?\s+(?:experience|exp)/i)
  const nameCandidate = lines.slice(0, 3).find(line =>
    /^[A-Za-z][A-Za-z .'-]{2,44}$/.test(line) && line.trim().split(/\s+/).length <= 4 &&
    !/(resume|curriculum|developer|engineer|skills|experience|education|profile|summary)/i.test(line),
  ) ?? ""
  const headline = lines.slice(0, 6).find(line =>
    line !== nameCandidate && line.length <= 70 &&
    /(developer|engineer|designer|analyst|intern|full[ -]?stack|front[ -]?end|back[ -]?end)/i.test(line) &&
    !/@|\d{5,}|\|/.test(line),
  ) ?? ""
  const summarySection = sectionLines(lines, /summary|objective/i).join(" ").replace(/\s+/g, " ").trim()
  const summary = (summarySection || lines.find(line => line.length >= 70 && line.length <= 320) || "").slice(0, 600)
  const educationSection = sectionLines(lines, /education/i)
  const education = (educationSection.filter(line => !/^\d{4}\s*[-\u2013]?\s*\d{4}$/.test(line)).slice(0, 2).join(", ") ||
    lines.find(line => /(b\.?tech|b\.?e\.?|bca|mca|bachelor|master|university|institute|college)/i.test(line)) || "").slice(0, 300)
  const locationMatch = clean.match(/\b(Bengaluru|Bangalore|Gurugram|Gurgaon|Delhi|Noida|Mumbai|Pune|Hyderabad|Chennai|Kolkata|Ahmedabad|Jaipur|Jodhpur|Remote)(?:,\s*([A-Za-z ]+?))?(?=\s*(?:\(|\||\n|$))/i)
  const location = locationMatch ? [locationMatch[1], locationMatch[2]?.trim()].filter(Boolean).join(", ") : ""
  // Skills printed in the skills section first (exact resume wording),
  // then anything else the alias scan finds in the whole text.
  const printedSkills = sectionLines(lines, /skills/i)
    .flatMap(line => line.replace(/^[^:]{0,30}:/, "").split(/[,;|]/))
    .map(item => item.replace(/\([^)]*\)/g, "").trim())
    .filter(item => item.length >= 2 && item.length <= 40)
  const skills = uniqueSkills([...printedSkills, ...extractSkills(clean)]).slice(0, 40)
  return {
    ...emptyProfile,
    name: nameCandidate,
    headline,
    email,
    phone,
    location,
    yearsExperience: years ? Number(years[1]) : experienceYears(lines),
    skills,
    links,
    summary,
    education,
    resumeFileName: fileName,
    resumeText: clean.slice(0, 60000),
  }
}

export function sanitizeProfile(input: unknown): CandidateProfile {
  const value = (input && typeof input === "object" ? input : {}) as Record<string, unknown>
  const text = (key: string, max = 500) => typeof value[key] === "string" ? stripNullBytes(value[key]).slice(0, max).trim() : ""
  const list = (key: string) => Array.isArray(value[key])
    ? uniqueSkills(value[key].filter((item): item is string => typeof item === "string").map(stripNullBytes).slice(0, 80))
    : splitList(text(key, 2000))
  const years = typeof value.yearsExperience === "number" && Number.isFinite(value.yearsExperience)
    ? Math.min(50, Math.max(0, value.yearsExperience)) : null
  return {
    name: text("name", 120), headline: text("headline", 160), email: text("email", 160),
    phone: text("phone", 40), location: text("location", 120), yearsExperience: years,
    skills: list("skills"), links: list("links").slice(0, 10), summary: text("summary", 2000),
    education: text("education", 500), targetRoles: list("targetRoles"),
    preferredCities: list("preferredCities"), workMode: text("workMode", 40) || "Any",
    expectedCtc: text("expectedCtc", 80), availability: text("availability", 80) || "Immediate",
    workAuthorization: text("workAuthorization", 120) || "India",
    sponsorshipRequired: text("sponsorshipRequired", 40),
    willingToRelocate: text("willingToRelocate", 40),
    passportStatus: text("passportStatus", 40),
    passportExpiry: text("passportExpiry", 40),
    noticePeriod: text("noticePeriod", 80), currentCtc: text("currentCtc", 80),
    gender: text("gender", 80), disabilityStatus: text("disabilityStatus", 120),
    veteranStatus: text("veteranStatus", 120),
    resumeFileName: text("resumeFileName", 240), resumeText: text("resumeText", 60000),
    resumeData: ensureBase64ResumeData(value.resumeData),
    resumeMediaType: text("resumeMediaType", 120) || undefined,
  }
}

export interface MatchableJob { skills: readonly string[] }

export function scoreJob(profileSkills: readonly string[], job: MatchableJob) {
  const known = new Set(uniqueSkills(profileSkills).map(skill => skill.toLowerCase()))
  const requested = uniqueSkills(job.skills)
  const matchedSkills = requested.filter(skill => known.has(skill.toLowerCase()))
  const missingSkills = requested.filter(skill => !known.has(skill.toLowerCase()))
  return {
    matchedSkills, missingSkills,
    score: requested.length ? Math.round(100 * matchedSkills.length / requested.length) : 0,
  }
}

// Stored profile cleanup (2 Jan 2027 audit): old saves carried a wrong
// Splitza summary, concatenated roles/cities and junk links, and the
// agent faithfully filled forms with them. Clean on the way out so a
// stale save cannot poison a run; the user can still edit everything.
export function cleanProfileData<T extends object>(profileIn: T): T {
  const profile = profileIn as Partial<CandidateProfile>
  const splitList = (values?: string[]) => [...new Set((values ?? [])
    .flatMap(v => String(v).split(/[,;|]/)).map(v => v.trim()).filter(Boolean))]
  const links = [...new Set((profile.links ?? [])
    .map(v => String(v).trim().replace(/^(mailto|tel):/i, ""))
    .filter(v => /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(v) || /^https?:\/\//i.test(v))
    .map(v => /^https?:\/\//i.test(v) ? v : "https://" + v))]
  return { ...profileIn,
    // Polluted profile location holding a phone number (live
    // 2 Jan 2027) must never reach the agent as a location fact.
    location: /^\+?[\d\s-]{7,}$/.test((profile.location ?? "").trim())
      ? "" : profile.location,
    summary: (profile.summary ?? "")
      .replace(/group expense management application/gi, "subscription cost-sharing marketplace")
      .replace(/group-expense app/gi, "subscription cost-sharing marketplace"),
    targetRoles: splitList(profile.targetRoles),
    preferredCities: splitList(profile.preferredCities),
    skills: [...new Set((profile.skills ?? []).map(canonicalSkill).filter(Boolean))],
    links } as T
}

// A saved answer whose shape cannot belong to its question (phone in a
// location answer, "No Passport" as salary) is a shifted old save:
// drop it so the agent asks or uses the profile instead of filling junk.
export function plausibleSavedAnswer(question: string, value: string): boolean {
  const q = question.toLowerCase(), v = value.trim()
  if (!v) return false
  if (/salary|ctc|compensation/.test(q) && !/\d/.test(v)) return false
  if (/expiry|expiration|date of birth|dob/.test(q) && !/\d/.test(v)) return false
  if (/location|city|address/.test(q) && /^\+?[\d\s-]{10,}$/.test(v)) return false
  if (/passport/.test(q) && /salary|expiry/.test(q) && !/\d/.test(v)) return false
  return true
}
