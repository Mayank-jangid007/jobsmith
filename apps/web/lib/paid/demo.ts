import { demoPaymentReady } from "./readiness.ts"

export async function demoCheckout(request: Request, dependencies: {
  currentUser: () => Promise<{ id: string } | null>
  activateDemo: (id: string) => Promise<Date | null>
}, env: Partial<NodeJS.ProcessEnv> = process.env) {
  const { currentUser, activateDemo } = dependencies
  if (!demoPaymentReady(env)) return Response.json({ error: "Demo payment (test mode) is disabled." }, { status: 403 })
  const user = await currentUser()
  if (!user) return Response.json({ error: "Sign in first" }, { status: 401 })
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json" ||
      (await request.json().catch(() => null))?.confirmDemo !== true) {
    return Response.json({ error: "Confirm demo payment (test mode)." }, { status: 400 })
  }
  try {
    const currentPeriodEnd = await activateDemo(user.id)
    if (!currentPeriodEnd) return Response.json({ error: "Paid is already active or demo payment is unavailable." }, { status: 409 })
    return Response.json({ mode: "demo", amountCharged: 0, plan: "paid", currentPeriodEnd })
  } catch {
    return Response.json({ error: "Could not activate demo access. Try again later." }, { status: 503 })
  }
}
