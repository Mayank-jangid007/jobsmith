import { ruleDatabase } from "./database.ts"
import { readCorpus, sources, type Rule } from "./corpus.ts"
import { embedRules, embeddingModel } from "./embedding.ts"

export interface SeedStore {
  existing(): Promise<{ id: string; model: string }[]>
  save(rule: Rule, model: string, vector: number[]): Promise<void>
  remove(ids: string[]): Promise<void>
}

// Checkpoint each successful embedding, so a free-tier quota interruption
// can resume. Only prune after all four files have been indexed.
export async function seedRules(rules: Map<string, Rule>, model: string,
    store: SeedStore, embeddings: (rules: Rule[]) => Promise<number[][]>) {
  if (!rules.size) throw new Error("Cannot seed an empty corpus")
  const known = new Map((await store.existing()).map(row => [row.id, row.model]))
  const changed = [...rules.values()].filter(rule => known.get(rule.id) !== model)
  const batchSize = 25
  for (let i = 0; i < changed.length; i += batchSize) {
    const batch = changed.slice(i, i + batchSize)
    const vectors = await embeddings(batch)
    if (vectors.length !== batch.length) throw new Error("Incomplete embedding batch")
    for (const [index, rule] of batch.entries()) await store.save(rule, model, vectors[index]!)
  }
  const stale = [...known.keys()].filter(id => !rules.has(id))
  if (stale.length) await store.remove(stale)
  return { total: rules.size, changed: changed.length, removed: stale.length }
}

// Self-heal (2 Jan 2027): migration 0011 + seed never ran by hand, so
// RAG stayed code-only. The worker now creates the table and seeds it
// once at startup when DATABASE_URL + GEMINI_API_KEY are set; until
// then retrieval falls back to code rules and says so in the tracker.
let seeding: Promise<string> | undefined
export function ensureAgentRulesSeeded(): Promise<string> {
  return seeding ??= (async () => {
    const url = process.env.DATABASE_URL?.trim(), key = process.env.GEMINI_API_KEY?.trim()
    if (!url || !key) return "RAG off: DATABASE_URL/GEMINI_API_KEY not set on agent host, code rules fallback"
    const sql = ruleDatabase(url, 2)
    try {
      await sql`CREATE EXTENSION IF NOT EXISTS vector`
      await sql`CREATE TABLE IF NOT EXISTS agent_rule (
        id text PRIMARY KEY, source_file text NOT NULL, section text NOT NULL,
        text text NOT NULL, embedding_model text NOT NULL,
        embedding vector(768) NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())`
    } finally { await sql.end({ timeout: 2 }).catch(() => {}) }
    const result = await runSeed(url, key)
    return `RAG live: ${result.total} rule chunks indexed (${result.changed} embedded this start)`
  })().catch(() => "RAG seed failed, code rules fallback")
}

async function runSeed(url: string, key: string) {
  const rules = await readCorpus(), model = embeddingModel()
  const sql = ruleDatabase(url, 10)
  try {
    const result = await seedRules(rules, model, {
      existing: () => sql<{ id: string; model: string }[]>`
        SELECT id, embedding_model AS model FROM agent_rule WHERE source_file IN ${sql([...sources])}`,
      async save(rule, model, vector) {
        await sql`INSERT INTO agent_rule (id, source_file, section, text, embedding_model, embedding)
          VALUES (${rule.id}, ${rule.sourceFile}, ${rule.section}, ${rule.text}, ${model}, ${JSON.stringify(vector)}::vector)
          ON CONFLICT (id) DO UPDATE SET embedding_model = excluded.embedding_model,
            embedding = excluded.embedding, updated_at = now()
          WHERE agent_rule.embedding_model IS DISTINCT FROM excluded.embedding_model`
      },
      async remove(ids) { await sql`DELETE FROM agent_rule WHERE id IN ${sql(ids)}` },
    }, batch => embedRules(batch, model, key, AbortSignal.timeout(30_000)))
    return result
  } finally { await sql.end({ timeout: 2 }) }
}

async function main() {
  const url = process.env.DATABASE_URL?.trim(), key = process.env.GEMINI_API_KEY?.trim()
  if (!url || !key) throw new Error("configuration")
  console.log("Jobsmith agent rules", await runSeed(url, key))
}

if (import.meta.main) main().catch(error => {
  // Never print driver errors, request bodies, URLs or keys.
  const message = String(error?.message)
  console.error(message === "configuration" ? "DATABASE_URL and GEMINI_API_KEY are required."
    : /^Embedding HTTP \d+$/.test(message) ? message + ". Re-run to resume."
    : "Rule seed failed. Check Neon connectivity, migration 0011 and embedding configuration.")
  process.exitCode = 1
})
