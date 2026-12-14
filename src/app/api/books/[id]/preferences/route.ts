import { db } from "@/db";
import { books, settings } from "@/db/schema";
import { eq } from "drizzle-orm";

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const id = Number((await context.params).id);
  if (!Number.isInteger(id) || id < 1) return Response.json({ error: "معرف الكتاب غير صالح" }, { status: 400 });
  const [row] = await db.select().from(settings).where(eq(settings.key, `book_print_${id}`));
  try { return Response.json({ preferences: row ? JSON.parse(row.value) : { colorMode: "bw", sideMode: "duplex" } }); }
  catch { return Response.json({ preferences: { colorMode: "bw", sideMode: "duplex" } }); }
}
export async function PUT(req: Request, context: { params: Promise<{ id: string }> }) {
  const id = Number((await context.params).id);
  if (!Number.isInteger(id) || id < 1) return Response.json({ error: "معرف الكتاب غير صالح" }, { status: 400 });
  const [book] = await db.select({ id: books.id }).from(books).where(eq(books.id, id));
  if (!book) return Response.json({ error: "الكتاب غير موجود" }, { status: 404 });
  const body = await req.json();
  if (!['bw', 'color'].includes(body.colorMode) || !['single', 'duplex'].includes(body.sideMode)) return Response.json({ error: "إعدادات الطباعة غير صالحة" }, { status: 400 });
  const key = `book_print_${id}`;
  const value = JSON.stringify({ colorMode: body.colorMode, sideMode: body.sideMode });
  await db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: new Date() } });
  return Response.json({ ok: true });
}
