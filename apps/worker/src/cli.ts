import { mkdir } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { openStorage } from "@jobsmith/core/storage"
import { refreshHeadcount } from "./headcount.ts"
import { runPipeline } from "./pipeline.ts"
import { saveResults } from "./snapshot.ts"

// Local builds and CI read the checked-in file without contacting any boards.
const prebuild = process.argv.includes("--prebuild")
if (!prebuild || process.env.VERCEL === "1") {
  const dir = new URL("../../../.jobsmith/", import.meta.url)
  await mkdir(dir, { recursive: true, mode: 0o700 })
  const { boards, feed } = await refreshHeadcount(fileURLToPath(new URL("headcount.sqlite", dir)))
  if (!feed) console.log("Headcount skipped. HEADCOUNT_API_KEY is absent.")
  const result = await runPipeline(boards, undefined, console.log, feed)
  try {
    const storage = openStorage(fileURLToPath(new URL("jobsmith.sqlite", dir)))
    try {
      const written = await saveResults(result, storage)
      console.log(written ? "Wrote apps/web/data/jobs.json" : "Refresh unavailable. Kept the previous snapshot.")
    } finally {
      await storage.close()
    }
  } catch {
    console.error("Storage or snapshot write failed. Check local permissions or database configuration and migration.")
    process.exitCode = 1
  }
  if (result.errors.length && !prebuild) process.exitCode = 1
}
