"use client"

import { useEffect, useRef, useState } from "react"
import { protectedQuestion, type Listing } from "@jobsmith/core"
import { approveJobs, approveLink, captchaBlocked, captchaNotice, groupRuns, latestScreenshot, loginNotice, mergeRuns, retryableRun, splitSubmitted, securityCodeRun, unapprovedUrl, runProgress, type Approval } from "../../lib/paid/approval"
import { ApprovalNotice } from "../approval-notice"

interface Run {
  id: string; company: string; title: string; location: string; status: string
  stopReason?: string | null; pendingQuestion?: string | null
  waitingQuestion?: { text: string; options?: string[]; type?: string }[] | null
  waitingAnswers?: { question: string; answer: string }[] | null
  waitingUntil?: string | null
  prefilled?: { url: string; board: string; fields: string[];
    resumeFileName: string | null; bookmarklet: string;
    filledFormHere?: boolean } | null
  applyUrl: string
  proof?: { pending?: { options?: string[]; type?: string; questions?: { text: string; options?: string[]; type?: string }[] }; confirmation?: string; reason?: string } | null; createdAt?: string
  activity?: { at: string; step: string; label: string; detail?: string; screenshot?: string }[] | null
}
interface State {
  entitlement: { plan: string; active: boolean; demo?: boolean; currentPeriodEnd?: string | null }
  queueReady: boolean
  checkoutMode: "demo" | "razorpay" | "unavailable"
  totalJobs?: number
  autofillBookmarklet?: string | null
  runs: Run[]
  jobs?: Listing[]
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

// Screenshot proof opens in an overlay, never a new tab: screenshots
// are data: URLs and Chrome blocks top-level navigation to them, so
// tap-to-open silently did nothing (Sisco tracker, 2 Jan 2027).
function Shot({ src, alt, className, imgClassName, caption }: {
  src: string; alt: string; className?: string; imgClassName?: string
  caption?: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}
        className={className ?? "block w-full text-left"}
        title="Tap to open full size" aria-label={alt}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} className={imgClassName} />
        {caption && <span className="mt-1 block text-xs text-neutral-400">{caption}</span>}
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          role="dialog" aria-label={alt} onClick={() => setOpen(false)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={alt}
            className="max-h-full max-w-full rounded-lg border border-neutral-700 object-contain" />
          <button type="button" onClick={() => setOpen(false)}
            className="absolute right-4 top-4 rounded-full bg-neutral-800 px-4 py-2 text-sm text-white">
            Close ✕
          </button>
        </div>
      )}
    </>
  )
}

