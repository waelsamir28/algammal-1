import { db } from "@/db";
import { books } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity";

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (user?.role !== "admin") return Response.json({ error: "هذه العملية متاحة لمدير النظام فقط" }, { status: 403 });
  const body = await req.json();
  if (body.confirm !== "DELETE_ALL_BOOKS") return Response.json({ error: "التأكيد مطلوب" }, { status: 400 });
  const deleted = await db.delete(books).returning({ id: books.id });
  await logActivity({ userId: user.id, action: "تفريغ المكتبة", entityType: "books", details: `حذف ${deleted.length} كتاب من المكتبة` });
  return Response.json({ deleted: deleted.length });
}
