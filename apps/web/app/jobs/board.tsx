"use client"

import { useEffect, useState } from "react"
import { JobCredits } from "../credits"
import type { Listing } from "@jobsmith/core"
import {
  actions, dateLabel, defaults, explain, findJobs, parseSkills, readTracker, roles,
  sourceNames, statuses, track, regionOf, authorizationLabel, type Filters, type Region, type Status, type Tracker,
} from "./data.ts"

const storageKey = "jobsmith.tracker.v1"

export function JobBoard({ jobs, available }: { jobs: Listing[], available: boolean }) {
  const [filters, setFilters] = useState(defaults)
  const [input, setInput] = useState("")
  const [tracker, setTracker] = useState<Tracker>({})
  const [storageError, setStorageError] = useState(false)

  useEffect(() => {
    fetch("/api/tracker").then(async response => {
      if (!response.ok) return
      const data = await response.json()
      if (data.tracker) setTracker(current => ({ ...current, ...data.tracker }))
    }).catch(() => {})
    try {
      setTracker(readTracker(localStorage.getItem(storageKey)))
      const profile = JSON.parse(localStorage.getItem("jobsmith.profile.v1") || "null")
      if (Array.isArray(profile?.skills) && profile.skills.length) setInput(profile.skills.join(", "))
      const pref = [...(profile?.preferredCities ?? []), profile?.workAuthorization ?? ""].join(" ").toLowerCase()
      if (/foreign|abroad|international/.test(pref)) setFilters(current => ({ ...current, region: "foreign" }))
      else if (/remote/.test(pref)) setFilters(current => ({ ...current, region: "remote" }))
      else if (/india/.test(pref)) setFilters(current => ({ ...current, region: "india" }))
    } catch { setStorageError(true) }
  }, [])

  function mark(id: string, status: Status) {
    const job = jobs.find(item => item.id === id)
    const nextStatus = tracker[id] === status ? "" : status
    fetch("/api/tracker", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ jobId: id, status: nextStatus, company: job?.company, title: job?.title, applyUrl: job?.applyUrl }) }).catch(() => {})
    const next = track(tracker, id, status)
    setTracker(next)
    try { localStorage.setItem(storageKey, JSON.stringify(next)) }
    catch { setStorageError(true) }
  }

  function filter(change: Partial<Filters>) {
    setFilters(current => ({ ...current, ...change }))
  }

  const skills = parseSkills(input)
  const visible = findJobs(jobs, filters, tracker)
  const suggestions = [...new Map(jobs.flatMap(job => job.skills.map(skill =>
    [skill.toLowerCase(), skill] as const))).values()].sort()
  return (
    <>
      <div className="mt-7 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_auto]">
        <label>Search
          <input className="field" type="search" value={filters.query} placeholder="Role, company, skill or source"
            onChange={event => filter({ query: event.target.value })}/>
        </label>
        <label>Role type
          <select className="field" value={filters.role}
            onChange={event => filter({ role: event.target.value as Filters["role"] })}>
            <option value="">All roles</option>
            {Object.keys(roles).map(role => <option key={role}>{role}</option>)}
          </select>
        </label>
        <label>Region
          <select className="field" value={filters.region} onChange={event => filter({ region: event.target.value as Region })}>
            <option value="all">All locations</option><option value="india">India</option>
            <option value="remote">Remote</option><option value="foreign">Foreign</option>
          </select>
        </label>
        <label>City
          <input className="field" type="search" value={filters.city} placeholder="Any city"
            onChange={event => filter({ city: event.target.value })}/>
        </label>
        <label className="flex items-center gap-2 py-2 lg:mt-6 lg:pl-3">
          <input className="size-4 accent-white" type="checkbox" checked={filters.remote}
            onChange={event => filter({ remote: event.target.checked })}/> Remote only
        </label>
      </div>
      <div className="mt-7 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <aside className="grid gap-4 lg:sticky lg:top-6 lg:col-start-2 lg:row-start-1">
          <section className="panel p-5">
            <label className="font-medium">Your skills
              <input className="field text-sm" value={input} placeholder="React, Java, SQL"
                onChange={event => setInput(event.target.value)}/>
            </label>
            <p className="mt-2 text-sm text-neutral-400">Separate skills with commas to see your match for each job.</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {suggestions.map(skill => {
                const selected = skills.includes(skill.toLowerCase())
                return (
                  <button key={skill} aria-pressed={selected} className="secondary px-2 py-1 text-xs"
                    onClick={() => {
                      const current = input.split(/[,;\n]/).map(value => value.trim()).filter(Boolean)
                      setInput((selected ? current.filter(value => value.toLowerCase() !== skill.toLowerCase())
                        : [...current, skill]).join(", "))
                    }}>{skill}</button>
                )
              })}
            </div>
          </section>
          <section className="panel p-5">
            <h2 className="font-medium">Tracker</h2>
            <div className="my-3 flex gap-2">
              {statuses.map(status => (
                <button className="secondary flex-1 flex-col gap-1 px-1 text-xs" key={status}
                  aria-pressed={filters.status === status}
                  onClick={() => filter({ status: filters.status === status ? "" : status })}>
                  <span className="text-xl">{jobs.filter(job => tracker[job.id] === status).length}</span>{status}
                </button>
              ))}
            </div>
            <p className="text-sm text-neutral-400">
              {storageError ? "Storage unavailable. Changes last until you reload." : "Saved to your account when signed in; otherwise in this browser."}
              {" "}Marking a job as applied never submits a form.
            </p>
          </section>
        </aside>
        <section className="grid gap-4" aria-label="Job listings">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <p aria-live="polite">Showing {visible.length} of {jobs.length} jobs <span className="text-neutral-400">· Newest first</span></p>
            <button className="text-neutral-300 underline underline-offset-4" onClick={() => setFilters(defaults)}>Clear filters</button>
          </div>
          {!visible.length && (
            <p className="panel p-6 leading-7 text-neutral-300" role="status">
              {!available ? "We couldn’t load verified listings from company boards. Please check back after the next refresh."
                : !jobs.length ? "No developer openings met the junior criteria in the latest refresh."
                : "No jobs match these filters. Try a different city or clear the filters."}
            </p>
          )}
          {visible.map(job => {
            const result = explain(job, skills)
            return (
              <article key={job.id} className="panel p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-neutral-400">
                  <span className="font-medium text-white">{job.company}</span>
                  <span>{sourceNames[job.source]} · {job.postedAt ? dateLabel(job.postedAt) : "Date unavailable"}</span>
                </div>
                <h2 className="mt-3 text-xl font-semibold tracking-tight">{job.title}</h2>
                <p className="mt-1 text-sm text-neutral-400">
                  {job.location}
                  {job.remote && !/\bremote\b/i.test(job.location) && " · Remote"}
                  {" · "}<span className="capitalize">{regionOf(job)}</span> · {authorizationLabel(job)}
                </p>
                <JobCredits job={job} />
                <div className="my-5 text-sm leading-6">
                  {result ? (
                    <>
                      <p className="mb-1 font-semibold text-emerald-300">{result.score}% skill match</p>
                      <dl className="grid grid-cols-[auto_1fr] gap-x-4">
                        <dt className="text-neutral-400">Matched</dt><dd>{result.matchedSkills.join(", ") || "None"}</dd>
                        <dt className="text-neutral-400">Missing</dt><dd>{result.missingSkills.join(", ") || "None"}</dd>
                      </dl>
                    </>
                  ) : job.skills.length ? <p>{job.skills.join(" · ")}</p>
                    : <p className="text-neutral-400">No skills detected. Check the company posting for requirements.</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2 border-t border-neutral-800 pt-4">
                  {statuses.map(status => (
                    <button key={status} className="secondary px-3 py-2"
                      aria-pressed={tracker[job.id] === status} onClick={() => mark(job.id, status)}>
                      {actions[status]}
                    </button>
                  ))}
                  <a className="primary w-full sm:ml-auto sm:w-auto" href={job.applyUrl} target="_blank" rel="noopener noreferrer">
                    Apply on company site <span aria-hidden="true">↗</span>
                  </a>
                </div>
              </article>
            )
          })}
        </section>
      </div>
    </>
  )
}
