import { NextResponse } from "next/server"
import { eq } from "drizzle-orm"
import { currentUser, profiles } from "../../../../lib/paid/server"
import { getDb } from "../../../../lib/db"
import { resumeDownload } from "../../../../lib/paid/prefill"
export const runtime = "nodejs"

// Owner-only download of the exact saved resume, so the user can upload
// it on the prefilled official form (a file cannot travel in a URL).
export async function GET() {
  const user = await currentUser()
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  const db = getDb()
  if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  const [profile] = await db.select({ resumeFileName: profiles.resumeFileName,
    resumeData: profiles.resumeData, resumeMediaType: profiles.resumeMediaType })
    .from(profiles).where(eq(profiles.userId, user.id)).limit(1)
  const file = profile && resumeDownload(profile)
  if (!file) return NextResponse.json(
    { error: "No saved resume on your profile. Upload it on the official form." },
    { status: 404 })
  return new NextResponse(new Uint8Array(file.bytes), { headers: {
    "content-type": file.mediaType,
    "content-disposition": `attachment; filename="${file.fileName}"`,
    "cache-control": "private, no-store",
  } })
}
