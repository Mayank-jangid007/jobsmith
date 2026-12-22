import { connector, postingInfo, locations, plainText, record, required } from "./connector.ts"

export function smartrecruiters(request: typeof fetch = fetch) {
  return connector({
    source: "smartrecruiters",
    url: (slug, offset) =>
      "https://api.smartrecruiters.com/v1/companies/" + slug + "/postings?limit=100&offset=" + offset,
    rows: body => record(body).content,
    total(body, offset) {
      const page = record(body)
      const total = page.totalFound
      if (typeof total !== "number" || !Number.isSafeInteger(total) || total < 0 ||
          (page.offset !== undefined && page.offset !== offset)) {
        throw new Error("Invalid SmartRecruiters pagination")
      }
      return total
    },
    normalize(row, slug) {
      const id = required(row.id, "id")
      const place = record(row.location ?? {})
      // The list API's ref points to JSON, not the public posting.
      const posting = "https://jobs.smartrecruiters.com/" + slug + "/" + encodeURIComponent(id)
      return {
        ...postingInfo(row.releasedDate, place.type ?? place.remote),
        externalId: id,
        title: required(row.name, "name"),
        ...locations([place.city ?? place.fullLocation], [place.country]),
        description: plainText(row.description),
        applyUrl: required(row.applyUrl ?? row.postingUrl ?? posting, "posting URL"),
      }
    },
  }, request)
}
