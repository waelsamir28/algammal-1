import { NextResponse } from "next/server";
import { db } from "@/db";
import { inventoryItems, inventoryMovements, printJobs } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { PRINT_STATUS_LIST } from "@/lib/constants";

/**
 * Updates a print job's independent lifecycle state.
 * NOTE: Opening in Foxit or marking Printing NEVER marks the parent Order as completed!
 * Manual confirmation is explicitly tracked when transitioning to printing_confirmed/completed.
 */
export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    const { id } = await context.params;
    const jobId = Number(id);
    const body = await req.json();

    const [existing] = await db.select().from(printJobs).where(eq(printJobs.id, jobId)).limit(1);
    if (!existing) return NextResponse.json({ error: "مهمة الطباعة غير موجودة" }, { status: 404 });

    const updates: Partial<typeof printJobs.$inferInsert> = { updatedAt: new Date() };

    if (typeof body.status === "string") {
      if (!(PRINT_STATUS_LIST as readonly string[]).includes(body.status)) {
        return NextResponse.json({ error: "حالة الطباعة غير صالحة" }, { status: 400 });
      }
      updates.status = body.status;
      if (body.status === "printing_confirmed" || body.confirmedManually) {
        updates.confirmedManually = true;
        updates.confirmedBy = user?.id ?? null;
      }
    }
    if (body.printerName) updates.printerName = String(body.printerName);
    if (body.statusNote !== undefined) updates.statusNote = body.statusNote ? String(body.statusNote).trim() : null;

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(printJobs)
        .set(updates)
        .where(eq(printJobs.id, jobId))
        .returning();

      // Optional documented inventory paper consumption when user confirms completion
      if (body.consumeInventoryItemId && Number(body.consumeQty) > 0) {
        const itemId = Number(body.consumeInventoryItemId);
        const qty = Math.trunc(Number(body.consumeQty));
        const [inv] = await tx.select().from(inventoryItems).where(eq(inventoryItems.id, itemId)).limit(1);
        if (inv) {
          const after = Math.max(0, inv.currentQty - qty);
          await tx
            .update(inventoryItems)
            .set({ currentQty: after, updatedAt: new Date() })
            .where(eq(inventoryItems.id, itemId));
          await tx.insert(inventoryMovements).values({
            itemId,
            movementType: "print_consumption",
            qtyDelta: -qty,
            qtyBefore: inv.currentQty,
            qtyAfter: after,
            unitCostPiasters: inv.purchasePricePiasters,
            referenceType: "print_job",
            referenceId: existing.jobNumber,
            note: `استهلاك طباعة للمهمة ${existing.jobNumber}`,
            performedBy: user?.id ?? null,
          });
        }
      }
      return row;
    });

    await logActivity({
      userId: user?.id,
      action: "تحديث حالة طباعة",
      entityType: "print_job",
      entityId: existing.jobNumber,
      details: `${existing.status} ← ${updated.status}${updated.confirmedManually ? " (تأكيد يدوي)" : ""}`,
    });

    return NextResponse.json({ job: updated });
  } catch (err) {
    console.error("PrintJobs PATCH error:", err);
    return NextResponse.json({ error: "تعذر تحديث مهمة الطباعة" }, { status: 400 });
  }
}
