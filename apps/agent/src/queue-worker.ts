import { spawn, spawnSync } from "node:child_process"
import { setTimeout as sleep } from "node:timers/promises"
import type { Outcome } from "@jobsmith/core/tracker"
import type { Claim } from "./run.ts"
import { ensureAgentRulesSeeded } from "./rules/seed.ts"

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
// Runtime cap covers the 10-minute same-page question wait plus filling
// and the 30s receipt wait; the old 300s cap would kill a waiting run.
export const limits = ["MemoryMax=1G", "MemorySwapMax=0", "RuntimeMaxSec=900", "TimeoutStopSec=5", "OOMPolicy=kill"]
export type AskHandler = (questions: { text: string; options?: string[]; type?: string }[]) =>
  Promise<{ question: string; answer: string }[] | null>
let systemdAvailable: boolean | null = null
function hasSystemdRun() {
  if (systemdAvailable === null)
    systemdAvailable = spawnSync("systemd-run", ["--version"], { stdio: "ignore" }).error === undefined
  return systemdAvailable
}
export function isolated(claim: Claim, onEvent?: (event: object) => void, onAsk?: AskHandler, signal?: AbortSignal): Promise<Outcome> {
  // Railway/containers have no systemd-run (ENOENT) even if --container
  // flag is lost in dashboard start command: fall back to direct spawn.
  return runChild(claim, hasSystemdRun(), onEvent, onAsk, signal)
}

// Railway has no systemd user bus. Run the same short-lived entry point
// directly, passing only browser runtime settings and the single claim.
export function containerRun(claim: Claim, onEvent?: (event: object) => void, onAsk?: AskHandler, signal?: AbortSignal): Promise<Outcome> {
  return runChild(claim, false, onEvent, onAsk, signal)
}

// Child stderr is a line protocol (EVENT:/ASK:/STAGE:), but a pipe chunk
// is NOT a line: a screenshot EVENT carries ~800k of base64 on one line,
// far past the 64k pipe buffer, so it always arrives split across many
// chunks. Splitting each chunk on "\n" and JSON-parsing the fragments
// silently dropped every large screenshot event ("malformed event") -
// captcha runs reached the tracker as text with no screenshot even
// though the agent captured one (AiPrise, 30 Dec 2026). Buffer until a
// newline actually arrives; flush the remainder when the child closes.
export function lineBuffer(onLine: (line: string) => void) {
  let pending = ""
  return {
    push(text: string) {
      pending += text
      let at: number
      while ((at = pending.indexOf("\n")) >= 0) {
        onLine(pending.slice(0, at))
        pending = pending.slice(at + 1)
      }
    },
    flush() {
      if (pending) onLine(pending)
      pending = ""
    },
  }
}

// Events post in order; finish() drains before complete so the final
// screenshot proof can never be overtaken by the completion post.
// A failed post is RETRIED, never silently swallowed: the screenshot
// event is the largest post (~600k base64), so it is the one most
// likely to hit a transient timeout - and swallowing that failure is
// exactly how a not-submitted run reached the tracker with its exact
// reason but NO screenshot (31 Dec 2026). Screenshot posts get more
// attempts than small events; a post that still fails is logged.
export function eventPoster(post: (event: object) => Promise<unknown>,
  log: (line: string) => void = console.log,
  pause: (ms: number) => Promise<unknown> = sleep) {
  let chain: Promise<unknown> = Promise.resolve()
  const send = async (event: object) => {
    const step = (event as { step?: string }).step ?? "event"
    const attempts = step === "screenshot" ? 4 : 3
    for (let attempt = 1; ; attempt++) {
      try { await post(event); return } catch {
        if (attempt >= attempts) {
          log(JSON.stringify({ event: "event-post-dropped", step, attempts }))
          return
        }
        await pause(1_000 * attempt)
      }
    }
  }
  return {
    push(event: object) {
      chain = chain.then(() => send(event))
    },
    async drain() { await chain },
  }
}

