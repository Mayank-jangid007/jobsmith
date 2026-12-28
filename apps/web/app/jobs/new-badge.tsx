"use client"

import { useEffect, useState } from "react"
import type { Listing } from "@jobsmith/core"
import { isNewToday, nextIndiaMidnight } from "./data"

export function useListingTime(initialNow: number) {
  const [now, setNow] = useState(initialNow)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    function refresh() {
      clearTimeout(timer)
      const current = Date.now()
      setNow(current)
      timer = setTimeout(refresh, nextIndiaMidnight(current) - current)
    }
    refresh()
    window.addEventListener("pageshow", refresh)
    document.addEventListener("visibilitychange", refresh)
    return () => {
      clearTimeout(timer)
      window.removeEventListener("pageshow", refresh)
      document.removeEventListener("visibilitychange", refresh)
    }
  }, [])
  // A server refresh can deliver newer listings without remounting the board.
  return Math.max(initialNow, now)
}

export function NewBadge() {
  return <span title="First seen today in India (IST)" className="ml-2 inline-block rounded-full bg-emerald-300 px-2 py-0.5 align-middle text-xs font-bold tracking-normal text-neutral-950">New</span>
}

export function DetailBadge({ job, initialNow }: { job: Listing; initialNow: number }) {
  const now = useListingTime(initialNow)
  return isNewToday(job, now) ? <NewBadge /> : null
}
