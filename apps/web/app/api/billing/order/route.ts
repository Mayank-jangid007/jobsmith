import { NextResponse } from "next/server"
import { BASIC_PRICE_PAISE } from "../../../../lib/basic/logic"
import { billingOrders, currentUser, entitlementFor } from "../../../../lib/basic/server"
import { getDb } from "../../../../lib/db"
export const runtime = "nodejs"
export async function POST() {
  const user = await currentUser()
  if (!user) return NextResponse.json({ error: "Sign in to buy Basic" }, { status: 401 })
  if ((await entitlementFor(user.id)).active) return NextResponse.json({ error: "Basic is already active" }, { status: 409 })
  const keyId = process.env.RAZORPAY_KEY_ID, keySecret = process.env.RAZORPAY_KEY_SECRET
  if (!keyId || !keySecret) return NextResponse.json({ error: "Checkout is unavailable until Razorpay keys are configured" }, { status: 503 })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  const response = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST", headers: { "content-type": "application/json", authorization: "Basic " + Buffer.from(`${keyId}:${keySecret}`).toString("base64") },
    body: JSON.stringify({ amount: BASIC_PRICE_PAISE, currency: "INR", receipt: `basic_${user.id.slice(0, 24)}_${Date.now()}`, notes: { userId: user.id, plan: "basic" } }),
    signal: AbortSignal.timeout(15000),
  })
  const order = await response.json().catch(() => null) as { id?: string } | null
  if (!response.ok || !order?.id) return NextResponse.json({ error: "Razorpay could not create the order" }, { status: 502 })
  await db.insert(billingOrders).values({ userId: user.id, providerOrderId: order.id, amountPaise: BASIC_PRICE_PAISE, status: "created" })
  return NextResponse.json({ keyId, orderId: order.id, amount: BASIC_PRICE_PAISE, currency: "INR", name: user.name, email: user.email })
}
