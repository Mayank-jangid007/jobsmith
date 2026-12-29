export function queueReady(env: Partial<NodeJS.ProcessEnv> = process.env) {
  return env.AGENT_QUEUE_ENABLED === "true" && Boolean(env.AGENT_WORKER_SECRET?.trim())
}

export function checkoutReady(env: Partial<NodeJS.ProcessEnv> = process.env) {
  return queueReady(env) && env.RAZORPAY_KYC_APPROVED === "true" &&
    Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET && env.RAZORPAY_WEBHOOK_SECRET)
}

// While KYC is pending, an explicitly enabled queue can offer zero-charge
// access. KYC approval always retires demo access, even before keys arrive.
export function demoPaymentReady(env: Partial<NodeJS.ProcessEnv> = process.env) {
  return queueReady(env) && env.RAZORPAY_KYC_APPROVED !== "true" &&
    (env.DEMO_PAYMENT_ENABLED ?? "true") === "true"
}

export function checkoutMode(env: Partial<NodeJS.ProcessEnv> = process.env) {
  if (demoPaymentReady(env)) return "demo"
  return checkoutReady(env) ? "razorpay" : "unavailable"
}
