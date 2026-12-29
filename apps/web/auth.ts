import NextAuth from "next-auth"
import Google from "next-auth/providers/google"
import GitHub from "next-auth/providers/github"
import Credentials from "next-auth/providers/credentials"
import { DrizzleAdapter } from "@auth/drizzle-adapter"
import { eq } from "drizzle-orm"
import { getDb } from "./lib/db"
import { users } from "./lib/db/schema"
import { authorizePassword } from "./lib/auth/password"
import { recordVerifiedEmail, signInWithVerifiedEmail } from "./lib/auth/linking"

const db = getDb()
const adapter = db ? DrizzleAdapter(db) : undefined

async function sessionUserId(): Promise<string | undefined> {
  return (await auth())?.user?.id
}

const providers = [
  ...(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET ? [Google] : []),
  ...(process.env.AUTH_GITHUB_ID && process.env.AUTH_GITHUB_SECRET ? [GitHub] : []),
  Credentials({
    name: "Email and password",
    credentials: {
      email: { label: "Email", type: "email" },
      password: { label: "Password", type: "password" },
    },
    authorize(credentials) {
      return authorizePassword(credentials, async email => {
        const database = getDb()
        if (!database) return undefined
        const [user] = await database.select().from(users).where(eq(users.email, email)).limit(1)
        return user
      })
    },
  }),
]

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter,
  providers,
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  events: { signIn: recordVerifiedEmail(adapter) },
  callbacks: {
    signIn: signInWithVerifiedEmail(adapter, sessionUserId),
    jwt({ token, user }) {
      if (user?.id) token.id = user.id
      return token
    },
    session({ session, token }) {
      if (session.user && typeof token.id === "string") session.user.id = token.id
      return session
    },
  },
})

/** Session for rendering; never throws when auth env is not configured yet. */
export async function getSessionSafe() {
  try {
    return await auth()
  } catch {
    return null
  }
}

export const oauthProviders = {
  google: Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET),
  github: Boolean(process.env.AUTH_GITHUB_ID && process.env.AUTH_GITHUB_SECRET),
}
