import { NextResponse } from "next/server"
import { eq, sql } from "drizzle-orm"
import { getSessionSafe } from "../../../auth"
import { getDb } from "../../../lib/db"
import { profiles, users } from "../../../lib/db/schema"
import { sanitizeProfile } from "../../../lib/profile/profile"

export const runtime = "nodejs"

type Db = NonNullable<ReturnType<typeof getDb>>

// Live Neon was provisioned by hand and may be missing columns the Drizzle
// schema expects (resumeData / resumeMediaType were added in migration 0002,
// which is not run automatically on deploy). Create/alter idempotently before
// every read/write so profile storage self-heals instead of failing with a
// masked "migration is pending" error.
async function ensureProfileStorage(db: Db) {
  // Each heal step is independent: one failing DDL must never block the save.
  const step = async (q: ReturnType<typeof sql>) => { try { await db.execute(q) } catch (e) { console.error("[profile] heal step failed:", e) } }
  await step(sql`
    CREATE TABLE IF NOT EXISTS "profile" (
      "userId" text PRIMARY KEY NOT NULL REFERENCES "user"("id") ON DELETE cascade,
      "name" text, "headline" text, "email" text, "phone" text, "location" text,
      "yearsExperience" real,
      "skills" jsonb NOT NULL DEFAULT '[]'::jsonb,
      "links" jsonb NOT NULL DEFAULT '[]'::jsonb,
      "summary" text, "education" text,
      "targetRoles" jsonb NOT NULL DEFAULT '[]'::jsonb,
      "preferredCities" jsonb NOT NULL DEFAULT '[]'::jsonb,
      "workMode" text, "expectedCtc" text, "availability" text,
      "workAuthorization" text, "sponsorshipRequired" text,
      "willingToRelocate" text, "passportStatus" text, "passportExpiry" text, "noticePeriod" text, "currentCtc" text,
      "gender" text, "disabilityStatus" text, "veteranStatus" text,
      "resumeFileName" text, "resumeText" text,
      "resumeData" text, "resumeMediaType" text,
      "createdAt" timestamp DEFAULT now(), "updatedAt" timestamp DEFAULT now()
    )`)
  await step(sql`
    ALTER TABLE "profile"
      ADD COLUMN IF NOT EXISTS "name" text,
      ADD COLUMN IF NOT EXISTS "headline" text,
      ADD COLUMN IF NOT EXISTS "email" text,
      ADD COLUMN IF NOT EXISTS "phone" text,
      ADD COLUMN IF NOT EXISTS "location" text,
      ADD COLUMN IF NOT EXISTS "yearsExperience" real,
      ADD COLUMN IF NOT EXISTS "skills" jsonb NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS "links" jsonb NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS "summary" text,
      ADD COLUMN IF NOT EXISTS "education" text,
      ADD COLUMN IF NOT EXISTS "targetRoles" jsonb NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS "preferredCities" jsonb NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS "workMode" text,
      ADD COLUMN IF NOT EXISTS "expectedCtc" text,
      ADD COLUMN IF NOT EXISTS "availability" text,
      ADD COLUMN IF NOT EXISTS "workAuthorization" text,
      ADD COLUMN IF NOT EXISTS "sponsorshipRequired" text,
      ADD COLUMN IF NOT EXISTS "willingToRelocate" text,
      ADD COLUMN IF NOT EXISTS "passportStatus" text,
      ADD COLUMN IF NOT EXISTS "passportExpiry" text,
      ADD COLUMN IF NOT EXISTS "noticePeriod" text,
      ADD COLUMN IF NOT EXISTS "currentCtc" text,
      ADD COLUMN IF NOT EXISTS "gender" text,
      ADD COLUMN IF NOT EXISTS "disabilityStatus" text,
      ADD COLUMN IF NOT EXISTS "veteranStatus" text,
      ADD COLUMN IF NOT EXISTS "resumeFileName" text,
      ADD COLUMN IF NOT EXISTS "resumeText" text,
      ADD COLUMN IF NOT EXISTS "resumeData" text,
      ADD COLUMN IF NOT EXISTS "resumeMediaType" text,
      ADD COLUMN IF NOT EXISTS "createdAt" timestamp DEFAULT now(),
      ADD COLUMN IF NOT EXISTS "updatedAt" timestamp DEFAULT now()`)
  // Hand-provisioned table may differ deeper: extra NOT NULL columns with no
  // default (e.g. an "id" PK), wrong column types, or no unique constraint on
  // userId (which makes ON CONFLICT ("userId") fail with 42P10). Heal all three.
  await step(sql`
    DO $heal$
    DECLARE col record;
    BEGIN
      FOR col IN
        SELECT column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'profile'
          AND is_nullable = 'NO' AND column_default IS NULL
          AND column_name NOT IN ('userId','skills','links','targetRoles','preferredCities')
          AND column_name NOT IN (SELECT a.attname FROM pg_index i JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=ANY(i.indkey) WHERE i.indrelid='"profile"'::regclass AND i.indisprimary)
      LOOP
        EXECUTE format('ALTER TABLE "profile" ALTER COLUMN %I DROP NOT NULL', col.column_name);
      END LOOP;
      FOR col IN
        SELECT column_name, data_type FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'profile'
      LOOP
        IF col.column_name IN ('skills','links','targetRoles','preferredCities')
           AND col.data_type <> 'jsonb' THEN
          BEGIN
            EXECUTE format('ALTER TABLE "profile" ALTER COLUMN %I TYPE jsonb USING ''[]''::jsonb', col.column_name);
          EXCEPTION WHEN others THEN NULL;
          END;
        ELSIF col.column_name = 'yearsExperience'
           AND col.data_type NOT IN ('real','double precision','numeric','integer','bigint') THEN
          BEGIN
            EXECUTE 'ALTER TABLE "profile" ALTER COLUMN "yearsExperience" TYPE real USING NULL::real';
          EXCEPTION WHEN others THEN NULL;
          END;
        END IF;
      END LOOP;
      BEGIN
        CREATE UNIQUE INDEX IF NOT EXISTS "profile_userId_unique" ON "profile" ("userId");
      EXCEPTION WHEN others THEN NULL;
      END;
    END $heal$`)
}

