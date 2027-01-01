import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"

export const sources = [
  "apps/agent/RULES.md", "apps/agent/RULES-upgrade.md",
  "docs/tailored-resume-rules.md", "AGENTS.md",
] as const

export interface Rule { id: string; sourceFile: string; section: string; text: string }

// A top-level item owns its continuations, examples and nested bullets.
// Content IDs survive insertion/reordering and let the worker reject any
// database text that isn't in its own deployed Markdown.
export function chunkRules(sourceFile: string, markdown: string): Rule[] {
  const rules = new Map<string, Rule>()
  let section = "", body: string[] = []
  function flush() {
    const text = body.join("\n").trim()
    body = []
    if (!text || (sourceFile === "AGENTS.md" && section !== "Rules")) return
    const id = createHash("sha256").update(JSON.stringify([sourceFile, section, text])).digest("hex")
    rules.set(id, { id, sourceFile, section, text })
  }
  for (const line of markdown.split(/\r?\n/)) {
    const heading = line.match(/^#{1,6}\s+(.+)/)
    if (heading) {
      flush()
      section = heading[1]!.trim()
    } else {
      if (/^(?:[-*+] |\d+[.)] )/.test(line) || !line.trim()) flush()
      if (line.trim()) body.push(line)
    }
  }
  flush()
  return [...rules.values()]
}

export async function readCorpus() {
  const files = await Promise.all(sources.map(async source => {
    const chunks = chunkRules(source, await readFile(new URL("../../../../" + source, import.meta.url), "utf8"))
    if (!chunks.length) throw new Error("Empty rule source: " + source)
    return chunks
  }))
  return new Map(files.flat().map(rule => [rule.id, rule]))
}
