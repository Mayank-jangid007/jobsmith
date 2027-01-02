"use client"

import { NewBadge, useListingTime } from "../jobs/new-badge"
import { newJobIds } from "../jobs/data"
import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import type { Listing } from "@jobsmith/core"
import {
  emptyProfile, sanitizeProfile, scoreJob, splitList, type CandidateProfile,
} from "../../lib/profile/profile"


// Raw text is kept locally so trailing commas/spaces survive typing;
// the profile only receives the split list.
function ListInput({ label, value, placeholder, onChange }: {
  label: string; value: string[]; placeholder?: string; onChange: (next: string[]) => void
}) {
  const [raw, setRaw] = useState(value.join(", "))
  const joined = value.join(", ")
  useEffect(() => {
    // Sync only when the list changed outside this input (resume parse / load).
    if (splitList(raw).join(", ") !== joined) setRaw(joined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [joined])
  return (
    <label className="text-sm text-neutral-300">{label}
      <input className="field" value={raw} placeholder={placeholder}
        onChange={event => { setRaw(event.target.value); onChange(splitList(event.target.value)) }} />
    </label>
  )
}

function splitLinks(links: string[]) {
  const github = links.find(l => /github\.com/i.test(l)) ?? ""
  const linkedin = links.find(l => /linkedin\.com/i.test(l)) ?? ""
  const other = links.filter(l => l !== github && l !== linkedin)
  return { github, linkedin, other }
}

const storageKey = "jobsmith.profile.v1"

// Compare/save snapshots without the resume file bytes.
function snapshotOf(value: CandidateProfile) {
  const { resumeData: _resumeData, ...rest } = value
  return JSON.stringify(rest)
}

export function ProfileFlow({ jobs, initialNow, signedIn, initialProfile }: {
  jobs: Listing[]; initialNow: number; signedIn: boolean; initialProfile: CandidateProfile | null
}) {
  const [profile, setProfile] = useState<CandidateProfile>(initialProfile ?? emptyProfile)
  const [manualSkills, setManualSkills] = useState("")
  const [status, setStatus] = useState(initialProfile ? "Loaded your saved profile." : "")
  const [busy, setBusy] = useState(false)
  const [fileKey, setFileKey] = useState(0)
  // Snapshot of the last saved profile: button reads Edit (light) while the
  // form matches it, and Save profile (solid) as soon as anything changes.
  const [savedSnapshot, setSavedSnapshot] = useState<string | null>(
    initialProfile ? snapshotOf(initialProfile) : null)
  const dirty = savedSnapshot === null || snapshotOf(profile) !== savedSnapshot

  useEffect(() => {
    if (!signedIn) {
      try { localStorage.removeItem(storageKey) } catch { /* ignore */ }
      setProfile(emptyProfile); return
    }
    try {
      const raw = localStorage.getItem(storageKey)
      if (raw) {
        const loaded = { ...emptyProfile, ...JSON.parse(raw) }
        setProfile(loaded)
        if (!initialProfile) setSavedSnapshot(snapshotOf(loaded))
        else if (snapshotOf(loaded) !== snapshotOf(initialProfile)) {
          setStatus("Restored your unsaved resume from this browser. Check the fields, then Save profile.")
        }
      }
    } catch { /* browsing still works without storage */ }
  }, [initialProfile, signedIn])

  const matches = useMemo(() => jobs.map(job => ({ job, ...scoreJob(profile.skills, job) }))
    .filter(item => item.job.skills.length)
    .sort((a, b) => b.score - a.score || (b.job.postedAt ?? "").localeCompare(a.job.postedAt ?? ""))
    .slice(0, 6), [jobs, profile.skills])

  const now = useListingTime(initialNow)
  const fresh = newJobIds(matches.map(item => item.job), now)

  function update(change: Partial<CandidateProfile>) {
    setProfile(current => ({ ...current, ...change }))
  }

  async function upload(file: File | undefined) {
    if (!file) return
    setBusy(true); setStatus("Reading your resume…")
    const form = new FormData(); form.append("resume", file)
    try {
      const response = await fetch("/api/profile/parse", { method: "POST", body: form })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "Could not parse resume")
      const next: CandidateProfile = { ...profile, ...data.profile,
        targetRoles: profile.targetRoles, preferredCities: profile.preferredCities,
        workMode: profile.workMode, expectedCtc: profile.expectedCtc,
        availability: profile.availability, workAuthorization: profile.workAuthorization,
        sponsorshipRequired: profile.sponsorshipRequired,
        willingToRelocate: profile.willingToRelocate, passportStatus: profile.passportStatus,
        passportExpiry: profile.passportExpiry,
        noticePeriod: profile.noticePeriod,
        currentCtc: profile.currentCtc, gender: profile.gender,
        disabilityStatus: profile.disabilityStatus, veteranStatus: profile.veteranStatus }
      setProfile(next)
      // Persist the unsaved draft so a refresh keeps this resume, not the
      // older account one. Resume bytes ride along when they fit storage.
      try { localStorage.setItem(storageKey, JSON.stringify(next)) }
      catch {
        try { const { resumeData: _d, ...rest } = next; localStorage.setItem(storageKey, JSON.stringify(rest)) } catch { /* ignore */ }
      }
      setSavedSnapshot(initialProfile ? snapshotOf(initialProfile) : null)
      setStatus(`Parsed with ${data.parser === "local" ? "the built-in parser" : "Gemini + built-in parser"}. Check every field, then Save profile.`)
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not parse resume")
    } finally { setBusy(false) }
  }

  async function save() {
    setBusy(true)
    try { const { resumeData: _resumeData, ...localProfile } = profile; localStorage.setItem(storageKey, JSON.stringify(localProfile)) } catch { /* ignore */ }
    if (!signedIn) {
      setSavedSnapshot(snapshotOf(profile))
      setStatus("Saved profile details in this browser. Sign in and upload the file again to save your resume to your account.")
      setBusy(false); return
    }
    try {
      // Sanitize client-side too: strip NUL bytes from parsed text and ensure
      // resumeData is base64 (never raw binary) before it reaches Postgres.
      const response = await fetch("/api/profile", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(sanitizeProfile(profile)),
      })
      const data = await response.json()
      if (response.ok) setSavedSnapshot(snapshotOf(profile))
      setStatus(response.ok ? "Profile saved to your account. Matched jobs are re-scored — open See matched jobs and review jobs for the Paid agent."
        : `${data.error || "Could not save profile"}${data.detail ? ` (${data.detail})` : ""}. Your copy is saved in this browser.`)
    } catch { setStatus("Could not reach profile storage. Your copy is saved in this browser.") }
    finally { setBusy(false) }
  }

  function clearAll() {
    if (!window.confirm("Clear all profile details and the uploaded resume? You can then upload a new resume.")) return
    setProfile(emptyProfile); setManualSkills(""); setSavedSnapshot(null)
    setFileKey(key => key + 1)
    try { localStorage.removeItem(storageKey) } catch { /* ignore */ }
    setStatus("Cleared. Upload the correct resume, check the fields, then Save profile.")
  }

  const field = (label: string, key: keyof CandidateProfile, placeholder = "") => (
    <label className="text-sm text-neutral-300">{label}
      <input className="field" value={String(profile[key] ?? "")} placeholder={placeholder}
        onChange={event => update({ [key]: event.target.value } as Partial<CandidateProfile>)} />
    </label>
  )
  const listField = (label: string, key: "skills" | "targetRoles" | "preferredCities", placeholder = "") => (
    <ListInput key={key} label={label} value={profile[key]} placeholder={placeholder}
      onChange={next => update({ [key]: next })} />
  )
  const linkParts = splitLinks(profile.links)
  const setLinkPart = (part: "github" | "linkedin" | "other", value: string | string[]) => {
    const next = { ...linkParts, [part]: value }
    update({ links: [next.github, next.linkedin, ...next.other].map(l => l.trim()).filter(Boolean) })
  }

  const selectField = (label: string, key: keyof CandidateProfile, options: string[]) => (
    <label className="text-sm text-neutral-300">{label}
      <select className="field" value={String(profile[key] ?? "")}
        onChange={event => update({ [key]: event.target.value } as Partial<CandidateProfile>)}>
        <option value="">Select</option>
        {options.map(option => <option key={option}>{option}</option>)}
      </select>
    </label>
  )

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="grid gap-6">
        <section className="panel p-6">
          <p className="label">Step 1 · Resume</p>
          <h2 className="mt-3 text-2xl font-semibold">Upload once, correct what we read</h2>
          <p className="mt-2 leading-6 text-neutral-400">PDF, DOCX or TXT up to 5 MB. Parsing happens on the server. Saving to your account stores the file privately so Paid can upload it to forms you approve.</p>
          <label className="mt-5 flex cursor-pointer flex-col items-center rounded-xl border border-dashed border-neutral-700 px-5 py-8 text-center hover:border-neutral-400">
            <span className="font-medium">{busy ? "Reading…" : "Choose resume"}</span>
            <span className="mt-1 text-sm text-neutral-500">{profile.resumeFileName || "No file selected"}</span>
            <input key={fileKey} className="sr-only" type="file" accept=".pdf,.docx,.txt,.md" disabled={busy}
              onChange={event => upload(event.target.files?.[0])} />
          </label>
          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <input className="field mt-0 flex-1" value={manualSkills} placeholder="Or type skills: React, Node.js, PostgreSQL"
              onChange={event => setManualSkills(event.target.value)} />
            <button className="secondary" type="button" onClick={() => {
              update({ skills: splitList(manualSkills) }); setStatus("Skills added. Matches below are re-scored.")
            }}>Use these skills</button>
          </div>
          {(profile.resumeFileName || profile.name || profile.skills.length > 0) && (
            <button className="secondary mt-4 px-4 py-2 text-sm text-red-300" type="button" disabled={busy} onClick={clearAll}>
              Clear all details
            </button>
          )}
          {status && <p className="mt-4 text-sm leading-6 text-emerald-300" role="status">{status}</p>}
        </section>

        <section className="panel p-6" id="profile-details">
          <p className="label">Step 2 · Check parsed details</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {field("Name", "name")}{field("Headline", "headline", "Frontend Developer")}
            {field("Email", "email")}{field("Phone", "phone")}
            {field("Current location", "location", "Gurugram, India")}
            <label className="text-sm text-neutral-300">Years of experience
              <input className="field" type="number" min="0" max="50" step="0.5"
                value={profile.yearsExperience ?? ""}
                onChange={event => update({ yearsExperience: event.target.value === "" ? null : Number(event.target.value) })} />
            </label>
          </div>
          <div className="mt-4 grid gap-4">
            {listField("Skills", "skills", "React, TypeScript, Node.js")}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-sm text-neutral-300">GitHub
                <input className="field" value={linkParts.github} placeholder="github.com/you"
                  onChange={event => setLinkPart("github", event.target.value)} />
              </label>
              <label className="text-sm text-neutral-300">LinkedIn
                <input className="field" value={linkParts.linkedin} placeholder="linkedin.com/in/you"
                  onChange={event => setLinkPart("linkedin", event.target.value)} />
              </label>
            </div>
            <ListInput label="Portfolio / project links" value={linkParts.other}
              placeholder="splitza.in, your-project.vercel.app"
              onChange={next => setLinkPart("other", next)} />
            {field("Education", "education")}
            <label className="text-sm text-neutral-300">Summary
              <textarea className="field h-28 py-3" value={profile.summary}
                onChange={event => update({ summary: event.target.value })} />
            </label>
          </div>
        </section>

        <section className="panel p-6">
          <p className="label">Step 3 · Additional details</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {listField("Target roles", "targetRoles", "Frontend, Full stack")}
            {listField("Preferred cities", "preferredCities", "Bengaluru, Remote")}
            <label className="text-sm text-neutral-300">Work mode
              <select className="field" value={profile.workMode} onChange={event => update({ workMode: event.target.value })}>
                {["Any", "Remote", "Hybrid", "On-site"].map(mode => <option key={mode}>{mode}</option>)}
              </select>
            </label>
            {field("Expected CTC", "expectedCtc", "₹5 LPA")}
            {field("Availability", "availability", "Immediate")}
            {field("Work authorization", "workAuthorization", "India")}
            {selectField("Sponsorship required", "sponsorshipRequired", ["Yes", "No"])}
            {selectField("Willing to relocate", "willingToRelocate", ["Yes", "No"])}
            {selectField("Passport status", "passportStatus", ["Have Passport", "No Passport"])}
            {field("Passport expiry date", "passportExpiry", "2030-08-07")}
            {field("Notice period", "noticePeriod", "Immediate / 0 days")}
            {field("Current CTC", "currentCtc", "₹25,000/month")}
            {selectField("Gender", "gender", ["Male", "Female", "Non-binary", "Prefer not to say"])}
            {selectField("Disability status", "disabilityStatus",
              ["Yes, I have a disability", "No, I do not have a disability", "Prefer not to say"])}
            {selectField("Veteran status", "veteranStatus",
              ["I am a veteran", "I am not a veteran", "Prefer not to say"])}
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            {dirty ? (
              <button className="primary px-5 py-3" type="button" disabled={busy} onClick={save}>
                {busy ? "Saving…" : signedIn ? "Save profile" : "Save in browser"}
              </button>
            ) : (
              <button className="secondary px-5 py-3 text-neutral-400" type="button"
                onClick={() => document.getElementById("profile-details")?.scrollIntoView({ behavior: "smooth" })}>
                ✓ Saved · Edit profile
              </button>
            )}
            <button className="secondary px-5 py-3 text-red-300" type="button" disabled={busy} onClick={clearAll}>
              Clear
            </button>
            {!signedIn && <Link className="secondary px-5 py-3" href="/login">Sign in to save to account</Link>}
            <Link className="primary px-5 py-3" href="/jobs">See matched jobs</Link>
          </div>
        </section>
      </div>

      <aside className="panel p-6 lg:sticky lg:top-6">
        <p className="label">Re-scored matches</p>
        <p className="mt-2 text-sm text-neutral-400">Free (₹0) includes matches, a tracker and a daily digest. With Paid, you can approve up to 10 real applications a day using your uploaded resume. <Link className="underline" href="/dashboard">Check your plan</Link>.</p>
        <h2 className="mt-3 text-xl font-semibold">{profile.skills.length ? "Matched for you" : "Add skills to score jobs"}</h2>
        <div className="mt-5 grid gap-4">
          {matches.map(({ job, score, matchedSkills, missingSkills }) => (
            <article key={job.id} className="border-t border-neutral-800 pt-4">
              <div className="flex items-start justify-between gap-3">
                <div><p className="text-sm text-neutral-400">{job.company} · {job.location}</p>
                  <h3 className="mt-1 font-medium leading-6"><Link prefetch={false} className="hover:underline" href={{ pathname: "/jobs/detail", query: { id: job.id } }}>{job.title}</Link>
                    {fresh.has(job.id) && <NewBadge />}</h3></div>
                <strong className="text-emerald-300">{profile.skills.length ? `${score}%` : "—"}</strong>
              </div>
              {profile.skills.length > 0 && <p className="mt-2 text-sm leading-6 text-neutral-400">
                Matched: {matchedSkills.join(", ") || "None"}<br />Missing: {missingSkills.join(", ") || "None"}
              </p>}
              <a className="mt-2 inline-block text-sm underline" href={job.applyUrl} target="_blank" rel="noopener noreferrer">Official posting ↗</a>
            </article>
          ))}
          {!matches.length && <p className="text-neutral-400">No current listings with detected skills.</p>}
        </div>
      </aside>
    </div>
  )
}
