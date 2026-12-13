import { NextResponse } from "next/server";
import { db } from "@/db";
import { invoices, orders, payments } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    const { id } = await context.params;
    const orderId = Number(id);
    const body = await req.json();

    const amountPiasters = Math.trunc(Number(body.amountPiasters || 0));
    if (amountPiasters <= 0) {
      return NextResponse.json({ error: "يجب إدخال مبلغ دفع أكبر من صفر" }, { status: 400 });
    }

    const result = await db.transaction(async (tx) => {
      const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).limit(1);
      if (!order) throw new Error("الطلب غير موجود");
      if (order.status === "cancelled") throw new Error("لا يمكن تسجيل دفعة لطلب ملغي");
      if (amountPiasters > order.remainingPiasters) {
        throw new Error("المبلغ المدفوع يتجاوز المتبقي على الطلب");
      }

      const [invoice] = await tx
        .select()
        .from(invoices)
        .where(eq(invoices.orderId, orderId))
        .limit(1);

      const [payment] = await tx
        .insert(payments)
        .values({
          orderId,
          invoiceId: invoice?.id ?? null,
          customerId: order.customerId,
          amountPiasters,
          method: String(body.method || "cash"),
          note: body.note ? String(body.note).trim() : null,
          recordedBy: user?.id ?? null,
        })
        .returning();

      const newPaid = order.paidPiasters + amountPiasters;
      const newRemaining = order.totalPiasters - newPaid;

      const [updatedOrder] = await tx
        .update(orders)
        .set({
          paidPiasters: newPaid,
          remainingPiasters: newRemaining,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, orderId))
        .returning();

      if (invoice) {
        await tx
          .update(invoices)
          .set({ paidPiasters: newPaid, remainingPiasters: newRemaining })
          .where(eq(invoices.id, invoice.id));
      }

      return { payment, order: updatedOrder };
    });

    await logActivity({
      userId: user?.id,
      action: "تسجيل دفعة",
      entityType: "payment",
      entityId: result.order.orderNumber,
      details: `مبلغ ${(amountPiasters / 100).toFixed(2)} ج.م`,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "تعذر تسجيل الدفعة";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
