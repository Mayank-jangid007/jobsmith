import { rename, writeFile } from "node:fs/promises"
import type { JobsSnapshot } from "@jobsmith/core"
import type { Storage } from "@jobsmith/core/storage"
import type { runPipeline } from "./pipeline.ts"

type Results = Awaited<ReturnType<typeof runPipeline>>

export function snapshot(result: Results, origin: JobsSnapshot["origin"]): JobsSnapshot {
  const { counts, failedBoards } = result
  return {
    origin, generatedAt: new Date().toISOString(), counts, failedBoards,
    jobs: result.jobs.map(job => ({
      id: [job.source, job.slug, encodeURIComponent(job.externalId)].join("/"),
      company: job.company, title: job.title, location: /^in$/i.test(job.location) ? "India" : job.location,
      remote: job.remote ?? /\bremote\b/i.test(job.location + " " + job.title),
      source: job.source, slug: job.slug, externalId: job.externalId,
      ...(job.linkType && { linkType: job.linkType }),
      ...(job.attribution && { attribution: job.attribution }),
      applyUrl: job.applyUrl, skills: job.skills, postedAt: job.postedAt,
    })),
  }
}

export const destination = new URL("../../web/data/jobs.json", import.meta.url)

export async function publish(data: JobsSnapshot, target = destination) {
  // Do not replace a good snapshot on total failure, or a partial outage
  // that yields no usable listings. A complete, empty refresh is meaningful.
  const hc = data.counts.headcount
  if (!data.counts.boardsFetched && !(hc?.eligible && data.jobs.length)) return false
  if (!data.jobs.length && (data.failedBoards.length || (hc && hc.status !== "complete"))) return false
  const temporary = new URL(target.href + "." + process.pid + ".tmp")
  await writeFile(temporary, JSON.stringify(data, null, 2) + "\n")
  await rename(temporary, target)
  return true
}

export async function saveResults(result: Results, storage: Storage, target = destination) {
  const data = snapshot(result, "live")
  for (const [index, job] of result.jobs.entries()) {
    await storage.saveJob({ ...job, id: data.jobs[index]!.id }, data.generatedAt)
  }
  return publish(data, target)
}
