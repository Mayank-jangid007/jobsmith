export type AuthInput = { name?: string; email: string; password: string }

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

export function validEmail(email: string): boolean {
  return EMAIL_RE.test(normalizeEmail(email))
}

export function validateSignup(input: AuthInput): string | null {
  if (!input.name?.trim()) return "Name is required."
  if (input.name.trim().length > 80) return "Name is too long."
  if (!validEmail(input.email)) return "Enter a valid email address."
  if (input.password.length < 8) return "Password must be at least 8 characters."
  if (input.password.length > 128) return "Password is too long."
  return null
}

export function validateLogin(input: Omit<AuthInput, "name">): string | null {
  if (!validEmail(input.email)) return "Enter a valid email address."
  if (!input.password) return "Password is required."
  return null
}
