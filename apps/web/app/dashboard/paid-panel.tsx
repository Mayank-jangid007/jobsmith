"use client"

import { useEffect, useState } from "react"
import type { Listing } from "@jobsmith/core"

interface Run {
  id: string; company: string; title: string; location: string; status: string
  stopReason?: string | null; pendingQuestion?: string | null
  proof?: { confirmation?: string; reason?: string } | null; createdAt?: string
}
interface State {
  entitlement: { plan: string; active: boolean; currentPeriodEnd?: string | null }
  queueReady: boolean
  checkoutConfigured: boolean
  runs: Run[]
  jobs: Listing[]
}

declare global { interface Window { Razorpay?: new (options: Record<string, unknown>) => { open: () => void } } }

export function PaidPanel() {
  const [state, setState] = useState<State | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)

  async function load() {
    const response = await fetch("/api/paid/queue")
    const data = await response.json()
    if (response.ok) setState(data)
    else setMessage(data.error || "Could not load Paid")
  }
  useEffect(() => { void load() }, [])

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

  async function queue() {
    setBusy(true)
    const response = await fetch("/api/paid/queue", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jobIds: selected }),
    })
    const data = await response.json()
    setMessage(response.ok ? `${data.queued} application(s) queued. ${data.duplicates} duplicate(s) skipped.` : data.error)
    if (response.ok) setSelected([])
    await load(); setBusy(false)
  }

  async function answer(run: Run) {
    const response = await fetch("/api/paid/queue", {
      method: "PATCH", headers: { "content-type": "application/json" },
      body: JSON.stringify({ runId: run.id, answer: answers[run.id] }),
    })
    const data = await response.json()
    setMessage(response.ok ? "Answer saved and application re-queued." : data.error)
    await load()
  }

  if (!state) return <section className="panel mt-10 p-6">Loading Paid…{message && <p className="mt-2 text-sm text-red-300">{message}</p>}</section>
  const active = state.entitlement.active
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
            {!state.checkoutConfigured && <p>Payment activation is pending Razorpay KYC.</p>}
            {!state.queueReady && <p>Agent queueing awaits the Oracle host.</p>}
          </div>
          {!active && state.checkoutConfigured && (
            <button className="primary px-5 py-3" disabled={busy || !state.checkoutConfigured} onClick={upgrade}>
              {state.checkoutConfigured ? "Upgrade to Paid · ₹299" : "Payment pending KYC"}
            </button>
          )}
        </div>
        {message && <p className="mt-4 text-sm text-emerald-300" role="status">{message}</p>}
      </div>

      {active && state.queueReady && (
        <div className="panel p-6">
          <h2 className="text-xl font-semibold">Approve applications</h2>
          <p className="mt-2 text-sm leading-6 text-neutral-400">Only official ATS forms are listed. Select a batch; nothing is submitted without this approval.</p>
          <div className="mt-5 grid gap-3">
            {state.jobs.map(job => (
              <label key={job.id} className="flex cursor-pointer gap-3 rounded-xl border border-neutral-800 p-4 hover:border-neutral-600">
                <input type="checkbox" className="mt-1 size-4 accent-emerald-400" checked={selected.includes(job.id)}
                  onChange={event => setSelected(current => event.target.checked ? [...current, job.id].slice(0, 10) : current.filter(id => id !== job.id))} />
                <span><strong>{job.title}</strong><span className="block text-sm text-neutral-400">{job.company} · {job.location} · {job.source}</span></span>
              </label>
            ))}
            {!state.jobs.length && <p className="text-neutral-400">No official-form jobs are available in the current refresh.</p>}
          </div>
          <button className="primary mt-5 px-5 py-3" disabled={busy || !selected.length} onClick={queue}>
            Queue {selected.length || ""} approved application{selected.length === 1 ? "" : "s"}
          </button>
        </div>
      )}

      <div className="panel p-6">
        <h2 className="text-xl font-semibold">Application queue &amp; proof</h2>
        <div className="mt-5 grid gap-3">
          {state.runs.map(run => (
            <article key={run.id} className="rounded-xl border border-neutral-800 p-4">
              <div className="flex flex-wrap justify-between gap-2">
                <strong>{run.title}</strong><span className="text-sm capitalize text-emerald-300">{run.status}</span>
              </div>
              <p className="mt-1 text-sm text-neutral-400">{run.company} · {run.location}</p>
              {run.proof?.confirmation && <p className="mt-2 text-sm">Proof: {run.proof.confirmation}</p>}
              {(run.stopReason || run.proof?.reason) && <p className="mt-2 text-sm text-amber-300">{run.pendingQuestion || run.stopReason || run.proof?.reason}</p>}
              {active && state.queueReady && run.status === "paused" && run.stopReason === "question" && run.pendingQuestion && (
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input className="field mt-0 flex-1" placeholder="Your answer" value={answers[run.id] ?? ""}
                    onChange={event => setAnswers(current => ({ ...current, [run.id]: event.target.value }))} />
                  <button className="secondary" onClick={() => answer(run)}>Save &amp; re-queue</button>
                </div>
              )}
            </article>
          ))}
          {!state.runs.length && <p className="text-neutral-400">No Paid applications yet.</p>}
        </div>
      </div>
    </section>
  )
}
