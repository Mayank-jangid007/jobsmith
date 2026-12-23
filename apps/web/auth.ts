import NextAuth from "next-auth"
import Google from "next-auth/providers/google"
import GitHub from "next-auth/providers/github"
import Credentials from "next-auth/providers/credentials"
import { DrizzleAdapter } from "@auth/drizzle-adapter"
import { eq } from "drizzle-orm"
import { getDb } from "./lib/db"
import { users } from "./lib/db/schema"
import { normalizeEmail, validateLogin } from "./lib/auth/validation"
import { verifyPassword } from "./lib/auth/password"

const db = getDb()

const providers = [
  ...(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET ? [Google] : []),
  ...(process.env.AUTH_GITHUB_ID && process.env.AUTH_GITHUB_SECRET ? [GitHub] : []),
  Credentials({
    name: "Email and password",
    credentials: {
      email: { label: "Email", type: "email" },
      password: { label: "Password", type: "password" },
    },
    async authorize(credentials) {
      const email = typeof credentials?.email === "string" ? credentials.email : ""
      const password = typeof credentials?.password === "string" ? credentials.password : ""
      if (validateLogin({ email, password })) return null
      const database = getDb()
      if (!database) return null
      const [user] = await database
        .select()
        .from(users)
        .where(eq(users.email, normalizeEmail(email)))
        .limit(1)
      if (!user?.passwordHash) return null
      if (!(await verifyPassword(password, user.passwordHash))) return null
      return { id: user.id, name: user.name, email: user.email, image: user.image }
    },
  }),
]

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...(db ? { adapter: DrizzleAdapter(db) } : {}),
  providers,
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  callbacks: {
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
