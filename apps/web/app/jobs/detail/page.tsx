import Link from "next/link"
import { notFound } from "next/navigation"
import { currentJobs } from "../../../lib/paid/server"
import { JobCredits } from "../../credits"
import { authorizationLabel, dateLabel, sourceNames } from "../data"
import { DetailBadge } from "../new-badge"

export default async function JobDetail({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams
  const { jobs } = await currentJobs()
  const job = jobs.find(item => item.id === id)
  if (!job) notFound()
  return (
    <main className="wrap py-10">
      <Link className="text-sm underline" href="/jobs">All jobs</Link>
      <article className="panel mt-6 max-w-3xl p-6">
        <p className="label">{job.company} · {sourceNames[job.source]}</p>
        <h1 className="mt-3 text-3xl font-semibold">{job.title}<DetailBadge job={job} initialNow={Date.now()} /></h1>
        <p className="mt-3">{job.location} · {authorizationLabel(job)}</p>
        {job.firstSeenAt && <p className="mt-2 text-sm text-neutral-400">First seen {dateLabel(job.firstSeenAt)} IST</p>}
        <p className="my-5">{job.skills.join(" · ") || "See the company posting for requirements."}</p>
        <JobCredits job={job} />
        <div className="mt-4"><a className="primary px-5 py-3" href={job.applyUrl} target="_blank" rel="noopener noreferrer">Apply on company site ↗</a></div>
      </article>
    </main>
  )
}
