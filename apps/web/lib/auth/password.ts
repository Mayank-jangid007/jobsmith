import bcrypt from "bcryptjs"
import { normalizeEmail, validateLogin } from "./validation.ts"

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12)
}

export function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash)
}

type PasswordUser = {
  id: string
  name: string | null
  email: string | null
  image: string | null
  passwordHash: string | null
}

export async function authorizePassword(
  credentials: { email?: unknown; password?: unknown },
  findUser: (email: string) => Promise<PasswordUser | undefined>,
) {
  const email = typeof credentials.email === "string" ? normalizeEmail(credentials.email) : ""
  const password = typeof credentials.password === "string" ? credentials.password : ""
  if (validateLogin({ email, password })) return null
  const user = await findUser(email)
  if (!user?.passwordHash || !(await verifyPassword(password, user.passwordHash))) return null
  return { id: user.id, name: user.name, email: user.email, image: user.image }
}
