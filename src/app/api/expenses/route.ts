import { NextResponse } from "next/server";
import { db } from "@/db";
import { expenses } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity";

export const dynamic = "force-dynamic";

export async function GET() {
  const rows = await db.select().from(expenses).orderBy(desc(expenses.expenseDate));
  return NextResponse.json({ expenses: rows });
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    const body = await req.json();
    const title = String(body.title || "").trim();
    const amountPiasters = Math.trunc(Number(body.amountPiasters || 0));
    if (!title || amountPiasters <= 0) {
      return NextResponse.json({ error: "بيان المصروف والمبلغ مطلوبان" }, { status: 400 });
    }
    const [row] = await db
      .insert(expenses)
      .values({
        title,
        category: String(body.category || "operating"),
        amountPiasters,
        expenseDate: body.expenseDate ? new Date(body.expenseDate) : new Date(),
        note: body.note ? String(body.note).trim() : null,
        recordedBy: user?.id ?? null,
      })
      .returning();

    await logActivity({
      userId: user?.id,
      action: "تسجيل مصروف",
      entityType: "expense",
      entityId: row.id,
      details: `${title} (${(amountPiasters / 100).toFixed(2)} ج.م)`,
    });
    return NextResponse.json({ expense: row }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "تعذر تسجيل المصروف" }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  const url = new URL(req.url);
  const id = Number(url.searchParams.get("id") || 0);
  if (!id) return NextResponse.json({ error: "معرف المصروف مطلوب" }, { status: 400 });
  await db.delete(expenses).where(eq(expenses.id, id));
  return NextResponse.json({ ok: true });
}
