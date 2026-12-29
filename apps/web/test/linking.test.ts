import assert from "node:assert/strict"
import test from "node:test"
import { recordVerifiedEmail, signInWithVerifiedEmail } from "../lib/auth/linking.ts"
import { authorizePassword, hashPassword } from "../lib/auth/password.ts"

const email = "dev@gmail.com"
const google = {
  account: { provider: "google", providerAccountId: "g-1", type: "oidc" },
  profile: { email: "Dev@Gmail.com", email_verified: true }, user: { email },
}
const github = {
  account: { provider: "github", providerAccountId: "123", type: "oauth", access_token: "fixture" },
  profile: { email }, user: { email },
}
const credentials = { provider: "credentials", providerAccountId: "local", type: "credentials" }

function fixture(request: typeof fetch = async () => Response.json([{ email: "DEV@gmail.com", verified: true }]), address = email) {
  const owner = { id: "local", email: address, emailVerified: null as Date | null }
  const links = new Map<string, string>()
  let session: string | undefined
  const store = {
    getUserByEmail: (address: string) => address === owner.email ? owner : null,
    getUserByAccount({ provider, providerAccountId }: { provider: string; providerAccountId: string }) {
      const id = links.get(`${provider}:${providerAccountId}`)
      return id ? { ...owner, id } : null
    },
    linkAccount(link: { provider: string; providerAccountId: string; userId: string }) {
      const key = `${link.provider}:${link.providerAccountId}`
      assert.equal(links.has(key), false)
      links.set(key, link.userId)
    },
    updateUser(user: { id: string; emailVerified: Date }) {
      assert.equal(user.id, owner.id)
      owner.emailVerified = user.emailVerified
    },
  }
  return {
    owner, links, store, setSession(id?: string) { session = id },
    signIn: signInWithVerifiedEmail(store, async () => session, request),
    success: recordVerifiedEmail(store),
  }
}

for (const [first, second] of [[google, github], [github, google]] as const) {
  test(`${first.account.provider} then ${second.account.provider} use one verified user across signed-out logins`, async () => {
    const f = fixture()
    // Simulate the original provider's existing Auth.js account before verification was recorded.
    f.store.linkAccount({ ...first.account, userId: f.owner.id })
    assert.equal(await f.signIn(second), `/login?link=${second.account.provider}`)
    assert.equal(f.links.size, 1)
    assert.equal(await f.signIn(first), true)
    await f.success({ ...first, user: f.owner })
    assert.ok(f.owner.emailVerified instanceof Date)
    assert.equal(await f.signIn(second), true)
    assert.equal(await f.signIn(second), true)
    assert.deepEqual([...f.links.values()], ["local", "local"])
    assert.equal(await authorizePassword({ email, password: "guess" }, async () =>
      ({ ...f.owner, passwordHash: null, image: null, name: null })), null)
  })
}

test("email/password must prove the original account before Google and GitHub can share it", async () => {
  const f = fixture()
  const password = "fixture password"
  const row = { ...f.owner, passwordHash: await hashPassword(password), name: "Dev", image: null }
  const lookup = async (address: string) => address === email ? row : undefined
  assert.equal(await f.signIn(google), "/login?link=google")
  assert.equal(await f.signIn(github), "/login?link=github")
  assert.equal(f.links.size, 0)
  assert.equal(await authorizePassword({ email, password: "wrong" }, lookup), null)
  const user = await authorizePassword({ email: " DEV@gmail.com ", password }, lookup)
  assert.ok(user)
  assert.equal(await f.signIn({ account: credentials, user }), true)
  await f.success({ account: credentials, user })
  assert.equal(f.owner.emailVerified, null)
  f.setSession(user.id)
  assert.equal(await f.signIn(google), true)
  await f.success({ ...google, user: f.owner })
  f.setSession()
  assert.equal(await f.signIn(github), true)
  assert.equal(await f.signIn(google), true)
  assert.deepEqual([...f.links.values()], [user.id, user.id])
  assert.deepEqual(await authorizePassword({ email, password }, lookup), user)
})

