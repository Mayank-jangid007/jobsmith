import type { CompanySlug, FetchResult, Job, BoardSource, SourceConnector } from "@jobsmith/core"
import { decodeHTML } from "entities"

type Row = Record<string, unknown>
type Posting = Omit<Job, keyof CompanySlug | "skills">

interface BoardApi {
  source: BoardSource
  url(slug: string, offset: number): string
  rows(body: unknown): unknown
  total?(body: unknown, offset: number): number
  normalize(row: Row, slug: string): Posting | null
}

export function record(value: unknown): Row {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Expected a JSON object")
  }
  return value as Row
}

export function optionalText(value: unknown): string {
  if (value == null) return ""
  if (typeof value !== "string") throw new Error("Expected text")
  return value.trim()
}

export function required(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim()) throw new Error("Invalid " + field)
  return value.trim()
}

export function plainText(html: unknown): string {
  return decodeHTML(optionalText(html)).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()
}

function distinctText(values: unknown[]) {
  const valuesSet = new Set(values.map(optionalText))
  valuesSet.delete("")
  return [...valuesSet]
}

// Keep structured country hints separate so they don't change the location dedupe key.
export function locations(names: unknown[], codes: unknown[]) {
  const countries = distinctText(codes)
  const location = distinctText(names).join(" / ") || countries.join(" / ")
  return countries.length ? { location, countries } : { location }
}

// Only use dates from the posting itself, never an edit or refresh time.
export function postingInfo(date: unknown, mode: unknown) {
  const time = typeof date === "number" ? date : typeof date === "string" ? Date.parse(date) : NaN
  const posted = new Date(time)
  const workplace = typeof mode === "string" ? mode.trim().toLowerCase() : mode
  return {
    ...(Number.isFinite(posted.getTime()) ? { postedAt: posted.toISOString() } : {}),
    ...(typeof workplace === "boolean" ? { remote: workplace }
      : workplace === "remote" ? { remote: true }
      : ["hybrid", "onsite", "on-site"].includes(String(workplace)) ? { remote: false } : {}),
  }
}

// Match whole skill names only. Keep punctuation in C++, C# and Node.js.
const skillPattern = /(?<![\w+#])(?:TypeScript|JavaScript|Java|Python|C\+\+|C#|HTML|CSS|React|Angular|Vue|Node\.js|Spring Boot|Django|SQL|PostgreSQL|MongoDB|Kotlin|Swift|Rust|Golang|Docker|AWS|Git)(?![\w+#])/gi

export function normalizeJob(board: Pick<Job, "source" | "company" | "slug">, posting: Posting): Job {
  const url = new URL(posting.applyUrl)
  if (url.protocol !== "https:" || url.username || url.password) {
    throw new Error("Invalid application URL")
  }
  const text = posting.title + " " + posting.description
  const skills = new Map<string, string>()
  for (const skill of text.match(skillPattern) ?? []) skills.set(skill.toLowerCase(), skill)
  return { ...board, ...posting, skills: [...skills.values()] }
}

function connectorFailure(failure: { response: Response } | { cause: unknown }): Extract<FetchResult, { ok: false }> {
  if ("response" in failure) {
    const { status, headers } = failure.response
    return { ok: false, error: "HTTP " + status, status, retryAfter: headers.get("retry-after") ?? undefined }
  }
  const { cause } = failure
  if (!(cause instanceof Error)) return { ok: false, error: String(cause) }
  const detail = cause.cause instanceof Error ? " (" + cause.cause.message + ")" : ""
  return { ok: false, error: cause.message + detail }
}

export function connector(api: BoardApi, request: typeof fetch): SourceConnector {
  return {
    source: api.source,
    async fetchJobs(board) {
      if (board.source !== api.source || !/^[\w.-]+$/.test(board.slug) || /^\.+$/.test(board.slug)) {
        return connectorFailure({ cause: "Invalid board source or slug" })
      }
      try {
        const rows: unknown[] = []
        const signal = AbortSignal.timeout(10_000)
        while (true) {
          const response = await request(api.url(board.slug, rows.length), { signal, redirect: "error" })
          if (!response.ok) return connectorFailure({ response })
          const body = await response.json()
          const page = api.rows(body)
          if (!Array.isArray(page)) throw new Error("Expected a jobs array")
          const total = api.total?.(body, rows.length)
          for (const row of page) rows.push(row)
          if (total === undefined || rows.length >= total) break
          if (!page.length) throw new Error("Incomplete board: empty page before advertised total")
        }
        const jobs: Job[] = []
        for (const [index, row] of rows.entries()) {
          try {
            const posting = api.normalize(record(row), board.slug)
            if (posting) jobs.push(normalizeJob(board, posting))
          } catch (cause) {
            return connectorFailure({ cause: "Posting " + (index + 1) + ": " + String(cause) })
          }
        }
        return { ok: true, before: rows.length, after: jobs.length, jobs }
      } catch (cause) {
        return connectorFailure({ cause })
      }
    },
  }
}
