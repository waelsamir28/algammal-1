import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export const DATA_ROOT = path.resolve(process.env.ALGAMMAL_DATA_DIR || path.join(process.cwd(), "data"));
export const DIRS = {
  originals: path.join(DATA_ROOT, "documents", "originals"),
  parts: path.join(DATA_ROOT, "documents", "parts"),
  covers: path.join(DATA_ROOT, "documents", "covers"),
  versions: path.join(DATA_ROOT, "documents", "versions"),
  backupsManual: path.join(DATA_ROOT, "backups", "manual"),
  backupsDaily: path.join(DATA_ROOT, "backups", "daily"),
  exports: path.join(DATA_ROOT, "exports"),
  watch: path.join(DATA_ROOT, "watch"),
  temp: path.join(DATA_ROOT, "temp"),
};

export async function ensureDataDirs(): Promise<void> {
  await Promise.all(
    Object.values(DIRS).map((dir) => fs.mkdir(dir, { recursive: true }))
  );
}

/**
 * Resolve a relative path stored in DB (e.g. "documents/originals/abc.pdf")
 * safely inside DATA_ROOT, preventing directory traversal.
 */
export function resolveDataPath(relPath: string): string {
  const normalized = relPath.replace(/\\/g, "/").replace(/^\/+/, "");
  const full = path.resolve(DATA_ROOT, normalized);
  if (!full.startsWith(DATA_ROOT + path.sep) && full !== DATA_ROOT) {
    throw new Error("Invalid file path");
  }
  return full;
}

export function toRelativeDataPath(absPath: string): string {
  return path.relative(DATA_ROOT, absPath).replace(/\\/g, "/");
}

function safeSlug(name: string): string {
  const base = name
    .replace(/\.pdf$/i, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  const id = crypto.randomBytes(4).toString("hex");
  return `${base || "doc"}-${id}.pdf`;
}

export async function inspectPdfBuffer(
  buffer: Uint8Array
): Promise<{ pageCount: number; sizeBytes: number }> {
  const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });
  const pageCount = doc.getPageCount();
  if (pageCount < 1) {
    throw new Error("ملف PDF فارغ أو غير صالح");
  }
  return { pageCount, sizeBytes: buffer.byteLength };
}

export async function saveOriginalPdf(
  buffer: Uint8Array,
  originalName: string
): Promise<{ relPath: string; pageCount: number; sizeBytes: number }> {
  await ensureDataDirs();
  const info = await inspectPdfBuffer(buffer);
  const fileName = safeSlug(originalName);
  const absPath = path.join(DIRS.originals, fileName);
  await fs.writeFile(absPath, buffer);
  return {
    relPath: toRelativeDataPath(absPath),
    pageCount: info.pageCount,
    sizeBytes: info.sizeBytes,
  };
}

export async function archiveVersionPdf(
  existingRelPath: string,
  versionNumber: number
): Promise<{ relPath: string; sizeBytes: number }> {
  await ensureDataDirs();
  const srcAbs = resolveDataPath(existingRelPath);
  const ext = path.extname(srcAbs) || ".pdf";
  const base = path.basename(srcAbs, ext);
  const destAbs = path.join(DIRS.versions, `${base}-v${versionNumber}${ext}`);
  await fs.copyFile(srcAbs, destAbs);
  const stat = await fs.stat(destAbs);
  return { relPath: toRelativeDataPath(destAbs), sizeBytes: stat.size };
}

/**
 * Safely splits a PDF into [startPage, endPage] (1-indexed inclusive).
 * Does NOT modify the original file. Verifies output PDF before returning.
 */
export async function splitPdfRange(
  sourceRelPath: string,
  startPage: number,
  endPage: number,
  label: string
): Promise<{ relPath: string; pageCount: number; sizeBytes: number }> {
  await ensureDataDirs();
  const srcAbs = resolveDataPath(sourceRelPath);
  const srcBytes = await fs.readFile(srcAbs);
  const srcDoc = await PDFDocument.load(srcBytes, { ignoreEncryption: true });
  const total = srcDoc.getPageCount();

  if (startPage < 1 || endPage < startPage || endPage > total) {
    throw new Error(`نطاق الصفحات غير صالح. الملف يحتوي على ${total} صفحة.`);
  }

  const outDoc = await PDFDocument.create();
  const indices: number[] = [];
  for (let p = startPage; p <= endPage; p++) {
    indices.push(p - 1);
  }
  const copied = await outDoc.copyPages(srcDoc, indices);
  copied.forEach((page) => outDoc.addPage(page));

  const outBytes = await outDoc.save();
  // Verify integrity before committing
  const verified = await inspectPdfBuffer(outBytes);
  const expected = endPage - startPage + 1;
  if (verified.pageCount !== expected) {
    throw new Error("فشل التحقق من سلامة ملف PDF الناتج بعد التقسيم");
  }

  const fileName = safeSlug(`${label}-p${startPage}-${endPage}`);
  const destAbs = path.join(DIRS.parts, fileName);
  await fs.writeFile(destAbs, outBytes);

  return {
    relPath: toRelativeDataPath(destAbs),
    pageCount: verified.pageCount,
    sizeBytes: verified.sizeBytes,
  };
}