test("Google needs a strict verified claim on the same valid email, even while signed in", async () => {
  const f = fixture()
  f.setSession(f.owner.id)
  for (const email_verified of [false, undefined, "true", 1]) {
    assert.equal(await f.signIn({ ...google, profile: { email, email_verified } }), false)
  }
  for (const address of ["", undefined, "invalid", "other@gmail.com"]) {
    assert.equal(await f.signIn({ ...google, profile: { email: address, email_verified: true } }), false)
  }
  assert.equal(f.links.size, 0)
})

test("GitHub checks the exact verified address with the OAuth token, including private addresses", async () => {
  const f = fixture(async (url, init) => {
    assert.equal(url, "https://api.github.com/user/emails?per_page=100")
    assert.equal(new Headers(init?.headers).get("Authorization"), "Bearer fixture")
    assert.equal(init?.redirect, "error")
    return Response.json([{ email: "other@example.com", verified: false }, { email, verified: true, visibility: "private" }])
  })
  f.setSession(f.owner.id)
  assert.equal(await f.signIn(github), true)
  assert.equal(f.links.get("github:123"), f.owner.id)
})

test("GitHub fails closed on missing proof, mismatches, network errors and malformed responses", async () => {
  const requests: (typeof fetch)[] = [
    async () => Response.json([{ email, verified: false }, { email: "other@example.com", verified: true }]),
    async () => Response.json([{ email, verified: "true" }]),
    async () => Response.json({ email, verified: true }),
    async () => Response.json([{ email, verified: true }], { status: 403 }),
    async () => new Response("invalid"),
    async () => { throw new Error("offline") },
  ]
  for (const request of requests) {
    const f = fixture(request)
    f.owner.emailVerified = new Date()
    assert.equal(await f.signIn(github), false)
    assert.equal(f.links.size, 0)
  }
  assert.equal(await fixture().signIn({ ...github, account: { ...github.account, access_token: undefined } }), false)
})

test("a different session, a conflicting provider ID or an unknown provider cannot gain a link", async () => {
  const f = fixture()
  f.owner.emailVerified = new Date()
  f.setSession("other")
  assert.match(String(await f.signIn(google)), /^\/login\?error=/)
  f.setSession()
  f.links.set("google:g-1", "other")
  assert.equal(await f.signIn(google), false)
  assert.equal(await f.signIn({ ...google, account: { ...google.account, provider: "unknown" } }), false)
  assert.deepEqual([...f.links], [["google:g-1", "other"]])
})

test("a new verified address goes through Auth.js registration without an existing link", async () => {
  const f = fixture()
  const address = "new@gmail.com"
  assert.equal(await f.signIn({ ...google, user: { email: address }, profile: { email: address, email_verified: true } }), true)
  assert.equal(f.links.size, 0)
})

test("Google Workspace can link directly, while a third-party Google mailbox requires the original session", async () => {
  const address = "dev@example.com"
  const f = fixture(undefined, address)
  const login = { ...google, user: f.owner, profile: { email: address, email_verified: true } }
  await f.success(login)
  assert.equal(f.owner.emailVerified, null)
  f.owner.emailVerified = new Date()
  assert.equal(await f.signIn(login), "/login?link=google")
  assert.equal(f.links.size, 0)
  assert.equal(await f.signIn({ ...login, profile: { ...login.profile, hd: "example.com" } }), true)
  assert.equal(f.links.get("google:g-1"), f.owner.id)
})

test("GitHub can be the first OAuth link to an authenticated password account", async () => {
  const f = fixture()
  f.setSession(f.owner.id)
  assert.equal(await f.signIn(github), true)
  await f.success({ ...github, user: f.owner })
  f.setSession()
  assert.equal(await f.signIn(google), true)
  assert.deepEqual([...f.links.values()], [f.owner.id, f.owner.id])
})
