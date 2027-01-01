import { inflateRawSync, inflateSync } from "node:zlib"

function decodePdfString(value: string) {
  return value.replace(/\\([nrtbf()\\])/g, (_, char: string) =>
    ({ n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", "(": "(", ")": ")", "\\": "\\" }[char] ?? char))
    .replace(/\\([0-7]{1,3})/g, (_, octal: string) => String.fromCharCode(parseInt(octal, 8)))
}

// ASCII85 (Adobe variant, optional <~ ~> wrappers, z = four zero bytes).
// Many resume generators (ReportLab etc.) emit [/ASCII85Decode /FlateDecode]
// content streams; without this the text layer is unreadable.
function decodeAscii85(data: Buffer): Buffer {
  let text = data.toString("latin1").replace(/\s/g, "")
  if (text.startsWith("<~")) text = text.slice(2)
  if (text.endsWith("~>")) text = text.slice(0, -2)
  const out: number[] = []
  let group: number[] = []
  const flush = (count: number) => {
    const padded = [...group, ...Array(5 - group.length).fill(84)]
    let value = 0
    for (const digit of padded) value = value * 85 + digit
    const bytes = [(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255]
    out.push(...bytes.slice(0, count))
    group = []
  }
  for (const char of text) {
    if (char === "z" && group.length === 0) { out.push(0, 0, 0, 0); continue }
    const digit = char.charCodeAt(0) - 33
    if (digit < 0 || digit > 84) continue
    group.push(digit)
    if (group.length === 5) flush(4)
  }
  if (group.length > 1) flush(group.length - 1)
  return Buffer.from(out)
}

function decodeStream(raw: Buffer): string {
  const attempts: Array<() => Buffer> = [
    () => raw, // uncompressed content stream (edited PDFs)
    () => inflateSync(raw),
    () => inflateRawSync(raw),
    () => inflateSync(decodeAscii85(raw)),
    () => inflateRawSync(decodeAscii85(raw)),
    () => decodeAscii85(raw),
  ]
  for (const attempt of attempts) {
    try {
      const text = attempt().toString("latin1")
      if (text.includes("BT") && /(Tj|TJ)/.test(text)) return text
    } catch { /* try next decoder */ }
  }
  return ""
}

// Pull the shown text out of one content stream, in drawing order.
// T* / Td line moves become newlines so sections stay on their own lines.
function textFromContentStream(content: string): string {
  let out = ""
  const token = /\((?:\\.|[^()\\])*\)\s*(?:Tj|'|")|\[[\s\S]*?\]\s*TJ|<([0-9A-Fa-f\s]+)>\s*Tj|\bT\*|\bT[dD]\b|\bET\b/g
  for (const match of content.matchAll(token)) {
    const piece = match[0]
    if (piece === "T*" || piece === "Td" || piece === "TD" || piece === "ET") { out += "\n"; continue }
    if (match[1] !== undefined) {
      const bytes = Buffer.from(match[1].replace(/\s/g, ""), "hex")
      // pdf-lib hex strings are plain WinAnsi bytes; only decode
      // UTF-16 when NUL bytes show it really is UTF-16.
      out += bytes.includes(0)
        ? bytes.toString("utf16le").replace(/\0/g, "")
        : bytes.toString("latin1")
      continue
    }
    if (piece.startsWith("[")) {
      // TJ array: strings with kerning numbers; a large negative number is a word gap.
      for (const part of piece.matchAll(/\((?:\\.|[^()\\])*\)|(-?\d+(?:\.\d+)?)/g)) {
        if (part[1] !== undefined) { if (Number(part[1]) < -200) out += " " }
        else out += decodePdfString(part[0].slice(1, -1))
      }
      continue
    }
    out += decodePdfString(piece.slice(1, piece.lastIndexOf(")")))
  }
  return out
}

export function extractPdfText(buffer: Buffer) {
  const source = buffer.toString("latin1")
  const pages: string[] = []
  // Walk streams by their declared /Length so binary font/image streams are
  // never mistaken for text (that leak produced garbage summary fields).
  const streamStart = /\/Length\s+(\d+)[^>]*>>\s*stream\r?\n/g
  let matched = false
  for (const match of source.matchAll(streamStart)) {
    matched = true
    const start = (match.index ?? 0) + match[0].length
    const raw = Buffer.from(source.slice(start, start + Number(match[1])), "latin1")
    const content = decodeStream(raw)
    if (content) pages.push(textFromContentStream(content))
  }
  if (!matched) {
    // No /Length dictionaries (small hand-made PDFs): fall back to scanning.
    for (const match of source.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
      const content = decodeStream(Buffer.from(match[1] ?? "", "latin1"))
      if (content) pages.push(textFromContentStream(content))
    }
  }
  return pages.join("\n").split("\n").map(line => line.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean).join("\n").trim()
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
