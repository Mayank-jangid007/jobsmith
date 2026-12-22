import { snapshot } from "../snapshot"
import { dateLabel } from "./data"
import { JobBoard } from "./board"

export const metadata = { title: "Developer jobs in India · Jobsmith" }

export default function Jobs() {
  const counts = snapshot?.counts
  const feed = counts?.headcount
  return (
    <main className="wrap py-10">
      <p className="label">Fresher &amp; junior · India</p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight">Developer jobs</h1>
      {snapshot && counts && (
        <details className="mt-3 max-w-3xl text-sm leading-6 text-neutral-400">
          <summary className="cursor-pointer hover:text-white">
            Refreshed {dateLabel(snapshot.generatedAt)} · {counts.boardsFetched} of {counts.boardsAttempted} boards
            {" · "}{counts.sourcesFetched} sources · How we filtered
          </summary>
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
          {snapshot.failedBoards.length > 0 && <p>Unavailable boards — {snapshot.failedBoards.join(", ")}</p>}
        </details>
      )}
      <JobBoard jobs={snapshot?.jobs ?? []} available={Boolean(snapshot)} />
    </main>
  )
}
