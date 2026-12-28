import { json } from "node:stream/consumers"
import { request } from "node:https"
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
  const body = JSON.stringify({
    amount: PAID_PRICE_PAISE, currency: "INR", receipt: `paid_${user.id.slice(0, 24)}_${Date.now()}`,
    notes: { userId: user.id, plan: "paid" },
  })
  // Let Node handle HTTP authentication without putting credentials in the URL.
  const order = await new Promise<{ id: string } | null>((resolve, reject) => {
    const req = request("https://api.razorpay.com/v1/orders", {
      method: "POST", auth: `${keyId}:${keySecret}`, headers: { "content-type": "application/json" },
      signal: AbortSignal.timeout(15000),
    }, response => {
      if (!response.statusCode || response.statusCode < 200 || response.statusCode >= 300) {
        response.resume()
        return resolve(null)
      }
      json(response).then(value => {
        resolve(value && typeof value === "object" && "id" in value && typeof value.id === "string"
          ? { id: value.id } : null)
      }, reject)
    })
    req.on("error", reject)
    req.end(body)
  }).catch(() => null)
  if (!order?.id) return NextResponse.json({ error: "Razorpay could not create the order" }, { status: 502 })
  await db.insert(billingOrders).values({ userId: user.id, providerOrderId: order.id, amountPaise: PAID_PRICE_PAISE, status: "created" })
  return NextResponse.json({ keyId, orderId: order.id, amount: PAID_PRICE_PAISE, currency: "INR", name: user.name, email: user.email })
}
