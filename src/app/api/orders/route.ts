import { NextResponse } from "next/server";
import { db } from "@/db";
import { invoices, orderItems, orders, payments } from "@/db/schema";
import { and, desc, eq, ilike, or } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const status = url.searchParams.get("status") || "";
    const q = (url.searchParams.get("q") || "").trim();

    const conditions = [];
    if (status && status !== "all") conditions.push(eq(orders.status, status));
    if (q) {
      const p = `%${q}%`;
      conditions.push(
        or(
          ilike(orders.orderNumber, p),
          ilike(orders.customerName, p),
          ilike(orders.customerPhone, p)
        )
      );
    }

    const allOrders = await db
      .select()
      .from(orders)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(orders.createdAt));

    const [allItems, allInvoices, allPayments] = await Promise.all([
      db.select().from(orderItems),
      db.select().from(invoices),
      db.select().from(payments).orderBy(desc(payments.createdAt)),
    ]);

    const itemsByOrder = new Map<number, typeof allItems>();
    for (const it of allItems) {
      const list = itemsByOrder.get(it.orderId) || [];
      list.push(it);
      itemsByOrder.set(it.orderId, list);
    }
    const invByOrder = new Map(allInvoices.map((inv) => [inv.orderId, inv]));
    const payByOrder = new Map<number, typeof allPayments>();
    for (const p of allPayments) {
      const list = payByOrder.get(p.orderId) || [];
      list.push(p);
      payByOrder.set(p.orderId, list);
    }

    return NextResponse.json({
      orders: allOrders.map((o) => ({
        ...o,
        items: itemsByOrder.get(o.id) || [],
        invoice: invByOrder.get(o.id) || null,
        payments: payByOrder.get(o.id) || [],
      })),
    });
  } catch (err) {
    console.error("Orders GET error:", err);
    return NextResponse.json({ error: "تعذر تحميل الطلبات" }, { status: 500 });
  }
}
