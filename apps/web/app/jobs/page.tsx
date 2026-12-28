import { currentJobs } from "../../lib/paid/server"
import { dateLabel } from "./data"
import { JobBoard } from "./board"

export const dynamic = "force-dynamic"
export const metadata = { title: "Developer jobs · Jobsmith" }

export default async function Jobs() {
  const current = await currentJobs()
  const { summary } = current
  const counts = current.counts
  const feed = counts?.headcount
  const refresh = "refresh" in current ? current.refresh : null
  return (
    <main className="wrap py-10">
      <p className="label">Fresher &amp; junior · India, remote &amp; foreign</p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight">Developer jobs</h1>
      <details className="mt-3 max-w-3xl text-sm leading-6 text-neutral-400">
        <summary className="cursor-pointer hover:text-white">
          Refreshed {current.refreshedAt ? dateLabel(current.refreshedAt) : "recently"} · {current.origin}
          {" · "}{summary.total} jobs — {summary.india} India, {summary.remote} remote, {summary.foreign} foreign
          {" · "}{summary.sources} sources · How we filtered
        </summary>
        {current.origin === "database" ? (
          <p className="mt-2">
            These {summary.total} distinct listings come from {summary.boards} company boards and approved
            feeds stored at the last refresh. Senior and core-Java postings are filtered out where the
            posting makes that clear; some boards omit experience or skills, so check the posting
            before applying.
            {refresh && <> Last refresh read {refresh.returned} postings, kept {refresh.eligible} eligible
            and stored {refresh.stored}.</>}
          </p>
        ) : counts && (
          <>
            <p className="mt-2">
              {counts.returned} returned → {counts.fetched} public → {counts.india} in India → {counts.developers} developer roles
              {" → "}{counts.afterFilter} without senior requirements we could identify
              {feed && <> + {feed.cached} cached matches → {feed.merged} combined</>}
              {" → "}{counts.afterDedupe} distinct listings.
              Some boards omit experience or skills. Check the posting before applying.
            </p>
            {feed && (
              <p className="mt-2">
                Headcount Labs refresh {feed.status} · {feed.returned} returned, {feed.directAts} direct ATS links,
                {" "}{feed.companySites} company links, {feed.loginWalls} login walls and {feed.invalid} unavailable.
                {" "}{feed.eligible} qualified. {feed.expired} cached listings expired.
              </p>
            )}
          </>
        )}
      </details>
      <JobBoard initialNow={Date.now()} jobs={current.jobs} available={current.jobs.length > 0} />
    </main>
  )
}
