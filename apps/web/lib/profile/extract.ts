import { inflateRawSync, inflateSync } from "node:zlib"

function decodePdfString(value: string) {
  return value.replace(/\\([nrtbf()\\])/g, (_, char: string) =>
    ({ n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", "(": "(", ")": ")", "\\": "\\" }[char] ?? char))
    .replace(/\\([0-7]{1,3})/g, (_, octal: string) => String.fromCharCode(parseInt(octal, 8)))
}

export function extractPdfText(buffer: Buffer) {
  const source = buffer.toString("latin1")
  const chunks: string[] = []
  const streamPattern = /stream\r?\n([\s\S]*?)\r?\nendstream/g
  for (const match of source.matchAll(streamPattern)) {
    const raw = Buffer.from(match[1] ?? "", "latin1")
    let content = ""
    for (const inflate of [inflateSync, inflateRawSync]) {
      try { content = inflate(raw).toString("latin1"); break } catch { /* try next */ }
    }
    if (!content) content = match[1] ?? ""
    for (const text of content.matchAll(/\((?:\\.|[^()\\])*\)\s*Tj/g)) {
      chunks.push(decodePdfString(text[0].slice(1, text[0].lastIndexOf(")"))))
    }
    for (const array of content.matchAll(/\[([\s\S]*?)\]\s*TJ/g)) {
      const parts = [...(array[1] ?? "").matchAll(/\((?:\\.|[^()\\])*\)/g)]
        .map(part => decodePdfString(part[0].slice(1, -1)))
      if (parts.length) chunks.push(parts.join(""))
    }
    for (const hex of content.matchAll(/<([0-9A-Fa-f\s]+)>\s*Tj/g)) {
      const bytes = Buffer.from((hex[1] ?? "").replace(/\s/g, ""), "hex")
      chunks.push(bytes.toString("utf16le").replace(/\0/g, ""))
    }
  }
  if (!chunks.length) {
    chunks.push(...[...source.matchAll(/\((?:\\.|[^()\\]){2,}\)/g)]
      .map(match => decodePdfString(match[0].slice(1, -1))))
  }
  return chunks.join("\n").replace(/\s+\n/g, "\n").trim()
}

export function extractDocxText(buffer: Buffer) {
  // Minimal ZIP reader: enough for word/document.xml without another dependency.
  let eocd = -1
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 66000); i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) { eocd = i; break }
  }
  if (eocd < 0) throw new Error("Invalid DOCX file")
  const entries = buffer.readUInt16LE(eocd + 10)
  let offset = buffer.readUInt32LE(eocd + 16)
  for (let i = 0; i < entries; i++) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) break
    const method = buffer.readUInt16LE(offset + 10)
    const compressedSize = buffer.readUInt32LE(offset + 20)
    const nameLength = buffer.readUInt16LE(offset + 28)
    const extraLength = buffer.readUInt16LE(offset + 30)
    const commentLength = buffer.readUInt16LE(offset + 32)
    const localOffset = buffer.readUInt32LE(offset + 42)
    const name = buffer.subarray(offset + 46, offset + 46 + nameLength).toString("utf8")
    if (name === "word/document.xml") {
      const localNameLength = buffer.readUInt16LE(localOffset + 26)
      const localExtraLength = buffer.readUInt16LE(localOffset + 28)
      const start = localOffset + 30 + localNameLength + localExtraLength
      const compressed = buffer.subarray(start, start + compressedSize)
      const xml = (method === 8 ? inflateRawSync(compressed) : compressed).toString("utf8")
      return xml.replace(/<w:tab\/>/g, "\t").replace(/<\/w:p>/g, "\n")
        .replace(/<[^>]+>/g, "")
        .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"').replace(/&apos;/g, "'").trim()
    }
    offset += 46 + nameLength + extraLength + commentLength
  }
  throw new Error("DOCX document text not found")
}

export function extractResumeText(buffer: Buffer, fileName: string) {
  const lower = fileName.toLowerCase()
  if (lower.endsWith(".txt") || lower.endsWith(".md")) return buffer.toString("utf8")
  if (lower.endsWith(".pdf")) return extractPdfText(buffer)
  if (lower.endsWith(".docx")) return extractDocxText(buffer)
  throw new Error("Upload a PDF, DOCX or TXT resume")
}
