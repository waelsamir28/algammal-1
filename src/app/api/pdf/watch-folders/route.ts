import { NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { db } from "@/db";
import { books, fileVersions, watchFolders } from "@/db/schema";
import { eq } from "drizzle-orm";
import { DATA_ROOT, ensureDataDirs, saveOriginalPdf } from "@/lib/pdf-engine";
import { getCurrentUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { DEFAULT_COVERS } from "@/lib/constants";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureDataDirs();
  const folders = await db.select().from(watchFolders).orderBy(watchFolders.id);
  const enriched = await Promise.all(
    folders.map(async (f) => {
      let pendingFiles: string[] = [];
      try {
        const entries = await fs.readdir(f.folderPath);
        pendingFiles = entries.filter((e) => e.toLowerCase().endsWith(".pdf"));
      } catch {
        pendingFiles = [];
      }
      return { ...f, pendingFiles };
    })
  );
  return NextResponse.json({ folders: enriched });
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    const body = await req.json();

    // Scan & import action
    if (body.action === "scan") {
      const folderId = Number(body.folderId);
      const [folder] = await db
        .select()
        .from(watchFolders)
        .where(eq(watchFolders.id, folderId))
        .limit(1);
      if (!folder) {
        return NextResponse.json({ error: "المجلد غير موجود" }, { status: 404 });
      }

      // Security: only scan folders under DATA_ROOT
      const resolved = path.resolve(folder.folderPath);
      if (path.relative(DATA_ROOT, resolved).startsWith("..") || path.isAbsolute(path.relative(DATA_ROOT, resolved))) {
        return NextResponse.json({ error: "المسار خارج نطاق مجلد البيانات المسموح" }, { status: 400 });
      }

      let entries: string[] = [];
      try {
        entries = (await fs.readdir(resolved)).filter((e) => e.toLowerCase().endsWith(".pdf"));
      } catch {
        return NextResponse.json({ error: "تعذر قراءة المجلد" }, { status: 400 });
      }

      const imported: string[] = [];
      for (const fileName of entries) {
        const fullPath = path.join(resolved, fileName);
        const buf = new Uint8Array(await fs.readFile(fullPath));
        const saved = await saveOriginalPdf(buf, fileName);
        const cleanTitle = fileName.replace(/\.pdf$/i, "").replace(/[-_]+/g, " ");

        const [created] = await db
          .insert(books)
          .values({
            title: `مستورد: ${cleanTitle}`,
            stageId: folder.defaultStageId,
            subjectId: folder.defaultSubjectId,
            coverUrl: DEFAULT_COVERS[imported.length % DEFAULT_COVERS.length],
            pdfPath: saved.relPath,
            pageCount: saved.pageCount,
            description: "تم الاستيراد تلقائياً من مجلد المراقبة (Watch Folder)",
            createdBy: user?.id ?? null,
          })
          .returning();

        await db.insert(fileVersions).values({
          bookId: created.id,
          versionNumber: 1,
          filePath: saved.relPath,
          pageCount: saved.pageCount,
          fileSizeBytes: saved.sizeBytes,
          note: "استيراد تلقائي من Watch Folder",
          createdBy: user?.id ?? null,
        });

        await fs.unlink(fullPath);
        imported.push(fileName);
      }

      await db
        .update(watchFolders)
        .set({ lastScannedAt: new Date() })
        .where(eq(watchFolders.id, folder.id));

      if (imported.length > 0) {
        await logActivity({
          userId: user?.id,
          action: "استيراد Watch Folder",
          entityType: "watch_folder",
          entityId: folder.id,
          details: `تم استيراد ${imported.length} ملف PDF`,
        });
      }

      return NextResponse.json({ importedCount: imported.length, imported });
    }

    // Add new watch folder (confined inside data/watch/<name>)
    const subName = String(body.folderName || "").replace(/[^a-zA-Z0-9_-]/g, "").trim();
    if (!subName) {
      return NextResponse.json({ error: "اسم المجلد مطلوب (أحرف إنجليزية وأرقام)" }, { status: 400 });
    }
    const target = path.join(DATA_ROOT, "watch", subName);
    await fs.mkdir(target, { recursive: true });
    const [row] = await db
      .insert(watchFolders)
      .values({
        folderPath: target,
        autoImport: Boolean(body.autoImport ?? true),
        defaultStageId: Number(body.defaultStageId || 0) || null,
        defaultSubjectId: Number(body.defaultSubjectId || 0) || null,
        isActive: true,
      })
      .returning();

    return NextResponse.json({ folder: row }, { status: 201 });
  } catch (err) {
    console.error("Watch folder error:", err);
    return NextResponse.json({ error: "تعذر تنفيذ العملية" }, { status: 400 });
  }
}
