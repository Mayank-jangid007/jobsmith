import { spawn } from "node:child_process"
import { setTimeout as sleep } from "node:timers/promises"
import type { Outcome } from "@jobsmith/core/tracker"
import type { Claim } from "./run.ts"

export function config(env: NodeJS.ProcessEnv) {
  const secret = env.AGENT_WORKER_SECRET?.trim()
  if (!secret) throw new Error("AGENT_WORKER_SECRET is required")
  const url = URL.parse(env.JOBSMITH_URL ?? "")
  if (!url || url.protocol !== "https:" || url.username || url.password || url.href !== url.origin + "/")
    throw new Error("JOBSMITH_URL must be the HTTPS queue origin")
  return { secret, baseUrl: url.origin }
}

// A transient user service accounts for the entire Chromium process tree.
// Only stdin carries the claim. The queue secret stays in the supervisor.
export const limits = ["MemoryMax=1G", "MemorySwapMax=0", "RuntimeMaxSec=120", "TimeoutStopSec=5", "OOMPolicy=kill"]
export function isolated(claim: Claim): Promise<Outcome> {
  return runChild(claim, true)
}

// Railway has no systemd user bus. Run the same short-lived entry point
// directly, passing only browser runtime settings and the single claim.
export function containerRun(claim: Claim): Promise<Outcome> {
  return runChild(claim, false)
}

function runChild(claim: Claim, systemd: boolean): Promise<Outcome> {
  return new Promise((resolve, reject) => {
    const script = import.meta.dirname + "/run.ts"
    const { HOME, PATH, TMPDIR, PLAYWRIGHT_BROWSERS_PATH, LD_LIBRARY_PATH } = process.env
    const child = systemd
      ? spawn("systemd-run", ["--user", "--pipe", "--quiet", "--wait", "--collect",
          ...limits.map(value => "--property=" + value), process.execPath, script],
          { stdio: ["pipe", "pipe", "ignore"] })
      : spawn(process.execPath, [script], {
          env: { HOME, PATH, TMPDIR, PLAYWRIGHT_BROWSERS_PATH, LD_LIBRARY_PATH },
          timeout: 120_000, killSignal: "SIGKILL", stdio: ["pipe", "pipe", "ignore"],
        })
    let output = ""
    child.stdout.on("data", chunk => { output += chunk })
    child.on("error", reject)
    child.stdin.on("error", () => {}) // early termination is handled on close
    child.stdin.end(JSON.stringify(claim))
    child.on("close", code => {
      if (code !== 0) return reject(new Error("Run stopped"))
      try { resolve(JSON.parse(output)) } catch { reject(new Error("Missing proof")) }
    })
  })
}

export async function poll(options: ReturnType<typeof config>, signal: AbortSignal,
  execute = isolated, fetchFn = fetch, log = console.log, loop = true) {
  const workerId = crypto.randomUUID()
  const active = new Map<string, Promise<void>>()
  let lastClaim: string | null = null
  let lastOutcome: string | null = null
  let lastPoll: string | null = null
  const status = (event: string) => log(JSON.stringify({ event, lastPoll, lastClaim, lastOutcome, active: active.size }))
  async function post(path: string, data: object) {
    const response = await fetchFn(options.baseUrl + "/api/agent/" + path, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(15_000),
      headers: { "content-type": "application/json", "x-agent-secret": options.secret },
      body: JSON.stringify({ workerId, ...data }),
    })
    if (!response.ok) throw new Error("Queue request failed")
    return response.json()
  }
  async function finish(claim: Claim) {
    let outcome: Outcome
    try {
      if (active.has(claim.run.userId)) throw new Error("Duplicate user")
      outcome = await execute(claim)
    } catch {
      outcome = { state: "unconfirmed", reason: "Run interrupted. Review before retrying." }
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await post("complete", { runId: claim.run.id, outcome })
        lastOutcome = outcome.state
        status("completed")
        return
      } catch { status("completion-error") }
    }
    process.exitCode = 1
  }
  const heartbeat = setInterval(() => status("heartbeat"), 15_000)
  try {
    do {
      if (signal.aborted) break
      if (active.size >= 6) { await Promise.race(active.values()); continue }
      try {
        const claim = await post("claim", { busy: [...active.keys()] }) as Claim | { run: null }
        lastPoll = new Date().toISOString()
        if (claim.run) {
          lastClaim = lastPoll
          const user = claim.run.userId
          if (active.has(user)) await finish(claim)
          else active.set(user, finish(claim).finally(() => active.delete(user)))
          status("claimed")
          continue
        }
        status("empty")
      } catch {
        status("poll-error")
        if (!loop) process.exitCode = 1
      }
      if (loop) await sleep(15_000, undefined, { signal }).catch(() => {})
    } while (loop)
  } finally {
    await Promise.all(active.values())
    clearInterval(heartbeat)
    status("drained")
  }
}

if (import.meta.main) {
  const stop = new AbortController()
  for (const name of ["SIGINT", "SIGTERM"]) process.on(name, () => stop.abort())
  await poll(config(process.env), stop.signal, process.argv.includes("--container") ? containerRun : isolated, fetch, console.log, process.argv.includes("--loop"))
}
