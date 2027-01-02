import { protectedQuestion, type Job, type Profile } from "@jobsmith/core"

export interface ApplicationProfile extends Profile {
  fullName?: string
  firstName?: string
  lastName?: string
  email?: string
  phone?: string
  location?: string
  headline?: string
  links?: readonly string[]
  summary?: string
  education?: string
  expectedCtc?: string
  availability?: string
  workAuthorization?: string
  sponsorshipRequired?: string
  willingToRelocate?: string
  passportStatus?: string; passportExpiry?: string
  noticePeriod?: string
  currentCtc?: string
  gender?: string
  disabilityStatus?: string
  veteranStatus?: string
  // Everything the user provided at signup/profile save. The agent must
  // answer from this first and ask only what is genuinely missing.
  resumeText?: string
  targetRoles?: readonly string[]
  preferredCities?: readonly string[]
  workMode?: string
}

export interface SavedAnswer {
  userId: string
  question: string
  value: string
  updatedAt?: string | Date | null
}

export interface FormQuestion {
  text: string
  options?: readonly string[]
}

export type AnswerProvider = (
  profile: ApplicationProfile, saved: readonly SavedAnswer[], job: Job, question: FormQuestion,
) => Promise<
  | { kind: "answer"; value: string; source: "profile" | "saved" }
  | { kind: "input"; question: FormQuestion }
>

function key(text: string) {
  // Boards expose raw field names as labels ("emailAddress", "phone_number",
  // "currentLocation"); split them or profile facts never match and the
  // agent asks for data the profile/resume already gave.
  return text.trim()
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .replace(/[_-]+/g, " ").replace(/[₹$€£]/g, " ")
    // Zoho "-None-" placeholder rides into the label ("First Name
    // -None-", "Passport Status -None-") and no profile fact matched.
    .replace(/\bnone\b/gi, " ").replace(/\s+/g, " ")
    .replace(/\blinked in\b/gi, "LinkedIn").replace(/\bgit hub\b/gi, "GitHub")
    .replace(/\bwhats app\b/gi, "WhatsApp").replace(/\s*\*$/, "").replace(/\?$/, "")
    .replace(/\s*\((?:required|optional|in )?(?:days?|months?|years?|inr|usd|lpa)?\)\s*$/i, "")
    .replace(/\s+in\s+(?:days?|months?|years?)\s*$/i, "").replace(/:$/, "").trim().toLowerCase()
}

// The unit a question asks in ("(in days)", "in months") is stripped from
// the label by key(), so it must be read from the original text. Losing it
// caused two live loops: "Please enter how quickly you would be able to
// start (in days)" (Playpower/Ashby) never derived from availability, and
// its saved answer never matched because the saved question canon kept
// "in days" while the label canon did not.
function unitOf(text: string): "days" | "months" | "years" | undefined {
  const m = text.match(/\((?:in\s+)?(days?|months?|years?)\)|\bin\s+(days?|months?|years?)\s*\??\s*$/i)
  const unit = (m?.[1] ?? m?.[2])?.toLowerCase()
  return unit ? (unit.replace(/s$/, "") + "s") as "days" | "months" | "years" : undefined
}

const startLabel = (label: string) =>
  /^(?:please enter )?(?:how (?:quickly|soon) (?:you would be able to|can you|could you|will you be able to|are you able to) (?:start|join)|how (?:quickly|soon) can you (?:start|join)|when can you (?:start|join)|notice period|availability|earliest (?:start|joining)(?: date)?|start date|joining (?:time|period)|time to join|how many days (?:do you need|until you can (?:start|join)))$/.test(label)

// Availability as a day count, only from what the profile actually says:
// Immediate/no notice = 0, "15 days" = 15, "2 weeks" = 14, "1 month" = 30.
function availabilityDays(profile: ApplicationProfile): number | undefined {
  const text = (profile.noticePeriod || profile.availability || "").trim().toLowerCase()
  if (!text) return undefined
  if (/^(?:immediate|immediately|0|no notice(?: period)?|none|available now|right away)$/.test(text)) return 0
  const m = text.match(/(\d+(?:\.\d+)?)\s*(days?|weeks?|months?)/)
  if (m) return Math.round(Number(m[1]) * (m[2]!.startsWith("week") ? 7 : m[2]!.startsWith("month") ? 30 : 1))
  if (/^\d+$/.test(text)) return Number(text)
  return undefined
}

