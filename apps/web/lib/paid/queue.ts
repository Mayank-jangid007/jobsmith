import { PAID_DAILY_CAP, QueueError } from "./logic.ts"
import { queueReady } from "./readiness.ts"
import type { QueuedRun } from "./approval.ts"

export async function queueApproval(request: Request, dependencies: {
  currentUser: () => Promise<{ id: string } | null>
  enqueueJobs: (userId: string, jobIds: string[]) => Promise<{
    runs: QueuedRun[]; queued: number; duplicates: number; capacity: number
  }>
  enqueueLink?: (userId: string, link: { url?: unknown; title?: unknown; company?: unknown }) => Promise<{
    runs: QueuedRun[]; queued: number; duplicates: number; capacity: number
  }>
}, env: Partial<NodeJS.ProcessEnv> = process.env) {
  try {
    const user = await dependencies.currentUser()
    if (!user) return Response.json({ error: "Sign in to approve applications." }, { status: 401 })
    if (!queueReady(env)) return Response.json({ error: "The agent queue is disabled." }, { status: 503 })
    if (request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
      return Response.json({ error: "Send the approved jobs as JSON." }, { status: 415 })
    }
    const body = await request.json().catch(() => null)
    // Paid bring-your-own-link: { link: { url, title?, company? } }
    // queues one run on the pasted link; validation/entitlement live
    // in enqueueLink so Free users and bad links never write a run.
    if (body?.link && typeof body.link === "object") {
      if (!dependencies.enqueueLink)
        return Response.json({ error: "Link apply is unavailable." }, { status: 503 })
      return Response.json({ ok: true, ...await dependencies.enqueueLink(user.id, body.link) })
    }
    const jobIds = body?.jobIds
    if (!Array.isArray(jobIds) || !jobIds.length || jobIds.length > PAID_DAILY_CAP ||
        !jobIds.every(id => typeof id === "string" && id.trim())) {
      return Response.json({ error: `Select 1 to ${PAID_DAILY_CAP} valid jobs.` }, { status: 400 })
    }
    return Response.json({ ok: true, ...await dependencies.enqueueJobs(user.id, jobIds) })
  } catch (error) {
    if (error instanceof QueueError) return Response.json({ error: error.message }, { status: error.status })
    return Response.json({ error: "Could not confirm queue status. Check your application tracker before retrying." }, { status: 503 })
  }
}
