export interface QueuedRun {
  id: string
  jobId: string
  title: string
  company: string
  location: string
  applyUrl: string
  status: "queued"
}

export type Approval =
  | { kind: "error"; message: string; profile?: boolean }
  | { kind: "queued" | "duplicate"; message: string; runs: QueuedRun[] }

const unknown: Approval = {
  kind: "error", message: "Queue status unknown. Check your application tracker before trying again.",
}

export async function approveJobs(jobIds: string[], send = fetch): Promise<Approval> {
  try {
    const response = await send("/api/paid/queue", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ jobIds }), signal: AbortSignal.timeout(30_000),
    })
    const data = await response.json()
    if (!response.ok) {
      return typeof data?.error === "string" && data.error.trim()
        ? { kind: "error", message: data.error, profile: response.status === 422 }
        : unknown
    }
    if (data?.ok !== true || !Array.isArray(data.runs) || data.queued !== data.runs.length ||
        data.duplicates !== jobIds.length - data.queued || data.duplicates < 0 ||
        !data.runs.every((run: QueuedRun) => run?.id && jobIds.includes(run.jobId) && run.status === "queued")) {
      return unknown
    }
    if (!data.queued) return {
      kind: "duplicate", runs: [],
      message: `No new applications queued. ${data.duplicates} already in the tracker or marked Applied.`,
    }
    return {
      kind: "queued", runs: data.runs,
      message: `${data.queued} application${data.queued === 1 ? "" : "s"} queued.` +
        (data.duplicates ? ` ${data.duplicates} duplicate${data.duplicates === 1 ? "" : "s"} skipped.` : ""),
    }
  } catch { return unknown }
}

export function mergeRuns<T extends { id: string }>(current: T[], added: QueuedRun[]) {
  return [...added, ...current.filter(run => !added.some(item => item.id === run.id))]
}
