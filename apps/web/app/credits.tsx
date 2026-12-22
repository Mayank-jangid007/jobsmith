import type { Listing } from "@jobsmith/core"

export function JobCredits({ job }: { job: Listing }) {
  if (!job.attribution) return null
  return (
    <a className="text-xs text-neutral-400 underline" href={job.attribution.link} target="_blank" rel="noopener noreferrer">
      {job.attribution.text}
    </a>
  )
}

export function HeadcountCredit() {
  return (
    <p className="wrap pb-8 text-xs leading-5 text-neutral-400">
      Job data from <a className="underline" href="https://headcountlabs.com/">Headcount Labs</a>
      {" "}under <a className="underline" href="https://headcountlabs.com/license/">ODbL 1.0</a>.
      Job descriptions belong to their employers. Job locations from GeoNames (CC BY 4.0).
      Company details © OpenStreetMap contributors and Overture Maps.
    </p>
  )
}
