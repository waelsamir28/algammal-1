import "dotenv/config";
import { migrate } from "drizzle-orm/pglite/migrator";
import { count } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { db, client } from "./index";
import { users, stages, grades, subjects, pricingPapers, pricingPrintRates, pricingFinishing, inventoryItems, settings } from "./schema";
import { ensureDataDirs } from "../lib/pdf-engine";

async function seed() {
  await migrate(db, { migrationsFolder: process.env.ALGAMMAL_MIGRATIONS_DIR || "./drizzle" });
  await ensureDataDirs();
  const [{ value }] = await db.select({ value: count() }).from(users);
  // Never reset a working installation or replace its data during an update.
  if (Number(value)) {
    // Existing prices were per printed page; require explicit review before applying them per sheet.
    await db.insert(settings).values({ key: "book_pricing_unit", value: "review_required" }).onConflictDoNothing();
    // Preserve old inventory; create a separate sheet-based item only when missing.
    await db.insert(inventoryItems).values({ code: "PAPER", name: "ورق", category: "paper", unit: "ورقة", reorderLevel: 100 }).onConflictDoNothing();
    return;
  }
  await db.transaction(async tx => {
    const passwordHash = await bcrypt.hash("admin123", 10);
    await tx.insert(users).values({ username: "admin", fullName: "مدير النظام", role: "admin", passwordHash });
    const [primary, prep, secondary] = await tx.insert(stages).values([
      { name: "المرحلة الابتدائية", sortOrder: 1 }, { name: "المرحلة الإعدادية", sortOrder: 2 }, { name: "المرحلة الثانوية", sortOrder: 3 },
    ]).returning();
    const gradeNames = ["الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس"];
    await tx.insert(grades).values([
      ...gradeNames.map((name, i) => ({ stageId: primary.id, name: `الصف ${name} الابتدائي`, sortOrder: i + 1 })),
      ...gradeNames.slice(0, 3).map((name, i) => ({ stageId: prep.id, name: `الصف ${name} الإعدادي`, sortOrder: i + 1 })),
      ...gradeNames.slice(0, 3).map((name, i) => ({ stageId: secondary.id, name: `الصف ${name} الثانوي`, sortOrder: i + 1 })),
    ]);
    await tx.insert(subjects).values(["اللغة العربية", "اللغة الإنجليزية", "الرياضيات", "العلوم", "الدراسات الاجتماعية", "الفيزياء", "الكيمياء", "الأحياء", "التاريخ", "الجغرافيا"].map(name => ({ name })));
    const [paper] = await tx.insert(pricingPapers).values({ name: "ورق", size: "A4", sheetCostPiasters: 0, wastePercentBps: 0, isDefault: true }).returning();
    await tx.insert(pricingPrintRates).values(["single", "duplex"].flatMap(sideMode => ["bw", "color"].map(colorMode => ({ paperId: paper.id, colorMode, sideMode, pricePerPagePiasters: 0, costPerPagePiasters: 0 }))));
    await tx.insert(pricingFinishing).values([
      { name: "غلاف وتدبيس", category: "cover", pricePiasters: 0, costPiasters: 0 },
      { name: "تكعيب سلك", category: "wire", pricePiasters: 0, costPiasters: 0 },
    ]);
    await tx.insert(inventoryItems).values([
      { code: "PAPER", name: "ورق", category: "paper", unit: "ورقة", reorderLevel: 100 },
      { code: "COVER", name: "غلاف تكعيب", category: "cover", unit: "غلاف", reorderLevel: 10 },
      { code: "WIRE", name: "سلك تكعيب", category: "wire", unit: "سلك", reorderLevel: 10 },
    ]);
    await tx.insert(settings).values([
      { key: "shop_name_ar", value: "الجمال برنت" }, { key: "shop_name_en", value: "ALGAMMAL PRINT" },
      { key: "rounding_step_piasters", value: "1" }, { key: "book_pricing_unit", value: "sheet" }, { key: "printers_list", value: "[]" },
    ]);
  });
  console.log("تم تجهيز قاعدة بيانات فارغة. اضبط الأسعار قبل البيع.");
}
seed().catch(err => { console.error(err); process.exitCode = 1; }).finally(() => client.close());