// Filled official form inside Jobsmith (Task 80, Mayank's middle
// path): no live-photo takeover, no extension, no script paste.
// The official board form opens here in a sandboxed iframe with
// fields filled and the saved resume attached; the user checks,
// solves the CAPTCHA and submits on the board's own form. The
// bookmarklet + plain official link stay as fallback for
// boards that refuse to run inside Jobsmith.
function FilledFormLink({ run }: { run: Run }) {
  const [open, setOpen] = useState(false)
  if (!run.prefilled) return null
  const prefilled = run.prefilled
  return (
    <div className="mt-2 rounded-lg border border-neutral-800 p-3">
      <p className="text-sm font-semibold">Apply yourself with filled fields</p>
      <p className="mt-1 text-sm text-neutral-300">
        {prefilled.filledFormHere
          ? <>The official {prefilled.board} form opens inside Jobsmith with your
            details filled ({prefilled.fields.join(", ")}, plus saved answers
            where the question matches). Download the tailored resume for
            this job below and attach it on the form.
            Check every field, solve the CAPTCHA, then press the form's own
            submit button. Nothing is submitted until you do.</>
          : <>Open the official form ({prefilled.board}) in a new tab, then use
            the extension or the drag bookmarklet below — your details
            ({prefilled.fields.join(", ")}) fill there, where the CAPTCHA
            opens and submit works.</>}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {prefilled.filledFormHere && (
        <button type="button" className="secondary px-4 py-2"
          onClick={() => setOpen(value => !value)}>
          {open ? "Close filled form" : "Open filled form"}</button>)}
        <a className="secondary px-4 py-2" href={prefilled.url}
          target="_blank" rel="noopener noreferrer">Open official form</a>
        <a className="secondary px-4 py-2" href={`/api/paid/resume?runId=${encodeURIComponent(run.id)}`}>Download tailored resume</a>
      </div>
      {open && prefilled.filledFormHere && (
        <iframe title={`Filled official form for ${run.company} ${run.title}`}
          src={`/api/paid/filled-form?runId=${encodeURIComponent(run.id)}`}
          sandbox="allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals"
          className="mt-3 h-[80vh] w-full rounded-lg border border-neutral-700 bg-white" />
      )}
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <div className="rounded-lg border border-emerald-900 p-3">
          <p className="text-sm font-semibold">
            Filled fields + submit together: Jobsmith Autofill extension</p>
          <p className="mt-1 text-sm text-neutral-300">
            One-time install, then every official form fills itself —
            fields and resume — in a new tab, where the CAPTCHA opens
            and submit works. You solve the CAPTCHA and submit; it
            never submits itself.</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-neutral-300">
            <li>Download and unzip the extension below.</li>
            <li>Open chrome://extensions, turn on Developer mode,
              click Load unpacked, select the unzipped folder.</li>
            <li>Come back to this tracker once — it syncs your profile
              and resume automatically.</li>
            <li>Open the official form in a new tab: fields arrive
              filled. Solve the CAPTCHA, press submit.</li>
          </ol>
          <a className="secondary mt-2 inline-block px-4 py-2"
            href="/api/paid/extension">Download extension (.zip)</a>
        </div>
        <div className="rounded-lg border border-neutral-800 p-3">
          <p className="text-sm font-semibold">
            Or drag the bookmarklet (no install)</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-neutral-300">
            <li>Drag this button to your bookmarks bar (one time only):{" "}
              <a className="secondary inline-block cursor-grab px-3 py-1"
                ref={el => { if (el) el.setAttribute("href", prefilled.bookmarklet) }}
                onClick={event => event.preventDefault()}
                title="Drag me to the bookmarks bar">Jobsmith autofill</a>
            </li>
            <li>Press <strong>Open official form</strong> above. It opens
              in a new tab, empty — that is normal, the company site
              does not accept filled fields from a link.</li>
            <li>On that empty form, click the <strong>Jobsmith autofill</strong>{" "}
              bookmark. Only then do the fields fill. A box on the form
              lists exactly what it filled — check every field.</li>
            <li>Download the tailored resume for this job above and
              upload it on that form yourself.</li>
            <li>Solve the CAPTCHA and submit yourself. Autofill never submits.</li>
          </ol>
        </div>
      </div>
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
  // Seen submitted runs -> Completed small cards (1 Jan 2027).
  const [seenRuns, setSeenRuns] = useState<Set<string>>(new Set())
  useEffect(() => { try {
    setSeenRuns(new Set(JSON.parse(
      localStorage.getItem("jobsmith-seen-runs") ?? "[]") as string[]))
  } catch { /* fresh browser */ } }, [])
  const markSeen = (id: string) => setSeenRuns(prev => {
    const next = new Set(prev); next.add(id)
    try { localStorage.setItem("jobsmith-seen-runs",
      JSON.stringify([...next].slice(-200))) } catch { /* private mode */ }
    return next
  })
  const [approval, setApproval] = useState<Approval | null>(null)
  const [linkUrl, setLinkUrl] = useState("")
  const [linkTitle, setLinkTitle] = useState("")
  const [linkCompany, setLinkCompany] = useState("")
  const [queueing, setQueueing] = useState(false)
  const [lastChecked, setLastChecked] = useState<Date | null>(null)
  const [now, setNow] = useState(Date.now())
  const tracker = useRef<HTMLDivElement>(null)

  const latest = useRef(0)
  // Tracker + link box first, eligible-jobs list after: the full
  // queue payload (507 jobs) used to gate the whole dashboard, so
  // the tracker and paste-a-link box appeared very late and only
  // after selecting a job elsewhere.
  async function load(trackerOnly = true) {
    const id = ++latest.current
    try {
      const response = await fetch(trackerOnly ? "/api/paid/queue?tracker" : "/api/paid/queue", { cache: "no-store" })
      const data = await response.json()
      if (id !== latest.current) return
      if (response.ok && Array.isArray(data?.runs) && data.entitlement && (trackerOnly || Array.isArray(data.jobs))) {
        setState(previous => previous ? { ...previous, ...data } : data); setLastChecked(new Date())
      } else setMessage(data?.error || "Could not load Paid. Reload to try again.")
    } catch { if (id === latest.current) setMessage("Could not refresh the tracker. Reload to check its status.") }
  }
  useEffect(() => { void (async () => { await load(true); void load(false) })() }, [])
  const loaded = state !== null
  useEffect(() => {
    if (loaded && window.location.hash === "#tracker") tracker.current?.scrollIntoView()
  }, [loaded])
  const pending = state?.runs.some(run => ["queued", "claimed", "submitting"].includes(run.status))
  useEffect(() => {
    if (!pending || busy) return
    const timer = setInterval(() => { if (!document.hidden) void load(true) }, 4000)
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => { clearInterval(timer); clearInterval(tick) }
  }, [pending, busy])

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

  // Paid bring-your-own-link: paste a job link you already know and
  // the agent applies on it like a listed job (tailored resume,
  // tracker entry, screenshot proof). Paid plan only.
  async function queueLink() {
    latest.current++
    setQueueing(true); setBusy(true); setApproval(null)
    const result = await approveLink({ url: linkUrl.trim(),
      title: linkTitle.trim() || undefined, company: linkCompany.trim() || undefined })
    setApproval(result)
    if (result.kind === "queued") {
      setLinkUrl(""); setLinkTitle(""); setLinkCompany("")
      setState(current => current && { ...current, runs: mergeRuns(current.runs, result.runs) })
    }
    setQueueing(false); setBusy(false)
    if (result.kind !== "queued") void load(true)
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

  async function stopRun(run: Run) {
    setBusy(true)
    try {
      const response = await fetch("/api/paid/queue", { method: "PATCH", headers: { "content-type": "application/json" },
        body: JSON.stringify({ runId: run.id, action: "stop" }) })
      const data = await response.json()
      setMessage(response.ok && data?.stopped === true
        ? "Agent stopped — it will not submit anything more from this run."
        : data?.error || "Could not stop. Check the tracker.")
    } catch { setMessage("Stop status unknown. Check the tracker.") }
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
    finally { await load(true); setBusy(false) }
  }

  if (!state) return (
    <section className="mt-10 grid gap-6">
      <div className="panel p-6">
        <p className="label">Paid auto-apply</p>
        <p className="mt-2 text-neutral-400" role="status">{message
          ? <span role="alert" className="text-red-300">{message}</span>
          : "Checking your plan…"}</p>
      </div>
      <div className="panel p-6">
        <h2 className="text-xl font-semibold">Have a job link? Agent applies on your link</h2>
        <p className="mt-2 text-sm leading-6 text-neutral-400">Paid only. Paste the job link you already know — the agent opens it, tailors your resume for that role, fills the form and saves screenshot proof in your tracker below.</p>
        <div className="mt-4 grid gap-3">
          <input className="field mt-0" type="url" inputMode="url" placeholder="Paste job link (https://…)"
            aria-label="Job link" value={linkUrl}
            onChange={event => setLinkUrl(event.target.value)} />
          <div className="grid gap-3 sm:grid-cols-2">
            <input className="field mt-0" placeholder="Job title (optional, helps resume tailoring)"
              aria-label="Job title (optional)" value={linkTitle}
              onChange={event => setLinkTitle(event.target.value)} />
            <input className="field mt-0" placeholder="Company (optional)"
              aria-label="Company (optional)" value={linkCompany}
              onChange={event => setLinkCompany(event.target.value)} />
          </div>
        </div>
        <p className="mt-4 text-sm text-neutral-400">Checking your plan — the apply button appears here in a moment.</p>
      </div>
      <div id="tracker" ref={tracker} className="panel p-6">
        <h2 className="text-xl font-semibold">Application tracker &amp; proof</h2>
        <p className="mt-2 text-sm text-neutral-400" role="status">Loading your tracker…</p>
      </div>
    </section>
  )
  const active = state.entitlement.active
  // Running applications stay on top; submitted ones move into their
  // own section below (groupRuns in lib/paid/approval).
  const groups = groupRuns(state.runs)
  const { unseen: unseenSubmitted, completed } =
    splitSubmitted(groups.submitted, seenRuns)
  // Submitted = compact card only (Mayank): job name + small details.
  // No big screenshot, no progress bar, no activity thread. The
  // confirmation screenshot stays as a small thumbnail; tap opens
  // it full size so the proof is still one tap away.
  const renderSubmittedRun = (run: Run) => {
    const shot = latestScreenshot(run)
    const submittedAt = run.activity?.length ? run.activity[run.activity.length - 1]?.at : run.createdAt
    return (
      <article key={run.id} className="flex items-center gap-3 rounded-xl border border-emerald-400/40 p-3">
        {shot && (
          <Shot src={shot} alt="Confirmation page screenshot — tap to open full size"
            className="shrink-0"
            imgClassName="h-14 w-20 rounded-md border border-neutral-800 object-cover object-top" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <strong className="truncate">{run.title}</strong>
            <span className="text-sm text-emerald-300">Applied ✓</span>
          </div>
          <p className="truncate text-sm text-neutral-400">
            {run.company} · {run.location}
            {submittedAt ? ` · ${new Date(submittedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : ""}
            {" · "}<a className="underline" href={run.applyUrl} target="_blank" rel="noopener noreferrer">Official form</a>
            {shot ? " · tap screenshot for proof" : ""}
          </p>
          {run.proof?.confirmation && (
            <p className="truncate text-xs text-neutral-500">Board said: “{run.proof.confirmation}”</p>
          )}
        </div>
      </article>
    )
  }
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
                    ? <Shot src={latestScreenshot(run)!} alt="Screenshot of the confirmation page after submit"
                        imgClassName="mt-2 w-full rounded-lg border border-neutral-800"
                        caption="Confirmation page screenshot — tap to open full size" />
                    : <p className="mt-1 text-sm text-neutral-400">Confirmation screenshot is saved in the activity thread below.</p>}
                  <button type="button" className="secondary mt-3 px-4 py-2"
                    onClick={() => markSeen(run.id)}>
                    Seen — move to Completed
                  </button>
                </div>
              )}
              {/* Screenshot proof up front for EVERY stopped outcome, not
                  buried in the activity thread: a not-submitted run showed
                  its exact reason but the user could not find the ss
                  (31 Dec 2026). Captcha keeps its own box below. */}
              {["paused","failed","unconfirmed"].includes(run.status) &&
                run.stopReason !== "captcha" && !captchaBlocked(run) && latestScreenshot(run) && (
                <div className="mt-3 rounded-xl border border-neutral-700 p-3">
                  <Shot src={latestScreenshot(run)!} alt="Screenshot proof of where the agent stopped"
                    imgClassName="w-full rounded-lg border border-neutral-800"
                    caption={securityCodeRun(run)
                      ? "Security code screenshot — enter the code from your email. Tap to open full size."
                      : "Screenshot proof — where the agent stopped. Tap to open full size."} />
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
                        <Shot src={event.screenshot} alt="Screenshot of the board page the agent saw"
                          className="block text-left"
                          imgClassName="mt-2 max-h-64 rounded-lg border border-neutral-800" />
                      )}
                    </li>
                  ))}
                </ol>
              )}
              {(run.stopReason || run.proof?.reason) && <p className="mt-2 text-sm text-amber-300">{run.pendingQuestion || run.stopReason || run.proof?.reason}</p>}
              {unapprovedUrl(run) && (
                <div className="mt-3 rounded-xl border border-amber-400/50 p-3" role="alert">
                  <p className="text-sm text-amber-100/90">No answer is needed here — an instruction cannot change this job&apos;s link. Press Retry agent below and it will open this link and apply, or apply yourself on the official form.</p>
                  <a className="secondary mt-2 inline-block px-4 py-2" href={run.applyUrl} target="_blank" rel="noopener noreferrer">Open official form</a>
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
                  {run.stopReason !== "login" && latestScreenshot(run) && (
                    <Shot src={latestScreenshot(run)!} alt="CAPTCHA screenshot where the agent stopped"
                      imgClassName="mt-2 w-full rounded-lg border border-neutral-700"
                      caption="CAPTCHA screenshot — tap to open full size" />
                  )}
                  {/* One Open official form button only (Mayank): when the
                      filled-form fallback below renders its own, hide this
                      duplicate; keep it only for boards with no fallback. */}
                  {!run.prefilled && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <a className="secondary px-4 py-2" href={run.applyUrl} target="_blank" rel="noopener noreferrer">{notice.linkLabel}</a>
                    <span className="break-all text-xs text-neutral-400">{run.applyUrl}</span>
                  </div>
                  )}
                </div>
                )
              })()}
              {/* Extension + drag bookmarklet side by side under EVERY
                  stopped run (31 Dec 2026: they only rendered inside a
                  captcha/login pause, so a no-form review pause showed
                  neither and the extension never synced). */}
              {["paused","failed","unconfirmed"].includes(run.status) &&
                <FilledFormLink run={run} />}
              {active && state.queueReady && run.status === "paused" && ["otp","resume"].includes(run.stopReason ?? "") && (
                <div className="mt-3 rounded-xl border border-amber-400/50 p-3">
                  <p className="text-sm font-semibold text-amber-200">{run.stopReason === "otp"
                    ? "Security code step — not a CAPTCHA"
                    : "The agent stopped here"}</p>
                  <p className="mt-1 text-sm text-amber-200">{run.stopReason === "otp"
                    ? "The board emailed a security code and the application is not submitted until it is entered. Press Retry agent below; when the code step comes, a code field will appear here — enter the code from your email (check spam too) and the agent fills it on the same page and submits. Or open the official form and enter the code there."
                    : <>The agent stopped here: {run.pendingQuestion || run.stopReason}. Open the official form and complete this step, then tell us here and the agent will retry.</>}</p>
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
                  : run.waitingQuestion?.length ? run.waitingQuestion
                  : [{ text: run.pendingQuestion, options: run.proof?.pending?.options,
                      type: run.proof?.pending?.type }]
                if (questions.some(q => protectedQuestion(q.text, q.type))) return null
                // security-code type is exempt in protectedQuestion:
                // the tracker code field below is Mayank's order.
                const allAnswered = questions.every(q => answers[run.id + "|" + q.text]?.trim())
                return (
                <div className="mt-3 flex flex-col gap-3">
                  {live
                    ? <p className="text-sm text-amber-200">{questions.some(q => q.type === "security-code")
                      ? "The board sent a security code to your email (check spam too). Enter it below — the agent is waiting on that same page and will fill the code there and submit. This is a security code step, not a CAPTCHA."
                      : "The agent has filled the form and is waiting on this page — answer them all together, and it will fill only these fields and submit from here. The form will not restart and the resume will not be uploaded again."}</p>
                    : questions.length > 1 && <p className="text-sm text-amber-200">The agent found {questions.length} questions — answer them all together.</p>}
                  {/* Every question together, each with the board's own
                      control: dropdown stays dropdown, radio stays
                      radio, checkbox stays checkbox, text stays text. */}
                  {questions.map(q => {
                    const set = (value: string) => setAnswers(current =>
                      ({ ...current, [run.id + "|" + q.text]: value }))
                    const bogusDialCodes = !!q.options && q.options.length >= 5 &&
                      q.options.filter(option => /\+\d{1,4}\b/.test(option)).length >= Math.ceil(q.options.length * 0.8) &&
                      !/phone|country|dial|calling code/i.test(q.text)
                    const options = bogusDialCodes ? undefined : q.options
                    const chosen = (answers[run.id + "|" + q.text] ?? "")
                      .split(",").map(v => v.trim()).filter(Boolean)
                    return (
                    <div key={q.text} className="flex flex-col gap-1 text-sm">
                      <span>{q.text}</span>
                      {options && (q.type === "radio" || q.type === "checkbox") ? (
                        <div className="flex flex-col gap-1" role={q.type === "radio" ? "radiogroup" : "group"} aria-label={q.text}>
                          {options.map(option => (
                            <label key={option} className="flex items-center gap-2">
                              <input type={q.type} name={run.id + "|" + q.text} value={option}
                                checked={q.type === "radio"
                                  ? answers[run.id + "|" + q.text] === option
                                  : chosen.includes(option)}
                                onChange={event => q.type === "radio" ? set(option)
                                  : set((event.target.checked
                                      ? [...chosen, option]
                                      : chosen.filter(v => v !== option)).join(", "))} />
                              <span>{option}</span>
                            </label>
                          ))}
                        </div>
                      ) : options ? (
                        <select className="field mt-0" aria-label={q.text} value={answers[run.id + "|" + q.text] ?? ""}
                          onChange={event => set(event.target.value)}>
                          <option value="">Choose your answer</option>
                          {options.map(option => <option key={option}>{option}</option>)}
                        </select>
                      ) : q.type === "checkbox" ? (
                        /* Tick hai to tick (2 Jan 2027): board checkbox
                           with no captured options still asks as a
                           tick, never a text box. */
                        <label className="flex items-center gap-2">
                          <input type="checkbox" aria-label={q.text}
                            checked={answers[run.id + "|" + q.text] === "Yes"}
                            onChange={event => set(event.target.checked ? "Yes" : "")} />
                          <span>Yes — tick this</span>
                        </label>
                      ) : q.type === "security-code" ? (
                        <input className="field mt-0 font-mono text-lg tracking-[0.3em]" aria-label={q.text}
                          placeholder="Enter code from your email" autoComplete="one-time-code"
                          autoCapitalize="characters" spellCheck={false} maxLength={16}
                          value={answers[run.id + "|" + q.text] ?? ""}
                          onChange={event => set(event.target.value.replace(/[^A-Za-z0-9]/g, "").toUpperCase())} />
                      ) : q.type === "textarea" || q.type === "richtext" ? (
                        <textarea className="field mt-0" aria-label={q.text} rows={4} placeholder="Your answer" value={answers[run.id + "|" + q.text] ?? ""}
                          onChange={event => set(event.target.value)} />
                      ) : (
                        <input className="field mt-0" aria-label={q.text} placeholder="Your answer" autoComplete="off"
                          type={q.type === "date" ? "date" : q.type === "number" ? "number"
                            : q.type === "tel" ? "tel" : q.type === "email" ? "email" : "text"}
                          value={answers[run.id + "|" + q.text] ?? ""}
                          onChange={event => set(event.target.value)} />
                      )}
                    </div>
                    )
                  })}
                  <button className="secondary self-start" disabled={busy || !allAnswered} onClick={() => submit(run)}>{live ? "Save answers" : "Save all & re-queue"}</button>
                </div>
                )
              })()}
              {run.status === "paused" && run.stopReason === "review" && !run.proof?.pending?.questions?.length && (
                <p className="mt-3 text-sm text-amber-200">The agent stopped on the form — see the reason above. There is no question to answer; press Retry agent and it will try again, asking here if a question comes up.</p>
              )}
              {/* Instruction box only when there is no exact question to
                  answer: a dropdown question must show as the same
                  dropdown here, never beside a free-text instruction
                  (Robinhood live, 30 Dec 2026). */}
              {/* Instruction field on EVERY stopped run, security-code
                  runs included (Mayank, 1 Jan 2027). */}
              {(retryableRun(run) && !unapprovedUrl(run) &&
                !run.proof?.pending?.questions?.length &&
                !(run.status === "paused" && run.stopReason === "question")) && (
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
              {/* Running agent: Stop band karta hai, uske neeche Remove
                  from tracker (Mayank, 30 Dec 2026). */}
              {["queued","claimed","submitting","paused","unconfirmed","failed"].includes(run.status) && (
                <div className="mt-3 flex flex-col items-end gap-2">
                  {["queued","claimed","submitting"].includes(run.status) && (
                    <button className="secondary px-4 py-2 disabled:opacity-60" disabled={busy} onClick={() => stopRun(run)}>Stop agent</button>
                  )}
                  <div className="flex items-center">
                    {retryableRun(run) && <button className="mr-4 text-sm font-semibold text-emerald-300 underline disabled:opacity-60" disabled={busy} onClick={() => retryRun(run)}>Retry agent</button>}
                    <button className="text-sm text-red-300 underline disabled:opacity-60" disabled={busy} onClick={() => removeRun(run)}>
                      {confirmRemove === run.id ? "Confirm remove — delete this entry" : "Remove from tracker"}
                    </button>
                    {confirmRemove === run.id && <button className="ml-3 text-sm underline" onClick={() => setConfirmRemove(null)}>Cancel</button>}
                  </div>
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
        <div className="panel p-6">
          <h2 className="text-xl font-semibold">Have a job link? Agent applies on your link</h2>
          <p className="mt-2 text-sm leading-6 text-neutral-400">Paid only. Paste the job link you already know — the agent opens it, tailors your resume for that role, fills the form and saves screenshot proof in your tracker below. It pauses and asks you on unknown questions, CAPTCHA, security code or login, and never applies twice on the same link.</p>
          <div className="mt-4 grid gap-3">
            <input className="field mt-0" type="url" inputMode="url" placeholder="Paste job link (https://…)"
              aria-label="Job link" value={linkUrl} disabled={busy}
              onChange={event => { setApproval(null); setLinkUrl(event.target.value) }} />
            <div className="grid gap-3 sm:grid-cols-2">
              <input className="field mt-0" placeholder="Job title (optional, helps resume tailoring)"
                aria-label="Job title (optional)" value={linkTitle} disabled={busy}
                onChange={event => setLinkTitle(event.target.value)} />
              <input className="field mt-0" placeholder="Company (optional)"
                aria-label="Company (optional)" value={linkCompany} disabled={busy}
                onChange={event => setLinkCompany(event.target.value)} />
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button type="button" className="primary px-5 py-3 disabled:opacity-60"
              disabled={busy || !linkUrl.trim()} onClick={queueLink}>
              {queueing ? "Queueing…" : "Apply on this link with agent"}
            </button>
            <a href="#tracker" className="text-sm underline">View tracker</a>
          </div>
        </div>
      )}

      {!active && (
        <div className="panel p-6">
          <h2 className="text-xl font-semibold">Have a job link? Agent applies on your link</h2>
          <p className="mt-2 text-sm leading-6 text-neutral-400">This is a Paid feature: paste any job link you already know and the agent applies on it with a tailored resume and screenshot proof in your tracker. Upgrade to Paid above to use it.</p>
        </div>
      )}

      {active && state.queueReady && !state.jobs && (
        <div className="panel p-6"><p className="text-sm text-neutral-400" role="status">Loading eligible jobs… your tracker and link box above are ready.</p></div>
      )}
      {active && state.queueReady && state.jobs && (
        <details className="panel p-6">
          <summary className="cursor-pointer text-xl font-semibold">Approve applications · {state.jobs!.length} of {state.totalJobs ?? state.jobs!.length} jobs eligible</summary>
          <p className="mt-2 text-sm leading-6 text-neutral-400">Select up to 10 official forms. Approval sends real applications with your saved resume.</p>
          <div className="mt-5 grid gap-3">
            {state.jobs!.map(job => (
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
            {!state.jobs!.length && <p className="text-neutral-400">No official-form jobs are available in the current refresh.</p>}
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
        {/* Extension sync source: always present on the tracker so the
            Jobsmith Autofill extension syncs profile + resume on open,
            even when no run is paused on a CAPTCHA. */}
        {state.autofillBookmarklet && (
          <a aria-hidden="true" tabIndex={-1} className="hidden"
            ref={el => { if (el) el.setAttribute("href", state.autofillBookmarklet!) }}
            onClick={event => event.preventDefault()}>Jobsmith autofill sync</a>
        )}
        {pending && <p className="mt-2 flex items-center gap-2 text-sm text-emerald-300" role="status"><span className="inline-block size-2 animate-pulse rounded-full bg-emerald-400" />Agent is working on your application(s) — this page updates automatically{lastChecked ? ` · last checked ${lastChecked.toLocaleTimeString("en-IN")}` : ""}.</p>}
        {!!groups.running.length && (<>
          <h3 className="mt-5 flex items-center gap-2 font-semibold text-emerald-300"><span className="inline-block size-2 animate-pulse rounded-full bg-emerald-400" />Running now · {groups.running.length}</h3>
          <div className="mt-3 grid gap-3">{groups.running.map(renderRun)}</div>
        </>)}
        {!!groups.attention.length && (<>
          <h3 className="mt-5 font-semibold text-amber-300">Needs your attention · {groups.attention.length}</h3>
          <div className="mt-3 grid gap-3">{groups.attention.map(renderRun)}</div>
        </>)}
        {!!unseenSubmitted.length && (<>
          <h3 className="mt-5 font-semibold text-emerald-300">Submitted ✓ — check the screenshot · {unseenSubmitted.length}</h3>
          <div className="mt-3 grid gap-3">{unseenSubmitted.map(renderRun)}</div>
        </>)}
        {!!completed.length && (
          <div className="mt-6 border-t border-neutral-800 pt-4">
            <h3 className="font-semibold text-emerald-300">Completed ✓ · {completed.length}</h3>
            <p className="mt-1 text-sm text-neutral-400">Applications you have seen. Tap a screenshot to see the confirmation proof full size.</p>
            <div className="mt-3 grid gap-2">{completed.map(renderSubmittedRun)}</div>
          </div>
        )}
        {!state.runs.length && <p className="mt-5 text-neutral-400">No Paid applications yet.</p>}
      </div>
    </section>
  )
}
