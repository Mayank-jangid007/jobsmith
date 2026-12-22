import { rename, writeFile } from "node:fs/promises"
import type { JobsSnapshot } from "@jobsmith/core"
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
      applyUrl: job.applyUrl, skills: job.skills, postedAt: job.postedAt,
    })),
  }
}

export const destination = new URL("../../web/data/jobs.json", import.meta.url)

export async function publish(data: JobsSnapshot, target = destination) {
  // Do not replace a good snapshot on total failure, or a partial outage
  // that yields no usable listings. A complete, empty refresh is meaningful.
  if (!data.counts.boardsFetched || (data.failedBoards.length && !data.jobs.length)) return false
  const temporary = new URL(target.href + "." + process.pid + ".tmp")
  await writeFile(temporary, JSON.stringify(data, null, 2) + "\n")
  await rename(temporary, target)
  return true
}