function runChild(claim: Claim, systemd: boolean, onEvent?: (event: object) => void, onAsk?: AskHandler, signal?: AbortSignal): Promise<Outcome> {
  return new Promise((resolve, reject) => {
    const script = import.meta.dirname + "/run.ts"
    // The Node child performs rule lookup. Keep the queue secret here
    // and pass only names (never secret values) on the systemd command line.
    const { HOME, PATH, TMPDIR, PLAYWRIGHT_BROWSERS_PATH, LD_LIBRARY_PATH,
      GEMINI_API_KEY, GEMINI_MODEL, DATABASE_URL, GEMINI_EMBEDDING_MODEL } = process.env
    const child = systemd
      ? spawn("systemd-run", ["--user", "--pipe", "--quiet", "--wait", "--collect",
          ...["GEMINI_API_KEY", "GEMINI_MODEL", "DATABASE_URL", "GEMINI_EMBEDDING_MODEL"]
            .filter(name => process.env[name]).map(name => "--setenv=" + name),
          ...limits.map(value => "--property=" + value), process.execPath, script],
          { stdio: ["pipe", "pipe", "pipe"] })
      : spawn(process.execPath, [script], {
          env: { HOME, PATH, TMPDIR, PLAYWRIGHT_BROWSERS_PATH, LD_LIBRARY_PATH,
            GEMINI_API_KEY, GEMINI_MODEL, DATABASE_URL, GEMINI_EMBEDDING_MODEL },
          timeout: 900_000, killSignal: "SIGKILL", stdio: ["pipe", "pipe", "pipe"],
        })
    // User pressed Stop in the tracker: kill the browser child now.
    // The run row already cleared claimedBy, so the unconfirmed
    // outcome this produces is discarded by the server.
    const killOnStop = () => { try { child.kill("SIGKILL") } catch { /* already gone */ } }
    if (signal?.aborted) killOnStop()
    else signal?.addEventListener("abort", killOnStop, { once: true })
    let output = ""
    let stderrTail = ""
    let stage = "starting"
    const started = Date.now()
    const beat = setInterval(() => console.log(JSON.stringify({
      event: "run-heartbeat", stage, elapsedSec: Math.round((Date.now() - started) / 1000),
    })), 15_000)
    child.stdout.on("data", chunk => { output += chunk })
    const stderrLines = lineBuffer(line => {
      if (!line.startsWith("EVENT:") && !line.startsWith("ASK:"))
        stderrTail = (stderrTail + line + "\n").slice(-4000)
      if (line.startsWith("STAGE:")) stage = line.slice(6).trim() || stage
      if (line.startsWith("EVENT:") && onEvent) {
        try { onEvent(JSON.parse(line.slice(6))) } catch { /* malformed event */ }
      }
      if (line.startsWith("ASK:")) {
        // Agent holds the same form page open waiting. Ask the server
        // to show the questions on the live tracker run, poll for the
        // user's answers, deliver them to the waiting page. No answer
        // in time = null, agent falls back to paused/re-queue.
        void (async () => {
          let id = ""
          try {
            const ask = JSON.parse(line.slice(4)) as { id: string; questions: { text: string; options?: string[]; type?: string }[] }
            id = ask.id
            const answers = onAsk ? await onAsk(ask.questions) : null
            child.stdin.write(JSON.stringify({ askId: id, answers }) + "\n")
          } catch {
            if (id) child.stdin.write(JSON.stringify({ askId: id, answers: null }) + "\n")
          }
        })()
      }
    })
    child.stderr?.on("data", chunk => stderrLines.push(String(chunk)))
    child.on("error", error => {
      clearInterval(beat)
      if (systemd && (error as NodeJS.ErrnoException).code === "ENOENT") {
        systemdAvailable = false
        runChild(claim, false, onEvent, onAsk, signal).then(resolve, reject)
      } else reject(error)
    })
    child.stdin.on("error", () => {}) // early termination is handled on close
    // Claim is line 1; stdin stays open for tracker-answer lines while
    // the agent waits on the same page. Closed when the child exits.
    child.stdin.write(JSON.stringify(claim) + "\n")
    child.on("close", (code, signal) => {
      stderrLines.flush()
      clearInterval(beat)
      child.stdin.end()
      const tail = stderrTail.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]")
        .replace(/[A-Za-z0-9+/=_-]{40,}/g, "[redacted]").trim().slice(-500)
      console.log(JSON.stringify({ event: "child-exit", code, signal, stage,
        elapsedSec: Math.round((Date.now() - started) / 1000), stderrTail: tail }))
      if (code !== 0) return reject(new Error(
        `Run stopped at ${stage} (exit ${code ?? signal ?? "unknown"})` + (tail ? ": " + tail.split("\n").at(-1) : "")))
      try { resolve(JSON.parse(output)) } catch { reject(new Error("Missing proof at " + stage)) }
    })
  })
}

