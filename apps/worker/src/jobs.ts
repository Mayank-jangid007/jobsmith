import type { Job, JobList } from "@jobsmith/core"
import { filterStages } from "@jobsmith/core/eligibility"
export { filterStages }

export function filterJobs(input: readonly Job[]): JobList {
  const { jobs } = filterStages(input)
  return { jobs, before: input.length, after: jobs.length }
}

function canonical(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ")
}

// Compare cities independently of state/country suffixes and common spelling variants.
function cityKey(location: string) {
  const parts = canonical(location).replace(/\bbangalore\b/g, "bengaluru").replace(/\bgurgaon\b/g, "gurugram")
    .replace(/\b(?:remote|hybrid|on[- ]?site)\b/g, "").split(/[,/|()]+|\s+-\s+/)
    .map(part => part.trim()).filter(Boolean)
  const cities = parts.filter(part => !/^(?:india|in|karnataka|maharashtra|tamil nadu|telangana|kerala|uttar pradesh|haryana|gujarat|west bengal|rajasthan|punjab|andhra pradesh|madhya pradesh|odisha|IN-[a-z]{2})$/i.test(part))
  return cities.length ? [...new Set(cities)].sort().join("/") : parts[0] ?? "remote"
}

// Group for display only. Distinct postings can share a title and location.
export function dedupeJobs(input: readonly Job[]) {
  const groups = new Map<string, Job & { alternatives: Job[] }>()
  for (const job of input) {
    const key = JSON.stringify([canonical(job.company), canonical(job.title), cityKey(job.location)])
    const group = groups.get(key)
    if (group) group.alternatives.push(job)
    else groups.set(key, { ...job, alternatives: [] })
  }
  return { jobs: [...groups.values()], before: input.length, after: groups.size }
}
