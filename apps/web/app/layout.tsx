import Link from "next/link"
import { snapshot } from "./snapshot"
import { HeadcountCredit } from "./credits"
import { getSessionSafe, signOut } from "../auth"
import "./globals.css"

export const metadata = {
  title: "Jobsmith — Developer jobs in India",
  description: "Explore skill matches for fresher and junior developers on official company boards.",
}

export default async function Layout({ children }: { children: React.ReactNode }) {
  const session = await getSessionSafe()
  return (
    <html lang="en">
      <body>
        <header className="border-b border-neutral-800">
          <nav className="wrap flex h-18 items-center gap-5 sm:gap-8 text-sm">
            <Link href="/" className="mr-auto flex items-center gap-2 text-xl font-semibold tracking-tight">
              <svg width="29" height="29" viewBox="0 0 30 30" fill="currentColor" aria-hidden="true">
                <path d="M1 9 15 2l14 7-14 7zM1 15l3.5-1.75L15 18.5l10.5-5.25L29 15l-14 7zM1 21l3.5-1.75L15 24.5l10.5-5.25L29 21l-14 7z"/>
              </svg>
              Jobsmith
            </Link>
            <Link href="/profile" className="hidden text-neutral-400 hover:text-white sm:block">Profile</Link>
            <Link href="/#how" className="hidden text-neutral-400 hover:text-white lg:block">How it works</Link>
            <Link href="/#plans" className="text-neutral-400 hover:text-white">Plans</Link>
            <Link href="/jobs" className="secondary px-3 py-2">Jobs <span aria-hidden="true">↗</span></Link>
            {session?.user ? (
              <>
                <Link href="/dashboard" className="flex items-center gap-2 text-neutral-300 hover:text-white">
                  {session.user.image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={session.user.image} alt="" width={24} height={24} className="rounded-full" />
                  )}
                  <span className="hidden max-w-32 truncate sm:block">{session.user.name ?? session.user.email}</span>
                </Link>
                <form action={async () => { "use server"; await signOut({ redirectTo: "/" }) }}>
                  <button className="text-neutral-400 hover:text-white" type="submit">Log out</button>
                </form>
              </>
            ) : (
              <>
                <Link href="/login" className="text-neutral-400 hover:text-white">Log in</Link>
                <Link href="/signup" className="primary px-3 py-2">Sign up</Link>
              </>
            )}
          </nav>
        </header>
        {children}
        <footer className="border-t border-neutral-800 py-10 text-sm text-neutral-500">
          <div className="wrap flex flex-wrap gap-x-6 gap-y-3">
            <span className="mr-auto text-neutral-300">Jobsmith — official-board jobs for India&apos;s junior developers.</span>
            <Link className="hover:text-white" href="/jobs">Jobs</Link>
            <Link className="hover:text-white" href="/profile">Profile</Link>
            <Link className="hover:text-white" href="/privacy">Privacy</Link>
            <Link className="hover:text-white" href="/terms">Terms</Link>
          </div>
        </footer>
        {snapshot?.counts.headcount && <HeadcountCredit />}
      </body>
    </html>
  )
}