export async function poll(options: ReturnType<typeof config>, signal: AbortSignal,
  execute = isolated, fetchFn = fetch, log = console.log, loop = true) {
  const workerId = crypto.randomUUID()
  // userId -> the run being worked on. The run ids are the lease: every
  // claim poll and a 30s heartbeat report them so the server can tell a
  // live long run from a dead worker (see lib/paid/lease.ts).
  const active = new Map<string, { runId: string; done: Promise<void>; stop: AbortController }>()
  const activeRunIds = () => [...active.values()].map(entry => entry.runId)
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
  async function finish(claim: Claim, stop = new AbortController()) {
    let outcome: Outcome & { tailoredResumeData?: string; tailoredResumeFileName?: string }
    try {
      if (active.has(claim.run.userId)) throw new Error("Duplicate user")
      // Events post in order and finish() awaits them before complete:
      // fire-and-forget let complete overtake the final screenshot event,
      // complete cleared claimedBy, and the screenshot append then matched
      // no row - submitted runs showed no confirmation screenshot.
      const events = eventPoster(event =>
        post("event", { runId: claim.run.id, ...(event as object) }))
      events.push({ step: "agent-started", label: "Agent started applying" })
      const onAsk: AskHandler = async questions => {
        await post("wait", { runId: claim.run.id, action: "ask", questions })
        // Poll for the tracker answers while the lease heartbeat (30s,
        // separate interval) keeps the claimed run alive. Server bounds
        // the wait at 10 minutes; timeout returns null to the agent.
        for (let waited = 0; waited < 11 * 60_000; waited += 3_000) {
          await sleep(3_000)
          const result = await post("wait", { runId: claim.run.id, action: "poll" })
            .catch(() => null) as { answers?: { question: string; answer: string }[]; timeout?: boolean } | null
          if (result?.answers?.length) return result.answers
          if (result?.timeout) return null
        }
        return null
      }
      outcome = await execute(claim, event => events.push(event), onAsk, stop.signal)
      await events.drain()
    } catch (error) {
      const detail = error instanceof Error ? error.message.slice(0, 300) : "unknown error"
      outcome = { state: "unconfirmed", reason: "Run interrupted: " + detail + ". Review before retrying." }
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const { tailoredResumeData, tailoredResumeFileName, ...clean } = outcome
        await post("complete", { runId: claim.run.id, outcome: clean,
          ...(tailoredResumeData && { tailoredResumeData, tailoredResumeFileName }) })
        lastOutcome = outcome.state
        status("completed")
        return
      } catch { status("completion-error") }
    }
    process.exitCode = 1
  }
  const heartbeat = setInterval(() => status("heartbeat"), 15_000)
  // Lease heartbeat, separate from claim polling: when all slots are busy
  // the poll loop waits, and while draining after SIGTERM (Railway
  // redeploy) it has already exited - in both cases the lease must keep
  // renewing or the new worker's stale sweep marks live runs
  // "Worker disconnected". Cleared only after active runs drain.
  const stopRuns = (result: { stoppedRunIds?: string[] }) => {
    for (const runId of result.stoppedRunIds ?? [])
      for (const entry of active.values())
        if (entry.runId === runId && !entry.stop.signal.aborted) {
          status("stopped-by-user")
          entry.stop.abort()
        }
  }
  const lease = setInterval(() => {
    if (!active.size) return
    void post("claim", { busy: [...active.keys()], activeRunIds: activeRunIds(), heartbeatOnly: true })
      .then(result => stopRuns(result as { stoppedRunIds?: string[] }))
      .catch(() => status("lease-error"))
  }, 30_000)
  try {
    do {
      if (signal.aborted) break
      if (active.size >= 6) { await Promise.race([...active.values()].map(entry => entry.done)); continue }
      try {
        const claim = await post("claim", { busy: [...active.keys()], activeRunIds: activeRunIds() }) as (Claim | { run: null }) & { stoppedRunIds?: string[] }
        stopRuns(claim)
        lastPoll = new Date().toISOString()
        if (claim.run) {
          lastClaim = lastPoll
          const user = claim.run.userId
          if (active.has(user)) await finish(claim)
          else {
            void ensureAgentRulesSeeded().then(line =>
    console.log(JSON.stringify({ event: "agent-rules", detail: line })))
  const stop = new AbortController()
            const done = finish(claim, stop).finally(() => active.delete(user))
            active.set(user, { runId: claim.run.id, done, stop })
          }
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
    await Promise.all([...active.values()].map(entry => entry.done))
    clearInterval(lease)
    clearInterval(heartbeat)
    status("drained")
  }
}

if (import.meta.main) {
  // Which build is actually running: Railway injects the deployed commit.
  // "Fix pushed but live still fails" is undebuggable without this line.
  console.log(JSON.stringify({ event: "worker-start",
    commit: process.env.RAILWAY_GIT_COMMIT_SHA ?? "unknown",
    deployment: process.env.RAILWAY_DEPLOYMENT_ID ?? "unknown" }))
  void ensureAgentRulesSeeded().then(line =>
    console.log(JSON.stringify({ event: "agent-rules", detail: line })))
  const stop = new AbortController()
  for (const name of ["SIGINT", "SIGTERM"]) process.on(name, () => stop.abort())
  await poll(config(process.env), stop.signal, process.argv.includes("--container") ? containerRun : isolated, fetch, console.log, process.argv.includes("--loop"))
}
