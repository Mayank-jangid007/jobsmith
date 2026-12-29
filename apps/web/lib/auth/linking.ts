import { normalizeEmail, validEmail } from "./validation.ts"

type Identity = { provider: string; providerAccountId: string }
type Account = Identity & { type: string; access_token?: string }
type SignIn = {
  account?: Account | null
  user: { id?: string; email?: string | null; emailVerified?: Date | null }
  profile?: { email?: unknown; email_verified?: unknown; hd?: unknown }
}
type Owner = { id: string; emailVerified: Date | null }
type Link = Identity & { type: "oidc" | "oauth"; userId: string }
type Store = {
  getUserByEmail?(email: string): PromiseLike<Owner | null> | Owner | null
  getUserByAccount?(identity: Identity): PromiseLike<Owner | null> | Owner | null
  linkAccount?(link: Link): unknown
  updateUser?(user: { id: string; emailVerified: Date }): unknown
}

function externalGoogleEmail(email: string, profile: SignIn["profile"]) {
  const hosted = typeof profile?.hd === "string" && profile.hd.trim() !== ""
  return !email.endsWith("@gmail.com") && !hosted
}

// The public /user profile and Auth.js's private-email fallback both lack proof.
async function githubVerified(email: string, token: string | undefined, request: typeof fetch) {
  if (!token) return false
  try {
    const response = await request("https://api.github.com/user/emails?per_page=100", {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" },
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000),
    })
    if (!response.ok) return false
    const rows: unknown = await response.json()
    return Array.isArray(rows) && rows.some(row =>
      row?.verified === true && typeof row.email === "string" && normalizeEmail(row.email) === email)
  } catch {
    return false
  }
}

export function signInWithVerifiedEmail(
  store: Store | undefined,
  sessionUserId: () => Promise<string | undefined>,
  request = fetch,
) {
  return async ({ account, user, profile }: SignIn): Promise<boolean | string> => {
    if (account?.type === "credentials") return account.provider === "credentials"
    if (!account?.providerAccountId || !store?.getUserByEmail || !store.getUserByAccount || !store.linkAccount) return false
    const { provider, providerAccountId, type } = account
    if (typeof profile?.email !== "string" || !validEmail(profile.email)) return false
    const email = normalizeEmail(profile.email)
    if (!user.email || normalizeEmail(user.email) !== email) return false
    if (provider === "google" && type === "oidc") {
      if (profile.email_verified !== true) return false
    } else if (provider === "github" && type === "oauth") {
      if (!await githubVerified(email, account.access_token, request)) return false
    } else return false

    const identity = { provider, providerAccountId }
    const [owner, linked, sessionId] = await Promise.all([
      store.getUserByEmail(email), store.getUserByAccount(identity), sessionUserId(),
    ])
    // Auth.js otherwise links a new identity to whichever session is open.
    if (sessionId && sessionId !== owner?.id) return "/login?error=Sign+out+before+switching+accounts."
    if (linked) return linked.id === owner?.id
    if (!owner) return true // Auth.js creates and links a new user.

    // Password registration and legacy OAuth rows have no email proof. Google
    // also cannot attest to continued ownership of a third-party mailbox.
    const externalGoogle = provider === "google" && externalGoogleEmail(email, profile)
    if (!sessionId && (!owner.emailVerified || externalGoogle)) return `/login?link=${provider}`

    // Auth.js looks up the identity again after signIn. Keep its default
    // refusal to merge by email, including if another signup races this one.
    await store.linkAccount({ ...identity, type, userId: owner.id })
    return true
  }
}

// Only the success event runs after Auth.js has resolved the final user ID.
export function recordVerifiedEmail(store: Store | undefined) {
  return async ({ user, account, profile }: SignIn) => {
    if (!user.id || !user.email || user.emailVerified || typeof profile?.email !== "string") return
    const email = normalizeEmail(profile.email)
    if (normalizeEmail(user.email) !== email) return
    if (account?.provider === "google") {
      if (profile.email_verified !== true || externalGoogleEmail(email, profile)) return
    } else if (account?.provider !== "github") {
      return
    }
    await store?.updateUser?.({ id: user.id, emailVerified: new Date() })
  }
}
