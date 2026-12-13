import { NextResponse } from "next/server";
import { db } from "@/db";
import { basketItems, baskets } from "@/db/schema";
import { asc, desc, eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const openBaskets = await db
    .select()
    .from(baskets)
    .where(eq(baskets.status, "open"))
    .orderBy(desc(baskets.updatedAt));

  const items = await db
    .select()
    .from(basketItems)
    .orderBy(asc(basketItems.sortOrder), asc(basketItems.id));

  const map = new Map<number, typeof items>();
  for (const it of items) {
    const arr = map.get(it.basketId) || [];
    arr.push(it);
    map.set(it.basketId, arr);
  }

  return NextResponse.json({
    baskets: openBaskets.map((b) => ({ ...b, items: map.get(b.id) || [] })),
  });
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    const body = await req.json();
    const label = String(body.label || body.customerName || "سلة طالب جديدة").trim();
    const [created] = await db
      .insert(baskets)
      .values({
        label,
        customerId: Number(body.customerId || 0) || null,
        customerName: body.customerName ? String(body.customerName).trim() : null,
        customerPhone: body.customerPhone ? String(body.customerPhone).trim() : null,
        notes: body.notes ? String(body.notes).trim() : null,
        createdBy: user?.id ?? null,
      })
      .returning();
    return NextResponse.json({ basket: { ...created, items: [] } }, { status: 201 });
  } catch (err) {
    console.error("Baskets POST error:", err);
    return NextResponse.json({ error: "تعذر إنشاء سلة جديدة" }, { status: 400 });
  }
}
