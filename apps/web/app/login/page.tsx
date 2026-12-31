import Link from "next/link"
import { oauthProviders } from "../../auth"
import { logIn, logInWith } from "../../lib/auth/actions"

export const dynamic = "force-dynamic"

type LoginParams = { error?: string; link?: string; confirm?: string; next?: string }

export default async function Login({ searchParams }: { searchParams: Promise<LoginParams> }) {
  const { error, link, confirm, next } = await searchParams
  const nextField = next === "/profile" ? <input type="hidden" name="next" value="/profile" /> : null
  const pending = link ?? confirm
  const provider = pending === "google" ? "Google" : pending === "github" ? "GitHub" : null
  const returnToLink = link && provider && <input type="hidden" name="link" value={link} />
  const showGoogle = oauthProviders.google && link !== "google"
  const showGitHub = oauthProviders.github && link !== "github"
  return (
    <main className="wrap py-16">
      <div className="panel mx-auto max-w-md p-8">
        <h1 className="text-3xl font-semibold tracking-tight">Log in</h1>
        <p className="mt-2 text-sm text-neutral-400">
          {provider ? (link
            ? `To link ${provider}, first log in the way you originally signed up. Only continue if you created that account.`
            : `Choose Continue with ${provider} to link it to your account using the same email.`)
            : "Welcome back to Jobsmith."}
        </p>
        {error && <p className="mt-4 rounded-lg border border-red-900 bg-red-950 px-4 py-3 text-sm text-red-200">{error}</p>}
        <div className="mt-6 grid gap-3">
          {showGoogle && (
            <form action={logInWith.bind(null, "google")}>{returnToLink}{nextField}<button className="secondary w-full" type="submit">Continue with Google</button></form>
          )}
          {showGitHub && (
            <form action={logInWith.bind(null, "github")}>{returnToLink}{nextField}<button className="secondary w-full" type="submit">Continue with GitHub</button></form>
          )}
        </div>
        {(showGoogle || showGitHub) && (
          <p className="my-6 flex items-center gap-3 text-xs text-neutral-500"><span className="h-px flex-1 bg-neutral-800"/>or with email<span className="h-px flex-1 bg-neutral-800"/></p>
        )}
        <form action={logIn} className="grid gap-4">
          {returnToLink}{nextField}
          <label className="grid gap-1 text-sm">Email
            <input name="email" type="email" required autoComplete="email" className="rounded-lg border border-neutral-800 bg-black px-3 py-2.5"/>
          </label>
          <label className="grid gap-1 text-sm">Password
            <input name="password" type="password" required autoComplete="current-password" className="rounded-lg border border-neutral-800 bg-black px-3 py-2.5"/>
          </label>
          <button className="primary w-full" type="submit">Log in</button>
        </form>
        <p className="mt-6 text-sm text-neutral-400">New here? <Link href={next === "/profile" ? "/signup?next=/profile" : "/signup"} className="text-white underline">Create an account</Link></p>
      </div>
    </main>
  )
}