function linkFor(profile: ApplicationProfile, host: string) {
  return profile.links?.find(link => link.toLowerCase().includes(host))
}

function fromProfile(profile: ApplicationProfile, label: string) {
  switch (label) {
    case "full name":
    case "name":
    case "your name":
    case "candidate name":
    case "applicant name": return profile.fullName
    case "first name":
    case "given name": return profile.firstName
    case "last name":
    case "surname":
    case "family name": return profile.lastName
    case "email":
    case "email address":
    case "your email": return profile.email
    case "phone":
    case "phone number":
    case "mobile":
    case "mobile number":
    case "contact number":
    case "telephone":
    case "whatsapp number": return profile.phone
    case "location":
    case "current location":
    case "city":
    case "current city":
    case "where are you located":
    case "where do you live": return profile.location
    case "current title":
    case "current role":
    case "job title":
    case "headline":
    case "professional headline": return profile.headline
    case "linkedin":
    case "linkedin url":
    case "linkedin profile":
    case "linkedin profile url": return linkFor(profile, "linkedin.com")
    case "github":
    case "github url":
    case "github profile":
    case "github profile url": return linkFor(profile, "github.com")
    case "portfolio":
    case "portfolio url":
    case "website":
    case "personal website":
    case "personal site":
      return profile.links?.find(link => !/linkedin\.com|github\.com/i.test(link))
    case "cover letter":
    case "summary":
    case "professional summary":
    case "about you":
    case "tell us about yourself": return profile.summary
    case "education":
    case "highest education":
    case "highest qualification":
    case "qualification": return profile.education
    case "expected salary":
    case "expected ctc":
    case "salary expectation":
    case "expected compensation": return profile.expectedCtc
    case "availability":
    case "notice period": return profile.noticePeriod || profile.availability
    case "notice period old":
    case "when can you start":
    case "earliest start date":
    case "start date": return profile.noticePeriod || profile.availability
    case "current ctc":
    case "current salary":
    case "current compensation": return profile.currentCtc
    case "gender": return profile.gender
    case "disability status": return profile.disabilityStatus
    case "veteran status": return profile.veteranStatus
    case "work authorization":
    case "work authorisation":
    case "authorized to work":
    case "authorised to work": return profile.workAuthorization
    case "years of experience":
    case "total experience":
    case "total years of experience":
    case "experience":
    case "experience in years":
      if (profile.yearsExperience !== undefined && Number.isFinite(profile.yearsExperience) &&
          profile.yearsExperience >= 0) return String(profile.yearsExperience)
  }
}

