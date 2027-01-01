import postgres from "postgres"

// Same TLS policy as core storage. Never let an invalid URL fall through
// to the driver's implicit local database or environment defaults.
export function ruleDatabase(url: string, connectTimeout: number) {
  const target = URL.parse(url)
  if (!target?.hostname || !["postgres:", "postgresql:"].includes(target.protocol))
    throw new Error("Invalid DATABASE_URL")
  return postgres(url, {
    max: 1, prepare: false, fetch_types: false, connect_timeout: connectTimeout,
    ...(target.hostname.endsWith(".neon.tech") && { ssl: "verify-full" as const }),
    onnotice: () => {},
  })
}
