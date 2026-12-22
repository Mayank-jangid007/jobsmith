import { connector, postingInfo, locations, plainText, record, required } from "./connector.ts"

export function recruitee(request: typeof fetch = fetch) {
  return connector({
    source: "recruitee",
    url(slug) {
      if (!/^[a-z0-9-]+$/i.test(slug)) throw new Error("Invalid Recruitee subdomain")
      return "https://" + slug + ".recruitee.com/api/offers"
    },
    rows: body => record(body).offers,
    normalize(row) {
      const other = row.locations ?? []
      if (!Array.isArray(other)) throw new Error("Invalid offer locations")
      const places = [row, ...other.map(record)]
      return {
        ...postingInfo(row.published_at ?? row.published_on, row.workplace_type ?? (row.hybrid ? "hybrid" : row.remote)),
        externalId: Number.isSafeInteger(row.id) ? String(row.id) : required(row.id, "id"),
        title: required(row.title, "title"),
        ...locations(places.map(place => place.city ?? place.location),
          places.map(place => place.country_code ?? place.country)),
        description: [row.description, row.requirements].map(plainText).filter(Boolean).join("\n"),
        applyUrl: required(row.careers_apply_url ?? row.careers_url, "careers URL"),
      }
    },
  }, request)
}
