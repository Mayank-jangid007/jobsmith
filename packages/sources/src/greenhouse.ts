import { connector, postingInfo, optionalText, plainText, record, required } from "./connector.ts"

export function greenhouse(request: typeof fetch = fetch) {
  return connector({
    source: "greenhouse",
    url: slug => "https://boards-api.greenhouse.io/v1/boards/" + slug + "/jobs?content=true",
    rows: body => record(body).jobs,
    normalize(row) {
      return {
        ...postingInfo(row.first_published, row.workplace_type),
        externalId: Number.isSafeInteger(row.id) ? String(row.id) : required(row.id, "id"),
        title: required(row.title, "title"),
        location: optionalText(record(row.location ?? {}).name),
        description: plainText(row.content),
        applyUrl: required(row.absolute_url, "absolute_url"),
      }
    },
  }, request)
}
