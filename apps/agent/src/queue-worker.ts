import { spawn, spawnSync } from "node:child_process"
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
// Runtime cap covers the 10-minute same-page question wait plus filling
// and the 30s receipt wait; the old 300s cap would kill a waiting run.
export const limits = ["MemoryMax=1G", "MemorySwapMax=0", "RuntimeMaxSec=900", "TimeoutStopSec=5", "OOMPolicy=kill"]
export type AskHandler = (questions: { text: string; options?: string[] }[]) =>
  Promise<{ question: string; answer: string }[] | null>
export type TakeoverHandler = (first: boolean) => Promise<unknown>
let systemdAvailable: boolean | null = null
function hasSystemdRun() {
  if (systemdAvailable === null)
    systemdAvailable = spawnSync("systemd-run", ["--version"], { stdio: "ignore" }).error === undefined
  return systemdAvailable
}
export function isolated(claim: Claim, onEvent?: (event: object) => void, onAsk?: AskHandler, onTakeover?: TakeoverHandler): Promise<Outcome> {
  // Railway/containers have no systemd-run (ENOENT) even if --container
  // flag is lost in dashboard start command: fall back to direct spawn.
  return runChild(claim, hasSystemdRun(), onEvent, onAsk, onTakeover)
}

// Railway has no systemd user bus. Run the same short-lived entry point
// directly, passing only browser runtime settings and the single claim.
export function containerRun(claim: Claim, onEvent?: (event: object) => void, onAsk?: AskHandler, onTakeover?: TakeoverHandler): Promise<Outcome> {
  return runChild(claim, false, onEvent, onAsk, onTakeover)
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

// Live takeover frames are a stream, not proof: only the newest frame
// matters. Queueing every ~200k screenshot behind slow event posts made
// the tracker show stale views seconds behind the real page (user
// clicked where the captcha no longer was). Normal events stay ordered;
// a takeover frame replaces any unsent one and never blocks them.
export function eventPoster(post: (event: object) => Promise<unknown>) {
  let chain: Promise<unknown> = Promise.resolve()
  let pendingFrame: object | null = null
  let frameQueued = false
  const send = (event: object) => {
    chain = chain.then(() => post(event)).catch(() => {})
    return chain
  }
  return {
    push(event: object) {
      if ((event as { step?: string }).step !== "takeover") { send(event); return }
      pendingFrame = event
      if (frameQueued) return
      frameQueued = true
      chain = chain.then(async () => {
        frameQueued = false
        const frame = pendingFrame; pendingFrame = null
        if (frame) await post(frame).catch(() => {})
      }).catch(() => {})
    },
    async drain() { await chain },
  }
}

function runChild(claim: Claim, systemd: boolean, onEvent?: (event: object) => void, onAsk?: AskHandler, onTakeover?: TakeoverHandler): Promise<Outcome> {
  return new Promise((resolve, reject) => {
    const script = import.meta.dirname + "/run.ts"
    // The child gets browser runtime settings plus the Gemini mapping
    // key/model (the agent's field-mapping fallback reads them in the
    // child). The queue secret never leaves the supervisor. Without
    // this, GEMINI_API_KEY set on Railway silently never reached the
    // agent and every unknown field paused (Task 45).
    const { HOME, PATH, TMPDIR, PLAYWRIGHT_BROWSERS_PATH, LD_LIBRARY_PATH,
      GEMINI_API_KEY, GEMINI_MODEL } = process.env
    const child = systemd
      ? spawn("systemd-run", ["--user", "--pipe", "--quiet", "--wait", "--collect",
          ...limits.map(value => "--property=" + value), process.execPath, script],
          { stdio: ["pipe", "pipe", "pipe"] })
      : spawn(process.execPath, [script], {
          env: { HOME, PATH, TMPDIR, PLAYWRIGHT_BROWSERS_PATH, LD_LIBRARY_PATH,
            GEMINI_API_KEY, GEMINI_MODEL },
          timeout: 900_000, killSignal: "SIGKILL", stdio: ["pipe", "pipe", "pipe"],
        })
    let output = ""
    let stderrTail = ""
    let stage = "starting"
    const started = Date.now()
    const beat = setInterval(() => console.log(JSON.stringify({
      event: "run-heartbeat", stage, elapsedSec: Math.round((Date.now() - started) / 1000),
    })), 15_000)
    child.stdout.on("data", chunk => { output += chunk })
    const stderrLines = lineBuffer(line => {
      if (!line.startsWith("EVENT:") && !line.startsWith("ASK:") && !line.startsWith("TAKEOVER:"))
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
            const ask = JSON.parse(line.slice(4)) as { id: string; questions: { text: string; options?: string[] }[] }
            id = ask.id
            const answers = onAsk ? await onAsk(ask.questions) : null
            child.stdin.write(JSON.stringify({ askId: id, answers }) + "\n")
          } catch {
            if (id) child.stdin.write(JSON.stringify({ askId: id, answers: null }) + "\n")
          }
        })()
      }
      if (line.startsWith("TAKEOVER:")) {
        // Captcha takeover: agent holds the filled page open. Register
        // it on the live run (first), then deliver one validated user
        // action per poll (click/scroll/submit/cancel only).
        void (async () => {
          let id = ""
          try {
            const req = JSON.parse(line.slice(9)) as { id: string; first: boolean }
            id = req.id
            const action = onTakeover ? await onTakeover(!!req.first) : null
            child.stdin.write(JSON.stringify({ takeoverId: id, action }) + "\n")
          } catch {
            if (id) child.stdin.write(JSON.stringify({ takeoverId: id, action: null }) + "\n")
          }
        })()
      }
    })
    child.stderr?.on("data", chunk => stderrLines.push(String(chunk)))
    child.on("error", error => {
      clearInterval(beat)
      if (systemd && (error as NodeJS.ErrnoException).code === "ENOENT") {
        systemdAvailable = false
        runChild(claim, false, onEvent, onAsk, onTakeover).then(resolve, reject)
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
  const active = new Map<string, { runId: string; done: Promise<void> }>()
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
  async function finish(claim: Claim) {
    let outcome: Outcome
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
      const onTakeover: TakeoverHandler = async first => {
        if (first) await post("wait", { runId: claim.run.id, action: "captcha-start" })
        const result = await post("wait", { runId: claim.run.id, action: "captcha-poll" })
          .catch(() => null) as { action?: unknown; timeout?: boolean } | null
        if (result?.action) return result.action
        if (result?.timeout) return { type: "cancel" }
        await sleep(500)
        return null
      }
      outcome = await execute(claim, event => events.push(event), onAsk, onTakeover)
      await events.drain()
    } catch (error) {
      const detail = error instanceof Error ? error.message.slice(0, 300) : "unknown error"
      outcome = { state: "unconfirmed", reason: "Run interrupted: " + detail + ". Review before retrying." }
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
  // Lease heartbeat, separate from claim polling: when all slots are busy
  // the poll loop waits, and while draining after SIGTERM (Railway
  // redeploy) it has already exited - in both cases the lease must keep
  // renewing or the new worker's stale sweep marks live runs
  // "Worker disconnected". Cleared only after active runs drain.
  const lease = setInterval(() => {
    if (!active.size) return
    void post("claim", { busy: [...active.keys()], activeRunIds: activeRunIds(), heartbeatOnly: true })
      .catch(() => status("lease-error"))
  }, 30_000)
  try {
    do {
      if (signal.aborted) break
      if (active.size >= 6) { await Promise.race([...active.values()].map(entry => entry.done)); continue }
      try {
        const claim = await post("claim", { busy: [...active.keys()], activeRunIds: activeRunIds() }) as Claim | { run: null }
        lastPoll = new Date().toISOString()
        if (claim.run) {
          lastClaim = lastPoll
          const user = claim.run.userId
          if (active.has(user)) await finish(claim)
          else {
            const done = finish(claim).finally(() => active.delete(user))
            active.set(user, { runId: claim.run.id, done })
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
  const stop = new AbortController()
  for (const name of ["SIGINT", "SIGTERM"]) process.on(name, () => stop.abort())
  await poll(config(process.env), stop.signal, process.argv.includes("--container") ? containerRun : isolated, fetch, console.log, process.argv.includes("--loop"))
}
