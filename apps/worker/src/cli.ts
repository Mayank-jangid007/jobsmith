import { runPipeline } from "./pipeline.ts"

const result = await runPipeline()
if (result.errors.length) process.exitCode = 1