export async function mergePdfFiles(
  sourceRelPaths: string[],
  outputLabel: string
): Promise<{ relPath: string; pageCount: number; sizeBytes: number }> {
  if (sourceRelPaths.length < 2) {
    throw new Error("يجب اختيار ملفين على الأقل للدمج");
  }
  await ensureDataDirs();
  const merged = await PDFDocument.create();

  for (const rel of sourceRelPaths) {
    const abs = resolveDataPath(rel);
    const bytes = await fs.readFile(abs);
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const pages = await merged.copyPages(doc, doc.getPageIndices());
    pages.forEach((p) => merged.addPage(p));
  }

  const outBytes = await merged.save();
  const verified = await inspectPdfBuffer(outBytes);
  const fileName = safeSlug(`merged-${outputLabel}`);
  const destAbs = path.join(DIRS.originals, fileName);
  await fs.writeFile(destAbs, outBytes);

  return {
    relPath: toRelativeDataPath(destAbs),
    pageCount: verified.pageCount,
    sizeBytes: verified.sizeBytes,
  };
}

/**
 * Generates a lightweight, genuine multi-page PDF document (used for seeding
 * sample educational books so preview, split, merge, and 101-page duplex
 * verification work immediately out of the box).
 */
export async function createSamplePdf(
  fileName: string,
  englishTitle: string,
  subjectCode: string,
  pageCount: number,
  targetDir: "originals" | "watch" = "originals"
): Promise<{ relPath: string; pageCount: number; sizeBytes: number }> {
  await ensureDataDirs();
  const doc = await PDFDocument.create();
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await doc.embedFont(StandardFonts.Helvetica);

  const navy = rgb(15 / 255, 30 / 255, 58 / 255);
  const blue = rgb(37 / 255, 99 / 255, 235 / 255);
  const orange = rgb(249 / 255, 115 / 255, 22 / 255);
  const slate = rgb(71 / 255, 85 / 255, 105 / 255);
  const light = rgb(241 / 255, 245 / 255, 249 / 255);

  for (let i = 1; i <= pageCount; i++) {
    const page = doc.addPage([595.28, 841.89]); // A4
    const { width, height } = page.getSize();

    if (i === 1) {
      page.drawRectangle({ x: 0, y: 0, width, height, color: navy });
      page.drawRectangle({ x: 0, y: height - 18, width, height: 18, color: orange });
      page.drawRectangle({ x: 48, y: height - 300, width: width - 96, height: 180, color: blue });
      page.drawText("ALGAMMAL PRINT - DIGITAL LIBRARY", {
        x: 68,
        y: height - 165,
        size: 12,
        font: fontBold,
        color: rgb(1, 1, 1),
      });
      page.drawText(englishTitle.slice(0, 38), {
        x: 68,
        y: height - 210,
        size: 24,
        font: fontBold,
        color: rgb(1, 1, 1),
      });
      page.drawText(`Subject: ${subjectCode}   |   Total Pages: ${pageCount}`, {
        x: 68,
        y: height - 250,
        size: 13,
        font: fontReg,
        color: rgb(0.9, 0.94, 1),
      });
      page.drawText("Educational Study Notebook - Sample Document", {
        x: 68,
        y: 80,
        size: 11,
        font: fontReg,
        color: rgb(0.75, 0.82, 0.92),
      });
    } else {
      page.drawRectangle({ x: 0, y: height - 54, width, height: 54, color: light });
      page.drawRectangle({ x: 0, y: height - 54, width, height: 3, color: blue });
      page.drawText(`ALGAMMAL PRINT  |  ${englishTitle.slice(0, 42)}`, {
        x: 42,
        y: height - 34,
        size: 10,
        font: fontBold,
        color: navy,
      });
      page.drawText(`Page ${i} / ${pageCount}`, {
        x: width - 120,
        y: height - 34,
        size: 10,
        font: fontReg,
        color: slate,
      });

      const unitNum = Math.ceil((i - 1) / 15);
      page.drawText(`Unit ${unitNum} - Lesson Notes (${subjectCode})`, {
        x: 42,
        y: height - 105,
        size: 16,
        font: fontBold,
        color: navy,
      });

      for (let line = 0; line < 14; line++) {
        const y = height - 150 - line * 36;
        page.drawRectangle({
          x: 42,
          y,
          width: width - 84 - (line % 3 === 0 ? 120 : 0),
          height: 1.2,
          color: rgb(0.84, 0.88, 0.93),
        });
      }

      page.drawRectangle({ x: 42, y: 40, width: width - 84, height: 1, color: orange });
      page.drawText(`ALGAMMAL PRINT - Ordinary Print Copy - Page ${i}`, {
        x: 42,
        y: 24,
        size: 9,
        font: fontReg,
        color: slate,
      });
    }
  }

  const bytes = await doc.save();
  const destAbs = path.join(targetDir === "watch" ? DIRS.watch : DIRS.originals, fileName);
  await fs.writeFile(destAbs, bytes);
  return {
    relPath: toRelativeDataPath(destAbs),
    pageCount,
    sizeBytes: bytes.byteLength,
  };
}

export async function fileExistsInData(relPath: string | null | undefined): Promise<boolean> {
  if (!relPath) return false;
  try {
    await fs.access(resolveDataPath(relPath));
    return true;
  } catch {
    return false;
  }
}
