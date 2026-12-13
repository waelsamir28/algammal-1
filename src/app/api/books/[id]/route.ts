import { NextResponse } from "next/server";
import { db } from "@/db";
import { bookParts, books, fileVersions } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { archiveVersionPdf, saveOriginalPdf } from "@/lib/pdf-engine";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const bookId = Number(id);
  if (!Number.isInteger(bookId) || bookId <= 0) {
    return NextResponse.json({ error: "معرف الكتاب غير صالح" }, { status: 400 });
  }

  const [book] = await db.select().from(books).where(eq(books.id, bookId)).limit(1);
  if (!book) {
    return NextResponse.json({ error: "الكتاب غير موجود" }, { status: 404 });
  }

  const [parts, versions] = await Promise.all([
    db.select().from(bookParts).where(eq(bookParts.bookId, bookId)).orderBy(bookParts.sortOrder, bookParts.id),
    db.select().from(fileVersions).where(eq(fileVersions.bookId, bookId)).orderBy(desc(fileVersions.versionNumber)),
  ]);

  return NextResponse.json({ book, parts, versions });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    const { id } = await context.params;
    const bookId = Number(id);
    if (!Number.isInteger(bookId) || bookId <= 0) {
      return NextResponse.json({ error: "معرف الكتاب غير صالح" }, { status: 400 });
    }

    const [existing] = await db.select().from(books).where(eq(books.id, bookId)).limit(1);
    if (!existing) {
      return NextResponse.json({ error: "الكتاب غير موجود" }, { status: 404 });
    }

    const contentType = req.headers.get("content-type") || "";
    const updates: Partial<typeof books.$inferInsert> = { updatedAt: new Date() };

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      if (form.has("title")) updates.title = String(form.get("title") || "").trim() || existing.title;
      if (form.has("author")) updates.author = String(form.get("author") || "").trim() || null;
      if (form.has("description")) updates.description = String(form.get("description") || "").trim() || null;
      if (form.has("notes")) updates.notes = String(form.get("notes") || "").trim() || null;
      if (form.has("status")) updates.status = String(form.get("status") || "active");
      const versionNote = String(form.get("versionNote") || "استبدال ملف PDF مع حفظ النسخة السابقة");

      const file = form.get("pdf");
      if (file && file instanceof File && file.size > 0) {
        const prevVersions = await db
          .select()
          .from(fileVersions)
          .where(eq(fileVersions.bookId, bookId))
          .orderBy(desc(fileVersions.versionNumber));
        const nextVer = (prevVersions[0]?.versionNumber ?? 0) + 1;

        // Archive previous PDF safely without losing it
        if (existing.pdfPath) {
          try {
            await archiveVersionPdf(existing.pdfPath, nextVer - 1);
          } catch {
            // previous file may already be archived
          }
        }

        const buf = new Uint8Array(await file.arrayBuffer());
        const saved = await saveOriginalPdf(buf, file.name);
        updates.pdfPath = saved.relPath;
        updates.pageCount = saved.pageCount;

        await db.insert(fileVersions).values({
          bookId,
          versionNumber: nextVer,
          filePath: saved.relPath,
          pageCount: saved.pageCount,
          fileSizeBytes: saved.sizeBytes,
          note: versionNote,
          createdBy: user?.id ?? null,
        });
      }
    } else {
      const body = await req.json();
      if (typeof body.title === "string" && body.title.trim()) updates.title = body.title.trim();
      if (typeof body.isFavorite === "boolean") updates.isFavorite = body.isFavorite;
      if (typeof body.status === "string") updates.status = body.status;
      if (body.stageId !== undefined) updates.stageId = Number(body.stageId) || null;
      if (body.gradeId !== undefined) updates.gradeId = Number(body.gradeId) || null;
      if (body.subjectId !== undefined) updates.subjectId = Number(body.subjectId) || null;
      if (body.teacherId !== undefined) updates.teacherId = Number(body.teacherId) || null;
      if (body.author !== undefined) updates.author = body.author ? String(body.author).trim() : null;
      if (body.description !== undefined) updates.description = body.description ? String(body.description).trim() : null;
      if (body.notes !== undefined) updates.notes = body.notes ? String(body.notes).trim() : null;
      if (body.coverUrl !== undefined) updates.coverUrl = body.coverUrl ? String(body.coverUrl).trim() : null;
    }

    const [updated] = await db
      .update(books)
      .set(updates)
      .where(eq(books.id, bookId))
      .returning();

    await logActivity({
      userId: user?.id,
      action: "تحديث كتاب",
      entityType: "book",
      entityId: bookId,
      details: updated.title,
    });

    return NextResponse.json({ book: updated });
  } catch (err) {
    console.error("Books PATCH error:", err);
    return NextResponse.json({ error: "تعذر تحديث الكتاب" }, { status: 400 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    const { id } = await context.params;
    const bookId = Number(id);
    if (!Number.isInteger(bookId) || bookId <= 0) {
      return NextResponse.json({ error: "معرف الكتاب غير صالح" }, { status: 400 });
    }
    const [deleted] = await db.delete(books).where(eq(books.id, bookId)).returning();
    if (!deleted) {
      return NextResponse.json({ error: "الكتاب غير موجود" }, { status: 404 });
    }
    await logActivity({
      userId: user?.id,
      action: "حذف كتاب",
      entityType: "book",
      entityId: bookId,
      details: deleted.title,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Books DELETE error:", err);
    return NextResponse.json({ error: "تعذر حذف الكتاب" }, { status: 400 });
  }
}
