import { NextResponse } from "next/server"
import { eq } from "drizzle-orm"
import { verifyRazorpayCheckout } from "../../../../lib/paid/logic"
import { activatePaid, billingOrders, currentUser } from "../../../../lib/paid/server"
import { getDb } from "../../../../lib/db"
import { checkoutReady } from "../../../../lib/paid/readiness"
export const runtime = "nodejs"
export async function POST(request: Request) {
  if (!checkoutReady()) return NextResponse.json({ error: "Payment activation awaits Razorpay KYC and the Oracle host" }, { status: 503 })
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 })
  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  const orderId = String(body.razorpay_order_id ?? ""), paymentId = String(body.razorpay_payment_id ?? ""), signature = String(body.razorpay_signature ?? "")
  const secret = process.env.RAZORPAY_KEY_SECRET
  if (!secret || !verifyRazorpayCheckout(orderId, paymentId, signature, secret)) return NextResponse.json({ error: "Payment signature did not verify" }, { status: 400 })
  const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
  const [order] = await db.select().from(billingOrders).where(eq(billingOrders.providerOrderId, orderId)).limit(1)
  if (!order || order.userId !== user.id) return NextResponse.json({ error: "Order does not belong to this account" }, { status: 403 })
  await db.update(billingOrders).set({ providerPaymentId: paymentId, status: "paid", updatedAt: new Date() }).where(eq(billingOrders.id, order.id))
  const currentPeriodEnd = await activatePaid(user.id, paymentId)
  return NextResponse.json({ ok: true, plan: "paid", currentPeriodEnd })
}
