import { NextResponse } from "next/server";
import { db } from "@/db";
import { suppliers, supplierTransactions } from "@/db/schema";
import { asc, desc, eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const id = Number(url.searchParams.get("id") || 0);

  if (id > 0) {
    const [supplier] = await db.select().from(suppliers).where(eq(suppliers.id, id)).limit(1);
    if (!supplier) return NextResponse.json({ error: "المورد غير موجود" }, { status: 404 });
    const txs = await db
      .select()
      .from(supplierTransactions)
      .where(eq(supplierTransactions.supplierId, id))
      .orderBy(desc(supplierTransactions.createdAt));
    return NextResponse.json({ supplier, transactions: txs });
  }

  const [allSuppliers, allTxs] = await Promise.all([
    db.select().from(suppliers).orderBy(asc(suppliers.name)),
    db.select().from(supplierTransactions),
  ]);

  const stats = new Map<number, { purchases: number; paid: number }>();
  for (const t of allTxs) {
    const s = stats.get(t.supplierId) || { purchases: 0, paid: 0 };
    if (t.type === "purchase") s.purchases += t.amountPiasters;
    else s.paid += t.amountPiasters;
    stats.set(t.supplierId, s);
  }

  return NextResponse.json({
    suppliers: allSuppliers.map((sup) => {
      const s = stats.get(sup.id) || { purchases: 0, paid: 0 };
      return {
        ...sup,
        totalPurchasesPiasters: s.purchases,
        totalPaidPiasters: s.paid,
        balanceDuePiasters: s.purchases - s.paid,
      };
    }),
  });
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    const body = await req.json();

    if (body.action === "transaction") {
      const supplierId = Number(body.supplierId);
      const amountPiasters = Math.trunc(Number(body.amountPiasters || 0));
      const type = body.type === "payment" ? "payment" : "purchase";
      if (!supplierId || amountPiasters <= 0) {
        return NextResponse.json({ error: "بيانات الحركة غير صالحة" }, { status: 400 });
      }
      const [tx] = await db
        .insert(supplierTransactions)
        .values({
          supplierId,
          type,
          amountPiasters,
          note: body.note ? String(body.note).trim() : null,
          performedBy: user?.id ?? null,
        })
        .returning();
      return NextResponse.json({ transaction: tx }, { status: 201 });
    }

    const name = String(body.name || "").trim();
    if (name.length < 2) return NextResponse.json({ error: "اسم المورد مطلوب" }, { status: 400 });
    const [row] = await db
      .insert(suppliers)
      .values({
        name,
        phone: body.phone ? String(body.phone).trim() : null,
        address: body.address ? String(body.address).trim() : null,
        suppliedItems: body.suppliedItems ? String(body.suppliedItems).trim() : null,
        notes: body.notes ? String(body.notes).trim() : null,
      })
      .returning();
    return NextResponse.json({ supplier: row }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "تعذر تنفيذ العملية" }, { status: 400 });
  }
}
