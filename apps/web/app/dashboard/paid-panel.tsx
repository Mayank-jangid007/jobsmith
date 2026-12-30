"use client"

import { useEffect, useRef, useState } from "react"
import type { Listing } from "@jobsmith/core"
import { approveJobs, captchaBlocked, captchaNotice, groupRuns, latestScreenshot, loginNotice, mergeRuns, runProgress, takeoverClickPoint, type Approval } from "../../lib/paid/approval"
import { ApprovalNotice } from "../approval-notice"

interface Run {
  id: string; company: string; title: string; location: string; status: string
  stopReason?: string | null; pendingQuestion?: string | null
  waitingQuestion?: { text: string; options?: string[] }[] | null
  waitingAnswers?: { question: string; answer: string }[] | null
  waitingUntil?: string | null
  takeoverShot?: string | null; takeoverUntil?: string | null
  prefilled?: { url: string; board: string; fields: string[];
    resumeFileName: string | null; bookmarklet: string; script: string } | null
  applyUrl: string
  proof?: { pending?: { options?: string[]; questions?: { text: string; options?: string[] }[] }; confirmation?: string; reason?: string } | null; createdAt?: string
  activity?: { at: string; step: string; label: string; detail?: string; screenshot?: string }[] | null
}
interface State {
  entitlement: { plan: string; active: boolean; demo?: boolean; currentPeriodEnd?: string | null }
  queueReady: boolean
  checkoutMode: "demo" | "razorpay" | "unavailable"
  totalJobs: number
  runs: Run[]
  jobs: Listing[]
}

declare global { interface Window { Razorpay?: new (options: Record<string, unknown>) => { open: () => void } } }


const STATUS: Record<string,{label:string;detail:string;step:number;live?:boolean}> = {
  queued:{label:"Queued — waiting for agent",detail:"Your application is in line. The agent will start applying shortly.",step:1,live:true},
  claimed:{label:"Applying now…",detail:"Agent is filling the official form with your saved profile and resume.",step:2,live:true},
  submitting:{label:"Submitting…",detail:"Agent is submitting your application on the official form.",step:3,live:true},
  paused:{label:"Paused — needs your answer",detail:"Agent stopped and is waiting for you. Answer below to continue.",step:2},
  submitted:{label:"Applied ✓",detail:"Application submitted. Proof is saved below.",step:4},
  unconfirmed:{label:"Unconfirmed — agent interrupted",detail:"The run was interrupted before submission could be confirmed. Review before retrying.",step:2},
  failed:{label:"Failed",detail:"The agent could not complete this application.",step:2},
}
function elapsed(createdAt: string|undefined, now: number){
  if(!createdAt) return ""
  const sec=Math.max(0,Math.floor((now-new Date(createdAt).getTime())/1000))
  if(sec<60) return `${sec}s ago`
  const m=Math.floor(sec/60); if(m<60) return `${m}m ${sec%60}s ago`
  return `${Math.floor(m/60)}h ${m%60}m ago`
}

