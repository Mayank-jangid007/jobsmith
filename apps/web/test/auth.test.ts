import assert from "node:assert/strict"
import test from "node:test"
import { normalizeEmail, validateLogin, validateSignup } from "../lib/auth/validation.ts"
import { hashPassword, verifyPassword } from "../lib/auth/password.ts"

test("signup validation accepts a valid account and rejects bad input", () => {
  assert.equal(validateSignup({ name: "Mayank", email: " A@B.com ", password: "password123" }), null)
  assert.match(validateSignup({ name: "", email: "a@b.com", password: "password123" }) ?? "", /Name/)
  assert.match(validateSignup({ name: "M", email: "not-an-email", password: "password123" }) ?? "", /email/)
  assert.match(validateSignup({ name: "M", email: "a@b.com", password: "short" }) ?? "", /8 characters/)
})

test("login validation and email normalization", () => {
  assert.equal(normalizeEmail("  User@Example.COM "), "user@example.com")
  assert.equal(validateLogin({ email: "a@b.com", password: "x" }), null)
  assert.match(validateLogin({ email: "a@b.com", password: "" }) ?? "", /Password/)
})

test("passwords are bcrypt-hashed, never stored plain", async () => {
  const hash = await hashPassword("correct horse battery")
  assert.notEqual(hash, "correct horse battery")
  assert.match(hash, /^\$2[aby]\$/)
  assert.equal(await verifyPassword("correct horse battery", hash), true)
  assert.equal(await verifyPassword("wrong password", hash), false)
})
