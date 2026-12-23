import type { Job } from "./index.ts"

const india = /\b(?:india|bengaluru|bangalore|hyderabad|pune|chennai|mumbai|delhi|noida|gurugram|gurgaon|kolkata|ahmedabad|kochi|cochin|trivandrum|thiruvananthapuram|jaipur|chandigarh|indore|coimbatore|bhubaneswar|mysuru|mysore|nagpur|lucknow|surat|mohali|vadodara|visakhapatnam|karnataka|maharashtra|tamil nadu|telangana|kerala|uttar pradesh|haryana|gujarat)\b/i
const developer = /\b(?:developers?|programmer|sde|swe|software (?:development )?(?:engineer|engineering intern|intern))\b/i
const specialty = /\b(?:front[ -]?end|back[ -]?end|full[ -]?stack|web|mobile|android|ios|platform|application|product|java|python|react|node\.js) (?:engineer|intern)\b/i
const senior = /\b(?:sr|senior|lead|staff|principal|architect|manager|director|head|vp|distinguished|expert|mid[ -]?level)\b/i
const higherLevel = /\b(?:sde|swe|engineer|developer)[\s-]*(?:iii|iv|v|[3-9])\b/i
const unrelated = /\b(?:business develop(?:er|ment)|sales|recruiter|advocate|developer relations|technical writer|tester)\b/i

function inIndia({ location, countries }: Job) {
  // A suffix like Indianapolis, IN is ambiguous.
  return india.test(location) || /^(?:remote\s*[-/]\s*)?IN$/i.test(location.trim())
    || countries?.some(country => /^(?:in|ind|india)$/i.test(country))
}

function normalizeTitle(title: string) {
  return title.replace(/\b(sde|swe)([1-9])\b/gi, "$1 $2").replace(/\s+/g, " ")
}

function isDeveloper(title: string) {
  const role = normalizeTitle(title)
  return (developer.test(role) || specialty.test(role)) && !unrelated.test(role)
}

function nonSenior({ title, description }: Job) {
  const role = normalizeTitle(title)
  if (senior.test(role) || higherLevel.test(role)) return false
  const years = role.match(/\b(\d+)(?:\s*(?:[-–—]|to)\s*\d+)?\s*\+?\s*(?:years?|yrs?)\b/i)
  if (years && Number(years[1]) >= 3) return false
  // Require an experience context to avoid company ages and graduation dates.
  const experience = /\b(\d+)(?:\s*(?:[-–—]|to)\s*\d+)?\s*\+?\s*(?:years?|yrs?)\b['’]?\s+(?:of\s+)?(?:[\w-]+\s+){0,4}experience\b/gi
  for (const requirement of description.matchAll(experience)) {
    if (Number(requirement[1]) >= 3) return false
  }
  return true
}

export function filterStages(input: readonly Job[]) {
  const local = input.filter(inIndia)
  const developers = local.filter(job => isDeveloper(job.title))
  return { india: local.length, developers: developers.length, jobs: developers.filter(nonSenior) }
}

export type JobRegion = "india" | "remote" | "foreign"
export function jobRegion(job: Pick<Job, "location" | "countries" | "remote">): JobRegion {
  if (inIndia(job as Job)) return "india"
  if (job.remote || /\bremote\b/i.test(job.location)) return "remote"
  return "foreign"
}
export function workAuthorizationLabel(job: Pick<Job, "location" | "countries" | "remote">) {
  const region = jobRegion(job)
  return region === "india" ? "India work authorization"
    : region === "remote" ? "Remote — check country eligibility"
    : "Foreign role — work authorization / sponsorship check required"
}
const coreJava = /\bjava\b/i
const modernStack = /\b(?:react|next\.js|node\.js|typescript|javascript|python|go|rust|flutter|android|ios)\b/i
export function filterGlobalStages(input: readonly Job[]) {
  const developers = input.filter(job => isDeveloper(job.title))
  const junior = developers.filter(nonSenior)
  const jobs = junior.filter(job => !(coreJava.test(job.title) && !modernStack.test(job.title + " " + job.description)))
  return {
    total: input.length,
    india: input.filter(job => jobRegion(job) === "india").length,
    remote: input.filter(job => jobRegion(job) === "remote").length,
    foreign: input.filter(job => jobRegion(job) === "foreign").length,
    developers: developers.length,
    seniorRemoved: developers.length - junior.length,
    coreJavaRemoved: junior.length - jobs.length,
    jobs,
  }
}
