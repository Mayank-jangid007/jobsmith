"use client"

import { useEffect, useState, type ReactNode } from "react"
import Link from "next/link"
import { NewBadge, useListingTime } from "./new-badge"
import { JobCredits } from "../credits"
import { ApprovalNotice } from "../approval-notice"
import { approveJobs, mergeRuns, type Approval } from "../../lib/paid/approval"
import type { Listing } from "@jobsmith/core"
import {
  actions, agentEligible, newJobIds, dateLabel, defaults, explain, findJobs, matchedJobs, parseSkills, readTracker, roles,
  sourceNames, statuses, track, regionOf, authorizationLabel, type Filters, type Region, type Status, type Tracker,
} from "./data.ts"

const storageKey = "jobsmith.tracker.v1"

export function JobBoard({ jobs, available, initialNow, children }: {
  jobs: Listing[]; available: boolean; initialNow: number; children: ReactNode
}) {
  const now = useListingTime(initialNow)
  const [filters, setFilters] = useState(defaults)
  const [input, setInput] = useState("")
  const [tracker, setTracker] = useState<Tracker>({})
  const [storageError, setStorageError] = useState(false)
  const [view, setView] = useState<"matched" | "all">("all")
  const [viewChosen, setViewChosen] = useState(false)
  const [selected, setSelected] = useState<string[]>([])
  const [paid, setPaid] = useState<{ signedIn: boolean; active: boolean; queueReady: boolean; checkoutMode: "demo" | "razorpay" | "unavailable"; demo: boolean } | null>(null)
  const [approval, setApproval] = useState<Approval | null>(null)
  const [runs, setRuns] = useState<{ id: string; jobId: string; status: string }[]>([])
  const [planError, setPlanError] = useState("")
  const [queueBusy, setQueueBusy] = useState(false)

  useEffect(() => {
    fetch("/api/profile").then(async response => {
      if (!response.ok) return
      const data = await response.json()
      if (Array.isArray(data.profile?.skills) && data.profile.skills.length)
        setInput(data.profile.skills.join(", "))
    }).catch(() => {})
    fetch("/api/paid/queue?tracker", { cache: "no-store" }).then(async response => {
      if (response.status === 401) { setPaid({ signedIn: false, active: false, queueReady: false, checkoutMode: "unavailable", demo: false }); return }
      const data = await response.json()
      if (!response.ok || !Array.isArray(data?.runs) || !data.entitlement) {
        setPlanError(data?.error || "Could not load Paid. Reload to try again.")
        return
      }
      setRuns(data.runs)
      setPaid({ signedIn: true, active: Boolean(data.entitlement?.active), queueReady: Boolean(data.queueReady), checkoutMode: data.checkoutMode, demo: Boolean(data.entitlement?.demo) })
    }).catch(() => setPlanError("Could not load Paid. Reload to try again."))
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

  async function queueSelected() {
    setQueueBusy(true)
    setApproval(null)
    const result = await approveJobs(selected)
    setApproval(result)
    if (result.kind !== "error") {
      setSelected([])
      setRuns(current => mergeRuns(current, result.runs))
    }
    setQueueBusy(false)
  }

  const skills = parseSkills(input)
  const filtered = findJobs(jobs, filters, tracker)
  const matched = matchedJobs(filtered, skills)
  // After a resume/profile save, matched jobs come first; All jobs is one tap away.
  const effectiveView = viewChosen ? view : skills.length ? "matched" : "all"
  const visible = effectiveView === "matched" ? matched.map(item => item.job) : filtered
  const fresh = newJobIds(visible, now)
  const runsByJob = new Map(runs.map(run => [run.jobId, run]))
  const suggestions = [...new Map(jobs.flatMap(job => job.skills.map(skill =>
    [skill.toLowerCase(), skill] as const))).values()].sort()
  return (
    <>
      <header>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <h1 className="text-4xl font-semibold tracking-tight">Developer jobs</h1>
          <p className="font-semibold text-emerald-300" aria-live="polite" aria-atomic="true">
            {fresh.size} new today <span className="text-sm font-normal text-neutral-400">(IST)</span>
          </p>
        </div>
        {children}
      </header>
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
            {runs.length > 0 && <a className="text-sm text-emerald-300 underline" href="/dashboard#tracker">
              Paid applications ({runs.length}) · View status and proof
            </a>}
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
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Job view">
            <button aria-pressed={effectiveView === "matched"} disabled={!skills.length}
              className={effectiveView === "matched" ? "primary px-4 py-2" : "secondary px-4 py-2"}
              onClick={() => { setView("matched"); setViewChosen(true) }}>
              Matched for you{skills.length ? ` (${matched.length})` : ""}
            </button>
            <button aria-pressed={effectiveView === "all"}
              className={effectiveView === "all" ? "primary px-4 py-2" : "secondary px-4 py-2"}
              onClick={() => { setView("all"); setViewChosen(true) }}>
              All jobs ({filtered.length})
            </button>
            {!skills.length && <a className="text-sm underline underline-offset-4" href="/profile">Upload resume to see matched jobs</a>}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <p aria-live="polite">
              {effectiveView === "matched"
                ? <>Showing {visible.length} matched for you of {jobs.length} jobs <span className="text-neutral-400">· Best match first</span></>
                : <>Showing {visible.length} of {jobs.length} jobs <span className="text-neutral-400">· Newest first</span></>}
            </p>
            <button className="text-neutral-300 underline underline-offset-4" onClick={() => setFilters(defaults)}>Clear filters</button>
          </div>
          {effectiveView === "matched" && !visible.length && skills.length > 0 && (
            <p className="panel p-6 leading-7 text-neutral-300" role="status">
              No current job overlaps your saved skills under these filters.{" "}
              <button className="underline underline-offset-4" onClick={() => { setView("all"); setViewChosen(true) }}>See all jobs</button>
            </p>
          )}
          {!visible.length && (
            <p className="panel p-6 leading-7 text-neutral-300" role="status">
              {!available ? "We couldn’t load verified listings from company boards. Please check back after the next refresh."
                : !jobs.length ? "No developer openings met the junior criteria in the latest refresh."
                : "No jobs match these filters. Try a different city or clear the filters."}
            </p>
          )}
          {visible.map(job => {
            const result = explain(job, skills)
            const run = runsByJob.get(job.id)
            return (
              <article key={job.id} className="panel p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-neutral-400">
                  <span className="font-medium text-white">{job.company}</span>
                  <span>{sourceNames[job.source]} · {job.postedAt ? dateLabel(job.postedAt) : "Date unavailable"}</span>
                </div>
                <h2 className="mt-3 text-xl font-semibold tracking-tight">
                  <Link prefetch={false} className="hover:underline" href={{ pathname: "/jobs/detail", query: { id: job.id } }}>{job.title}</Link>
                  {fresh.has(job.id) && <NewBadge />}
                </h2>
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
                  {run ? <a href="/dashboard#tracker" className="text-sm text-emerald-300 underline">Paid agent · {run.status}</a> : agentEligible(job) ? (
                    <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-neutral-700 px-3 py-2 text-sm hover:border-emerald-400">
                      <input type="checkbox" className="size-4 accent-emerald-400" checked={selected.includes(job.id)} disabled={queueBusy || (selected.length >= 10 && !selected.includes(job.id))}
                        onChange={event => {
                          const checked = event.target.checked
                          setApproval(null)
                          setSelected(current => checked ? [...current, job.id].slice(0, 10) : current.filter(id => id !== job.id))
                        }} />
                      Select for Paid agent
                    </label>
                  ) : (
                    <span className="text-xs text-neutral-500">Paid agent: official-form jobs only</span>
                  )}
                  <a className="primary w-full sm:ml-auto sm:w-auto" href={job.applyUrl} target="_blank" rel="noopener noreferrer">
                    Apply on company site <span aria-hidden="true">↗</span>
                  </a>
                </div>
              </article>
            )
          })}
        </section>
      </div>
      <div className="sticky bottom-4 z-10 mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-neutral-700 bg-neutral-900/95 p-4 shadow-2xl">
        <p className="text-sm" aria-live="polite">
          <strong>{selected.length} selected</strong> for Paid agent
          <span className="block text-neutral-400">
            {planError ? <span role="alert" className="text-red-300">{planError}</span>
              : paid === null ? "Checking your plan…"
              : !paid.signedIn ? "Sign in and save your resume before approving applications."
              : !paid.queueReady ? "The agent queue is disabled."
              : paid.active ? (paid.demo ? "Demo payment (test mode) · ₹0 charged. " : "") + "Approval sends real applications with your saved resume. Limit 10 per day."
              : paid.checkoutMode === "demo" ? "Demo payment (test mode) · Activate Paid at no charge. Applications are real."
              : paid.checkoutMode === "razorpay" ? "Activate Paid for ₹299/month in your dashboard."
              : "Checkout is unavailable."}
          </span>
        </p>
        {selected.length > 0 && <p className="w-full text-sm text-neutral-300">
          {jobs.filter(job => selected.includes(job.id)).map(job => job.company + " · " + job.title).join(" / ")}
        </p>}
        <ApprovalNotice result={approval} />
        <div className="ml-auto flex flex-wrap gap-2">
          {paid?.active && <Link href="/dashboard#tracker" className="secondary px-4 py-2">Track applications</Link>}
          {selected.length > 0 && (
            <button type="button" className="secondary px-4 py-2" disabled={queueBusy} onClick={() => { setSelected([]); setApproval(null) }}>Clear</button>
          )}
          {!paid?.signedIn && paid !== null
            ? <a className="primary px-5 py-3" href="/login">Sign in for Paid agent</a>
            : paid && !paid.active
              ? <a className="primary px-5 py-3" href="/dashboard">{paid.checkoutMode === "demo" ? "Demo payment (test mode)" : "View Paid"}</a>
              : (
                <button type="button" className="primary px-5 py-3 disabled:opacity-60" disabled={!paid?.queueReady || queueBusy || !selected.length} onClick={queueSelected}>
                  {queueBusy ? "Queueing…" : `Approve and queue (${selected.length})`}
                </button>
              )}
        </div>
      </div>
    </>
  )
}
