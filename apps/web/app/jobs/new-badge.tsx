"use client"

import { useEffect, useState } from "react"
import type { Listing } from "@jobsmith/core"
import { newJobIds } from "./data"

export function useListingTime(initialNow: number) {
  const [now, setNow] = useState(initialNow)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    function refresh() {
      clearTimeout(timer)
      const current = Date.now()
      setNow(current)
      // Midnight in India is 18:30 UTC. Recheck on return from a sleeping tab.
      const midnight = new Date(current)
      midnight.setUTCHours(18, 30, 0, 0)
      if (midnight.getTime() <= current) midnight.setUTCDate(midnight.getUTCDate() + 1)
      timer = setTimeout(refresh, midnight.getTime() - current)
    }
    refresh()
    document.addEventListener("visibilitychange", refresh)
    return () => {
      clearTimeout(timer)
      document.removeEventListener("visibilitychange", refresh)
    }
  }, [])
  return now
}

export function NewBadge() {
  return <span className="ml-2 inline-block rounded-full bg-emerald-300 px-2 py-0.5 align-middle text-xs font-bold tracking-normal text-neutral-950">New</span>
}

export function DetailBadge({ job, initialNow }: { job: Listing; initialNow: number }) {
  const now = useListingTime(initialNow)
  return newJobIds([job], now).has(job.id) ? <NewBadge /> : null
}
