"use server"

import { redirect } from "next/navigation"
import { eq } from "drizzle-orm"
import { signIn } from "../../auth"
import { getDb } from "../db"
import { users } from "../db/schema"
import { normalizeEmail, validateSignup } from "./validation"
import { hashPassword } from "./password"

export async function signUp(formData: FormData) {
  const name = String(formData.get("name") ?? "")
  const email = normalizeEmail(String(formData.get("email") ?? ""))
  const password = String(formData.get("password") ?? "")
  const error = validateSignup({ name, email, password })
  if (error) redirect(`/signup?error=${encodeURIComponent(error)}`)

  const db = getDb()
  if (!db) redirect(`/signup?error=${encodeURIComponent("Sign-up is not configured yet. Please try again later.")}`)

  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1)
  if (existing) redirect(`/signup?error=${encodeURIComponent("An account with this email already exists. Log in instead.")}`)

  await db.insert(users).values({ name: name.trim(), email, passwordHash: await hashPassword(password) })
  await signIn("credentials", { email, password, redirectTo: "/dashboard" })
}

export async function logIn(formData: FormData) {
  const email = normalizeEmail(String(formData.get("email") ?? ""))
  const password = String(formData.get("password") ?? "")
  try {
    await signIn("credentials", { email, password, redirectTo: "/dashboard" })
  } catch (error) {
    // signIn redirects on success; only credential failures land here.
    if (error instanceof Error && error.message.includes("NEXT_REDIRECT")) throw error
    redirect(`/login?error=${encodeURIComponent("Invalid email or password.")}`)
  }
}

export async function logInWith(provider: "google" | "github") {
  await signIn(provider, { redirectTo: "/dashboard" })
}
