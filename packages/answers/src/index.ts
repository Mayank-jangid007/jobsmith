import type { Job, Profile } from "@jobsmith/core"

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
}

export interface SavedAnswer {
  userId: string
  question: string
  value: string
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
  return text.trim().replace(/\s+/g, " ").replace(/\s*\*$/, "")
    .replace(/\s*\((?:required|optional)\)\s*$/i, "").replace(/:$/, "").toLowerCase()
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
    case "notice period":
    case "when can you start":
    case "earliest start date":
    case "start date": return profile.availability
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

export const paidAnswerProvider: AnswerProvider = async (profile, saved, _job, question) => {
  const input = { kind: "input", question } as const
  const label = key(question.text)
  if (!label || /password|passcode|\botp\b|one[- ]time|verification code|captcha/.test(label)) return input
  let known = fromProfile(profile, label)?.trim()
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
    else if (!otherPerson && /^(?:your )?(?:full name|name|candidate name|applicant name)$/.test(label)) known = profile.fullName
    else if (!otherPerson && /^(?:your )?(?:e-?mail(?: address)?|contact e-?mail)$/.test(label)) known = profile.email
    else if (/linkedin/.test(label) && !otherPerson) known = linkFor(profile,"linkedin.com")
    else if (/github/.test(label) && !otherPerson) known = linkFor(profile,"github.com")
    else if (!otherPerson && /^(?:your )?(?:phone(?: number)?|mobile(?: number)?|telephone|contact number|whatsapp(?: number)?)$/.test(label)) known = profile.phone
    else if (/^(?:current )?(?:location|city)$|^where (?:are you (?:currently )?(?:located|based)|do you (?:currently )?live)$/.test(label)) known = profile.location
    else if (/^(?:notice period|availability|earliest (?:start|joining) date|when can you (?:start|join))$/.test(label)) known = profile.availability
    else if (/expected (?:salary|ctc|compensation)|salary expectation/.test(label)) known = profile.expectedCtc
    else if (/authori[sz]ed to work|work authori[sz]ation/.test(label)) known = profile.workAuthorization
    else if (/^(?:total )?(?:years of experience|experience in years)$/.test(label) && profile.yearsExperience!==undefined) known = String(profile.yearsExperience)
    else if (/^(?:skills|technical skills|key skills|primary skills)$/.test(label) && profile.skills?.length) known = profile.skills.join(", ")
    else if (/^(?:current )?(?:company|employer|organization|organisation)$/.test(label)) known = profile.headline?.match(/@\s*(.+)$/)?.[1]
    else if (/^(?:state|province)$/.test(label)) known = profile.location?.split(",").map(s=>s.trim()).filter(Boolean)[1]
    else if (/^(?:city|current city)$/.test(label)) known = profile.location?.split(",")[0]?.trim()
  }
  const raw = saved
    .filter(item => item.userId === profile.userId && (key(item.question) === label || norm(item.question)===norm(label)))
    .map(item => item.value.trim()).filter(Boolean)
  if (known) raw.push(known)
  // The same answer saved in different spellings ("India (+91)" from one
  // board, "India+91" from another, profile "India +91") is ONE answer, not
  // a conflict. Counting raw spellings made every re-queue pause again on
  // the same Phone Country question. Dedupe by normalized form; genuinely
  // different answers still conflict and pause.
  const byNorm = new Map<string, string[]>()
  for (const item of raw) byNorm.set(norm(item), [...(byNorm.get(norm(item)) ?? []), item])
  if (byNorm.size !== 1) return input
  const variants = [...byNorm.values()][0]!
  // Prefer the spelling the board itself offers, then the profile spelling.
  const value = (question.options && variants.find(item => question.options!.includes(item))) ||
    (known && variants.includes(known) ? known : variants[0])
  if (!value) return input
  if (question.options) {
    const option = matchOption(value, question.options)
    if (!option) return input
    return { kind: "answer", value: option, source: known ? "profile" : "saved" }
  }
  return { kind: "answer", value, source: known ? "profile" : "saved" }
}
