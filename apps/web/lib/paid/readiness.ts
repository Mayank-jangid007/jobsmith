export function queueReady(env: Partial<NodeJS.ProcessEnv> = process.env) {
  return env.AGENT_QUEUE_ENABLED === "true" && Boolean(env.AGENT_WORKER_SECRET?.trim())
}

export function checkoutReady(env: Partial<NodeJS.ProcessEnv> = process.env) {
  return queueReady(env) && env.RAZORPAY_KYC_APPROVED === "true" &&
    Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET && env.RAZORPAY_WEBHOOK_SECRET)
}
