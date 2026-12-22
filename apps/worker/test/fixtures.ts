import type { CompanySlug, BoardSource, SourceConnector } from "@jobsmith/core"
import { ashby, greenhouse, lever, recruitee, smartrecruiters, workable } from "@jobsmith/sources"
import type { Feed } from "../src/headcount.ts"
import { runPipeline } from "../src/pipeline.ts"
import { publish, snapshot } from "../src/snapshot.ts"

const responses: Record<BoardSource, SourceConnector> = {
  greenhouse: greenhouse(async () => Response.json({ jobs: [
    { id: 1, title: "Frontend Developer", location: { name: "Bengaluru, India" }, content: "React, TypeScript",
      first_published: "2026-01-02", absolute_url: "https://example.invalid/jobs/1" },
    { id: 2, title: "Frontend Developer", location: { name: "Bengaluru, India" },
      first_published: "2025-12-10", absolute_url: "https://example.invalid/jobs/2" },
    { id: 3, title: "Developer", location: { name: "London" }, absolute_url: "https://example.invalid/jobs/3" },
    { id: 4, title: "Analyst", location: { name: "India" }, absolute_url: "https://example.invalid/jobs/4" },
    { id: 5, title: "Developer", location: { name: "India" }, content: "5+ years of experience",
      absolute_url: "https://example.invalid/jobs/5" },
  ] })),
  lever: lever(async () => Response.json([{
    id: "1", text: "SDE", categories: { location: "Remote" }, country: "IN", workplaceType: "remote",
    createdAt: Date.UTC(2026, 0, 4), descriptionPlain: "Java and SQL", applyUrl: "https://example.invalid/lever",
  }])),
  ashby: ashby(async () => Response.json({ jobs: [{ isListed: false }, {
    id: "1", title: "Backend Engineer", location: "Pune", workplaceType: "Hybrid", isRemote: true,
    publishedAt: "2026-01-01", descriptionPlain: "Python and Django", applyUrl: "https://example.invalid/ashby",
  }] })),
  workable: workable(async () => Response.json({ jobs: [{
    shortcode: "1", title: "Full Stack Developer", location: { city: "Chennai" }, requirements: "Node.js, React",
    published_on: "2026-01-03", url: "https://example.invalid/workable",
  }] })),
  smartrecruiters: smartrecruiters(async () => Response.json({
    totalFound: 1, content: [{ id: "1", name: "Android Developer Intern", location: { country: "in", remote: true },
      description: "Kotlin", releasedDate: "2026-01-05", postingUrl: "https://example.invalid/smartrecruiters" }],
  })),
  recruitee: recruitee(async () => Response.json({ offers: [{
    id: 1, title: "Software Engineer I", city: "Pune", country: "India", published_at: "invalid",
    careers_url: "https://example.invalid/recruitee",
  }] })),
}

export function fixtureRun(log: (line: string) => void, feed?: Feed) {
  const boards: CompanySlug[] = Object.values(responses).map(({ source }) =>
    ({ source, slug: "fixture", company: "Test " + source }))
  return runPipeline(boards, responses, log, feed)
}

if (import.meta.main) {
  const result = await fixtureRun(console.log)
  if (result.errors.length) throw new Error(result.errors.join("\n"))
  await publish(snapshot(result, "fixture"))
  console.log("Wrote fixture data only. Run npm run worker for real jobs.")
}
