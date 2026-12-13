import { NextResponse } from "next/server";
import { db } from "@/db";
import { basketItems, baskets } from "@/db/schema";
import { and, eq } from "drizzle-orm";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string; itemId: string }> }
) {
  try {
    const { id, itemId } = await context.params;
    const basketId = Number(id);
    const bItemId = Number(itemId);
    const body = await req.json();

    const updates: Partial<typeof basketItems.$inferInsert> = {};
    if (body.quantity !== undefined) updates.quantity = Math.max(1, Math.trunc(Number(body.quantity)));
    if (body.blankPages !== undefined) updates.blankPages = Math.max(0, Math.trunc(Number(body.blankPages)));
    if (body.paperId !== undefined) updates.paperId = Number(body.paperId) || null;
    if (body.colorMode === "bw" || body.colorMode === "color") updates.colorMode = body.colorMode;
    if (body.sideMode === "single" || body.sideMode === "duplex") updates.sideMode = body.sideMode;
    if (Array.isArray(body.finishingIds)) {
      updates.finishingIdsJson = JSON.stringify(body.finishingIds.map(Number));
    }

    const [updated] = await db
      .update(basketItems)
      .set(updates)
      .where(and(eq(basketItems.id, bItemId), eq(basketItems.basketId, basketId)))
      .returning();

    if (!updated) return NextResponse.json({ error: "العنصر غير موجود" }, { status: 404 });
    await db.update(baskets).set({ updatedAt: new Date() }).where(eq(baskets.id, basketId));
    return NextResponse.json({ item: updated });
  } catch {
    return NextResponse.json({ error: "تعذر تعديل العنصر" }, { status: 400 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string; itemId: string }> }
) {
  const { id, itemId } = await context.params;
  await db
    .delete(basketItems)
    .where(and(eq(basketItems.id, Number(itemId)), eq(basketItems.basketId, Number(id))));
  return NextResponse.json({ ok: true });
}
