// Prepared answers built only from profile evidence. A question gets an
// answer only when the profile actually holds that fact; nothing invented.
export interface PreparedProfile {
  name?: string; email?: string; phone?: string; location?: string
  skills?: string[]; yearsExperience?: number | null; education?: string
  expectedCtc?: string; currentCtc?: string; noticePeriod?: string
  availability?: string; workAuthorization?: string; sponsorshipRequired?: string
  willingToRelocate?: string; passportStatus?: string; passportExpiry?: string; workMode?: string; links?: string[]
}
export function preparedAnswers(p: PreparedProfile): { question: string; value: string }[] {
  const out: { question: string; value: string }[] = []
  const add = (question: string, value?: string | null) => {
    const v = value?.trim(); if (v) out.push({ question, value: v })
  }
  add("What is your full name?", p.name)
  add("What is your email address?", p.email)
  add("What is your phone number?", p.phone)
  add("What is your current location?", p.location)
  add("What are your skills?", p.skills?.join(", "))
  add("How many years of experience do you have?",
    p.yearsExperience != null ? String(p.yearsExperience) : undefined)
  add("What is your education?", p.education)
  add("What is your expected CTC?", p.expectedCtc)
  add("What is your current CTC?", p.currentCtc)
  add("What is your notice period?", p.noticePeriod)
  add("When can you start?", p.availability)
  add("Are you authorized to work in India?", p.workAuthorization)
  add("Do you require sponsorship?", p.sponsorshipRequired)
  add("Are you willing to relocate?", p.willingToRelocate)
  add("Passport Status", p.passportStatus)
  add("Passport Expiry Date", p.passportExpiry)
  add("What work mode do you prefer?", p.workMode)
  for (const link of p.links ?? []) {
    if (/linkedin\.com/i.test(link)) add("What is your LinkedIn profile?", link)
    else if (/github\.com/i.test(link)) add("What is your GitHub profile?", link)
    else add("What is your portfolio website?", link)
  }
  return out
}
