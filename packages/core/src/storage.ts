import { readFileSync } from "node:fs"
import { DatabaseSync } from "node:sqlite"
import postgres from "postgres"
import type { Job, PlanGate, Profile } from "./index.ts"
import type { ApplicationKey, Outcome } from "./tracker.ts"

export type StoredJob = Job & { id: string; alternatives: readonly Job[] }
export type User = { id: string; authSubject: string } & NonNullable<Parameters<PlanGate>[0]>
export type StoredProfile = Profile & { resumeRef?: string }
export type StoredApplication = ApplicationKey & { id: string }
export type TrackerEntry = { runId: string; outcome: Outcome }

export interface Storage {
  saveJob(job: StoredJob, lastSeenAt: string): Promise<void>
  getJob(id: string): Promise<StoredJob | null>
  saveUser(user: User): Promise<void>
  getUser(id: string): Promise<User | null>
  saveProfile(profile: StoredProfile): Promise<void>
  getProfile(userId: string): Promise<StoredProfile | null>
  createApplication(application: StoredApplication): Promise<void>
  getApplication(key: ApplicationKey): Promise<StoredApplication | null>
  appendTracker(applicationId: string, entry: TrackerEntry): Promise<void>
  history(applicationId: string): Promise<TrackerEntry[]>
  close(): Promise<void>
}

type Query = (statement: string, values: string[]) => Promise<readonly Record<string, unknown>[]>

// Statements are fixed here. All caller values, including serialized objects, are bound separately.
function repository(query: Query, close: Storage["close"]): Storage {
  return {
    async saveJob(job, lastSeenAt) {
      await query(`INSERT INTO jobs (id, data, last_seen_at) VALUES ($1, $2, $3)
        ON CONFLICT (id) DO UPDATE SET data = excluded.data, last_seen_at = excluded.last_seen_at`,
        [job.id, JSON.stringify(job), lastSeenAt])
    },
    async getJob(id) {
      const [row] = await query("SELECT data FROM jobs WHERE id = $1", [id])
      return row ? JSON.parse(String(row.data)) : null
    },
    async saveUser(user) {
      await query(`INSERT INTO users (id, auth_subject, plan, active) VALUES ($1, $2, $3, $4)
        ON CONFLICT (id) DO UPDATE SET plan = excluded.plan, active = excluded.active`,
        [user.id, user.authSubject, user.plan, user.active ? "1" : "0"])
    },
    async getUser(id) {
      const [row] = await query("SELECT auth_subject, plan, active FROM users WHERE id = $1", [id])
      return row ? { id, authSubject: String(row.auth_subject), plan: row.plan as User["plan"],
        active: row.active === true || row.active === 1 } : null
    },
    async saveProfile(profile) {
      await query(`INSERT INTO profiles (user_id, data) VALUES ($1, $2)
        ON CONFLICT (user_id) DO UPDATE SET data = excluded.data, updated_at = CURRENT_TIMESTAMP`,
        [profile.userId, JSON.stringify(profile)])
    },
    async getProfile(userId) {
      const [row] = await query("SELECT data FROM profiles WHERE user_id = $1", [userId])
      return row ? JSON.parse(String(row.data)) : null
    },
    async createApplication({ id, userId, jobId }) {
      await query("INSERT INTO applications (id, user_id, job_id) VALUES ($1, $2, $3)", [id, userId, jobId])
    },
    async getApplication({ userId, jobId }) {
      const [row] = await query("SELECT id FROM applications WHERE user_id = $1 AND job_id = $2", [userId, jobId])
      return row ? { id: String(row.id), userId, jobId } : null
    },
    async appendTracker(applicationId, { runId, outcome }) {
      if (outcome.state === "submitted" && !outcome.confirmation.trim()) throw new Error("Missing confirmation")
      await query("INSERT INTO tracker (run_id, application_id, state, outcome) VALUES ($1, $2, $3, $4)",
        [runId, applicationId, outcome.state, JSON.stringify(outcome)])
    },
    async history(applicationId) {
      const rows = await query(`SELECT run_id, outcome FROM tracker
        WHERE application_id = $1 ORDER BY recorded_at, run_id`, [applicationId])
      return rows.map(row => ({ runId: String(row.run_id), outcome: JSON.parse(String(row.outcome)) }))
    },
    close,
  }
}

export function localStorage(path = ":memory:"): Storage {
  const db = new DatabaseSync(path, { enableForeignKeyConstraints: true })
  const schema = readFileSync(new URL("../migrations/001_initial.sql", import.meta.url), "utf8")
  db.exec(schema)
  const definition = db.prepare("SELECT sql FROM sqlite_schema WHERE name = 'users'").get()
  // SQLite cannot alter a CHECK constraint. Rebuild only the old three-value schema.
  if (/plan IN \('free', '[a-z]+', '[a-z]+'\)/.test(String(definition?.sql))) {
    try {
      db.exec(`PRAGMA foreign_keys = OFF;
        BEGIN IMMEDIATE;
        CREATE TABLE replacement_users (
          id TEXT PRIMARY KEY NOT NULL, auth_subject TEXT NOT NULL UNIQUE,
          plan TEXT NOT NULL CHECK (plan IN ('free', 'paid')), active BOOLEAN NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        INSERT INTO replacement_users SELECT id, auth_subject,
          CASE WHEN plan = 'free' THEN 'free' ELSE 'paid' END, active, created_at FROM users;
        DROP TABLE users;
        ALTER TABLE replacement_users RENAME TO users;
        COMMIT;
        PRAGMA foreign_keys = ON;`)
    } catch (error) {
      db.close()
      throw error
    }
  }
  return repository(async (sql, args) => db.prepare(sql.replace(/\$\d+/g, "?")).all(...args),
    async () => db.close())
}

export function openStorage(localPath?: string): Storage {
  const url = process.env.DATABASE_URL?.trim()
  if (!url) return localStorage(localPath)
  // Postgres.js connects lazily. Never migrate an external database from a worker.
  const target = URL.parse(url)
  if (!target || !["postgres:", "postgresql:"].includes(target.protocol) || !target.hostname) {
    throw new Error("Invalid DATABASE_URL")
  }
  const sql = postgres(url, {
    max: 2, connect_timeout: 10, prepare: false,
    ...(target.hostname.endsWith(".neon.tech") && { ssl: "verify-full" as const }),
  })
  return repository(async (statement, values) => sql.unsafe(statement, values), () => sql.end())
}
