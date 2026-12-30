import { randomUUID } from "node:crypto"
import type { DatabaseSync } from "node:sqlite"

export type Pending =
  | { kind: "question"; text: string; options?: readonly string[]; type?: string; questions?: readonly { text: string; options?: readonly string[]; type?: string }[] }
  | { kind: "captcha" | "login" | "otp" | "resume" | "review"; text: string }

export type Outcome =
  | { state: "submitted"; confirmation: string }
  | { state: "unconfirmed"; reason: string }
  | { state: "paused"; pending: Pending }
  | { state: "failed"; reason: string }

export interface ApplicationKey {
  userId: string
  jobId: string // Canonical ID shared by all source references.
}

export type Proof = ApplicationKey & { runId: string } & Outcome

export class ApplicationTracker {
  private readonly db: DatabaseSync

  constructor(db: DatabaseSync) {
    this.db = db
    db.exec(`
      CREATE TABLE IF NOT EXISTS application_runs (
        runId TEXT PRIMARY KEY, userId TEXT NOT NULL, jobId TEXT NOT NULL,
        startedAt TEXT DEFAULT CURRENT_TIMESTAMP, finishedAt TEXT,
        state TEXT NOT NULL, outcome TEXT
      );
      CREATE UNIQUE INDEX IF NOT EXISTS one_submission
        ON application_runs(userId, jobId)
        WHERE state IN ('submitting', 'submitted', 'unconfirmed');
    `)
  }

  // A single insert arbitrates between workers, including after a restart.
  claim(key: ApplicationKey): string | null {
    const id = randomUUID()
    const result = this.db.prepare(`
      INSERT INTO application_runs(runId, userId, jobId, state)
      VALUES (?, ?, ?, 'submitting') ON CONFLICT DO NOTHING
    `).run(id, key.userId, key.jobId)
    return result.changes ? id : null
  }

  reject(key: ApplicationKey, reason: string): Proof {
    const runId = randomUUID()
    const outcome = { state: "failed", reason } as const
    this.db.prepare(`
      INSERT INTO application_runs(runId, userId, jobId, state, outcome, finishedAt)
      VALUES (?, ?, ?, 'failed', ?, CURRENT_TIMESTAMP)
    `).run(runId, key.userId, key.jobId, JSON.stringify(outcome))
    return { ...key, runId, ...outcome }
  }

  finish(runId: string, outcome: Outcome): Proof {
    if (outcome.state === "submitted" && !outcome.confirmation.trim()) {
      throw new Error("Missing confirmation")
    }
    const row = this.db.prepare(`
      UPDATE application_runs SET state = ?, outcome = ?, finishedAt = CURRENT_TIMESTAMP
      WHERE runId = ? AND state = 'submitting' RETURNING userId, jobId
    `).get(outcome.state, JSON.stringify(outcome), runId)
    if (!row) throw new Error("No active claim")
    return { runId, userId: String(row.userId), jobId: String(row.jobId), ...outcome }
  }

  history(key: ApplicationKey): (Proof | (ApplicationKey & { runId: string; state: "submitting" }))[] {
    return this.db.prepare(`
      SELECT runId, outcome FROM application_runs WHERE userId = ? AND jobId = ? ORDER BY rowid
    `).all(key.userId, key.jobId).map(row => ({
      ...key, runId: String(row.runId),
      ...(row.outcome ? JSON.parse(String(row.outcome)) : { state: "submitting" }),
    }))
  }
}
