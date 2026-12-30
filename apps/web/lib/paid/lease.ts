// Worker lease: a claimed run is only "disconnected" when its worker has
// stopped proving it is alive. The supervisor renews the lease for every
// active run on each claim poll and on a 30s heartbeat (also while draining
// after SIGTERM), and every activity event touches updatedAt. The old sweep
// used claimedAt + 300s, which is exactly the child runtime cap, so a live
// run that took the full five minutes (slow board, 30s receipt wait, Gemini
// confirmation read) was marked "Worker disconnected" while still working,
// and its real outcome was then rejected as no longer claimed.
export const LEASE_STALE_MS = 120_000

export function cleanActiveRunIds(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.map(item => String(item ?? "").trim()).filter(Boolean))].slice(0, 20)
}

// Stale only when BOTH the lease (claimedAt, renewed by heartbeat) and the
// last activity (updatedAt) are older than the window. Either one moving
// means the worker is alive.
export function leaseIsStale(
  run: { claimedAt: Date | null; updatedAt: Date | null },
  now = Date.now(),
): boolean {
  const cutoff = now - LEASE_STALE_MS
  const claimedOld = !run.claimedAt || run.claimedAt.getTime() < cutoff
  const activityOld = !run.updatedAt || run.updatedAt.getTime() < cutoff
  return claimedOld && activityOld
}
