import { NextResponse } from "next/server";
import { db } from "@/db";
import { bookParts } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const partId = Number(id);
    const body = await req.json();
    const updates: Partial<typeof bookParts.$inferInsert> = {};
    if (typeof body.title === "string" && body.title.trim()) updates.title = body.title.trim();
    if (typeof body.sortOrder === "number") updates.sortOrder = Math.trunc(body.sortOrder);

    const [updated] = await db
      .update(bookParts)
      .set(updates)
      .where(eq(bookParts.id, partId))
      .returning();
    if (!updated) {
      return NextResponse.json({ error: "الجزء غير موجود" }, { status: 404 });
    }
    return NextResponse.json({ part: updated });
  } catch {
    return NextResponse.json({ error: "تعذر تعديل الجزء" }, { status: 400 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    const { id } = await context.params;
    const partId = Number(id);
    const [deleted] = await db.delete(bookParts).where(eq(bookParts.id, partId)).returning();
    if (!deleted) {
      return NextResponse.json({ error: "الجزء غير موجود" }, { status: 404 });
    }
    await logActivity({
      userId: user?.id,
      action: "حذف جزء كتاب",
      entityType: "book_part",
      entityId: partId,
      details: deleted.title,
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "تعذر حذف الجزء" }, { status: 400 });
  }
}
