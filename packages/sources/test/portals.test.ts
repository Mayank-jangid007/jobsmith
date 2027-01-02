import assert from "node:assert/strict"
import test from "node:test"
import { parseLinkedInGuest, parsePortalJobs } from "../src/index.ts"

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

test("portal pages parse live listing HTML with source names", async () => {
  const { parsePortalPage } = await import("../src/index.ts")
  const internshala = parsePortalPage("internshala", `
    <a class="job-title-href" id="job_title" href="/internship/detail/work-from-home-web-development-internship-at-acme123" target="_blank">Web Development</a>
    <p class="company-name"> Acme Labs </p>
    <div class="row-1-item locations"><span><a>Work from home</a></span></div>`)
  assert.equal(internshala.length, 1)
  assert.equal(internshala[0]?.source, "internshala")
  assert.equal(internshala[0]?.company, "Acme Labs")
  assert.match(internshala[0]?.applyUrl ?? "", /internshala\.com\/internship\/detail\//)
  const cutshort = parsePortalPage("cutshort",
    `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({
      props: { pageProps: { dehydratedState: { queries: [{ state: { data: {
        data: { pageData: { jobs: [{ publicUrl: "https://cutshort.io/job/Full-Stack-Developer-Acme-abc123",
          headline: "Full Stack Developer", locations: ["Pune"],
          companyDetails: { name: "Acme" }, allSkills: ["React.js"],
          jobFactSummary: { postedDate: "2026-12-30T00:00:00.000Z" } }] } } } } }] } } } })}</script>`)
  assert.equal(cutshort.length, 1)
  assert.equal(cutshort[0]?.source, "cutshort")
  assert.equal(cutshort[0]?.location, "Pune")
})

test("linkedin guest cards parse with company, location and posting link", () => {
  const html = `<ul><li><div class="base-card">
    <a class="base-card__full-link" href="https://in.linkedin.com/jobs/view/full-stack-developer-at-acme-123456?trk=x"></a>
    <h3 class="base-search-card__title"> Full Stack Developer </h3>
    <h4 class="base-search-card__subtitle"><a>Acme Labs</a></h4>
    <span class="job-search-card__location">Bengaluru, Karnataka, India</span>
    <time datetime="2027-01-01"></time></div></li></ul>`
  const jobs = parseLinkedInGuest(html)
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0]!.source, "linkedin")
  assert.equal(jobs[0]!.company, "Acme Labs")
  assert.match(jobs[0]!.applyUrl, /linkedin\.com\/jobs\/view\//)
})
