import Link from "next/link"
import { snapshot } from "./snapshot"
import { HeadcountCredit } from "./credits"
import "./globals.css"

export const metadata = {
  title: "Jobsmith — Developer jobs in India",
  description: "Explore skill matches for fresher and junior developers on official company boards.",
}

export default function Layout({ children }: { children: React.ReactNode }) {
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
            <Link href="/#how" className="hidden text-neutral-400 hover:text-white sm:block">How it works</Link>
            <Link href="/#plans" className="text-neutral-400 hover:text-white">Plans</Link>
            <Link href="/jobs" className="secondary px-3 py-2">Jobs <span aria-hidden="true">↗</span></Link>
          </nav>
        </header>
        {children}
        {snapshot?.counts.headcount && <HeadcountCredit />}
      </body>
    </html>
  )
}
