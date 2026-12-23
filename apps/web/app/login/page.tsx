import Link from "next/link"
import { oauthProviders } from "../../auth"
import { logIn, logInWith } from "../../lib/auth/actions"

export const dynamic = "force-dynamic"

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams
  return (
    <main className="wrap py-16">
      <div className="panel mx-auto max-w-md p-8">
        <h1 className="text-3xl font-semibold tracking-tight">Log in</h1>
        <p className="mt-2 text-sm text-neutral-400">Welcome back to Jobsmith.</p>
        {error && <p className="mt-4 rounded-lg border border-red-900 bg-red-950 px-4 py-3 text-sm text-red-200">{error}</p>}
        <div className="mt-6 grid gap-3">
          {oauthProviders.google && (
            <form action={logInWith.bind(null, "google")}><button className="secondary w-full" type="submit">Continue with Google</button></form>
          )}
          {oauthProviders.github && (
            <form action={logInWith.bind(null, "github")}><button className="secondary w-full" type="submit">Continue with GitHub</button></form>
          )}
        </div>
        {(oauthProviders.google || oauthProviders.github) && (
          <p className="my-6 flex items-center gap-3 text-xs text-neutral-500"><span className="h-px flex-1 bg-neutral-800"/>or with email<span className="h-px flex-1 bg-neutral-800"/></p>
        )}
        <form action={logIn} className="grid gap-4">
          <label className="grid gap-1 text-sm">Email
            <input name="email" type="email" required autoComplete="email" className="rounded-lg border border-neutral-800 bg-black px-3 py-2.5"/>
          </label>
          <label className="grid gap-1 text-sm">Password
            <input name="password" type="password" required autoComplete="current-password" className="rounded-lg border border-neutral-800 bg-black px-3 py-2.5"/>
          </label>
          <button className="primary w-full" type="submit">Log in</button>
        </form>
        <p className="mt-6 text-sm text-neutral-400">New here? <Link href="/signup" className="text-white underline">Create an account</Link></p>
      </div>
    </main>
  )
}
