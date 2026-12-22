import { runPipeline } from "./pipeline.ts"
import { publish, snapshot } from "./snapshot.ts"

// Local builds and CI read the checked-in file without contacting any boards.
const prebuild = process.argv.includes("--prebuild")
if (!prebuild || process.env.VERCEL === "1") {
  const result = await runPipeline()
  const written = await publish(snapshot(result, "live"))
  console.log(written ? "Wrote apps/web/data/jobs.json" : "Refresh unavailable. Kept the previous snapshot.")
  if (result.errors.length && !prebuild) process.exitCode = 1
}
