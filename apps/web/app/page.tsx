import Link from "next/link"
import { JobCredits } from "./credits"
import { Stack } from "./stack"
import { snapshot } from "./snapshot"
import { dateLabel } from "./jobs/data"

const plans = [
  ["Free", "See which skills match each role and which are missing. Apply yourself on the official board."],
  ["Basic", "The agent uses your uploaded resume to fill out official forms and tracks each application with proof."],
  ["Advance", "Get a tailored version of your resume for each role, along with everything in Basic."],
]

export default function Home() {
  return (
    <main className="wrap">
      <section className="grid items-center gap-4 py-10 sm:py-14 lg:grid-cols-[1.15fr_1fr]">
        <div>
          <p className="label mb-6 flex items-center gap-3"><span className="h-px w-7 bg-neutral-500"/>For junior developers in India</p>
          <h1 className="text-[clamp(2.5rem,5.5vw,4.65rem)] leading-[1.04] font-semibold tracking-[-0.065em]">
            Developer jobs,<br/>matched to you.
          </h1>
          <p className="mt-6 max-w-md text-lg leading-7 text-neutral-400">
            Find fresher and junior roles on official company boards. Add your skills to see what matches and what’s missing before you apply.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-5">
            <Link href="/jobs" className="primary gap-4 px-5 py-3 text-base">
              Browse jobs
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M2 9h14m-6-6 6 6-6 6"/></svg>
            </Link>
            <span className="text-sm text-neutral-400">No login required</span>
          </div>
        </div>
        {snapshot?.jobs.length ? (
          <section className="panel px-6 py-5">
            <h2 className="label mb-4">Latest openings</h2>
            {snapshot.jobs.slice(0, 3).map(job => (
              <div key={job.id} className="border-t border-neutral-800 py-4">
                <a className="group block" href={job.applyUrl} target="_blank" rel="noopener noreferrer">
                  <p className="text-sm text-neutral-400">{job.company} · {job.location}</p>
                  <p className="mt-1 font-medium group-hover:underline">{job.title} ↗</p>
                </a>
                <JobCredits job={job} />
              </div>
            ))}
            <Link className="text-sm text-neutral-300 hover:underline" href="/jobs">See all {snapshot.jobs.length} jobs →</Link>
          </section>
        ) : <Stack/>}
      </section>
      <section className="border-y border-neutral-800 py-7 text-sm text-neutral-400">
        {snapshot ? (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              {[[snapshot.jobs.length, "Jobs listed"], [snapshot.counts.boardsFetched, "Boards read"],
                [snapshot.counts.sourcesFetched, "Sources reached"]].map(([count, label]) => (
                <p key={label} className="flex items-center gap-4">
                  <strong className="text-4xl font-medium tracking-tighter text-white">{count}</strong>{label}
                </p>
              ))}
            </div>
            <p className="mt-4">Refreshed {dateLabel(snapshot.generatedAt)} · {snapshot.failedBoards.length} of {snapshot.counts.boardsAttempted} boards unavailable</p>
          </>
        ) : <p>Job listings are unavailable until we can refresh the company boards.</p>}
      </section>
      <section id="plans" className="py-16">
        <h2 className="text-3xl font-semibold tracking-tight">Compare plans</h2>
        <div className="mt-7 grid gap-4 md:grid-cols-3">
          {plans.map(([name, detail]) => (
            <article key={name} className="panel p-6">
              <h3 className="flex flex-wrap items-center gap-3 text-xl font-semibold tracking-tight">{name}
                {name !== "Free" && <span className="rounded-full border border-neutral-700 px-2 py-0.5 text-xs font-normal tracking-normal text-neutral-300">{name === "Basic" ? "Paid" : "Coming Soon"}</span>}
              </h3>
              <p className="mt-4 leading-6 text-neutral-400">{detail}</p>
            </article>
          ))}
        </div>
      </section>
      <section id="how" className="border-t border-neutral-800 py-14">
        <h2 className="text-3xl font-semibold tracking-tight">How it works</h2>
        <p className="mt-5 max-w-2xl leading-7 text-neutral-400">
          Enter the skills on your resume, check the match breakdown and choose where to apply.
          Applications go only to official company boards. Jobsmith never asks for portal passwords.
          If the agent encounters an unknown question, CAPTCHA, OTP or login screen, it stops and asks you for help.
        </p>
      </section>
    </main>
  )
}
