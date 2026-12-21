import type { Job, Profile } from "@jobsmith/core"

export interface ApplicationProfile extends Profile {
  fullName?: string
  firstName?: string
  lastName?: string
  email?: string
  phone?: string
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
  return text.trim().replace(/\s+/g, " ").replace(/\s*\*$/, "").toLowerCase()
}

function fromProfile(profile: ApplicationProfile, label: string) {
  switch (label) {
    case "full name": return profile.fullName
    case "first name": return profile.firstName
    case "last name": return profile.lastName
    case "email":
    case "email address": return profile.email
    case "phone":
    case "phone number": return profile.phone
    case "years of experience":
      if (profile.yearsExperience !== undefined && Number.isFinite(profile.yearsExperience) &&
          profile.yearsExperience >= 0) return String(profile.yearsExperience)
  }
}

export const basicAnswerProvider: AnswerProvider = async (profile, saved, _job, question) => {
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
  if (question.options && question.options.filter(option => option === value).length !== 1) return input
  return { kind: "answer", value, source: known ? "profile" : "saved" }
}
