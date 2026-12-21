import { connector, locations, plainText, record, required } from "./connector.ts"

export function workable(request: typeof fetch = fetch) {
  return connector({
    source: "workable",
    // The www accounts route redirects here. Keep automatic redirects disabled.
    url: slug => "https://apply.workable.com/api/v1/widget/accounts/" + slug + "?details=true",
    rows: body => record(body).jobs,
    normalize(row) {
      const place = typeof row.location === "string" ? { city: row.location } : record(row.location ?? {})
      return {
        externalId: required(row.shortcode, "shortcode"),
        title: required(row.title, "title"),
        ...locations([place.city, place.region], [place.countryCode, place.country]),
        description: [row.description, row.requirements, row.benefits].map(plainText).filter(Boolean).join("\n"),
        applyUrl: required(row.application_url ?? row.url ?? row.shortlink, "application URL"),
      }
    },
  }, request)
}
