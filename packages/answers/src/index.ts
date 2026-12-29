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
    case "years of relevant experience":
      if (profile.yearsExperience !== undefined && Number.isFinite(profile.yearsExperience) &&
          profile.yearsExperience >= 0) return String(profile.yearsExperience)
  }
}

// A numeric profile answer (e.g. years "1") may match a unique option such as
// "1 year" or a range "0-1 years". Only a single unambiguous match is used.
function matchOption(value: string, options: readonly string[]) {
  const exact = options.filter(option => option === value)
  if (exact.length === 1) return exact[0]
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
  const known = fromProfile(profile, label)?.trim()
  const values = new Set(saved
    .filter(item => item.userId === profile.userId && key(item.question) === label)
    .map(item => item.value.trim()))
  if (known) values.add(known)
  const [value] = values
  if (values.size !== 1 || !value) return input
  if (question.options) {
    const option = matchOption(value, question.options)
    if (!option) return input
    return { kind: "answer", value: option, source: known ? "profile" : "saved" }
  }
  return { kind: "answer", value, source: known ? "profile" : "saved" }
}
