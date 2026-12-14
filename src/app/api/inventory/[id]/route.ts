import { db } from "@/db";
import { inventoryItems } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity";

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const id = Number((await context.params).id);
  const body = await req.json();
  const value = Number(body.reorderLevel);
  if (!Number.isInteger(id) || id < 1 || !Number.isInteger(value) || value < 0) return Response.json({ error: "حد الطلب غير صالح" }, { status: 400 });
  const [item] = await db.update(inventoryItems).set({ reorderLevel: value, updatedAt: new Date() }).where(eq(inventoryItems.id, id)).returning();
  if (!item) return Response.json({ error: "الصنف غير موجود" }, { status: 404 });
  const user = await getCurrentUser();
  await logActivity({ userId: user?.id, action: "تعديل حد تنبيه المخزون", entityType: "inventory", entityId: item.code, details: String(value) });
  return Response.json({ item });
}
