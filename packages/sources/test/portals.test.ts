import assert from "node:assert/strict"
import test from "node:test"
import { parsePortalJobs } from "../src/index.ts"

const fixture = {
  "@type": "JobPosting", title: "React Developer",
  hiringOrganization: { name: "Example" },
  jobLocation: { address: { addressLocality: "Pune" } },
}

for (const [source, origin, path] of [
  ["internshala", "https://internshala.com", "/job/detail/react-developer-123"],
  ["cutshort", "https://cutshort.io", "/job/react-developer-123"],
] as const) {
  test(source + " normalizes supplied postings and counts duplicates and invalid rows", () => {
    const result = parsePortalJobs(source, [
      { ...fixture, url: path + "?utm_source=feed" }, { ...fixture, url: origin + path + "#apply" },
      { ...fixture, url: "https://example.org" + path }, { ...fixture, url: "/login" },
      { ...fixture, title: "", url: path + "4" }, null,
    ])
    assert.equal(result.before, 6)
    assert.equal(result.after, 1)
    assert.deepEqual(result.jobs[0], {
      source, company: "Example", title: "React Developer", location: "Pune", applyUrl: origin + path,
      externalId: "react-developer-123", slug: "jobs", remote: false, skills: ["React"], description: "",
    })
  })
}