// Resolve to a user row that actually exists, so the profile FK cannot fail:
// prefer the row matching the session email, otherwise create the row for the
// session id (OAuth/JWT sessions can carry an id with no matching row).
async function resolveUserId(db: Db): Promise<string | null> {
  try { await db.execute(sql`ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "name" text, ADD COLUMN IF NOT EXISTS "email" text`) } catch {}
  const session = await getSessionSafe()
  if (!session?.user) return null
  const email = session.user.email ?? null
  if (email) {
    const [byEmail] = await db.select({ id: users.id }).from(users)
      .where(eq(users.email, email)).limit(1)
    if (byEmail) return byEmail.id
  }
  if (!session.user.id) return null
  await db.insert(users)
    .values({ id: session.user.id, email, name: session.user.name ?? null })
    .onConflictDoNothing()
  const [byId] = await db.select({ id: users.id }).from(users)
    .where(eq(users.id, session.user.id)).limit(1)
  if (byId) return byId.id
  if (email) {
    const [byEmail] = await db.select({ id: users.id }).from(users)
      .where(eq(users.email, email)).limit(1)
    return byEmail?.id ?? null
  }
  return null
}

function errorDetail(error: unknown) {
  const err = error as { code?: string; message?: string; cause?: { code?: string; message?: string } }
  const code = err?.code ?? err?.cause?.code ?? "unknown"
  const message = (err?.cause?.message ?? err?.message ?? String(error)).slice(0, 300)
  return `${code}: ${message}`
}

export async function GET() {
  const db = getDb()
  if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  try {
    const userId = await resolveUserId(db)
    if (!userId) return NextResponse.json({ error: "Sign in to load your saved profile" }, { status: 401 })
    await ensureProfileStorage(db)
    const [profile] = await db.select().from(profiles).where(eq(profiles.userId, userId)).limit(1)
    const safe = profile ? sanitizeProfile(profile) : null
    if (safe) delete safe.resumeData
    return NextResponse.json({ profile: safe })
  } catch (error) {
    console.error("[profile] GET failed:", error)
    return NextResponse.json(
      { error: "Profile storage failed", detail: errorDetail(error) }, { status: 503 })
  }
}

export async function POST(request: Request) {
  const db = getDb()
  if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  const profile = sanitizeProfile(await request.json().catch(() => null))
  try {
    const userId = await resolveUserId(db)
    if (!userId) return NextResponse.json({ error: "Sign in to save your profile" }, { status: 401 })
    await ensureProfileStorage(db)
    const [existing] = await db.select().from(profiles)
      .where(eq(profiles.userId, userId)).limit(1)
    // Re-sanitize merged values: stored rows may hold NUL bytes / raw binary
    // from before this fix, which Postgres rejects with 22021.
    const merged = sanitizeProfile({
      ...profile,
      resumeFileName: profile.resumeFileName || existing?.resumeFileName || "",
      resumeText: profile.resumeText || existing?.resumeText || "",
      resumeData: profile.resumeData ?? existing?.resumeData ?? undefined,
      resumeMediaType: profile.resumeMediaType ?? existing?.resumeMediaType ?? undefined,
    })
    const values = {
      userId,
      ...merged,
      resumeData: merged.resumeData ?? null,
      resumeMediaType: merged.resumeMediaType ?? null,
      updatedAt: new Date(),
    }
    try {
      await db.insert(profiles).values(values)
        .onConflictDoUpdate({ target: profiles.userId, set: values })
    } catch (upsertError) {
      // Fallback if the live table has no usable unique constraint on userId:
      // plain update-or-insert, which needs no ON CONFLICT target.
      console.error("[profile] upsert failed, retrying plain:", upsertError)
      const updated = await db.update(profiles).set(values)
        .where(eq(profiles.userId, userId)).returning({ userId: profiles.userId })
      if (!updated.length) await db.insert(profiles).values(values)
    }
    const safe = { ...profile }
    delete safe.resumeData
    return NextResponse.json({ ok: true, profile: safe, resumeStored: Boolean(values.resumeData) })
  } catch (error) {
    console.error("[profile] POST failed:", error)
    return NextResponse.json(
      { error: "Profile storage failed", detail: errorDetail(error) }, { status: 503 })
  }
}
