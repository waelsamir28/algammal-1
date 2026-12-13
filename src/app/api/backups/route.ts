import { NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { db } from "@/db";
import {
  backups,
  bookParts,
  books,
  customers,
  expenses,
  grades,
  inventoryItems,
  inventoryMovements,
  invoices,
  orderItems,
  orders,
  payments,
  pricingFinishing,
  pricingPapers,
  pricingPrintRates,
  printJobs,
  settings,
  stages,
  subjects,
  suppliers,
  supplierTransactions,
  teachers,
} from "@/db/schema";
import { desc } from "drizzle-orm";
import { DIRS, ensureDataDirs, toRelativeDataPath } from "@/lib/pdf-engine";
import { getCurrentUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity";

export const dynamic = "force-dynamic";

export async function GET() {
  const rows = await db.select().from(backups).orderBy(desc(backups.createdAt));
  return NextResponse.json({ backups: rows });
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    const body = await req.json().catch(() => ({}));
    const backupType = body.backupType === "daily" ? "daily" : "manual";

    await ensureDataDirs();

    const payload = {
      app: "ALGAMMAL PRINT",
      version: "1.0.0",
      createdAt: new Date().toISOString(),
      backupType,
      tables: {
        stages: await db.select().from(stages),
        grades: await db.select().from(grades),
        subjects: await db.select().from(subjects),
        teachers: await db.select().from(teachers),
        books: await db.select().from(books),
        bookParts: await db.select().from(bookParts),
        pricingPapers: await db.select().from(pricingPapers),
        pricingPrintRates: await db.select().from(pricingPrintRates),
        pricingFinishing: await db.select().from(pricingFinishing),
        customers: await db.select().from(customers),
        suppliers: await db.select().from(suppliers),
        supplierTransactions: await db.select().from(supplierTransactions),
        orders: await db.select().from(orders),
        orderItems: await db.select().from(orderItems),
        invoices: await db.select().from(invoices),
        payments: await db.select().from(payments),
        printJobs: await db.select().from(printJobs),
        inventoryItems: await db.select().from(inventoryItems),
        inventoryMovements: await db.select().from(inventoryMovements),
        expenses: await db.select().from(expenses),
        settings: await db.select().from(settings),
      },
    };

    const recordCount = Object.values(payload.tables).reduce((s, arr) => s + arr.length, 0);
    const json = JSON.stringify(payload, null, 2);
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const fileName = `algammal-backup-${backupType}-${stamp}.json`;
    const dir = backupType === "daily" ? DIRS.backupsDaily : DIRS.backupsManual;
    const absPath = path.join(dir, fileName);
    await fs.writeFile(absPath, json, "utf-8");

    // Verify integrity by reading & parsing back
    const check = JSON.parse(await fs.readFile(absPath, "utf-8"));
    const status = check?.app === "ALGAMMAL PRINT" ? "verified" : "failed";

    const [row] = await db
      .insert(backups)
      .values({
        fileName,
        filePath: toRelativeDataPath(absPath),
        backupType,
        sizeBytes: Buffer.byteLength(json, "utf-8"),
        recordCount,
        status,
        createdBy: user?.id ?? null,
      })
      .returning();

    await logActivity({
      userId: user?.id,
      action: "إنشاء نسخة احتياطية",
      entityType: "backup",
      entityId: row.id,
      details: `${fileName} (${recordCount} سجل)`,
    });

    return NextResponse.json({ backup: row }, { status: 201 });
  } catch (err) {
    console.error("Backup POST error:", err);
    return NextResponse.json({ error: "تعذر إنشاء النسخة الاحتياطية" }, { status: 500 });
  }
}
