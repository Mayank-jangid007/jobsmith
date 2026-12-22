import { DatabaseSync } from "node:sqlite"
import type { CompanySlug, Job } from "@jobsmith/core"
import { headcount, type HeadcountWindow } from "@jobsmith/sources"
import { boards } from "./boards.ts"

interface State {
  since: string
  resume?: HeadcountWindow
  boards: CompanySlug[]
  cache: { job: Job; received: number }[]
}

const month = 30 * 86_400_000
const boardKey = (b: CompanySlug) => b.source + "/" + b.slug.toLowerCase()

// Keep the cursor, the corresponding page of jobs and discovered boards together.
// BEGIN IMMEDIATE serializes the account check and fetch across local processes.
export async function refreshHeadcount(path: string, connector = headcount(), now = Date.now()) {
  const db = new DatabaseSync(path)
  try {
    db.exec("BEGIN IMMEDIATE; CREATE TABLE IF NOT EXISTS sync (id INTEGER PRIMARY KEY, data TEXT NOT NULL)")
    const row = db.prepare("SELECT data FROM sync WHERE id = 1").get()
    const state: State = row ? JSON.parse(String(row.data)) : {
      since: new Date(now - month).toISOString(), boards: [], cache: [],
    }
    const all = new Map([...boards, ...state.boards].map(board => [boardKey(board), board]))
    const currentBoards = [...all.values()]
    if (!process.env.HEADCOUNT_API_KEY?.trim()) {
      db.exec("COMMIT")
      return { boards: currentBoards }
    }

    const window = state.resume ?? { since: state.since, until: new Date(now).toISOString() }
    const result = await connector.fetchJobs(window)
    const cache = new Map(state.cache.filter(item => item.received > now - month)
      .map(item => [item.job.externalId, item]))
    const expired = state.cache.length - cache.size
    const fresh = new Set(result.ok ? result.jobs.map(job => job.externalId) : [])
    const retained = [...cache.keys()].filter(id => !fresh.has(id)).length
    if (result.ok) {
      for (const board of result.boards) {
        if (!all.has(boardKey(board))) all.set(boardKey(board), board)
      }
      for (const job of result.jobs) cache.set(job.externalId, { job, received: now })
      state.cache = [...cache.values()]
      state.boards = [...all.values()].slice(boards.length)
      state.resume = result.resume
      if (!result.stopped) state.since = window.until
      db.prepare("INSERT OR REPLACE INTO sync VALUES (1, ?)").run(JSON.stringify(state))
    }
    db.exec("COMMIT")
    return {
      boards: currentBoards,
      feed: { result, expired, retained, addedBoards: all.size - currentBoards.length,
        jobs: [...cache.values()].map(item => item.job) },
    }
  } finally {
    db.close()
  }
}

export type Feed = Awaited<ReturnType<typeof refreshHeadcount>>["feed"]
