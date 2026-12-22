import { connector, postingInfo, locations, optionalText, plainText, record, required } from "./connector.ts"

export function lever(request: typeof fetch = fetch) {
  return connector({
    source: "lever",
    url: slug => "https://api.lever.co/v0/postings/" + slug + "?mode=json",
    rows: body => body,
    normalize(row) {
      const categories = record(row.categories ?? {})
      const others = categories.allLocations ?? []
      const lists = row.lists ?? []
      if (!Array.isArray(others) || !Array.isArray(lists)) {
        throw new Error("Invalid allLocations or lists")
      }
      const sections = [
        optionalText(row.descriptionPlain) || plainText(row.description),
        ...lists.map(list => plainText(record(list).content)),
        optionalText(row.additionalPlain),
      ]
      return {
        ...postingInfo(row.createdAt, row.workplaceType),
        externalId: required(row.id, "id"),
        title: required(row.text, "text"),
        ...locations([categories.location, ...others], [row.country]),
        description: sections.join("\n").trim(),
        applyUrl: required(row.applyUrl, "applyUrl"),
      }
    },
  }, request)
}
