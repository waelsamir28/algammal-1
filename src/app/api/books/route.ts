import { NextResponse } from "next/server";
import { db } from "@/db";
import {
  bookParts,
  books,
  fileVersions,
  grades,
  stages,
  subjects,
  teachers,
} from "@/db/schema";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { saveOriginalPdf, splitPdfRange, mergePdfFiles } from "@/lib/pdf-engine";
import { DEFAULT_COVERS } from "@/lib/constants";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const q = (url.searchParams.get("q") || "").trim();
    const stageId = Number(url.searchParams.get("stageId") || 0);
    const gradeId = Number(url.searchParams.get("gradeId") || 0);
    const subjectId = Number(url.searchParams.get("subjectId") || 0);
    const teacherId = Number(url.searchParams.get("teacherId") || 0);
    const favorite = url.searchParams.get("favorite") === "1";
    const sort = url.searchParams.get("sort") || "recent"; // recent | popular | title

    const conditions = [];
    if (q) {
      const pattern = `%${q}%`;
      conditions.push(
        or(
          ilike(books.title, pattern),
          ilike(books.author, pattern),
          ilike(books.description, pattern)
        )
      );
    }
    if (stageId > 0) conditions.push(eq(books.stageId, stageId));
    if (gradeId > 0) conditions.push(eq(books.gradeId, gradeId));
    if (subjectId > 0) conditions.push(eq(books.subjectId, subjectId));
    if (teacherId > 0) conditions.push(eq(books.teacherId, teacherId));
    if (favorite) conditions.push(eq(books.isFavorite, true));

    const orderByClause =
      sort === "popular"
        ? desc(books.usageCount)
        : sort === "title"
          ? books.title
          : desc(books.createdAt);

    const rows = await db
      .select({
        id: books.id,
        title: books.title,
        stageId: books.stageId,
        stageName: stages.name,
        gradeId: books.gradeId,
        gradeName: grades.name,
        subjectId: books.subjectId,
        subjectName: subjects.name,
        teacherId: books.teacherId,
        teacherName: teachers.name,
        author: books.author,
        description: books.description,
        coverUrl: books.coverUrl,
        pdfPath: books.pdfPath,
        pageCount: books.pageCount,
        status: books.status,
        isFavorite: books.isFavorite,
        usageCount: books.usageCount,
        notes: books.notes,
        createdAt: books.createdAt,
        partsCount: sql<number>`(SELECT count(*)::int FROM book_parts bp WHERE bp.book_id = ${books.id})`,
      })
      .from(books)
      .leftJoin(stages, eq(books.stageId, stages.id))
      .leftJoin(grades, eq(books.gradeId, grades.id))
      .leftJoin(subjects, eq(books.subjectId, subjects.id))
      .leftJoin(teachers, eq(books.teacherId, teachers.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(orderByClause);

    const allParts = await db
      .select()
      .from(bookParts)
      .orderBy(bookParts.sortOrder, bookParts.id);

    const partsByBook = new Map<number, typeof allParts>();
    for (const p of allParts) {
      const list = partsByBook.get(p.bookId) || [];
      list.push(p);
      partsByBook.set(p.bookId, list);
    }

    return NextResponse.json({
      books: rows.map((r) => ({
        ...r,
        parts: partsByBook.get(r.id) || [],
      })),
    });
  } catch (err) {
    console.error("Books GET error:", err);
    return NextResponse.json({ error: "تعذر تحميل المكتبة الرقمية" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    const contentType = req.headers.get("content-type") || "";

    let title = "";
    let stageId: number | null = null;
    let gradeId: number | null = null;
    let subjectId: number | null = null;
    let teacherId: number | null = null;
    let author: string | null = null;
    let description: string | null = null;
    let notes: string | null = null;
    let coverUrl: string | null = null;
    let pdfPath: string | null = null;
    let pageCount = 0;
    let fileSizeBytes = 0;
    let preparedParts: { title: string; startPage: number; endPage: number; pageCount: number; pdfPath: string; sortOrder: number }[] = [];

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      title = String(form.get("title") || "").trim();
      stageId = Number(form.get("stageId") || 0) || null;
      gradeId = Number(form.get("gradeId") || 0) || null;
      subjectId = Number(form.get("subjectId") || 0) || null;
      teacherId = Number(form.get("teacherId") || 0) || null;
      author = String(form.get("author") || "").trim() || null;
      description = String(form.get("description") || "").trim() || null;
      notes = String(form.get("notes") || "").trim() || null;
      coverUrl = String(form.get("coverUrl") || "").trim() || null;
      pageCount = Number(form.get("pageCount") || 0) || 0;

      const file = form.get("pdf");
      if (file && file instanceof File && file.size > 0) {
        if (!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf") {
          return NextResponse.json({ error: "يجب رفع ملف PDF صالح" }, { status: 400 });
        }
        const buf = new Uint8Array(await file.arrayBuffer());
        const saved = await saveOriginalPdf(buf, file.name);
        pdfPath = saved.relPath;
        pageCount = saved.pageCount;
        fileSizeBytes = saved.sizeBytes;
        const cover = form.get("coverPdf");
        let coverPath: string | null = null;
        if (cover instanceof File && cover.size) {
          if (!cover.name.toLowerCase().endsWith(".pdf")) throw new Error("الغلاف يجب أن يكون ملف PDF");
          coverPath = (await saveOriginalPdf(new Uint8Array(await cover.arrayBuffer()), cover.name)).relPath;
        }
        const rawParts: unknown = JSON.parse(String(form.get("parts") || "[]"));
        if (!Array.isArray(rawParts) || rawParts.length > 100) throw new Error("بيانات الأجزاء غير صحيحة");
        for (const [index, part] of rawParts.entries()) {
          const title = String(part.title || "").trim();
          const startPage = Number(part.startPage), endPage = Number(part.endPage);
          if (!title || !Number.isInteger(startPage) || !Number.isInteger(endPage) || startPage < 1 || endPage < startPage || endPage > saved.pageCount) throw new Error("راجع أسماء الأجزاء وأرقام الصفحات");
          if (part.includeCover && !coverPath) throw new Error("اختر ملف غلاف قبل إضافته إلى جزء");
          const split = await splitPdfRange(saved.relPath, startPage, endPage, `part-${index}`);
          const result = part.includeCover && coverPath ? await mergePdfFiles([coverPath, split.relPath], `part-${index}`) : split;
          preparedParts.push({ title, startPage, endPage, pageCount: result.pageCount, pdfPath: result.relPath, sortOrder: index + 1 });
        }
        if (coverPath) {
          const combined = await mergePdfFiles([coverPath, saved.relPath], "book-with-cover");
          pdfPath = combined.relPath;
          pageCount = combined.pageCount;
          fileSizeBytes = combined.sizeBytes;
        }
      }
    } else {
      const body = await req.json();
      title = String(body.title || "").trim();
      stageId = Number(body.stageId || 0) || null;
      gradeId = Number(body.gradeId || 0) || null;
      subjectId = Number(body.subjectId || 0) || null;
      teacherId = Number(body.teacherId || 0) || null;
      author = body.author ? String(body.author).trim() : null;
      description = body.description ? String(body.description).trim() : null;
      notes = body.notes ? String(body.notes).trim() : null;
      coverUrl = body.coverUrl ? String(body.coverUrl).trim() : null;
      pageCount = Math.max(0, Number(body.pageCount || 0));
    }

    if (title.length < 2) {
      return NextResponse.json({ error: "اسم الكتاب أو المذكرة مطلوب" }, { status: 400 });
    }

    if (!coverUrl) {
      coverUrl = DEFAULT_COVERS[Math.floor(Math.random() * DEFAULT_COVERS.length)];
    }

    const [created] = await db
      .insert(books)
      .values({
        title,
        stageId,
        gradeId,
        subjectId,
        teacherId,
        author,
        description,
        coverUrl,
        pdfPath,
        pageCount,
        notes,
        createdBy: user?.id ?? null,
      })
      .returning();

    if (preparedParts.length) {
      await db.insert(bookParts).values(preparedParts.map(part => ({ ...part, bookId: created.id })));
    }
    if (pdfPath) {
      await db.insert(fileVersions).values({
        bookId: created.id,
        versionNumber: 1,
        filePath: pdfPath,
        pageCount,
        fileSizeBytes,
        note: "النسخة الأصلية عند الاستيراد",
        createdBy: user?.id ?? null,
      });
    }

    await logActivity({
      userId: user?.id,
      action: "إضافة كتاب",
      entityType: "book",
      entityId: created.id,
      details: `${created.title} (${pageCount} صفحة)`,
    });

    return NextResponse.json({ book: created }, { status: 201 });
  } catch (err) {
    console.error("Books POST error:", err);
    const msg = err instanceof Error ? err.message : "تعذر حفظ الكتاب";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
