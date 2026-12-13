import { NextResponse } from "next/server";
import { db } from "@/db";
import { bookParts, books } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { splitPdfRange } from "@/lib/pdf-engine";
import { getCurrentUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity";

const schema = z.object({
  bookId: z.number().int().positive(),
  title: z.string().min(1),
  startPage: z.number().int().positive(),
  endPage: z.number().int().positive(),
});

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "بيانات التقسيم غير مكتملة" }, { status: 400 });
    }

    const { bookId, title, startPage, endPage } = parsed.data;
    const [book] = await db.select().from(books).where(eq(books.id, bookId)).limit(1);
    if (!book || !book.pdfPath) {
      return NextResponse.json({ error: "لا يوجد ملف PDF أصلي لهذا الكتاب" }, { status: 404 });
    }

    const split = await splitPdfRange(book.pdfPath, startPage, endPage, `book-${bookId}`);

    const [{ maxOrder }] = await db
      .select({ maxOrder: sql<number>`coalesce(max(${bookParts.sortOrder}), 0)::int` })
      .from(bookParts)
      .where(eq(bookParts.bookId, bookId));

    const [part] = await db
      .insert(bookParts)
      .values({
        bookId,
        title: title.trim(),
        startPage,
        endPage,
        pageCount: split.pageCount,
        pdfPath: split.relPath,
        sortOrder: maxOrder + 1,
      })
      .returning();

    await logActivity({
      userId: user?.id,
      action: "تقسيم PDF",
      entityType: "book_part",
      entityId: part.id,
      details: `${book.title} -> ${part.title} (ص ${startPage}-${endPage})`,
    });

    return NextResponse.json({ part }, { status: 201 });
  } catch (err) {
    console.error("PDF split error:", err);
    const msg = err instanceof Error ? err.message : "فشل تقسيم ملف PDF";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
