import { NextResponse } from "next/server"
import { eq } from "drizzle-orm"
import { verifyRazorpayWebhook } from "../../../../lib/paid/logic"
import { activatePaid, billingOrders } from "../../../../lib/paid/server"
import { getDb } from "../../../../lib/db"
import { checkoutReady } from "../../../../lib/paid/readiness"
export const runtime = "nodejs"
export async function POST(request: Request) {
  if (!checkoutReady()) return NextResponse.json({ error: "Payment activation awaits Razorpay KYC and the Oracle host" }, { status: 503 })
  const raw = await request.text(), secret = process.env.RAZORPAY_WEBHOOK_SECRET
  if (!secret || !verifyRazorpayWebhook(raw, request.headers.get("x-razorpay-signature") ?? "", secret)) return NextResponse.json({ error: "Invalid signature" }, { status: 400 })
  const event = JSON.parse(raw) as { event?: string; payload?: { payment?: { entity?: { id?: string; order_id?: string; status?: string } } } }
  const payment = event.payload?.payment?.entity
  if ((event.event === "payment.captured" || event.event === "order.paid") && payment?.id && payment.order_id) {
    const db = getDb(); if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 })
    const [order] = await db.select().from(billingOrders).where(eq(billingOrders.providerOrderId, payment.order_id)).limit(1)
    if (order) {
      await db.update(billingOrders).set({ providerPaymentId: payment.id, status: "paid", updatedAt: new Date() }).where(eq(billingOrders.id, order.id))
      await activatePaid(order.userId, payment.id)
    }
  }
  return NextResponse.json({ ok: true })
}
