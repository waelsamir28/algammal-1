import { NextResponse } from "next/server";
import { db } from "@/db";
import { bookParts, books, orders, printJobs, settings } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { nextSequenceNumber } from "@/lib/sequences";
import { calculateSheetsPerCopy } from "@/lib/pricing-engine";
import { DEFAULT_PRINTERS } from "@/lib/constants";

export const dynamic = "force-dynamic";

export async function GET() {
  const [jobs, printersRow, foxitRow] = await Promise.all([
    db
      .select({
        id: printJobs.id,
        jobNumber: printJobs.jobNumber,
        orderId: printJobs.orderId,
        orderNumber: orders.orderNumber,
        customerName: orders.customerName,
        bookId: printJobs.bookId,
        partId: printJobs.partId,
        fileTitle: printJobs.fileTitle,
        filePath: printJobs.filePath,
        printerName: printJobs.printerName,
        pageRange: printJobs.pageRange,
        copies: printJobs.copies,
        colorMode: printJobs.colorMode,
        sideMode: printJobs.sideMode,
        paperSize: printJobs.paperSize,
        orientation: printJobs.orientation,
        estimatedSheets: printJobs.estimatedSheets,
        status: printJobs.status,
        statusNote: printJobs.statusNote,
        confirmedManually: printJobs.confirmedManually,
        createdAt: printJobs.createdAt,
        updatedAt: printJobs.updatedAt,
      })
      .from(printJobs)
      .leftJoin(orders, eq(printJobs.orderId, orders.id))
      .orderBy(desc(printJobs.createdAt)),
    db.select().from(settings).where(eq(settings.key, "printers_list")).limit(1),
    db.select().from(settings).where(eq(settings.key, "foxit_reader_path")).limit(1),
  ]);

  let printers = DEFAULT_PRINTERS;
  if (printersRow[0]?.value) {
    try {
      const parsed = JSON.parse(printersRow[0].value);
      if (Array.isArray(parsed) && parsed.length > 0) printers = parsed;
    } catch {
      // ignore
    }
  }

  return NextResponse.json({
    jobs,
    printers,
    foxitPath: foxitRow[0]?.value || "",
  });
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    const body = await req.json();

    const bookId = Number(body.bookId || 0) || null;
    const partId = Number(body.partId || 0) || null;
    let fileTitle = String(body.fileTitle || "").trim();
    let filePath: string | null = body.filePath || null;
    let pageCount = Math.max(1, Math.trunc(Number(body.pageCount || 1)));

    if (partId) {
      const [p] = await db.select().from(bookParts).where(eq(bookParts.id, partId)).limit(1);
      if (p) {
        fileTitle = fileTitle || p.title;
        filePath = p.pdfPath;
        pageCount = p.pageCount;
      }
    } else if (bookId) {
      const [b] = await db.select().from(books).where(eq(books.id, bookId)).limit(1);
      if (b) {
        fileTitle = fileTitle || b.title;
        filePath = b.pdfPath;
        pageCount = b.pageCount;
      }
    }

    if (!fileTitle) {
      return NextResponse.json({ error: "يجب تحديد ملف أو عنوان مهمة الطباعة" }, { status: 400 });
    }

    const copies = Math.max(1, Math.trunc(Number(body.copies || 1)));
    const sideMode = body.sideMode === "single" ? "single" : "duplex";
    const colorMode = body.colorMode === "color" ? "color" : "bw";
    const estimatedSheets = calculateSheetsPerCopy(pageCount, sideMode) * copies;

    const job = await db.transaction(async (tx) => {
      const jobNumber = await nextSequenceNumber(tx, "print_job", "PRN", 1000);
      const [row] = await tx
        .insert(printJobs)
        .values({
          jobNumber,
          orderId: Number(body.orderId || 0) || null,
          bookId,
          partId,
          fileTitle,
          filePath,
          printerName: String(body.printerName || DEFAULT_PRINTERS[0]),
          pageRange: String(body.pageRange || `1-${pageCount}`),
          copies,
          colorMode,
          sideMode,
          paperSize: String(body.paperSize || "A4"),
          orientation: body.orientation === "landscape" ? "landscape" : "portrait",
          estimatedSheets,
          status: "prepared",
          createdBy: user?.id ?? null,
        })
        .returning();
      return row;
    });

    await logActivity({
      userId: user?.id,
      action: "تجهيز مهمة طباعة",
      entityType: "print_job",
      entityId: job.jobNumber,
      details: `${fileTitle} (${copies} نسخة — ${estimatedSheets} ورقة)`,
    });

    return NextResponse.json({ job }, { status: 201 });
  } catch (err) {
    console.error("PrintJobs POST error:", err);
    return NextResponse.json({ error: "تعذر إنشاء مهمة الطباعة" }, { status: 400 });
  }
}
