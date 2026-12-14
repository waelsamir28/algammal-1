import { NextResponse } from "next/server";
import { db } from "@/db";
import { inventoryItems, inventoryMovements, printJobs } from "@/db/schema";
import { and, eq, gte, sql } from "drizzle-orm";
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

    }
    if (body.printerName) updates.printerName = String(body.printerName);
    if (body.statusNote !== undefined) updates.statusNote = body.statusNote ? String(body.statusNote).trim() : null;

    if (body.status === "printing_confirmed") return NextResponse.json({ error: "استخدم تأكيد اكتمال الطباعة لخصم الورق" }, { status: 400 });
    const confirming = body.confirmedManually === true && body.status === "completed";
    if (body.status === "completed" && !confirming && !existing.confirmedManually) {
      return NextResponse.json({ error: "أكد خروج الورق قبل إكمال المهمة" }, { status: 400 });
    }
    const updated = await db.transaction(async (tx) => {
      if (confirming) {
        // This guarded update is the idempotency gate; concurrent confirmations cannot deduct twice.
        const [claimed] = await tx.update(printJobs).set({ ...updates, confirmedManually: true, confirmedBy: user?.id ?? null })
          .where(and(eq(printJobs.id, jobId), eq(printJobs.confirmedManually, false))).returning();
        if (!claimed) {
          const [already] = await tx.select().from(printJobs).where(eq(printJobs.id, jobId));
          return already;
        }
        const [paper] = await tx.select().from(inventoryItems).where(eq(inventoryItems.code, "PAPER")).limit(1);
        if (!paper || paper.category !== "paper" || paper.unit !== "ورقة") throw new Error("يلزم صنف الورق الأساسي بكود PAPER ووحدة ورقة في المخزون قبل تأكيد الطباعة");
        const qty = existing.estimatedSheets;
        if (!Number.isInteger(qty) || qty <= 0) throw new Error("عدد الأوراق غير صالح");
        const [after] = await tx.update(inventoryItems)
          .set({ currentQty: sql`${inventoryItems.currentQty} - ${qty}`, updatedAt: new Date() })
          .where(and(eq(inventoryItems.id, paper.id), gte(inventoryItems.currentQty, qty))).returning();
        if (!after) throw new Error(`رصيد الورق غير كافٍ: المطلوب ${qty} ورقة، المتاح ${paper.currentQty}`);
        await tx.insert(inventoryMovements).values({
          itemId: paper.id, movementType: "print_consumption", qtyDelta: -qty,
          qtyBefore: after.currentQty + qty, qtyAfter: after.currentQty,
          unitCostPiasters: paper.purchasePricePiasters, referenceType: "print_job", referenceId: existing.jobNumber,
          note: `استهلاك طباعة للمهمة ${existing.jobNumber}`, performedBy: user?.id ?? null,
        });
        return claimed;
      }
      const [row] = await tx.update(printJobs).set(updates).where(eq(printJobs.id, jobId)).returning();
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
    return NextResponse.json({ error: err instanceof Error ? err.message : "تعذر تحديث مهمة الطباعة" }, { status: 400 });
  }
}
