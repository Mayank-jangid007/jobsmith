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

test("PDF extraction decodes ASCII85+Flate streams and skips binary font streams", async () => {
  const { deflateSync } = await import("node:zlib")
  const content = "BT (Mayank Jangid) Tj T* (Full Stack Developer) Tj ET"
  // ASCII85-encode the flated content stream like ReportLab does.
  const bytes = deflateSync(Buffer.from(content))
  let encoded = ""
  for (let i = 0; i < bytes.length; i += 4) {
    const chunk = bytes.subarray(i, i + 4)
    const padded = Buffer.concat([chunk, Buffer.alloc(4 - chunk.length)])
    let value = padded.readUInt32BE(0)
    const digits = []
    for (let d = 0; d < 5; d++) { digits.unshift(String.fromCharCode(33 + (value % 85))); value = Math.floor(value / 85) }
    encoded += digits.join("").slice(0, chunk.length + 1)
  }
  const fontStream = Buffer.from([0, 1, 2, 250, 251, 252, 10, 60, 62])
  const pdf = Buffer.concat([
    Buffer.from(`%PDF-1.4\n1 0 obj<</Length ${encoded.length + 2}/Filter[/ASCII85Decode/FlateDecode]>>stream\n${encoded}~>\nendstream endobj\n`),
    Buffer.from(`2 0 obj<</Length ${fontStream.length}/Filter/FlateDecode>>stream\n`),
    fontStream,
    Buffer.from("\nendstream endobj"),
  ])
  const text = extractPdfText(pdf)
  assert.match(text, /Mayank Jangid/)
  assert.match(text, /Full Stack Developer/)
  assert.doesNotMatch(text, /[^\x20-\x7E\n]/)
})

test("resume parser fills every field from a sectioned resume", () => {
  const profile = parseResumeText([
    "Mayank Jangid",
    "Full Stack Developer",
    "mayankjangid0007@gmail.com | +91 8875705668 | Gurugram, Haryana (Open to relocate)",
    "linkedin.com/in/mayank-jangid7 | github.com/Mayank-jangid007",
    "PROFESSIONAL SUMMARY",
    "Full Stack Developer (BCA 2026) skilled in React.js, Next.js and PostgreSQL, with a live platform used by 50+ users.",
    "TECHNICAL SKILLS",
    "Languages: JavaScript (ES6+), TypeScript, Python, SQL",
    "Frontend: React.js, Next.js, Tailwind CSS",
    "EXPERIENCE",
    "Frontend Developer Intern, Nscon Engineering LLP, nsconen.com",
    "04/2026 - 09/2026",
    "PROJECTS",
    "Splitza, www.splitza.in",
    "EDUCATION",
    "Lucky Institute of Professional Studies, Jodhpur",
    "2023 - 2026",
    "Bachelor of Computer Applications (BCA) | CGPA: 7.2 / 10",
  ].join("\n"), "resume.pdf")
  assert.equal(profile.name, "Mayank Jangid")
  assert.equal(profile.headline, "Full Stack Developer")
  assert.equal(profile.email, "mayankjangid0007@gmail.com")
  assert.equal(profile.phone, "+91 8875705668")
  assert.equal(profile.location, "Gurugram, Haryana")
  assert.equal(profile.yearsExperience, 0.5)
  assert.ok(profile.skills.includes("React") && profile.skills.includes("TypeScript"))
  assert.ok(profile.links.some(link => link.includes("github.com/Mayank-jangid007")))
  assert.ok(profile.links.some(link => link.includes("linkedin.com/in/mayank-jangid7")))
  assert.ok(profile.links.some(link => link.includes("splitza.in")))
  assert.ok(!profile.links.some(link => link === "gmail.com"))
  assert.match(profile.summary, /50\+ users/)
  assert.match(profile.education, /Lucky Institute/)
  assert.match(profile.education, /BCA/)
})
