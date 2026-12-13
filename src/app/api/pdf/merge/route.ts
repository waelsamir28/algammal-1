import { NextResponse } from "next/server";
import { db } from "@/db";
import { bookParts, books, fileVersions } from "@/db/schema";
import { inArray } from "drizzle-orm";
import { z } from "zod";
import { mergePdfFiles } from "@/lib/pdf-engine";
import { getCurrentUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity";

const schema = z.object({
  title: z.string().min(2),
  sources: z
    .array(
      z.object({
        kind: z.enum(["book", "part"]),
        id: z.number().int().positive(),
      })
    )
    .min(2),
});

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "اختر ملفين على الأقل للدمج وحدد عنواناً" }, { status: 400 });
    }

    const bookIds = parsed.data.sources.filter((s) => s.kind === "book").map((s) => s.id);
    const partIds = parsed.data.sources.filter((s) => s.kind === "part").map((s) => s.id);

    const foundBooks = bookIds.length
      ? await db.select().from(books).where(inArray(books.id, bookIds))
      : [];
    const foundParts = partIds.length
      ? await db.select().from(bookParts).where(inArray(bookParts.id, partIds))
      : [];

    const bookMap = new Map(foundBooks.map((b) => [b.id, b]));
    const partMap = new Map(foundParts.map((p) => [p.id, p]));

    const orderedPaths: string[] = [];
    for (const src of parsed.data.sources) {
      const p = src.kind === "book" ? bookMap.get(src.id)?.pdfPath : partMap.get(src.id)?.pdfPath;
      if (!p) {
        return NextResponse.json({ error: "أحد الملفات المختارة لا يحتوي على PDF" }, { status: 400 });
      }
      orderedPaths.push(p);
    }

    const merged = await mergePdfFiles(orderedPaths, "bundle");

    const [newBook] = await db
      .insert(books)
      .values({
        title: parsed.data.title.trim(),
        description: `ملف مدمج من ${orderedPaths.length} ملفات عبر استوديو PDF`,
        coverUrl: "/images/covers/arabic-cover.jpg",
        pdfPath: merged.relPath,
        pageCount: merged.pageCount,
        createdBy: user?.id ?? null,
      })
      .returning();

    await db.insert(fileVersions).values({
      bookId: newBook.id,
      versionNumber: 1,
      filePath: merged.relPath,
      pageCount: merged.pageCount,
      fileSizeBytes: merged.sizeBytes,
      note: "نسخة ناتجة عن دمج ملفات PDF",
      createdBy: user?.id ?? null,
    });

    await logActivity({
      userId: user?.id,
      action: "دمج ملفات PDF",
      entityType: "book",
      entityId: newBook.id,
      details: `${newBook.title} (${merged.pageCount} صفحة)`,
    });

    return NextResponse.json({ book: newBook }, { status: 201 });
  } catch (err) {
    console.error("PDF merge error:", err);
    const msg = err instanceof Error ? err.message : "فشل دمج ملفات PDF";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
