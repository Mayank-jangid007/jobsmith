import { connector, postingInfo, locations, plainText, record, required } from "./connector.ts"

export function workable(request: typeof fetch = fetch) {
  return connector({
    source: "workable",
    // The www accounts route redirects here. Keep automatic redirects disabled.
    url: slug => "https://apply.workable.com/api/v1/widget/accounts/" + slug + "?details=true",
    rows: body => record(body).jobs,
    normalize(row) {
      const place = typeof row.location === "string" ? { city: row.location } : record(row.location ?? {})
      const other = row.locations ?? []
      if (!Array.isArray(other)) throw new Error("Invalid job locations")
      const places = [place, row, ...other.map(record)]
      return {
        ...postingInfo(row.published_on ?? row.published_at,
          row.workplace_type ?? row.telecommuting ?? row.remote ?? place.remote),
        externalId: required(row.shortcode, "shortcode"),
        title: required(row.title, "title"),
        ...locations(places.flatMap(p => [p.city, p.region ?? p.state]),
          places.flatMap(p => [p.countryCode ?? p.country_code, p.country])),
        description: [row.description, row.requirements, row.benefits].map(plainText).filter(Boolean).join("\n"),
        applyUrl: required(row.application_url ?? row.url ?? row.shortlink, "application URL"),
      }
    },
  }, request)
}
