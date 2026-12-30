import { NextResponse } from "next/server"
import { currentUser } from "../../../../lib/paid/server"
import { buildExtensionZip } from "../../../../lib/paid/extension"
export const runtime = "nodejs"

// Owner-only download of the Jobsmith Autofill Chrome extension
// (Task 92): filled fields + resume on the official board origin,
// where its CAPTCHA runs and submit works. No remote code inside.
export async function GET() {
  const user = await currentUser()
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  return new NextResponse(new Uint8Array(buildExtensionZip()), { headers: {
    "content-type": "application/zip",
    "content-disposition": "attachment; filename=\"jobsmith-extension.zip\"",
    "cache-control": "private, no-store",
  } })
}
