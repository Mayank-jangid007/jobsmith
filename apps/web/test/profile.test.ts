import assert from "node:assert/strict"
import test from "node:test"
import { deflateRawSync } from "node:zlib"
import { extractDocxText, extractPdfText } from "../lib/profile/extract.ts"
import { parseResumeText, sanitizeProfile, scoreJob } from "../lib/profile/profile.ts"

test("resume parser extracts contact, skills, links and experience", () => {
  const profile = parseResumeText(`
    Mayank Jangid
    Full Stack Developer
    Gurugram, India · mayank@example.com · +91 9876543210
    github.com/example
    1 year of experience building React.js, Next.js, TypeScript, Node.js and PostgreSQL apps.
    BCA, Lucky Institute of Professional Studies
  `, "resume.txt")
  assert.equal(profile.name, "Mayank Jangid")
  assert.equal(profile.email, "mayank@example.com")
  assert.equal(profile.yearsExperience, 1)
  assert.deepEqual(profile.skills, ["TypeScript", "React", "Next.js", "Node.js", "PostgreSQL", "Git"])
  assert.match(profile.links[0] ?? "", /github\.com/)
})

test("profile sanitizer bounds fields and canonicalizes skills", () => {
  const profile = sanitizeProfile({ name: " A ", skills: ["react.js", "React", "Node"], yearsExperience: 99 })
  assert.equal(profile.name, "A")
  assert.deepEqual(profile.skills, ["React", "Node.js"])
  assert.equal(profile.yearsExperience, 50)
})

test("job re-score explains matched and missing skills with aliases", () => {
  assert.deepEqual(scoreJob(["React.js", "Node"], { skills: ["React", "Node.js", "Python"] }), {
    matchedSkills: ["React", "Node.js"], missingSkills: ["Python"], score: 67,
  })
})

test("PDF text extraction reads compressed text streams", () => {
  const stream = deflateRawSync(Buffer.from("BT (React Developer) Tj (TypeScript) Tj ET"))
  const pdf = Buffer.concat([Buffer.from("%PDF-1.4\nstream\n"), stream, Buffer.from("\nendstream")])
  assert.match(extractPdfText(pdf), /React Developer/)
})

test("DOCX text extraction reads document.xml", () => {
  const xml = Buffer.from("<w:document><w:p><w:r><w:t>Node.js Developer</w:t></w:r></w:p></w:document>")
  const compressed = deflateRawSync(xml)
  const name = Buffer.from("word/document.xml")
  const local = Buffer.alloc(30)
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8)
  local.writeUInt32LE(compressed.length, 18); local.writeUInt32LE(xml.length, 22)
  local.writeUInt16LE(name.length, 26)
  const central = Buffer.alloc(46)
  central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(8, 10)
  central.writeUInt32LE(compressed.length, 20); central.writeUInt32LE(xml.length, 24)
  central.writeUInt16LE(name.length, 28)
  const centralOffset = local.length + name.length + compressed.length
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10)
  end.writeUInt32LE(central.length + name.length, 12); end.writeUInt32LE(centralOffset, 16)
  const docx = Buffer.concat([local, name, compressed, central, name, end])
  assert.equal(extractDocxText(docx), "Node.js Developer")
})
