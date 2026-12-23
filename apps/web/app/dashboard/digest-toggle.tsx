"use client"
import { useEffect, useState } from "react"
export function DigestToggle() {
  const [enabled, setEnabled] = useState(false)
  const [configured, setConfigured] = useState<boolean | null>(null)
  const [message, setMessage] = useState("")
  useEffect(() => { fetch("/api/digest").then(async r => { const d = await r.json(); if (r.ok) { setEnabled(d.enabled); setConfigured(d.providerConfigured) } }).catch(() => {}) }, [])
  async function toggle(next: boolean) {
    setEnabled(next)
    const r = await fetch("/api/digest", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ enabled: next }) })
    const d = await r.json(); setConfigured(d.providerConfigured ?? configured)
    setMessage(r.ok ? (next ? "Daily digest on." : "Daily digest off.") : d.error)
  }
  return <section className="panel mt-6 p-6"><h2 className="text-xl font-semibold">Daily job digest</h2>
    <p className="mt-2 leading-6 text-neutral-400">New matched jobs by email, scored against your saved profile.</p>
    <label className="mt-4 flex items-center gap-3"><input type="checkbox" className="size-4 accent-emerald-400" checked={enabled} onChange={e => toggle(e.target.checked)} /> Email me daily matches</label>
    {configured === false && <p className="mt-3 text-sm text-amber-300">Email provider setup is pending; no digest will be sent until it is configured.</p>}
    {message && <p className="mt-3 text-sm text-emerald-300">{message}</p>}</section>
}
