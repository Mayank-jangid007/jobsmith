import Link from "next/link"
import { oauthProviders } from "../../auth"
import { logInWith, signUp } from "../../lib/auth/actions"

export const dynamic = "force-dynamic"

export default async function Signup({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const { error, next } = await searchParams
  const nextField = next === "/profile" ? <input type="hidden" name="next" value="/profile" /> : null
  return (
    <main className="wrap py-16">
      <div className="panel mx-auto max-w-md p-8">
        <h1 className="text-3xl font-semibold tracking-tight">Create your account</h1>
        <p className="mt-2 text-sm text-neutral-400">Free plan shows jobs matched to your resume.</p>
        {error && <p className="mt-4 rounded-lg border border-red-900 bg-red-950 px-4 py-3 text-sm text-red-200">{error}</p>}
        <div className="mt-6 grid gap-3">
          {oauthProviders.google && (
            <form action={logInWith.bind(null, "google")}>{nextField}<button className="secondary w-full" type="submit">Continue with Google</button></form>
          )}
          {oauthProviders.github && (
            <form action={logInWith.bind(null, "github")}>{nextField}<button className="secondary w-full" type="submit">Continue with GitHub</button></form>
          )}
        </div>
        {(oauthProviders.google || oauthProviders.github) && (
          <p className="my-6 flex items-center gap-3 text-xs text-neutral-500"><span className="h-px flex-1 bg-neutral-800"/>or with email<span className="h-px flex-1 bg-neutral-800"/></p>
        )}
        <form action={signUp} className="grid gap-4">{nextField}
          <label className="grid gap-1 text-sm">Name
            <input name="name" required autoComplete="name" className="rounded-lg border border-neutral-800 bg-black px-3 py-2.5"/>
          </label>
          <label className="grid gap-1 text-sm">Email
            <input name="email" type="email" required autoComplete="email" className="rounded-lg border border-neutral-800 bg-black px-3 py-2.5"/>
          </label>
          <label className="grid gap-1 text-sm">Password
            <input name="password" type="password" required minLength={8} autoComplete="new-password" className="rounded-lg border border-neutral-800 bg-black px-3 py-2.5"/>
            <span className="text-xs text-neutral-500">At least 8 characters.</span>
          </label>
          <button className="primary w-full" type="submit">Sign up</button>
        </form>
        <p className="mt-6 text-sm text-neutral-400">Already have an account? <Link href={next === "/profile" ? "/login?next=/profile" : "/login"} className="text-white underline">Log in</Link></p>
      </div>
    </main>
  )
}
