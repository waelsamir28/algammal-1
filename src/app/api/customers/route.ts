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

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const name = String(body.name || "").trim();
    if (name.length < 2) return NextResponse.json({ error: "اسم العميل مطلوب" }, { status: 400 });
    const [row] = await db
      .insert(customers)
      .values({
        name,
        phone: body.phone ? String(body.phone).trim() : null,
        address: body.address ? String(body.address).trim() : null,
        notes: body.notes ? String(body.notes).trim() : null,
      })
      .returning();
    return NextResponse.json({ customer: row }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "تعذر إضافة العميل" }, { status: 400 });
  }
}