// Alternative to the live view. The official form link opens EMPTY
// (Lever and other boards ignore field values in the URL - verified
// live 30 Dec 2026), so fields are filled by a one-click autofill
// bookmark the user runs on the official form itself. Resume file
// cannot travel in a link or script: download + upload it there.
function FilledFormLink({ run }: { run: Run }) {
  const [copied, setCopied] = useState(false)
  if (!run.prefilled) return null
  const prefilled = run.prefilled
  async function copyScript() {
    try { await navigator.clipboard.writeText(prefilled.script); setCopied(true) }
    catch { setCopied(false) }
  }
  return (
    <div className="mt-2 rounded-lg border border-neutral-800 p-3">
      <p className="text-sm font-semibold">Fill the official form yourself in 1 click</p>
      <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm text-neutral-300">
        <li>Drag this button to your bookmarks bar (one time only):{" "}
          <a className="secondary inline-block cursor-grab px-3 py-1"
            ref={el => { if (el) el.setAttribute("href", prefilled.bookmarklet) }}
            onClick={event => event.preventDefault()}
            title="Drag me to the bookmarks bar">Jobsmith autofill</a>
        </li>
        <li>Open the official {prefilled.board} form (it opens empty — that is normal).</li>
        <li>On that form, click the <strong>Jobsmith autofill</strong> bookmark. It fills: {prefilled.fields.join(", ")}, plus your saved answers where the question matches. A box on the form lists exactly what it filled — check every field.</li>
        <li>Download your resume here and upload {prefilled.resumeFileName ?? "it"} on that form yourself — a file cannot be sent in a link.</li>
        <li>Solve the CAPTCHA and submit yourself. Autofill never submits.</li>
      </ol>
      <div className="mt-2 flex flex-wrap gap-2">
        <a className="secondary px-4 py-2" href={prefilled.url}
          target="_blank" rel="noopener noreferrer">Open official form</a>
        <a className="secondary px-4 py-2" href="/api/paid/resume">Download resume</a>
        <button type="button" className="secondary px-4 py-2" onClick={copyScript}>
          {copied ? "Autofill script copied ✓" : "Copy autofill script"}</button>
      </div>
      <p className="mt-1 text-xs text-neutral-400">
        No bookmarks bar? Copy the script, open the official form, press
        Cmd+Option+J, type allow pasting if Chrome asks, paste and press Enter.
      </p>
    </div>
  )
}

