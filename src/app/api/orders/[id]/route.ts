import { NextResponse } from "next/server";
import { db } from "@/db";
import { invoices, orderItems, orders, payments, printJobs } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { ORDER_STATUS_LIST } from "@/lib/constants";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const orderId = Number(id);
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order) return NextResponse.json({ error: "الطلب غير موجود" }, { status: 404 });

  const [items, [invoice], orderPayments, jobs] = await Promise.all([
    db.select().from(orderItems).where(eq(orderItems.orderId, orderId)),
    db.select().from(invoices).where(eq(invoices.orderId, orderId)).limit(1),
    db.select().from(payments).where(eq(payments.orderId, orderId)).orderBy(desc(payments.createdAt)),
    db.select().from(printJobs).where(eq(printJobs.orderId, orderId)),
  ]);

  return NextResponse.json({ order, items, invoice: invoice ?? null, payments: orderPayments, printJobs: jobs });
}

/**
 * Updates order status or notes.
 * STRICT RULE: Orders & invoices are NEVER deleted; cancellation requires a reason.
 */
export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    const { id } = await context.params;
    const orderId = Number(id);
    const body = await req.json();

    const [existing] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
    if (!existing) return NextResponse.json({ error: "الطلب غير موجود" }, { status: 404 });

    const updates: Partial<typeof orders.$inferInsert> = { updatedAt: new Date() };

    if (typeof body.status === "string") {
      if (!(ORDER_STATUS_LIST as readonly string[]).includes(body.status)) {
        return NextResponse.json({ error: "حالة الطلب غير صالحة" }, { status: 400 });
      }
      if (body.status === "cancelled") {
        const reason = String(body.cancelReason || "").trim();
        if (reason.length < 3) {
          return NextResponse.json(
            { error: "يجب إدخال سبب الإلغاء (لا يُسمح بحذف الطلبات أو الفواتير)" },
            { status: 400 }
          );
        }
        updates.status = "cancelled";
        updates.cancelReason = reason;
        await db
          .update(invoices)
          .set({ status: "cancelled", cancelReason: reason })
          .where(eq(invoices.orderId, orderId));
      } else {
        if (existing.status === "cancelled") {
          return NextResponse.json({ error: "لا يمكن إعادة تفعيل طلب ملغي" }, { status: 400 });
        }
        updates.status = body.status;
      }
    }

    if (body.notes !== undefined) updates.notes = body.notes ? String(body.notes).trim() : null;
    if (body.deliveryDate !== undefined) {
      updates.deliveryDate = body.deliveryDate ? new Date(body.deliveryDate) : null;
    }

    const [updated] = await db
      .update(orders)
      .set(updates)
      .where(eq(orders.id, orderId))
      .returning();

    await logActivity({
      userId: user?.id,
      action: body.status === "cancelled" ? "إلغاء طلب" : "تحديث حالة طلب",
      entityType: "order",
      entityId: existing.orderNumber,
      details: body.status === "cancelled" ? `السبب: ${updates.cancelReason}` : `الحالة: ${updated.status}`,
    });

    return NextResponse.json({ order: updated });
  } catch (err) {
    console.error("Orders PATCH error:", err);
    return NextResponse.json({ error: "تعذر تحديث الطلب" }, { status: 400 });
  }
}

export async function DELETE() {
  return NextResponse.json(
    { error: "لا يُسمح بحذف الطلبات أو الفواتير نهائياً؛ يرجى استخدام الإلغاء مع تسجيل السبب." },
    { status: 405 }
  );
}
