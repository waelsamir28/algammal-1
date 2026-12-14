import { NextResponse } from "next/server";
import { db } from "@/db";
import { customers, orders, payments } from "@/db/schema";
import { asc, desc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const id = Number(url.searchParams.get("id") || 0);

  if (id > 0) {
    const [customer] = await db.select().from(customers).where(eq(customers.id, id)).limit(1);
    if (!customer) return NextResponse.json({ error: "العميل غير موجود" }, { status: 404 });
    const [custOrders, custPayments] = await Promise.all([
      db.select().from(orders).where(eq(orders.customerId, id)).orderBy(desc(orders.createdAt)),
      db.select().from(payments).where(eq(payments.customerId, id)).orderBy(desc(payments.createdAt)),
    ]);
    return NextResponse.json({ customer, orders: custOrders, payments: custPayments });
  }

  const [allCustomers, allOrders] = await Promise.all([
    db.select().from(customers).orderBy(asc(customers.name)),
    db.select().from(orders),
  ]);

  const stats = new Map<number, { total: number; paid: number; remaining: number; count: number }>();
  for (const o of allOrders) {
    if (!o.customerId || o.status === "cancelled") continue;
    const s = stats.get(o.customerId) || { total: 0, paid: 0, remaining: 0, count: 0 };
    s.total += o.totalPiasters;
    s.paid += o.paidPiasters;
    s.remaining += o.remainingPiasters;
    s.count += 1;
    stats.set(o.customerId, s);
  }

  return NextResponse.json({
    customers: allCustomers.map((c) => {
      const s = stats.get(c.id) || { total: 0, paid: 0, remaining: 0, count: 0 };
      return {
        ...c,
        totalPurchasesPiasters: s.total,
        totalPaidPiasters: s.paid,
        balancePiasters: s.remaining,
        ordersCount: s.count,
      };
    }),
  });
}

export async function POST() {
  return NextResponse.json({ error: "تسجيل العملاء غير متاح؛ المبيعات نقدية بدون أسماء" }, { status: 410 });
}
