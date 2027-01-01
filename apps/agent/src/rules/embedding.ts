import type { Rule } from "./corpus.ts"

export function embeddingModel() {
  return process.env.GEMINI_EMBEDDING_MODEL?.trim() || "gemini-embedding-2"
}

type Embedding = { values?: number[] }

function checkedVector(embedding?: Embedding) {
  const vector = embedding?.values
  if (!Array.isArray(vector) || vector.length !== 768 ||
      !vector.every(Number.isFinite) || !vector.some(n => n !== 0))
    throw new Error("Invalid embedding")
  return vector
}

// One vector per rule, even for models that pool multiple content parts.
async function request(model: string, key: string, signal: AbortSignal,
    method: "embedContent" | "batchEmbedContents", body: object) {
  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":" + method, {
      method: "POST", signal, redirect: "error",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(body),
    })
  if (!response.ok) throw new Error("Embedding HTTP " + response.status)
  return await response.json() as { embedding?: Embedding; embeddings?: Embedding[] }
}

function input(model: string, text: string) {
  return { model: "models/" + model, outputDimensionality: 768, content: { parts: [{ text }] } }
}

export async function embed(query: string, model: string, key: string, signal: AbortSignal) {
  const data = await request(model, key, signal, "embedContent",
    input(model, "task: search result | query: " + query))
  return checkedVector(data.embedding)
}

export async function embedRules(rules: Rule[], model: string, key: string, signal: AbortSignal) {
  const requests = rules.map(rule => input(model, "title: " + rule.section + " | text: " + rule.text))
  const data = await request(model, key, signal, "batchEmbedContents", { requests })
  if (data.embeddings?.length !== rules.length) throw new Error("Incomplete embedding batch")
  return data.embeddings.map(checkedVector)
}