// A numeric profile answer (e.g. years "1") may match a unique option such as
// "1 year" or a range "0-1 years". Only a single unambiguous match is used.
function norm(v:string){return v.toLowerCase().replace(/[^a-z0-9]+/g," ").trim()}
function matchOption(value: string, options: readonly string[]) {
  const exact = options.filter(option => option === value)
  if (exact.length === 1) return exact[0]
  const n = options.filter(option => norm(option) === norm(value))
  if (n.length === 1) return n[0]
  const tokens = (v: string) => norm(v).split(" ").filter(Boolean)
  const hasPhrase = (haystack: string[], needle: string[]) => needle.length > 0 &&
    haystack.some((_, i) => needle.every((token, j) => haystack[i + j] === token))
  const contains = options.filter(option => hasPhrase(tokens(option), tokens(value)) ||
    hasPhrase(tokens(value), tokens(option)))
  if (contains.length === 1 && norm(value).length >= 2) return contains[0]
  // "Immediate" availability is the 0-days notice option boards offer;
  // without this mapping the known answer paused as an unknown question.
  if (/^(?:immediate|immediately|0|0 days|no notice(?: period)?|none)$/.test(norm(value))) {
    const zero = options.filter(option =>
      /^(?:immediate|immediately|0|0 days|no notice(?: period)?|none|less than \d+ days?)$/.test(norm(option)))
    if (zero.length === 1) return zero[0]
  }
  const lpa = value.match(/(\d+(?:\.\d+)?)\s*(?:lpa|lakhs?)/i)
  if (lpa) {
    const n = Number(lpa[1])
    const m = options.filter(option => {
      const r = option.match(/(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)/)
      if (r) return n >= Number(r[1]) && n <= Number(r[2])
      const one = option.match(/(\d+(?:\.\d+)?)\s*(?:lpa|lakhs?)/i)
      return one ? Number(one[1]) === n : false
    })
    if (m.length === 1) return m[0]
  }
  // Saved Yes/No vs board wording ("Have Passport", "Valid passport",
  // "Willing to work abroad - Yes"): unique semantic pick only.
  if (/^(?:yes|true)$/i.test(value.trim())) {
    const yes = options.filter(o => /^(?:yes\b|have\b|has\b|valid\b|willing\b)/i.test(o.trim()))
    if (yes.length === 1) return yes[0]
  }
  if (/^(?:no|false)$/i.test(value.trim())) {
    const no = options.filter(o => /^(?:no\b|not\b|never\b|none\b|don'?t\b|do not\b)/i.test(o.trim()))
    if (no.length === 1) return no[0]
  }
  if (!/^\d+(?:\.\d+)?$/.test(value)) return undefined
  const number = Number(value)
  const matches = options.filter(option => {
    const range = option.match(/(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)/)
    if (range) return number >= Number(range[1]) && number <= Number(range[2])
    const single = option.match(/^(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)\b/i)
    return single ? Number(single[1]) === number : false
  })
  return matches.length === 1 ? matches[0] : undefined
}


// Facts that live only in the uploaded resume text (employer, degree,
// college, CGPA, graduation year, current pay). Extract, never invent:
// no match in the provided text means the field pauses and asks.
function resumeLines(profile: ApplicationProfile) {
  return (profile.resumeText ?? "").split(/\n/).map(l => l.trim()).filter(Boolean)
}
function fromResume(profile: ApplicationProfile, label: string): string | undefined {
  const text = profile.resumeText ?? ""
  const lines = resumeLines(profile)
  const grab = (re: RegExp) => text.match(re)?.[1]?.trim().replace(/[.,;]+$/, "")
  if (/^(?:current )?(?:employer|company|organization|organisation)(?: name)?$/.test(label)) {
    return grab(/(?:current employer|employer|company)\s*[:\-]\s*([^\n,;]{2,80})/i)
      ?? profile.headline?.match(/@\s*(.+)$/)?.[1]?.trim()
      ?? lines.find(l => /\b(?:intern|developer|engineer)\b/i.test(l) && /\bat\b/i.test(l))
          ?.match(/\bat\s+([A-Z][A-Za-z0-9&.\- ]{2,60}?)(?:\s*[|,\-–(]|$)/)?.[1]?.trim()
      ?? lines.find(l => /^[A-Z][A-Za-z0-9&.\- ]{2,60}\s*[—\-–|]\s*(?:frontend|backend|full|software|web|developer|engineer|intern)/i.test(l))
          ?.split(/\s*[—\-–|]\s*/)[0]?.trim()
  }
  if (/^(?:current|present|last|previous) (?:compensation|salary|ctc|pay)$/.test(label))
    return grab(/(?:current (?:compensation|salary|ctc)|salary|stipend)\s*[:\-]?\s*((?:₹|rs\.?|inr)?\s*[\d,]+(?:\.\d+)?\s*(?:lpa|lakhs?|per month|\/month|pm)?)/i)
  if (/^(?:degree|highest degree|qualification|highest qualification|education level)$/.test(label))
    return grab(/\b(B\.?Tech|B\.?E\.?|BCA|MCA|M\.?Tech|B\.?Sc|M\.?Sc|B\.?Com|MBA|Bachelor(?:'s)?(?: of [A-Za-z ]+)?|Master(?:'s)?(?: of [A-Za-z ]+)?)\b/i)
      ?? profile.education
  if (/^(?:university|college|institute|institution|school)(?: name)?$/.test(label))
    return lines.find(l => /(university|institute|college)/i.test(l))?.slice(0, 120) ?? profile.education
  if (/^(?:graduation|passing|passout|completion) year$|^year of (?:graduation|passing|completion)$/.test(label)) {
    const edu = lines.filter(l => /(b\.?tech|bca|mca|bachelor|master|university|institute|college|education)/i.test(l)).join(" ")
    return (edu.match(/\b(20\d{2})\b/g) ?? []).sort().at(-1)
  }
  if (/^(?:cgpa|gpa|percentage|score|marks)$/.test(label))
    return grab(/(?:cgpa|gpa)\s*[:\-]?\s*(\d+(?:\.\d+)?(?:\s*\/\s*10)?)/i)
      ?? grab(/(\d+(?:\.\d+)?\s*%)/)
  if (/^(?:projects?|describe (?:a|your) project|project description)$/.test(label)) {
    const i = lines.findIndex(l => /^projects?$/i.test(l))
    if (i >= 0) return lines.slice(i + 1, i + 5).join(" ").slice(0, 800) || undefined
  }
  return undefined
}

export const paidAnswerProvider: AnswerProvider = async (profile, saved, job, question) => {
  const input = { kind: "input", question } as const
  const label = key(question.text)
  if (!label || protectedQuestion(label)) return input
  const unit = unitOf(question.text)
  // A start/notice question asked in days/months wants a number derived
  // from availability, never the word "Immediate" typed into a days box
  // and never a pause for data the profile already gave (Playpower loop).
  const startDays = startLabel(label) ? availabilityDays(profile) : undefined
  // Same unit trap for experience: key() strips "in months", then the
  // profile years value ("1") answered a months question before the
  // months rule could run. Unit decides the conversion up front.
  const expLabel = /^(?:total )?(?:relevant |work )?experience$/.test(label)
  let known = startDays !== undefined && unit
    ? String(unit === "days" ? startDays : unit === "months" ? Math.ceil(startDays / 30) : Math.ceil(startDays / 365))
    : expLabel && unit && profile.yearsExperience !== undefined
      ? String(Math.round(profile.yearsExperience * (unit === "months" ? 12 : unit === "days" ? 365 : 1)))
      : fromProfile(profile, label)?.trim()
  if (!known) {
    // Fallbacks are anchored on purpose. A broad substring match answers the
    // wrong question: "Manager email" is not the candidate email, "Years of
    // experience with React" is not total experience, and "Are you based in
    // India?" is a yes/no question, not a location field. Anything that does
    // not clearly ask for a profile fact stays unknown and pauses for input
    // (or the Gemini mapper, which must ground its value in the profile).
    const otherPerson = /manager|reference|referral|emergency|parent|guardian|spouse|previous employer|hiring/.test(label)
    if (/phone.*country|country.*phone|dial(?:ling)? code|calling code|country code/.test(label)) known = /\+91|india|gurugram|gurgaon|bengaluru|bangalore|hyderabad|pune|mumbai|delhi|jodhpur/i.test((profile.phone??"")+" "+(profile.location??"")) ? "India +91" : undefined
    else if (/^(?:current |residence |home )?country(?: of residence)?$/.test(label)) known = /india|gurugram|gurgaon|bengaluru|bangalore|hyderabad|pune|mumbai|delhi|jodhpur/i.test(profile.location??"") ? "India" : undefined
    else if (!otherPerson && /^(?:your )?first name$/.test(label)) known = profile.firstName ?? profile.fullName?.split(/\s+/)[0]
    else if (!otherPerson && /^(?:your )?(?:last name|surname|family name)$/.test(label)) known = profile.lastName ?? profile.fullName?.split(/\s+/).slice(1).join(" ")
    else if (!otherPerson && /^(?:your )?(?:full name|name|candidate name|applicant name)$/.test(label))
      known = profile.fullName ?? resumeLines(profile)[0]?.match(/^[A-Z][a-z]+(?: [A-Z][a-z]+){1,3}$/)?.[0]
    else if (!otherPerson && /^(?:your )?(?:e-?mail(?: address)?|contact e-?mail)$/.test(label))
      known = profile.email ?? profile.resumeText?.match(/[\w.+-]+@[\w-]+\.[\w.]+/)?.[0]
    else if (/linkedin/.test(label) && !otherPerson) known = linkFor(profile,"linkedin.com")
    else if (/github/.test(label) && !otherPerson) known = linkFor(profile,"github.com")
    else if (!otherPerson && /^(?:your )?(?:phone(?: number)?|mobile(?: number)?|telephone|contact number|whatsapp(?: number)?)$/.test(label))
      known = profile.phone ?? profile.resumeText?.match(/(?:\+91[\s-]?)?[6-9]\d{9}/)?.[0]
    else if (/^(?:current )?(?:location|city)$|^where (?:are you (?:currently )?(?:located|based)|do you (?:currently )?live)$/.test(label)) known = profile.location
    else if (startLabel(label)) known = profile.noticePeriod || profile.availability
    else if (/expected (?:salary|ctc|compensation)|(?:salary|ctc|compensation) expectation/.test(label)) known = profile.expectedCtc
    else if (/authori[sz]ed to work|work authori[sz]ation/.test(label) &&
      !question.options?.some(o => /^(?:yes|no)$/i.test(o.trim()))) known = profile.workAuthorization
    else if (/^(?:total )?(?:relevant |work )?experience(?: in months)?$/.test(label) && /months/i.test(question.text) && profile.yearsExperience!==undefined) known = String(Math.round(profile.yearsExperience * 12))
    else if (/^(?:total )?(?:years of (?:work )?experience|experience in years|work experience(?: in years| \(in years\))?|how many years of (?:work )?experience do you have)$/.test(label) && profile.yearsExperience!==undefined) known = String(profile.yearsExperience)
    else if (/^primary skill$/.test(label) && profile.skills?.length) known = profile.skills[0]
    else if (/^(?:skills?|technical skills?|key skills?|primary skills?|core skills?|skill set|skills (?:and|&) expertise|areas? of expertise|core competencies|technologies|tech stack|tools (?:and|&) technologies|languages (?:and|&) frameworks|programming languages|frameworks|what are your (?:technical )?skills|list your (?:technical )?skills|your skills|relevant skills?(?: related to the job)?|skills? related to the job)$/.test(label) && profile.skills?.length) {
      // Checkbox/dropdown skill groups: answer with the board options the
      // profile actually has, so fill can check each one.
      const offered = question.options?.filter(o =>
        profile.skills!.some(s => norm(s) === norm(o)))
      known = offered?.length ? offered.join(", ") : profile.skills.join(", ")
    }
    else if (/^(?:current )?(?:company|employer|organization|organisation)(?: name)?$/.test(label))
      known = profile.headline?.match(/@\s*(.+)$/)?.[1]?.trim() ?? fromResume(profile, label)
    else if (/^(?:state|province)$/.test(label)) known = profile.location?.split(",").map(s=>s.trim()).filter(Boolean)[1]
    else if (/^(?:city|current city)$/.test(label)) known = profile.location?.split(",")[0]?.trim()
    else if (/^(?:current|present|last|previous) (?:compensation|salary|ctc|pay)$/.test(label)) known = profile.currentCtc || fromResume(profile, label)
    else if (/^(?:degree|highest degree|qualification|highest qualification|education level|university|college|institute|institution|school)(?: name)?$/.test(label)) known = fromResume(profile, label)
    else if (/^(?:graduation|passing|passout|completion) year$|^year of (?:graduation|passing|completion)$|^(?:cgpa|gpa|percentage|score|marks)$/.test(label)) known = fromResume(profile, label)
    else if (/^(?:projects?|describe (?:a|your) project|project description)$/.test(label)) known = fromResume(profile, label)
    else if (/^(?:target|preferred|desired) (?:role|roles|position|job title)$/.test(label)) known = profile.targetRoles?.join(", ")
    else if (/^(?:preferred|desired) (?:location|locations|city|cities)$/.test(label)) known = profile.preferredCities?.join(", ")
    else if (/^(?:work mode|preferred work mode|mode of work)$/.test(label)) known = profile.workMode
    else if (/relocat/.test(label) && (profile.preferredCities?.length || /any/i.test(profile.workMode ?? ""))) known = "Yes"
    else if (/^(?:open to |willing to work (?:in )?)?(?:hybrid|remote|work from home|on[- ]?site)/.test(label) && profile.workMode) known = /any/i.test(profile.workMode) || label.includes(profile.workMode.toLowerCase()) ? "Yes" : undefined
    else if (/^(?:do you have|have you (?:worked|used)|experience (?:with|in))\b/.test(label) && profile.skills?.length) {
      const hit = profile.skills.find(skill => label.includes(skill.toLowerCase()))
      if (hit) known = "Yes"
    }
    else if (/^(?:preferred name|what (?:do you|would you) (?:like|prefer) to be called)$/.test(label))
      known = profile.firstName ?? profile.fullName?.split(/\s+/)[0]
    else if (/^(?:candidate location|where are you (?:currently )?(?:based|located)|current residence)$/.test(label)) known = profile.location
    else if (/^phone type$/.test(label)) known = question.options?.find(o => /mobile|cell/i.test(o)) ?? "Mobile"
    else if (/^(?:salary )?currency$/.test(label) && /india|gurugram|gurgaon|bengaluru|hyderabad|pune|mumbai|delhi/i.test(profile.location ?? ""))
      known = question.options?.find(o => /\b(?:inr|rupees?)\b/i.test(o)) ?? "INR"
    else if (/^(?:field of study|major|speciali[sz]ation|branch)$/.test(label))
      known = ((profile.education ?? "") + " " + (profile.resumeText ?? ""))
        .match(/(computer applications|computer science|information technology)/i)?.[1]
        ?? (/\bBCA\b/i.test((profile.education ?? "") + " " + (profile.resumeText ?? "")) ? "Computer Applications" : undefined)
    else if (/how did you (?:hear|find)|where did you (?:hear|find)|source of application|referral source/.test(label)) {
      // Not a personal fact: the agent found the job on a job board.
      // Picking the honest generic option beats pausing every run.
      const prefs = [/job board/i, /linkedin/i, /company (?:website|careers)/i, /careers page/i, /^other$/i]
      known = prefs.map(p => question.options?.find(o => p.test(o))).find(Boolean) ?? "Job board"
    }
    else if (/research purposes|factors that matter most/.test(label) && question.options?.length) {
      // Research-only, unrelated to the application (board says so):
      // pick three generic factors instead of pausing / under-filling a
      // select-three multi-select with one saved factor.
      const prefs = [/career growth/i, /compensation/i, /hybrid/i, /meaningful/i, /stability/i, /supportive/i]
      const picks = prefs.map(p => question.options!.find(o => p.test(o))).filter(Boolean) as string[]
      known = [...new Set(picks)].slice(0, 3).join(", ") || undefined
    }
    else if (/sponsor(?:ship)?|visa support|work permit/.test(label) && profile.sponsorshipRequired) known = profile.sponsorshipRequired
    // Willing to Work Abroad is the relocate fact the profile holds
    // (Mayank: profile me Yes hai, phir bhi dropdown -None- raha).
    else if (/willing to work (?:abroad|overseas)|work abroad|overseas/.test(label) &&
      (profile.willingToRelocate || profile.preferredCities?.length || /any/i.test(profile.workMode ?? "")))
      known = profile.willingToRelocate || "Yes"
    // Conditional expiry (Have Passport reveals Passport Expiry
    // Date, Sisco 2 Jan 2027): expiry is its own profile fact and
    // must win over the passport-status match below.
    else if (/passport/.test(label) && /(expir|valid)/.test(label) && profile.passportExpiry) known = profile.passportExpiry
    else if (/passport/.test(label) && (profile.passportStatus || profile.passportExpiry))
      known = profile.passportStatus || "Have Passport"
    else if (/relocat/.test(label) && profile.willingToRelocate) known = profile.willingToRelocate
    else if (/^(?:current|present|last|previous) (?:compensation|salary|ctc|pay)$/.test(label) && profile.currentCtc) known = profile.currentCtc
    else if (/gender/.test(label) && profile.gender) known = profile.gender
    else if (/disability/.test(label) && profile.disabilityStatus) known = profile.disabilityStatus
    else if (/veteran/.test(label) && profile.veteranStatus) known = profile.veteranStatus
    else if (/gender|race|ethnic|veteran|disability|sexual orientation/.test(label) && question.options?.length)
      // Voluntary self-ID: decline when the board offers it. A saved
      // answer still wins over this (saved is checked first below).
      known = question.options.find(o => /decline|prefer not|do not wish|not wish to/i.test(o))
    else if (/consent|i agree|agree to|privacy (?:policy|notice)|data (?:processing|protection)|terms (?:and|&) conditions/.test(label))
      known = question.options?.length === 1 ? question.options[0]
        : question.options?.find(o => /^(?:yes|i agree|agree|accept)$/i.test(o.trim())) ?? "Yes"
    else if (/(?:legally )?authori[sz]ed to work|eligible to work|right to work|work authori[sz]ation/.test(label) && profile.workAuthorization) {
      const countries = ["india", "united states", "usa", "united kingdom", "uk", "germany", "canada", "australia", "singapore", "uae", "dubai"]
      const where = ((job as { location?: string }).location ?? "").toLowerCase()
      const asked = countries.find(c => label.includes(c)) ??
        (/country (?:where|of)|this country|job (?:is )?located/.test(label)
          ? countries.find(c => where.includes(c)) ??
            (/india|pune|bengaluru|bangalore|hyderabad|gurugram|gurgaon|mumbai|delhi|chennai|kolkata/i.test(where) ? "india" : undefined)
          : undefined)
      const held = countries.filter(c => profile.workAuthorization!.toLowerCase().includes(c))
      if (asked && held.length) known = held.includes(asked) ? "Yes" : "No"
      else if (!asked && held.length === 1 && /india/.test(held[0]!) &&
               !/india/.test(where) && where) known = "No"
    }
    else if (/sponsor(?:ship)?|visa support|work permit/.test(label) && profile.workAuthorization) {
      const countries = ["india", "united states", "usa", "united kingdom", "uk", "germany", "canada", "australia", "singapore", "uae", "dubai"]
      const where = ((job as { location?: string }).location ?? "").toLowerCase()
      const jobCountry = countries.find(c => where.includes(c)) ??
        (/pune|bengaluru|bangalore|hyderabad|gurugram|gurgaon|mumbai|delhi|chennai|kolkata|india/i.test(where) ? "india" : undefined)
      const held = countries.filter(c => profile.workAuthorization!.toLowerCase().includes(c))
      if (jobCountry && held.length) known = held.includes(jobCountry) ? "No" : "Yes"
    }
    else if (/(?:currently )?(?:based|located|living) in|do you (?:currently )?live in/.test(label)) {
      const cities = ["pune", "bengaluru", "bangalore", "hyderabad", "gurugram", "gurgaon", "mumbai", "delhi", "chennai", "kolkata", "jodhpur", "jaipur", "ahmedabad", "noida", "remote"]
      const asked = cities.find(c => label.includes(c))
      if (asked && profile.location) known = profile.location.toLowerCase().includes(asked) ? "Yes" : "No"
    }
    else if (/willing to work (?:from|in) (?:the )?office|work on[- ]?site|onsite|in[- ]office/.test(label) && profile.workMode)
      known = /any|on[- ]?site|hybrid|office/i.test(profile.workMode) ? "Yes" : undefined
    else if (/^(?:summary|professional summary|about you|tell us about yourself|cover letter|additional information|anything else (?:you|we).{0,30}|why (?:do you want|are you interested|us|join|this (?:role|company|position)).{0,40})$/.test(label)) known = profile.summary
    else if (/^(?:education|highest education)$/.test(label)) known = profile.education ?? fromResume(profile, "degree")
  }
  // Canonical question identity: boards reword the same field between runs
  // ("Current Employer Name", "Current Company Name *", a legend prefix
  // "Employment — Current Employer Name"). Exact-text matching made the
  // agent re-ask a question the user had already answered, forever.
  const canon = (text: string) => norm(text)
    .replace(/\b(?:employer|organisation|organization)\b/g, "company")
    .replace(/\b(?:compensation|salary|ctc|pay)\b/g, "compensation")
    .replace(/\b(?:organisation|organization)\b/g, "company")
    // Unit suffix is not part of the question's identity: the label key
    // strips "(in days)" but a saved question keeps it, so the same
    // question never matched itself and re-asked forever (Playpower).
    .replace(/\s+(?:in\s+)?(?:days?|months?|years?)$/, "")
    .replace(/\s+/g, " ").trim()
  const wanted = canon(label)
  const sameQuestion = (question: string) => {
    const got = canon(question)
    return got === wanted ||
      (Math.min(got.length, wanted.length) >= 8 &&
        (got.endsWith(" " + wanted) || wanted.endsWith(" " + got) ||
         got.startsWith(wanted + " ") || wanted.startsWith(got + " ")))
  }
  // Same fact, board wording differs (Zoho Sisco live): profile/saved
  // "Willing to relocate: Yes" must answer "Willing to Work Abroad",
  // and a saved "Passport: Yes" must answer "Passport Status" - exact
  // question matching asked both again while the answer sat saved.
  const semanticSaved = (question: string) => {
    const q = canon(question)
    if (/willing to work (?:abroad|overseas)|work abroad|overseas/.test(label))
      return /relocat|work abroad|overseas/.test(q)
    // Passport Expiry is not Passport Status (Sisco live 2 Jan 2027:
    // "No Passport" landed inside the expiry box and the salary box).
    // Status answers never answer expiry, expiry never answers status.
    if (/passport/.test(label) && /(expir|valid)/.test(label))
      return /passport/.test(q) && /(expir|valid)/.test(q)
    if (/passport/.test(label))
      return /passport/.test(q) && !/(expir|valid)/.test(q)
    if (/relocat/.test(label)) return /relocat|work abroad|overseas/.test(q)
    if (/^(?:current|present|last|previous) (?:compensation|salary|ctc|pay)$/.test(label))
      return /^(?:current|present|last|previous) compensation$/.test(q)
    if (/terms|consent|i agree/.test(label)) return /terms|consent|i agree/.test(q)
    return false
  }
  // Polluted saves from shifted batch answers (Sisco live 2 Jan 2027:
  // phone number saved for Current Location, "No Passport" saved for
  // Current Salary / Passport Expiry) must never fill a field whose
  // shape they cannot fit. A value that cannot belong to this field
  // is dropped and the profile fact answers instead.
  const fitsField = (value: string) => {
    const v = value.trim()
    if (/salary|ctc|compensation/.test(label)) return /\d/.test(v)
    if (/passport/.test(label) && /(expir|valid)/.test(label))
      return /\d{4}|\d{1,2}[/-]\d{1,2}/.test(v)
    if (/(?:location|city|address)/.test(label) || /where (?:are you|do you)/.test(label))
      return /[a-z]/i.test(v) && !/^\+?[\d\s-]{7,}$/.test(v)
    if (/^(?:your )?(?:phone|mobile|telephone|contact number|whatsapp)/.test(label) &&
        !/type|country|code/.test(label))
      return v.replace(/\D/g, "").length >= 7
    if (/^(?:your )?(?:first name|last name|full name|name|surname)/.test(label))
      return !/\d/.test(v)
    return true
  }
  const savedValues = saved
    .filter(item => item.userId === profile.userId &&
      (sameQuestion(item.question) || semanticSaved(item.question)) &&
      fitsField(item.value))
    // Polluted saves from the old buggy dropdown (dial codes saved for
    // Yes/No questions) must never be reused on a non-country field.
    .filter(item => /phone|country|dial|calling code/.test(label) ||
      !/^[^+]*\+\d{1,4}$/.test(item.value.trim()))
    .filter(item => !/research purposes|factors that matter most/.test(label) ||
      item.value.split(",").filter(Boolean).length >= 3)
    .sort((a, b) => String(a.updatedAt ?? "").localeCompare(String(b.updatedAt ?? "")))
    .map(item => item.value.trim()).filter(Boolean)
  // A saved answer is the user's explicit latest word: it wins over a
  // profile/resume-derived value. Pooling both and pausing on "conflict"
  // re-asked Current Employer Name after every answer (resume extraction
  // spelling differed from what the user typed), so the run never moved.
  // Distinct saved values: newest wins when timestamps exist (the claim
  // payload carries updatedAt); untimestamped distinct values still pause.
  if (known && !fitsField(known)) known = undefined
  let raw: string[]
  let source: "profile" | "saved"
  if (savedValues.length) {
    const distinct = new Map(savedValues.map(v => [norm(v), v]))
    const stamped = saved.some(item => item.userId === profile.userId &&
      (sameQuestion(item.question) || semanticSaved(item.question)) && item.updatedAt)
    if (distinct.size > 1 && !stamped) return input
    raw = stamped ? [savedValues[savedValues.length - 1]!] : [...distinct.values()]
    source = "saved"
  } else if (known) {
    raw = [known]; source = "profile"
  } else return input
  // Same answer, different spellings ("India (+91)" / "India+91" /
  // "India +91") is ONE answer, not a conflict (Phone Country loop).
  const byNorm = new Map<string, string[]>()
  for (const item of raw) byNorm.set(norm(item), [...(byNorm.get(norm(item)) ?? []), item])
  if (byNorm.size !== 1) return input
  const variants = [...byNorm.values()][0]!
  let value = (question.options && variants.find(item => question.options!.includes(item))) ||
    (known && source === "profile" && variants.includes(known) ? known : variants[0])
  if (!value) return input
  // A saved "0 days" / "Immediately" for a question asked in days must
  // fill the numeric box as "0", not as words the board rejects.
  if (unit && !question.options) {
    const numeric = value.match(/^(\d+(?:\.\d+)?)\s*(?:days?|months?|years?)$/i)
    if (numeric) value = numeric[1]!
    else if (startLabel(label) && /^(?:immediate|immediately|no notice(?: period)?|none)$/i.test(value.trim()))
      value = "0"
  }
  if (question.options) {
    // Multi-select answer (skills checkbox group): every part is a board
    // option, fill checks each. Single-option matching would pause it.
    const parts = value.split(",").map(s => s.trim()).filter(Boolean)
    if (parts.length > 1 && parts.every(p => question.options!.includes(p)))
      return { kind: "answer", value, source }
    const option = matchOption(value, question.options)
    if (!option) return input
    return { kind: "answer", value: option, source }
  }
  return { kind: "answer", value, source }
}

export { findSavedAnswer, riskyDiff, normalizeQuestion } from "./match.ts";
export { scopeForQuestion } from "./scope.ts";
export { preparedAnswers } from "./prepared.ts";
