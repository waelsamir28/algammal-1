import { NextResponse } from "next/server";
import { db } from "@/db";
import { inventoryItems, inventoryMovements } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const itemId = Number(id);
  const rows = await db
    .select()
    .from(inventoryMovements)
    .where(eq(inventoryMovements.itemId, itemId))
    .orderBy(desc(inventoryMovements.createdAt));
  return NextResponse.json({ movements: rows });
}

/**
 * STRICT RULE: Current quantity NEVER changes without a documented inventory movement!
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    const { id } = await context.params;
    const itemId = Number(id);
    const body = await req.json();

    const movementType = String(body.movementType || "adjustment");
    const rawQty = Math.trunc(Number(body.quantity || 0));
    if (movementType !== "stocktake" && rawQty === 0) {
      return NextResponse.json({ error: "الكمية يجب أن لا تساوي صفراً" }, { status: 400 });
    }

    const result = await db.transaction(async (tx) => {
      const [item] = await tx
        .select()
        .from(inventoryItems)
        .where(eq(inventoryItems.id, itemId))
        .limit(1);
      if (!item) throw new Error("الصنف غير موجود");

      let qtyDelta = rawQty;
      if (["purchase", "return_in"].includes(movementType)) {
        qtyDelta = Math.abs(rawQty);
      } else if (["issue", "print_consumption", "return_out"].includes(movementType)) {
        qtyDelta = -Math.abs(rawQty);
      } else if (movementType === "stocktake") {
        const counted = Math.max(0, rawQty);
        qtyDelta = counted - item.currentQty;
      }

      const qtyAfter = item.currentQty + qtyDelta;
      if (qtyAfter < 0) {
        throw new Error(`الرصيد الحالي (${item.currentQty}) لا يكفي لصرف هذه الكمية`);
      }

      const [movement] = await tx
        .insert(inventoryMovements)
        .values({
          itemId,
          movementType,
          qtyDelta,
          qtyBefore: item.currentQty,
          qtyAfter,
          unitCostPiasters: Math.max(
            0,
            Math.trunc(Number(body.unitCostPiasters ?? item.purchasePricePiasters))
          ),
          referenceType: body.referenceType ? String(body.referenceType) : null,
          referenceId: body.referenceId ? String(body.referenceId) : null,
          note: String(body.note || "").trim() || null,
          performedBy: user?.id ?? null,
        })
        .returning();

      const [updatedItem] = await tx
        .update(inventoryItems)
        .set({ currentQty: qtyAfter, updatedAt: new Date() })
        .where(eq(inventoryItems.id, itemId))
        .returning();

      return { movement, item: updatedItem };
    });

    await logActivity({
      userId: user?.id,
      action: "حركة مخزون",
      entityType: "inventory",
      entityId: result.item.code,
      details: `${movementType}: ${result.movement.qtyDelta > 0 ? "+" : ""}${result.movement.qtyDelta} (الرصيد: ${result.item.currentQty})`,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "تعذر تسجيل حركة المخزون";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