export function PaidPanel() {
  const [state, setState] = useState<State | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [confirmRemove, setConfirmRemove] = useState<string|null>(null)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [instructions, setInstructions] = useState<Record<string, string>>({})
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const [approval, setApproval] = useState<Approval | null>(null)
  const [queueing, setQueueing] = useState(false)
  const [lastChecked, setLastChecked] = useState<Date | null>(null)
  const [now, setNow] = useState(Date.now())
  const tracker = useRef<HTMLDivElement>(null)
  const takeoverSeen = useRef<Set<string>>(new Set())

  const latest = useRef(0)
  async function load(trackerOnly = false) {
    const id = ++latest.current
    try {
      const response = await fetch(trackerOnly ? "/api/paid/queue?tracker" : "/api/paid/queue", { cache: "no-store" })
      const data = await response.json()
      if (id !== latest.current) return
      if (response.ok && Array.isArray(data?.runs) && data.entitlement && (trackerOnly || Array.isArray(data.jobs))) {
        setState(previous => trackerOnly ? { ...previous, ...data } : data); setLastChecked(new Date())
      } else setMessage(data?.error || "Could not load Paid. Reload to try again.")
    } catch { if (id === latest.current) setMessage("Could not refresh the tracker. Reload to check its status.") }
  }
  useEffect(() => { void load() }, [])
  const loaded = state !== null
  useEffect(() => {
    if (loaded && window.location.hash === "#tracker") tracker.current?.scrollIntoView()
  }, [loaded])
  const pending = state?.runs.some(run => ["queued", "claimed", "submitting"].includes(run.status))
  const takeoverLive = state?.runs.some(run => ["claimed", "submitting"].includes(run.status) &&
    !!run.takeoverUntil && new Date(run.takeoverUntil).getTime() > Date.now())
  useEffect(() => {
    // Bring the live captcha view to the user the moment it opens;
    // it sat below the activity thread and looked like nothing came.
    for (const run of state?.runs ?? []) {
      if (!["claimed", "submitting"].includes(run.status) || !run.takeoverUntil ||
          new Date(run.takeoverUntil).getTime() <= Date.now()) continue
      const key = run.id + run.takeoverUntil
      if (takeoverSeen.current.has(key)) continue
      takeoverSeen.current.add(key)
      document.getElementById("captcha-takeover-" + run.id)
        ?.scrollIntoView({ block: "start", behavior: "smooth" })
    }
  }, [state])
  useEffect(() => {
    if (!pending || busy) return
    const timer = setInterval(() => { if (!document.hidden) void load(true) }, takeoverLive ? 1000 : 4000)
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => { clearInterval(timer); clearInterval(tick) }
  }, [pending, busy, takeoverLive])

  async function demoCheckout() {
    setBusy(true)
    try {
      const response = await fetch("/api/billing/demo", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirmDemo: true }),
      })
      const data = await response.json()
      setMessage(response.ok ? "Demo payment (test mode) · Paid activated at no charge." : data.error)
      await load()
    } catch { setMessage("Could not confirm demo access. Reload to check your plan.") }
    finally { setBusy(false) }
  }

  async function upgrade() {
    setBusy(true); setMessage("")
    try {
      const response = await fetch("/api/billing/order", { method: "POST" })
      const order = await response.json()
      if (!response.ok) throw new Error(order.error || "Checkout unavailable")
      if (!window.Razorpay) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement("script")
          script.src = "https://checkout.razorpay.com/v1/checkout.js"
          script.onload = () => resolve(); script.onerror = () => reject(new Error("Could not load Razorpay checkout"))
          document.head.appendChild(script)
        })
      }
      new window.Razorpay!({
        key: order.keyId, amount: order.amount, currency: order.currency, order_id: order.orderId,
        name: "Jobsmith Paid", description: "30 days of Paid auto-apply",
        prefill: { name: order.name, email: order.email },
        handler: async (payment: Record<string, string>) => {
          const verify = await fetch("/api/billing/verify", {
            method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payment),
          })
          const result = await verify.json()
          setMessage(verify.ok ? "Paid is active for 30 days." : result.error || "Payment verification failed")
          await load(); setBusy(false)
        },
        modal: { ondismiss: () => setBusy(false) },
      }).open()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Checkout unavailable"); setBusy(false)
    }
  }

  async function queueSelected() {
    // A poll started before approval must not replace newly committed rows.
    latest.current++
    setQueueing(true)
    setBusy(true)
    setApproval(null)
    const result = await approveJobs(selected)
    setApproval(result)
    if (result.kind !== "error") {
      setSelected([])
      setState(current => current && { ...current, runs: mergeRuns(current.runs, result.runs) })
    }
    setQueueing(false)
    setBusy(false)
    if (result.kind !== "queued") void load(true)
  }

  async function captchaAction(run: Run, takeover: Record<string, unknown>) {
    try {
      const response = await fetch("/api/paid/queue", { method: "PATCH", headers: { "content-type": "application/json" },
        body: JSON.stringify({ runId: run.id, action: "captcha-action", takeover }) })
      const data = await response.json()
      if (!response.ok) setMessage(data?.error || "Could not send that click. Check the tracker.")
      else if (takeover.type === "submit") setMessage("Submitting from the filled form — watch the tracker for confirmation.")
    } catch { setMessage("Click status unknown. Check the tracker before clicking again.") }
    finally { void load(true) }
  }

  async function captchaDone(run: Run) {
    setBusy(true)
    try {
      const response = await fetch("/api/paid/queue", { method: "PATCH", headers: { "content-type": "application/json" },
        body: JSON.stringify({ runId: run.id, action: "resume-done" }) })
      const data = await response.json()
      setMessage(response.ok && data?.ok === true ? "Marked done — agent re-queued and will retry the form." : data?.error || "Could not resume. Check the tracker.")
    } catch { setMessage("Queue status unknown. Check the tracker before retrying.") }
    finally { await load(true); setBusy(false) }
  }

  async function removeRun(run: Run) {
    if (confirmRemove !== run.id) { setConfirmRemove(run.id); return }
    setConfirmRemove(null)
    setBusy(true)
    try {
      const response = await fetch("/api/paid/queue", { method: "PATCH", headers: { "content-type": "application/json" },
        body: JSON.stringify({ runId: run.id, action: "remove" }) })
      const data = await response.json()
      if (response.ok && data?.removed === true) {
        setState(current => current && { ...current, runs: current.runs.filter(item => item.id !== run.id) })
        setMessage("Application removed from your tracker.")
      } else setMessage(data?.error || "Could not remove. Check the tracker.")
    } catch { setMessage("Remove status unknown. Check the tracker.") }
    finally { await load(true); setBusy(false) }
  }

  async function retryRun(run: Run) {
    setBusy(true)
    try {
      const response = await fetch("/api/paid/queue", { method: "PATCH", headers: { "content-type": "application/json" },
        body: JSON.stringify({ runId: run.id, action: "retry" }) })
      const data = await response.json()
      setMessage(response.ok && data?.retried ? "Application re-queued — agent will retry." : data?.error || "Could not retry.")
    } catch { setMessage("Retry status unknown. Check the tracker.") }
    finally { await load(true); setBusy(false) }
  }

  async function instructionRetry(run: Run) {
    setBusy(true)
    try {
      const response = await fetch("/api/paid/queue", { method: "PATCH", headers: { "content-type": "application/json" },
        body: JSON.stringify({ runId: run.id, action: "instruction-retry", instruction: instructions[run.id] ?? "" }) })
      const data = await response.json()
      setMessage(response.ok && data?.retried ? "Instruction saved — the agent will retry with it." : data?.error || "Could not retry.")
    } catch { setMessage("Retry status unknown. Check the tracker.") }
    finally { await load(true); setBusy(false) }
  }

  async function submit(run: Run) {
    setBusy(true)
    try {
      const questions = run.proof?.pending?.questions?.length
        ? run.proof.pending.questions
        : [{ text: run.pendingQuestion ?? "", options: run.proof?.pending?.options }]
      const response = await fetch("/api/paid/queue", {
        method: "PATCH", headers: { "content-type": "application/json" },
        body: JSON.stringify({ runId: run.id,
          answers: questions.map(q => ({ question: q.text, answer: answers[run.id + "|" + q.text] ?? "" })) }),
      })
      const data = await response.json()
      if (!response.ok || data?.ok !== true) setMessage(data?.error || "Could not confirm the answer was saved. Check the tracker.")
      else {
        setAnswers(current => ({ ...current, [run.id]: "" }))
        setMessage(data?.live
          ? "Answers saved — the agent is waiting on the same form and will fill only this field, then submit."
          : "Answers saved and application re-queued.")
      }
    } catch { setMessage("Queue status unknown. Check the tracker before retrying.") }
    finally { await load(); setBusy(false) }
  }

  if (!state) return <section className="panel mt-10 p-6">{message
    ? <p role="alert" className="text-sm text-red-300">{message}</p> : "Loading Paid…"}</section>
  const active = state.entitlement.active
  // Running applications stay on top; submitted ones move into their
  // own section below (groupRuns in lib/paid/approval).
  const groups = groupRuns(state.runs)
  const renderRun = (run: Run) => (
            <article key={run.id} className={`rounded-xl border p-4 ${run.status === "submitted" ? "border-emerald-400/40" : "border-neutral-800"}`}>
              <div className="flex flex-wrap justify-between gap-2">
                <strong>{run.title}</strong>
                <span className={`flex items-center gap-2 text-sm ${STATUS[run.status]?.live ? "text-emerald-300" : run.status==="submitted" ? "text-emerald-300" : "text-amber-300"}`}>
                  {STATUS[run.status]?.live && <span className="inline-block size-2 animate-ping rounded-full bg-emerald-400" />}
                  {STATUS[run.status]?.label ?? run.status}
                </span>
              </div>
              <p className="mt-1 text-sm text-neutral-300">{STATUS[run.status]?.detail ?? ""}{run.createdAt ? ` · started ${new Date(run.createdAt).toLocaleString("en-IN")} (${elapsed(run.createdAt, now)})` : ""}</p>
              <div className="mt-3 flex items-center gap-1" aria-label={`Progress step ${runProgress(run)} of 4`}>
                {["Queued","Applying","Submitting","Applied"].map((step,i)=>(
                  <span key={step} className="flex flex-1 flex-col gap-1">
                    <span className={`h-1.5 rounded-full ${i < runProgress(run) ? "bg-emerald-400" : "bg-neutral-800"} ${STATUS[run.status]?.live && i === runProgress(run)-1 ? "animate-pulse" : ""}`} />
                    <span className={`text-[11px] ${i < runProgress(run) ? "text-emerald-300" : "text-neutral-500"}`}>{step}</span>
                  </span>
                ))}
              </div>
              {runProgress(run) === 4 && (
                <div className="mt-3 rounded-xl border border-emerald-400/50 p-3">
                  <p className="text-sm font-semibold text-emerald-300">Submitted ✓ — application complete</p>
                  {run.proof?.confirmation && <p className="mt-1 text-sm text-neutral-300">Board said: “{run.proof.confirmation}”</p>}
                  {latestScreenshot(run)
                    ? <a href={latestScreenshot(run)} target="_blank" rel="noopener noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={latestScreenshot(run)} alt="Screenshot of the confirmation page after submit" className="mt-2 w-full rounded-lg border border-neutral-800" />
                        <span className="mt-1 block text-xs text-neutral-400">Confirmation page screenshot — tap to open full size</span>
                      </a>
                    : <p className="mt-1 text-sm text-neutral-400">Confirmation screenshot is saved in the activity thread below.</p>}
                </div>
              )}
              <p className="mt-1 text-sm text-neutral-400">{run.company} · {run.location} · <a className="underline" href={run.applyUrl} target="_blank" rel="noopener noreferrer">Official form</a></p>
              {run.proof?.confirmation && <p className="mt-2 text-sm">Proof: {run.proof.confirmation}</p>}
              {!!run.activity?.length && (
                <ol className="mt-3 space-y-0 border-l border-neutral-800 pl-4" aria-label="Application activity">
                  {run.activity.map((event, i) => (
                    <li key={i} className="relative pb-3 last:pb-0">
                      <span className={`absolute -left-[21px] top-1 size-2 rounded-full ${i === run.activity!.length - 1 && STATUS[run.status]?.live ? "animate-pulse bg-emerald-400" : "bg-neutral-600"}`} />
                      <p className="text-sm"><strong>{event.label}</strong>
                        <span className="ml-2 text-xs text-neutral-500">{new Date(event.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", second: "2-digit" })}</span></p>
                      {event.detail && (event.step === "check"
                        ? <pre className="mt-1 whitespace-pre-wrap break-words rounded-lg bg-neutral-900 p-2 font-mono text-[12px] leading-relaxed text-neutral-300">{event.detail}</pre>
                        : <p className={`whitespace-pre-wrap break-words text-sm ${event.step === "diagnostic" ? "text-neutral-500" : "text-neutral-400"}`}>{event.detail}</p>)}
                      {event.screenshot && (
                        <a href={event.screenshot} target="_blank" rel="noopener noreferrer">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={event.screenshot} alt="Screenshot of the board page the agent saw" className="mt-2 max-h-64 rounded-lg border border-neutral-800" />
                        </a>
                      )}
                    </li>
                  ))}
                </ol>
              )}
              {(run.stopReason || run.proof?.reason) && <p className="mt-2 text-sm text-amber-300">{run.pendingQuestion || run.stopReason || run.proof?.reason}</p>}
              {["claimed","submitting"].includes(run.status) && !!run.takeoverUntil &&
                new Date(run.takeoverUntil).getTime() > now && (
                <div id={"captcha-takeover-" + run.id} className="mt-3 rounded-xl border border-amber-400/60 p-3" role="alert">
                  <p className="text-sm font-semibold text-amber-200">CAPTCHA — your details are already filled. Solve it here, then submit.</p>
                  <p className="mt-1 text-sm text-amber-100/90">Tick the checkbox or click the photo tiles directly on the live view below — the CAPTCHA is centred in it. Then press Submit now. Do not type any password here.</p>
                  <div className="sticky top-2 z-10 mt-2 flex flex-wrap gap-2 rounded-lg bg-neutral-950/95 p-2">
                    <button className="secondary px-4 py-2" onClick={() => captchaAction(run, { type: "scroll", dy: -600 })}>Scroll up</button>
                    <button className="secondary px-4 py-2" onClick={() => captchaAction(run, { type: "scroll", dy: 600 })}>Scroll down</button>
                    <button className="secondary px-4 py-2" onClick={() => captchaAction(run, { type: "center" })}>Centre CAPTCHA</button>
                    <button className="primary px-4 py-2" onClick={() => captchaAction(run, { type: "submit" })}>Submit now</button>
                    <button className="secondary px-4 py-2" onClick={() => captchaAction(run, { type: "cancel" })}>Cancel</button>
                  </div>
                  {run.takeoverShot
                    ? <button type="button" className="mt-2 block w-full cursor-pointer p-0 leading-none" aria-label="Live filled form — click the CAPTCHA"
                        onClick={event => {
                          const img = event.currentTarget.querySelector("img")
                          const point = img && takeoverClickPoint(event.clientX, event.clientY,
                            img.getBoundingClientRect())
                          if (point) void captchaAction(run, { type: "click", ...point })
                        }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={run.takeoverShot} alt="Live view of your filled application form with CAPTCHA" draggable={false} className="block w-full select-none rounded-lg border border-neutral-700" />
                      </button>
                    : <p className="mt-2 text-sm text-neutral-300">Loading the live filled form…</p>}
                  <p className="mt-2 text-xs text-neutral-400">This filled page stays open for about 10 minutes. If it expires, nothing is submitted. Or fill the official form yourself:</p>
                  <FilledFormLink run={run} />
                </div>
              )}
              {((run.status === "paused" && (run.stopReason === "captcha" || run.stopReason === "login")) || captchaBlocked(run)) && (() => {
                const notice = run.stopReason !== "login"
                  ? captchaNotice(run.company, run.title)
                  : loginNotice(run.company, run.title)
                return (
                <div className="mt-3 rounded-xl border border-amber-400/50 p-3" role="alert">
                  <p className="text-sm font-semibold text-amber-200">{notice.heading}</p>
                  <p className="mt-1 text-sm text-amber-100/90">{notice.body}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <a className="secondary px-4 py-2" href={run.applyUrl} target="_blank" rel="noopener noreferrer">{notice.linkLabel}</a>
                    <span className="break-all text-xs text-neutral-400">{run.applyUrl}</span>
                  </div>
                  <FilledFormLink run={run} />
                </div>
                )
              })()}
              {active && state.queueReady && run.status === "paused" && ["otp","resume"].includes(run.stopReason ?? "") && (
                <div className="mt-3 rounded-xl border border-amber-400/50 p-3">
                  <p className="text-sm text-amber-200">The agent stopped here: {run.pendingQuestion || run.stopReason}. Open the official form and complete this step, then tell us here and the agent will retry.</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <a className="secondary px-4 py-2" href={run.applyUrl} target="_blank" rel="noopener noreferrer">Open official form</a>
                    <button className="secondary" disabled={busy} onClick={() => captchaDone(run)}>Done — resume agent</button>
                  </div>
                </div>
              )}
              {active && state.queueReady && run.pendingQuestion && !run.waitingAnswers?.length &&
                ((run.status === "paused" && (run.stopReason === "question" || (run.stopReason === "review" && !!run.proof?.pending?.questions?.length))) ||
                 (["claimed","submitting"].includes(run.status) && !!run.waitingQuestion?.length &&
                  !!run.waitingUntil && new Date(run.waitingUntil).getTime() > Date.now())) && (() => {
                const live = ["claimed","submitting"].includes(run.status)
                const questions = run.proof?.pending?.questions?.length
                  ? run.proof.pending.questions
                  : [{ text: run.pendingQuestion, options: run.proof?.pending?.options }]
                const allAnswered = questions.every(q => answers[run.id + "|" + q.text]?.trim())
                return (
                <div className="mt-3 flex flex-col gap-3">
                  {live
                    ? <p className="text-sm text-amber-200">The agent has filled the form and is waiting on this page — answer, and it will fill only this field and submit from here. The form will not restart and the resume will not be uploaded again.</p>
                    : questions.length > 1 && <p className="text-sm text-amber-200">The agent found {questions.length} questions — answer them all together.</p>}
                  {questions.map(q => (
                    <label key={q.text} className="flex flex-col gap-1 text-sm">
                      <span>{q.text}</span>
                      {q.options && !(q.options.length >= 5 &&
                        q.options.filter(option => /\+\d{1,4}\b/.test(option)).length >= Math.ceil(q.options.length * 0.8) &&
                        !/phone|country|dial|calling code/i.test(q.text)) ? (
                        <select className="field mt-0" aria-label={q.text} value={answers[run.id + "|" + q.text] ?? ""}
                          onChange={event => setAnswers(current => ({ ...current, [run.id + "|" + q.text]: event.target.value }))}>
                          <option value="">Choose your answer</option>
                          {q.options.map(option => <option key={option}>{option}</option>)}
                        </select>
                      ) : (
                        <input className="field mt-0" aria-label={q.text} placeholder="Your answer" autoComplete="off" value={answers[run.id + "|" + q.text] ?? ""}
                          onChange={event => setAnswers(current => ({ ...current, [run.id + "|" + q.text]: event.target.value }))} />
                      )}
                    </label>
                  ))}
                  <button className="secondary self-start" disabled={busy || !allAnswered} onClick={() => submit(run)}>{live ? "Save answers" : "Save all & re-queue"}</button>
                </div>
                )
              })()}
              {run.status === "paused" && run.stopReason === "review" && !run.proof?.pending?.questions?.length && (
                <p className="mt-3 text-sm text-amber-200">The agent stopped on the form — see the reason above. There is no question to answer; press Retry agent and it will try again, asking here if a question comes up.</p>
              )}
              {(["unconfirmed","failed"].includes(run.status) ||
                (run.status === "paused" && /^Not submitted/i.test(run.pendingQuestion ?? ""))) && (
                <div className="mt-3 flex flex-col gap-2">
                  <label className="flex flex-col gap-1 text-sm">
                    <span>Give the agent an instruction (for example: upload cover letter: …text…), then retry</span>
                    <textarea className="field mt-0" aria-label="Instruction for agent" rows={3}
                      placeholder="Upload cover letter: Dear team, …"
                      value={instructions[run.id] ?? ""}
                      onChange={event => setInstructions(current => ({ ...current, [run.id]: event.target.value }))} />
                  </label>
                  <button className="secondary self-start" disabled={busy || !instructions[run.id]?.trim()}
                    onClick={() => instructionRetry(run)}>Retry agent with instruction</button>
                </div>
              )}
              {["paused","unconfirmed","failed"].includes(run.status) && (
                <div className="mt-3 flex justify-end">
                  {["failed","paused"].includes(run.status) && !["captcha","login"].includes(run.stopReason ?? "") && <button className="mr-4 text-sm text-emerald-300 underline disabled:opacity-60" disabled={busy} onClick={() => retryRun(run)}>Retry agent</button>}
                  <button className="text-sm text-red-300 underline disabled:opacity-60" disabled={busy} onClick={() => removeRun(run)}>
                    {confirmRemove === run.id ? "Confirm remove — delete this entry" : "Stop & remove from tracker"}
                  </button>
                  {confirmRemove === run.id && <button className="ml-3 text-sm underline" onClick={() => setConfirmRemove(null)}>Cancel</button>}
                </div>
              )}
            </article>
  )
  return (
    <section className="mt-10 grid gap-6">
      <div className="panel p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="label">Paid auto-apply</p>
            <h2 className="mt-2 text-2xl font-semibold">{active ? "Paid is active" : "Free plan"}</h2>
            <p className="mt-2 max-w-2xl leading-6 text-neutral-400">
              {active
                ? `Approve up to 10 official-form applications per day.${state.entitlement.currentPeriodEnd ? ` Active until ${new Date(state.entitlement.currentPeriodEnd).toLocaleDateString("en-IN")}.` : ""}`
                : "Free (₹0) includes matches, your tracker and a daily digest. Paid (₹299/month) adds up to 10 applications a day on official company forms with your approval and uploaded resume. The agent pauses for unknown questions, CAPTCHA, OTP or login and saves proof in your tracker."}
            </p>
            {state.entitlement.demo && <p className="mt-2 text-emerald-300">Demo payment (test mode) · ₹0 charged. Access ends early if test mode is disabled.</p>}
            {!active && state.checkoutMode === "unavailable" && <p>Checkout is unavailable.</p>}
            {!state.queueReady && <p>Agent queueing is disabled.</p>}
          </div>
          {!active && state.checkoutMode === "demo" && (
            <div className="rounded-xl border border-emerald-400/50 p-4">
              <h3 className="font-semibold text-emerald-300">Demo payment (test mode)</h3>
              <p className="mt-2 max-w-sm text-sm leading-6">₹0 due. No payment details or renewal. Access lasts up to 30 days while test mode is enabled. Only payment is simulated. Approving jobs sends real applications.</p>
              <button className="primary mt-4 px-5 py-3" disabled={busy} onClick={demoCheckout}>
                Confirm demo payment · Activate Paid for ₹0
              </button>
            </div>
          )}
          {!active && state.checkoutMode === "razorpay" && (
            <button className="primary px-5 py-3" disabled={busy} onClick={upgrade}>
              Upgrade to Paid · ₹299/month
            </button>
          )}
        </div>
        {message && <p className="mt-4 text-sm text-emerald-300" role="status">{message}</p>}
      </div>

      {active && state.queueReady && (
        <details className="panel p-6">
          <summary className="cursor-pointer text-xl font-semibold">Approve applications · {state.jobs.length} of {state.totalJobs} jobs eligible</summary>
          <p className="mt-2 text-sm leading-6 text-neutral-400">Select up to 10 official forms. Approval sends real applications with your saved resume.</p>
          <div className="mt-5 grid gap-3">
            {state.jobs.map(job => (
              <label key={job.id} className="flex cursor-pointer gap-3 rounded-xl border border-neutral-800 p-4 hover:border-neutral-600">
                <input type="checkbox" className="mt-1 size-4 accent-emerald-400" checked={selected.includes(job.id)} disabled={busy || (selected.length >= 10 && !selected.includes(job.id))}
                  onChange={event => {
                    const checked = event.target.checked
                    setApproval(null)
                    setSelected(current => checked ? [...current, job.id].slice(0, 10) : current.filter(id => id !== job.id))
                  }} />
                <span><strong>{job.title}</strong><span className="block text-sm text-neutral-400">{job.company} · {job.location} · {job.source}</span></span>
              </label>
            ))}
            {!state.jobs.length && <p className="text-neutral-400">No official-form jobs are available in the current refresh.</p>}
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <ApprovalNotice result={approval} />
            <button type="button" className="primary px-5 py-3 disabled:opacity-60" disabled={busy || !selected.length} onClick={queueSelected}>
              {queueing ? "Queueing…" : `Approve and queue ${selected.length} application${selected.length === 1 ? "" : "s"}`}
            </button>
            <a href="#tracker" className="text-sm underline">View tracker</a>
          </div>
        </details>
      )}

      {(!active || !state.queueReady) && <ApprovalNotice result={approval} />}
      <div id="tracker" ref={tracker} className="panel p-6">
        <h2 className="text-xl font-semibold">Application tracker &amp; proof</h2>
        {pending && <p className="mt-2 flex items-center gap-2 text-sm text-emerald-300" role="status"><span className="inline-block size-2 animate-pulse rounded-full bg-emerald-400" />Agent is working on your application(s) — this page updates automatically{lastChecked ? ` · last checked ${lastChecked.toLocaleTimeString("en-IN")}` : ""}.</p>}
        {!!groups.running.length && (<>
          <h3 className="mt-5 flex items-center gap-2 font-semibold text-emerald-300"><span className="inline-block size-2 animate-pulse rounded-full bg-emerald-400" />Running now · {groups.running.length}</h3>
          <div className="mt-3 grid gap-3">{groups.running.map(renderRun)}</div>
        </>)}
        {!!groups.attention.length && (<>
          <h3 className="mt-5 font-semibold text-amber-300">Needs your attention · {groups.attention.length}</h3>
          <div className="mt-3 grid gap-3">{groups.attention.map(renderRun)}</div>
        </>)}
        {!!groups.submitted.length && (
          <div className="mt-6 border-t border-neutral-800 pt-4">
            <h3 className="font-semibold text-emerald-300">Submitted ✓ · {groups.submitted.length}</h3>
            <p className="mt-1 text-sm text-neutral-400">These applications are submitted and out of the running list. Proof is saved on each card.</p>
            <div className="mt-3 grid gap-3">{groups.submitted.map(renderRun)}</div>
          </div>
        )}
        {!state.runs.length && <p className="mt-5 text-neutral-400">No Paid applications yet.</p>}
      </div>
    </section>
  )
}
