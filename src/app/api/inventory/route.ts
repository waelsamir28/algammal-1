import { NextResponse } from "next/server";
import { db } from "@/db";
import { inventoryItems, inventoryMovements, suppliers } from "@/db/schema";
import { asc, desc, eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity";

export const dynamic = "force-dynamic";

export async function GET() {
  const [items, movements] = await Promise.all([
    db
      .select({
        id: inventoryItems.id,
        code: inventoryItems.code,
        name: inventoryItems.name,
        category: inventoryItems.category,
        unit: inventoryItems.unit,
        purchasePricePiasters: inventoryItems.purchasePricePiasters,
        salePricePiasters: inventoryItems.salePricePiasters,
        currentQty: inventoryItems.currentQty,
        reorderLevel: inventoryItems.reorderLevel,
        supplierId: inventoryItems.supplierId,
        supplierName: suppliers.name,
        notes: inventoryItems.notes,
        updatedAt: inventoryItems.updatedAt,
      })
      .from(inventoryItems)
      .leftJoin(suppliers, eq(inventoryItems.supplierId, suppliers.id))
      .orderBy(asc(inventoryItems.code)),
    db
      .select({
        id: inventoryMovements.id,
        itemId: inventoryMovements.itemId,
        itemName: inventoryItems.name,
        itemCode: inventoryItems.code,
        movementType: inventoryMovements.movementType,
        qtyDelta: inventoryMovements.qtyDelta,
        qtyBefore: inventoryMovements.qtyBefore,
        qtyAfter: inventoryMovements.qtyAfter,
        unitCostPiasters: inventoryMovements.unitCostPiasters,
        referenceId: inventoryMovements.referenceId,
        note: inventoryMovements.note,
        createdAt: inventoryMovements.createdAt,
      })
      .from(inventoryMovements)
      .innerJoin(inventoryItems, eq(inventoryMovements.itemId, inventoryItems.id))
      .orderBy(desc(inventoryMovements.createdAt))
      .limit(100),
  ]);

  return NextResponse.json({ items, movements });
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    const body = await req.json();
    const code = String(body.code || "").trim().toUpperCase();
    const name = String(body.name || "").trim();
    if (!code || !name) {
      return NextResponse.json({ error: "كود الصنف واسمه مطلوبان" }, { status: 400 });
    }

    const initialQty = Math.max(0, Math.trunc(Number(body.initialQty || 0)));
    const purchasePricePiasters = Math.max(0, Math.trunc(Number(body.purchasePricePiasters || 0)));
    const salePricePiasters = Math.max(0, Math.trunc(Number(body.salePricePiasters || 0)));

    const created = await db.transaction(async (tx) => {
      const [item] = await tx
        .insert(inventoryItems)
        .values({
          code,
          name,
          category: String(body.category || "other"),
          unit: String(body.unit || "قطعة"),
          purchasePricePiasters,
          salePricePiasters,
          currentQty: initialQty,
          reorderLevel: Math.max(0, Math.trunc(Number(body.reorderLevel ?? 5))),
          supplierId: Number(body.supplierId || 0) || null,
          notes: body.notes ? String(body.notes).trim() : null,
        })
        .returning();

      if (initialQty > 0) {
        await tx.insert(inventoryMovements).values({
          itemId: item.id,
          movementType: "purchase",
          qtyDelta: initialQty,
          qtyBefore: 0,
          qtyAfter: initialQty,
          unitCostPiasters: purchasePricePiasters,
          referenceType: "opening_balance",
          note: "رصيد افتتاحي عند إضافة الصنف",
          performedBy: user?.id ?? null,
        });
      }
      return item;
    });

    await logActivity({
      userId: user?.id,
      action: "إضافة صنف مخزون",
      entityType: "inventory",
      entityId: created.code,
      details: created.name,
    });

    return NextResponse.json({ item: created }, { status: 201 });
  } catch (err) {
    console.error("Inventory POST error:", err);
    return NextResponse.json({ error: "تعذر إضافة الصنف (تأكد من عدم تكرار الكود)" }, { status: 400 });
  }
}
