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
  willingToRelocate: "", noticePeriod: "", currentCtc: "", gender: "",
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
  "Vercel": ["vercel"], "Figma": ["figma"],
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

export function parseResumeText(text: string, fileName = ""): CandidateProfile {
  const clean = stripNullBytes(text).replace(/\r/g, "").replace(/[ \t]+/g, " ").trim()
  const lines = clean.split("\n").map(line => line.trim()).filter(Boolean)
  const email = firstMatch(clean, /([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/i)
  const phone = firstMatch(clean, /(\+?91[\s-]?[6-9]\d{9}|\b[6-9]\d{9}\b)/)
  const links = [...new Set((clean.match(/(?:https?:\/\/|www\.)[^\s),]+|(?:github|linkedin)\.com\/[^\s),]+/gi) ?? [])
    .map(link => link.replace(/[.;]+$/, "")))].slice(0, 8)
  const years = clean.match(/(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)(?:\s+of)?\s+(?:experience|exp)/i)
  const headline = lines.find(line =>
    /(developer|engineer|designer|analyst|intern|full[ -]?stack|front[ -]?end|back[ -]?end)/i.test(line) && line.length <= 90,
  ) ?? ""
  const nameCandidate = lines.find(line =>
    line.length >= 3 && line.length <= 45 && /^[A-Za-z][A-Za-z .'-]+$/.test(line) &&
    !/(resume|curriculum|developer|engineer|skills|experience|education|profile|summary)/i.test(line),
  ) ?? ""
  const education = lines.find(line =>
    /(b\.?tech|b\.?e\.?|bca|mca|bachelor|master|university|institute|college)/i.test(line),
  ) ?? ""
  const location = firstMatch(clean, /\b(Bengaluru|Bangalore|Gurugram|Gurgaon|Delhi|Noida|Mumbai|Pune|Hyderabad|Chennai|Kolkata|Ahmedabad|Jaipur|Jodhpur|Remote)(?:,\s*India)?\b/i)
  const summaryLine = lines.find(line => line.length >= 70 && line.length <= 320) ?? ""
  return {
    ...emptyProfile,
    name: nameCandidate,
    headline,
    email,
    phone,
    location,
    yearsExperience: years ? Number(years[1]) : null,
    skills: extractSkills(clean),
    links,
    summary: summaryLine,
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
