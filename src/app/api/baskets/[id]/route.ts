import { NextResponse } from "next/server";
import { db } from "@/db";
import { baskets } from "@/db/schema";
import { eq } from "drizzle-orm";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const basketId = Number(id);
    const body = await req.json();
    const updates: Partial<typeof baskets.$inferInsert> = { updatedAt: new Date() };
    if (typeof body.label === "string" && body.label.trim()) updates.label = body.label.trim();
    if (body.customerId !== undefined) updates.customerId = Number(body.customerId) || null;
    if (body.customerName !== undefined) updates.customerName = body.customerName ? String(body.customerName).trim() : null;
    if (body.customerPhone !== undefined) updates.customerPhone = body.customerPhone ? String(body.customerPhone).trim() : null;
    if (body.discountPiasters !== undefined) updates.discountPiasters = Math.max(0, Math.trunc(Number(body.discountPiasters)));
    if (body.notes !== undefined) updates.notes = body.notes ? String(body.notes).trim() : null;

    const [updated] = await db
      .update(baskets)
      .set(updates)
      .where(eq(baskets.id, basketId))
      .returning();
    if (!updated) return NextResponse.json({ error: "السلة غير موجودة" }, { status: 404 });
    return NextResponse.json({ basket: updated });
  } catch {
    return NextResponse.json({ error: "تعذر تحديث السلة" }, { status: 400 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const basketId = Number(id);
  await db.delete(baskets).where(eq(baskets.id, basketId));
  return NextResponse.json({ ok: true });
}
