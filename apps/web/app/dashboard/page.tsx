import Link from "next/link"
import { redirect } from "next/navigation"
import { getSessionSafe } from "../../auth"
import { BasicPanel } from "./basic-panel"
import { DigestToggle } from "./digest-toggle"

export const dynamic = "force-dynamic"

export default async function Dashboard() {
  const session = await getSessionSafe()
  if (!session?.user) redirect("/login")
  return (
    <main className="wrap py-16">
      <p className="label">Dashboard</p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight">
        {session.user.name ? `Hello, ${session.user.name}` : "Hello"}
      </h1>
      <p className="mt-3 max-w-xl leading-7 text-neutral-400">
        You are signed in as {session.user.email}. Upload your resume or update your profile to see fresher and junior roles matched to your skills.
      </p>
      <div className="mt-8 flex flex-wrap gap-4">
        <Link href="/profile" className="primary px-5 py-3">Resume &amp; profile</Link>
        <Link href="/jobs" className="secondary px-5 py-3">Browse matched jobs</Link>
        <Link href="/#plans" className="secondary px-5 py-3">Compare plans</Link>
      </div>
      <DigestToggle />
      <BasicPanel />
    </main>
  )
}
