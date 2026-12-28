import { NextResponse } from "next/server"
import { PAID_PRICE_PAISE } from "../../../../lib/paid/logic"
import { billingOrders, currentUser, entitlementFor } from "../../../../lib/paid/server"
import { getDb } from "../../../../lib/db"
import { checkoutReady } from "../../../../lib/paid/readiness"
export const runtime = "nodejs"
export async function POST() {
  if (!checkoutReady()) return NextResponse.json({ error: "Checkout awaits Razorpay KYC and the Oracle host" }, { status: 503 })
  const user = await currentUser()
  if (!user) return NextResponse.json({ error: "Sign in to buy Paid" }, { status: 401 })
  if ((await entitlementFor(user.id)).active) return NextResponse.json({ error: "Paid is already active" }, { status: 409 })
  const keyId = process.env.RAZORPAY_KEY_ID, keySecret = process.env.RAZORPAY_KEY_SECRET
  if (!keyId || !keySecret) return NextResponse.json({ error: "Checkout is unavailable until Razorpay keys are configured" }, { status: 503 })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  const response = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST", headers: { "content-type": "application/json", authorization: "Basic " + Buffer.from(`${keyId}:${keySecret}`).toString("base64") },
    body: JSON.stringify({ amount: PAID_PRICE_PAISE, currency: "INR", receipt: `paid_${user.id.slice(0, 24)}_${Date.now()}`, notes: { userId: user.id, plan: "paid" } }),
    signal: AbortSignal.timeout(15000),
  })
  const order = await response.json().catch(() => null) as { id?: string } | null
  if (!response.ok || !order?.id) return NextResponse.json({ error: "Razorpay could not create the order" }, { status: 502 })
  await db.insert(billingOrders).values({ userId: user.id, providerOrderId: order.id, amountPaise: PAID_PRICE_PAISE, status: "created" })
  return NextResponse.json({ keyId, orderId: order.id, amount: PAID_PRICE_PAISE, currency: "INR", name: user.name, email: user.email })
}
