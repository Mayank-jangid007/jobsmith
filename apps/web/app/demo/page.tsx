"use client"

import { useState } from "react"
import { actions, matches, profile, statuses, track, type Tracker } from "./data.ts"

export default function Demo() {
  const [tracker, setTracker] = useState<Tracker>({})
  const tracked = matches.filter(({ job }) => tracker[job.externalId])

  return (
    <main className="wrap py-10">
      <p className="label">Demo dashboard</p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight">Your matches</h1>
      <p className="mt-3 max-w-2xl leading-6 text-neutral-400">
        These are sample roles. Links open official company boards for current openings.
        Actions only update this demo and reset on refresh. Nothing is submitted.
      </p>
      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[1fr_21rem]">
        <aside className="grid gap-5 lg:sticky lg:top-6 lg:col-start-2 lg:row-start-1">
          <section className="panel p-5">
            <h2 className="text-lg font-medium">Sample profile</h2>
            <p className="mt-1 text-sm text-neutral-400">Fresher · India · {profile.yearsExperience} years of experience</p>
            <ul className="mt-4 flex flex-wrap gap-2">
              {profile.skills.map(skill => <li className="rounded-md bg-neutral-800 px-2.5 py-1 text-sm" key={skill}>{skill}</li>)}
            </ul>
          </section>
          <section className="panel p-5" aria-live="polite">
            <h2 className="text-lg font-medium">Tracker</h2>
            <dl className="my-5 flex justify-between">
              {statuses.map(status => (
                <div key={status}>
                  <dt className="text-sm text-neutral-400">{status}</dt>
                  <dd className="mt-1 text-2xl">{tracked.filter(({ job }) => tracker[job.externalId] === status).length}</dd>
                </div>
              ))}
            </dl>
            {tracked.length === 0 && <p className="text-sm text-neutral-400">Choose an action on a job to track it here.</p>}
            <ul>
              {tracked.map(({ job }) => (
                <li key={job.externalId} className="border-t border-neutral-800 py-3 text-sm">
                  <a href={`#${job.externalId}`} className="hover:underline">{job.title}</a>
                  <p className="mt-1 flex justify-between text-neutral-400">{job.company}<span>{tracker[job.externalId]}</span></p>
                </li>
              ))}
            </ul>
          </section>
        </aside>
        <section className="grid gap-5" aria-label="Matched jobs">
          {matches.map(({ job, result }) => (
            <article className="panel scroll-mt-5 p-5 sm:p-6" id={job.externalId} key={job.externalId}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm text-neutral-400">{job.company} · {job.location}</p>
                  <h2 className="mt-2 text-xl font-semibold tracking-tight">{job.title}</h2>
                </div>
                <span className="rounded-full border border-neutral-700 px-3 py-1 text-sm whitespace-nowrap">{result.score}% match</span>
              </div>
              <dl className="my-6 grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 text-sm">
                <dt className="text-neutral-400">Matched</dt><dd>{result.matchedSkills.join(", ") || "None"}</dd>
                <dt className="text-neutral-400">Missing</dt><dd>{result.missingSkills.join(", ") || "None"}</dd>
              </dl>
              <div className="flex flex-wrap items-center gap-2 border-t border-neutral-800 pt-5">
                {statuses.map(status => (
                  <button key={status} className="secondary px-3 py-2"
                    aria-pressed={tracker[job.externalId] === status}
                    onClick={() => setTracker(current => track(current, job.externalId, status))}>
                    {actions[status]}
                  </button>
                ))}
                <a className="mt-2 w-full text-sm hover:underline sm:mt-0 sm:ml-auto sm:w-auto"
                  href={job.applyUrl} target="_blank" rel="noopener noreferrer">
                  Apply on official board <span aria-hidden="true">↗</span>
                </a>
              </div>
            </article>
          ))}
        </section>
      </div>
    </main>
  )
}
