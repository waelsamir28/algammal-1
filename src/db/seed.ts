import "dotenv/config";
import { db, client } from "./index";
import { migrate } from "drizzle-orm/pglite/migrator";
import {
  users,
  stages,
  grades,
  subjects,
  teachers,
  books,
  bookParts,
  fileVersions,
  watchFolders,
  pricingPapers,
  pricingPrintRates,
  pricingFinishing,
  customers,
  suppliers,
  supplierTransactions,
  baskets,
  basketItems,
  sequences,
  orders,
  orderItems,
  invoices,
  payments,
  printJobs,
  inventoryItems,
  inventoryMovements,
  expenses,
  settings,
  activityLogs,
} from "./schema";
import { count } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { createSamplePdf, ensureDataDirs, splitPdfRange, DIRS } from "../lib/pdf-engine";
import { calculateSheetsPerCopy } from "../lib/pricing-engine";

async function seed() {
  console.log("🌱 Starting ALGAMMAL PRINT seed...");
  await migrate(db, { migrationsFolder: process.env.ALGAMMAL_MIGRATIONS_DIR || "./drizzle" });
  await ensureDataDirs();

  // Check if already seeded (idempotent)
  const [{ value: existingUsers }] = await db.select({ value: count() }).from(users);
  if (Number(existingUsers) > 0) {
    console.log("✅ Database already seeded. Skipping.");
    return;
  }

  // 1. Users (4 roles)
  const [adminHash, salesHash, printerHash, invHash] = await Promise.all([
    bcrypt.hash("admin123", 10),
    bcrypt.hash("sales123", 10),
    bcrypt.hash("printer123", 10),
    bcrypt.hash("inv123", 10),
  ]);

  const insertedUsers = await db
    .insert(users)
    .values([
      { username: "admin", fullName: "أحمد الجمال", passwordHash: adminHash, role: "admin" },
      { username: "sales", fullName: "سارة محمود", passwordHash: salesHash, role: "sales" },
      { username: "printer", fullName: "كريم حسن", passwordHash: printerHash, role: "printer" },
      { username: "inventory", fullName: "مصطفى عادل", passwordHash: invHash, role: "inventory" },
    ])
    .returning();
  const admin = insertedUsers[0];
  const salesUser = insertedUsers[1];
  const printerUser = insertedUsers[2];
  const invUser = insertedUsers[3];

  // 2. Taxonomy: Stages, Grades, Subjects, Teachers
  const insertedStages = await db
    .insert(stages)
    .values([
      { name: "المرحلة الابتدائية", sortOrder: 1 },
      { name: "المرحلة الإعدادية", sortOrder: 2 },
      { name: "المرحلة الثانوية", sortOrder: 3 },
    ])
    .returning();
  const [primary, prep, secondary] = insertedStages;

  const insertedGrades = await db
    .insert(grades)
    .values([
      { stageId: primary.id, name: "الصف الخامس الابتدائي", sortOrder: 1 },
      { stageId: primary.id, name: "الصف السادس الابتدائي", sortOrder: 2 },
      { stageId: prep.id, name: "الصف الأول الإعدادي", sortOrder: 3 },
      { stageId: prep.id, name: "الصف الثالث الإعدادي", sortOrder: 4 },
      { stageId: secondary.id, name: "الصف الأول الثانوي", sortOrder: 5 },
      { stageId: secondary.id, name: "الصف الثاني الثانوي", sortOrder: 6 },
      { stageId: secondary.id, name: "الصف الثالث الثانوي", sortOrder: 7 },
    ])
    .returning();
  const [, g6, g7, g9, g10, g11, g12] = insertedGrades;

  const insertedSubjects = await db
    .insert(subjects)
    .values([
      { name: "الفيزياء" },
      { name: "الرياضيات" },
      { name: "الكيمياء" },
      { name: "اللغة العربية" },
      { name: "اللغة الإنجليزية" },
      { name: "الأحياء" },
      { name: "التاريخ والجغرافيا" },
    ])
    .returning();
  const [subPhys, subMath, subChem, subAr, subEn, subBio, subHist] = insertedSubjects;

  const insertedTeachers = await db
    .insert(teachers)
    .values([
      { name: "أ. محمد الشافعي", phone: "01001234561", subjectId: subPhys.id, notes: "مدرس أول فيزياء ثانوية عامة" },
      { name: "أ. طارق عبد الرحمن", phone: "01001234562", subjectId: subMath.id, notes: "تفاضل وتكامل وجبر" },
      { name: "د. هاني سليمان", phone: "01001234563", subjectId: subChem.id, notes: "كيمياء عضوية وعامة" },
      { name: "أ. علاء الدين فاروق", phone: "01001234564", subjectId: subAr.id, notes: "نحو وبلاغة وأدب" },
      { name: "م. نادية الزيات", phone: "01001234565", subjectId: subEn.id, notes: "منهج إنجليزي مطور" },
      { name: "د. ياسر منصور", phone: "01001234566", subjectId: subBio.id, notes: "أحياء ثانوية عامة" },
      { name: "أ. سمير الحناوي", phone: "01001234567", subjectId: subHist.id, notes: "دراسات اجتماعية وتاريخ" },
    ])
    .returning();
  const [tPhys, tMath, tChem, tAr, tEn, tBio, tHist] = insertedTeachers;

  // 3. Generate genuine sample PDFs (including 101-page physics book for duplex = 51 sheets test!)
  console.log("📄 Generating sample PDF files...");
  const pdfPhys = await createSamplePdf("physics-3sec-101p.pdf", "Physics 3rd Secondary - Full Guide", "PHYS-3S", 101);
  const pdfMath = await createSamplePdf("calculus-3sec-84p.pdf", "Calculus & Algebra 3rd Secondary", "MATH-3S", 84);
  const pdfChem = await createSamplePdf("chemistry-3sec-68p.pdf", "Organic Chemistry Master Notes", "CHEM-3S", 68);
  const pdfAr = await createSamplePdf("arabic-3sec-72p.pdf", "Arabic Grammar & Rhetoric", "ARAB-3S", 72);
  const pdfEn = await createSamplePdf("english-2sec-56p.pdf", "English Skills & Practice 2nd Sec", "ENGL-2S", 56);
  const pdfBio = await createSamplePdf("biology-1sec-48p.pdf", "Biology Foundations 1st Sec", "BIOL-1S", 48);
  const pdfHist = await createSamplePdf("history-3prep-42p.pdf", "Modern History 3rd Prep", "HIST-3P", 42);
  const pdfMath6 = await createSamplePdf("math-6prim-36p.pdf", "Primary 6 Math Workbook", "MATH-6P", 36);

  // Also drop 1 PDF into the watch folder so Watch Folder scan finds a real file!
  await createSamplePdf("new-revision-sheet-2026.pdf", "Final Revision Sheet 2026", "REV-2026", 18, "watch");

  const insertedBooks = await db
    .insert(books)
    .values([
      {
        title: "مذكرة الفيزياء الشاملة – الكهربية والحديثة",
        stageId: secondary.id,
        gradeId: g12.id,
        subjectId: subPhys.id,
        teacherId: tPhys.id,
        author: "أ. محمد الشافعي",
        description: "شرح كامل مع بنك أسئلة ونماذج امتحانات للثانوية العامة (101 صفحة لاختبار حساب الوجهين = 51 ورقة).",
        coverUrl: "/images/covers/physics-cover.jpg",
        pdfPath: pdfPhys.relPath,
        pageCount: pdfPhys.pageCount,
        isFavorite: true,
        usageCount: 142,
        createdBy: admin.id,
      },
      {
        title: "التفاضل والتكامل – المراجعة الذهبية",
        stageId: secondary.id,
        gradeId: g12.id,
        subjectId: subMath.id,
        teacherId: tMath.id,
        author: "أ. طارق عبد الرحمن",
        description: "ملخص القوانين وأهم مسائل الامتحانات المحلولة خطوة بخطوة.",
        coverUrl: "/images/covers/math-cover.jpg",
        pdfPath: pdfMath.relPath,
        pageCount: pdfMath.pageCount,
        isFavorite: true,
        usageCount: 118,
        createdBy: admin.id,
      },
      {
        title: "الكيمياء العضوية – الخرائط الذهنية والتدريبات",
        stageId: secondary.id,
        gradeId: g12.id,
        subjectId: subChem.id,
        teacherId: tChem.id,
        author: "د. هاني سليمان",
        description: "تجميع شامل للمعادلات والتحويلات مع اختبارات جزئية.",
        coverUrl: "/images/covers/chemistry-cover.jpg",
        pdfPath: pdfChem.relPath,
        pageCount: pdfChem.pageCount,
        isFavorite: true,
        usageCount: 95,
        createdBy: admin.id,
      },
      {
        title: "البيان في النحو والبلاغة",
        stageId: secondary.id,
        gradeId: g12.id,
        subjectId: subAr.id,
        teacherId: tAr.id,
        author: "أ. علاء الدين فاروق",
        description: "قواعد النحو الكاملة مع تدريبات بلاغية ونصوص متحررة.",
        coverUrl: "/images/covers/arabic-cover.jpg",
        pdfPath: pdfAr.relPath,
        pageCount: pdfAr.pageCount,
        isFavorite: false,
        usageCount: 87,
        createdBy: admin.id,
      },
      {
        title: "مذكرة اللغة الإنجليزية – الترم الثاني",
        stageId: secondary.id,
        gradeId: g11.id,
        subjectId: subEn.id,
        teacherId: tEn.id,
        author: "م. نادية الزيات",
        description: "كلمات وقواعد وقطع فهم وترجمة للصف الثاني الثانوي.",
        coverUrl: "/images/covers/english-cover.jpg",
        pdfPath: pdfEn.relPath,
        pageCount: pdfEn.pageCount,
        isFavorite: false,
        usageCount: 64,
        createdBy: admin.id,
      },
      {
        title: "أساسيات الأحياء والوراثة",
        stageId: secondary.id,
        gradeId: g10.id,
        subjectId: subBio.id,
        teacherId: tBio.id,
        author: "د. ياسر منصور",
        description: "شرح مصور للخلية والوراثة مع أسئلة اختيار من متعدد.",
        coverUrl: "/images/covers/biology-cover.jpg",
        pdfPath: pdfBio.relPath,
        pageCount: pdfBio.pageCount,
        isFavorite: false,
        usageCount: 53,
        createdBy: admin.id,
      },
      {
        title: "تاريخ مصر الحديث – مراجعة نهائية",
        stageId: prep.id,
        gradeId: g9.id,
        subjectId: subHist.id,
        teacherId: tHist.id,
        author: "أ. سمير الحناوي",
        description: "خرائط ومقارنات وأهم الأسئلة المتوقعة للشهادة الإعدادية.",
        coverUrl: "/images/covers/history-cover.jpg",
        pdfPath: pdfHist.relPath,
        pageCount: pdfHist.pageCount,
        isFavorite: false,
        usageCount: 47,
        createdBy: admin.id,
      },
      {
        title: "كراسة تدريبات الرياضيات – الصف السادس",
        stageId: primary.id,
        gradeId: g6.id,
        subjectId: subMath.id,
        teacherId: tMath.id,
        author: "أ. طارق عبد الرحمن",
        description: "تمارين يومية ونماذج تقييم شهرية للمرحلة الابتدائية.",
        coverUrl: "/images/covers/math-cover.jpg",
        pdfPath: pdfMath6.relPath,
        pageCount: pdfMath6.pageCount,
        isFavorite: false,
        usageCount: 31,
        createdBy: admin.id,
      },
    ])
    .returning();

  const [bPhys, bMath, bChem, bAr, bEn, bBio, bHist, bMath6] = insertedBooks;
  void g7;

  // Initial file versions for each book
  const bookPdfMeta = [
    [bPhys, pdfPhys],
    [bMath, pdfMath],
    [bChem, pdfChem],
    [bAr, pdfAr],
    [bEn, pdfEn],
    [bBio, pdfBio],
    [bHist, pdfHist],
    [bMath6, pdfMath6],
  ] as const;

  await db.insert(fileVersions).values(
    bookPdfMeta.map(([b, meta]) => ({
      bookId: b.id,
      versionNumber: 1,
      filePath: meta.relPath,
      pageCount: meta.pageCount,
      fileSizeBytes: meta.sizeBytes,
      note: "النسخة الأصلية عند الاستيراد",
      createdBy: admin.id,
    }))
  );

  // Split real parts for key books
  console.log("✂️ Splitting sample book parts...");
  const partDefs = [
    { book: bPhys, title: "الفصل الأول: التيار الكهربي وقانون أوم", start: 1, end: 35, order: 1 },
    { book: bPhys, title: "الفصل الثاني: التأثير المغناطيسي والحث", start: 36, end: 70, order: 2 },
    { book: bPhys, title: "الفصل الثالث: الفيزياء الحديثة وبنك الأسئلة", start: 71, end: 101, order: 3 },
    { book: bMath, title: "الوحدة الأولى: الاشتقاق وتطبيقاته", start: 1, end: 42, order: 1 },
    { book: bMath, title: "الوحدة الثانية: التكامل المحدد والمساحات", start: 43, end: 84, order: 2 },
    { book: bChem, title: "الجزء الأول: الهيدروكربونات", start: 1, end: 34, order: 1 },
    { book: bChem, title: "الجزء الثاني: مشتقات الهيدروكربونات", start: 35, end: 68, order: 2 },
    { book: bAr, title: "قسم النحو الكامل", start: 1, end: 40, order: 1 },
    { book: bAr, title: "قسم البلاغة والنصوص المتحررة", start: 41, end: 72, order: 2 },
  ];

  const insertedParts = [];
  for (const def of partDefs) {
    const split = await splitPdfRange(def.book.pdfPath!, def.start, def.end, `b${def.book.id}-p${def.order}`);
    const [row] = await db
      .insert(bookParts)
      .values({
        bookId: def.book.id,
        title: def.title,
        startPage: def.start,
        endPage: def.end,
        pageCount: split.pageCount,
        pdfPath: split.relPath,
        sortOrder: def.order,
      })
      .returning();
    insertedParts.push(row);
  }

  // Watch folder
  await db.insert(watchFolders).values({
    folderPath: DIRS.watch,
    autoImport: true,
    defaultStageId: secondary.id,
    defaultSubjectId: subPhys.id,
    isActive: true,
  });

  // 4. Pricing Engine Configuration (all values in INTEGER PIASTERS)
  const insertedPapers = await db
    .insert(pricingPapers)
    .values([
      { name: "ورق A4 أبيض 80 جم (ممتاز)", size: "A4", sheetCostPiasters: 30, wastePercentBps: 300, isDefault: true },
      { name: "ورق A4 أبيض 70 جم (اقتصادي)", size: "A4", sheetCostPiasters: 24, wastePercentBps: 300, isDefault: false },
      { name: "ورق A3 أبيض 80 جم", size: "A3", sheetCostPiasters: 60, wastePercentBps: 400, isDefault: false },
      { name: "ورق A4 كوشيه 130 جم (ملون)", size: "A4", sheetCostPiasters: 110, wastePercentBps: 500, isDefault: false },
    ])
    .returning();
  const [pA4_80, pA4_70, pA3_80, pA4_C] = insertedPapers;

  await db.insert(pricingPrintRates).values([
    // A4 80g
    { paperId: pA4_80.id, colorMode: "bw", sideMode: "single", pricePerPagePiasters: 60, costPerPagePiasters: 12 },
    { paperId: pA4_80.id, colorMode: "bw", sideMode: "duplex", pricePerPagePiasters: 45, costPerPagePiasters: 10 },
    { paperId: pA4_80.id, colorMode: "color", sideMode: "single", pricePerPagePiasters: 250, costPerPagePiasters: 85 },
    { paperId: pA4_80.id, colorMode: "color", sideMode: "duplex", pricePerPagePiasters: 200, costPerPagePiasters: 75 },
    // A4 70g
    { paperId: pA4_70.id, colorMode: "bw", sideMode: "single", pricePerPagePiasters: 50, costPerPagePiasters: 11 },
    { paperId: pA4_70.id, colorMode: "bw", sideMode: "duplex", pricePerPagePiasters: 40, costPerPagePiasters: 9 },
    { paperId: pA4_70.id, colorMode: "color", sideMode: "single", pricePerPagePiasters: 220, costPerPagePiasters: 80 },
    { paperId: pA4_70.id, colorMode: "color", sideMode: "duplex", pricePerPagePiasters: 180, costPerPagePiasters: 70 },
    // A3 80g
    { paperId: pA3_80.id, colorMode: "bw", sideMode: "single", pricePerPagePiasters: 120, costPerPagePiasters: 24 },
    { paperId: pA3_80.id, colorMode: "bw", sideMode: "duplex", pricePerPagePiasters: 90, costPerPagePiasters: 20 },
    { paperId: pA3_80.id, colorMode: "color", sideMode: "single", pricePerPagePiasters: 450, costPerPagePiasters: 150 },
    { paperId: pA3_80.id, colorMode: "color", sideMode: "duplex", pricePerPagePiasters: 380, costPerPagePiasters: 135 },
    // A4 Couche 130g
    { paperId: pA4_C.id, colorMode: "bw", sideMode: "single", pricePerPagePiasters: 200, costPerPagePiasters: 30 },
    { paperId: pA4_C.id, colorMode: "bw", sideMode: "duplex", pricePerPagePiasters: 160, costPerPagePiasters: 25 },
    { paperId: pA4_C.id, colorMode: "color", sideMode: "single", pricePerPagePiasters: 500, costPerPagePiasters: 140 },
    { paperId: pA4_C.id, colorMode: "color", sideMode: "duplex", pricePerPagePiasters: 420, costPerPagePiasters: 125 },
  ]);

  const insertedFinishings = await db
    .insert(pricingFinishing)
    .values([
      { name: "سلك حلزوني معدني", category: "wire", costPiasters: 600, pricePiasters: 1200 },
      { name: "تجليد حراري (كعب)", category: "binding", costPiasters: 800, pricePiasters: 1500 },
      { name: "غلاف شفاف + ظهر كرتون", category: "cover", costPiasters: 400, pricePiasters: 800 },
      { name: "غلاف كوشيه ملون", category: "cover", costPiasters: 500, pricePiasters: 1000 },
      { name: "تدبيس جانبي وشريط", category: "staple", costPiasters: 150, pricePiasters: 300 },
      { name: "تغليف حراري (سلوفان)", category: "lamination", costPiasters: 350, pricePiasters: 700 },
    ])
    .returning();
  const [fWire, fBind, fCover] = insertedFinishings;
  void fBind;

  // 5. Customers & Suppliers
  const insertedCustomers = await db
    .insert(customers)
    .values([
      { name: "عمر خالد إبراهيم", phone: "01112345001", address: "مدينة نصر - القاهرة", notes: "طالب 3 ثانوي علمي رياضة" },
      { name: "مريم أحمد السيد", phone: "01112345002", address: "مصر الجديدة - القاهرة", notes: "طالبة 3 ثانوي علمي علوم" },
      { name: "يوسف طارق فؤاد", phone: "01112345003", address: "المعادي - القاهرة", notes: "عميل دائم" },
      { name: "سنتر الأوائل التعليمي", phone: "01022345004", address: "الدقي - الجيزة", notes: "طلبات كميات أسبوعية - حساب آجل" },
      { name: "نور الدين حسين", phone: "01222345005", address: "شبرا - القاهرة", notes: "طالب 2 ثانوي" },
      { name: "سلمى عبد الله", phone: "01552345006", address: "الهرم - الجيزة", notes: "ولية أمر - 3 إعدادي" },
    ])
    .returning();
  const [c1, c2, c3, c4, c5, c6] = insertedCustomers;

  const insertedSuppliers = await db
    .insert(suppliers)
    .values([
      { name: "شركة النيل لتجارة الورق", phone: "0223456701", address: "الفجالة - القاهرة", suppliedItems: "ورق A4 80/70 جم، ورق A3، كوشيه" },
      { name: "مؤسسة المتحدة للأحبار", phone: "0223456702", address: "العتبة - القاهرة", suppliedItems: "أحبار ريكو وكونيكا وقطع غيار" },
      { name: "الفجالة للتجليد والمستلزمات", phone: "0223456703", address: "الفجالة - القاهرة", suppliedItems: "سلك حلزوني، أغلفة شفافة، كرتون، دبابيس" },
    ])
    .returning();
  const [supPaper, supInk, supBind] = insertedSuppliers;

  await db.insert(supplierTransactions).values([
    { supplierId: supPaper.id, type: "purchase", amountPiasters: 1850000, note: "فاتورة توريد 100 رزمة ورق A4", performedBy: invUser.id },
    { supplierId: supPaper.id, type: "payment", amountPiasters: 1200000, note: "دفعة نقدية تحت الحساب", performedBy: admin.id },
    { supplierId: supInk.id, type: "purchase", amountPiasters: 640000, note: "توريد 4 خرطوشة حبر أسود + ملون", performedBy: invUser.id },
    { supplierId: supInk.id, type: "payment", amountPiasters: 640000, note: "سداد كامل", performedBy: admin.id },
    { supplierId: supBind.id, type: "purchase", amountPiasters: 320000, note: "سلك حلزوني وأغلفة وكرتون", performedBy: invUser.id },
    { supplierId: supBind.id, type: "payment", amountPiasters: 150000, note: "دفعة جزئية", performedBy: admin.id },
  ]);

  // 6. Inventory Items + Documented Movements (2 items below reorder level!)
  const invDefs = [
    { code: "PAP-A4-80", name: "ورق A4 أبيض 80 جم (رزمة 500 ورقة)", category: "paper", unit: "رزمة", buy: 15000, sell: 18000, qty: 42, reorder: 15, sup: supPaper.id },
    { code: "PAP-A4-70", name: "ورق A4 أبيض 70 جم (رزمة 500 ورقة)", category: "paper", unit: "رزمة", buy: 12000, sell: 14500, qty: 8, reorder: 15, sup: supPaper.id }, // LOW
    { code: "PAP-A3-80", name: "ورق A3 أبيض 80 جم (رزمة 500 ورقة)", category: "paper", unit: "رزمة", buy: 30000, sell: 35000, qty: 14, reorder: 6, sup: supPaper.id },
    { code: "PAP-A4-C130", name: "ورق A4 كوشيه 130 جم (باكيت 250)", category: "paper", unit: "باكيت", buy: 27500, sell: 32000, qty: 9, reorder: 4, sup: supPaper.id },
    { code: "WIR-14MM", name: "سلك حلزوني معدني 14 مم (علبة 100)", category: "wire", unit: "علبة", buy: 28000, sell: 0, qty: 3, reorder: 5, sup: supBind.id }, // LOW
    { code: "COV-CLR-A4", name: "غلاف بلاستيك شفاف A4 (باكيت 100)", category: "cover", unit: "باكيت", buy: 16000, sell: 0, qty: 18, reorder: 6, sup: supBind.id },
    { code: "CRD-BLK-A4", name: "كرتون ظهر تجليد 250 جم (باكيت 100)", category: "cardboard", unit: "باكيت", buy: 19000, sell: 0, qty: 16, reorder: 6, sup: supBind.id },
    { code: "STP-2310", name: "دبابيس ثقيلة 23/10 (علبة)", category: "staple", unit: "علبة", buy: 3500, sell: 0, qty: 24, reorder: 8, sup: supBind.id },
    { code: "INK-RIC-BK", name: "حبر ريكو MP 6002 أسود", category: "ink", unit: "عبوة", buy: 145000, sell: 0, qty: 5, reorder: 2, sup: supInk.id },
    { code: "INK-KM-CMYK", name: "طقم حبر كونيكا C458 ملون", category: "ink", unit: "طقم", buy: 380000, sell: 0, qty: 2, reorder: 2, sup: supInk.id }, // AT REORDER
  ];

  for (const d of invDefs) {
    const [item] = await db
      .insert(inventoryItems)
      .values({
        code: d.code,
        name: d.name,
        category: d.category,
        unit: d.unit,
        purchasePricePiasters: d.buy,
        salePricePiasters: d.sell,
        currentQty: d.qty,
        reorderLevel: d.reorder,
        supplierId: d.sup,
      })
      .returning();

    await db.insert(inventoryMovements).values({
      itemId: item.id,
      movementType: "purchase",
      qtyDelta: d.qty,
      qtyBefore: 0,
      qtyAfter: d.qty,
      unitCostPiasters: d.buy,
      referenceType: "opening_balance",
      note: "رصيد افتتاحي موثق",
      performedBy: invUser.id,
    });
  }

  // 7. Orders, Invoices (Ordinary - NO TAX!), Payments, Print Jobs
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  const orderSeeds = [
    {
      num: "ORD-1001",
      inv: "INV-1001",
      cust: c1,
      status: "delivered",
      daysAgo: 6,
      deliveryOffset: -5,
      discount: 0,
      paid: 6550,
      items: [
        { book: bPhys, part: null, title: bPhys.title, pages: 101, qty: 1, color: "bw", side: "duplex", fin: "سلك حلزوني معدني + غلاف شفاف + ظهر كرتون", unitPrice: 6545, lineTotal: 6545, lineCost: 3586 },
      ],
      total: 6550,
      printStatus: "completed",
    },
    {
      num: "ORD-1002",
      inv: "INV-1002",
      cust: c4,
      status: "delivered",
      daysAgo: 5,
      deliveryOffset: -4,
      discount: 5000,
      paid: 80000,
      items: [
        { book: bMath, part: null, title: bMath.title, pages: 84, qty: 20, color: "bw", side: "duplex", fin: "سلك حلزوني معدني", unitPrice: 4980, lineTotal: 99600, lineCost: 54760 },
      ],
      total: 94600,
      printStatus: "completed",
    },
    {
      num: "ORD-1003",
      inv: "INV-1003",
      cust: c2,
      status: "ready_for_pickup",
      daysAgo: 3,
      deliveryOffset: 0,
      discount: 0,
      paid: 5000,
      items: [
        { book: bChem, part: null, title: bChem.title, pages: 68, qty: 1, color: "bw", side: "duplex", fin: "سلك حلزوني معدني", unitPrice: 4260, lineTotal: 4260, lineCost: 2331 },
        { book: bBio, part: null, title: bBio.title, pages: 48, qty: 1, color: "bw", side: "duplex", fin: "غلاف شفاف + ظهر كرتون", unitPrice: 2960, lineTotal: 2960, lineCost: 1622 },
      ],
      total: 7200,
      printStatus: "printing_confirmed",
    },
    {
      num: "ORD-1004",
      inv: "INV-1004",
      cust: c3,
      status: "printing",
      daysAgo: 1,
      deliveryOffset: 1,
      discount: 0,
      paid: 10000,
      items: [
        { book: bAr, part: null, title: bAr.title, pages: 72, qty: 3, color: "bw", side: "duplex", fin: "سلك حلزوني معدني", unitPrice: 4440, lineTotal: 13320, lineCost: 7297 },
      ],
      total: 13300,
      printStatus: "printing",
    },
    {
      num: "ORD-1005",
      inv: "INV-1005",
      cust: c5,
      status: "ready_to_print",
      daysAgo: 0,
      deliveryOffset: 1,
      discount: 0,
      paid: 3700,
      items: [
        { book: bEn, part: null, title: bEn.title, pages: 56, qty: 1, color: "bw", side: "duplex", fin: "سلك حلزوني معدني", unitPrice: 3720, lineTotal: 3720, lineCost: 2025 },
      ],
      total: 3700,
      printStatus: "opened_in_foxit",
    },
    {
      num: "ORD-1006",
      inv: "INV-1006",
      cust: c6,
      status: "preparing",
      daysAgo: 0,
      deliveryOffset: 2,
      discount: 0,
      paid: 0,
      items: [
        { book: bHist, part: null, title: bHist.title, pages: 42, qty: 2, color: "bw", side: "duplex", fin: "تدبيس جانبي وشريط", unitPrice: 2190, lineTotal: 4380, lineCost: 2438 },
      ],
      total: 4400,
      printStatus: "prepared",
    },
    {
      num: "ORD-1007",
      inv: "INV-1007",
      cust: c4,
      status: "new",
      daysAgo: 0,
      deliveryOffset: 3,
      discount: 2000,
      paid: 20000,
      items: [
        { book: bPhys, part: insertedParts[0], title: `${bPhys.title} — ${insertedParts[0].title}`, pages: 35, qty: 15, color: "bw", side: "duplex", fin: "تدبيس جانبي وشريط", unitPrice: 1875, lineTotal: 28125, lineCost: 15840 },
      ],
      total: 26150,
      printStatus: "prepared",
    },
    {
      num: "ORD-1008",
      inv: "INV-1008",
      cust: c1,
      status: "cancelled",
      daysAgo: 4,
      deliveryOffset: -2,
      discount: 0,
      paid: 0,
      items: [
        { book: bMath6, part: null, title: bMath6.title, pages: 36, qty: 1, color: "bw", side: "single", fin: "بدون تشطيب", unitPrice: 2160, lineTotal: 2160, lineCost: 1544 },
      ],
      total: 2150,
      cancelReason: "طلب العميل تغيير الكتاب إلى نسخة الصف الأول الإعدادي",
      printStatus: "cancelled",
    },
  ];

  let prnSeq = 1000;
  for (const s of orderSeeds) {
    const createdAt = new Date(now - s.daysAgo * dayMs);
    const deliveryDate = new Date(now + s.deliveryOffset * dayMs);
    const totalPages = s.items.reduce((acc, i) => acc + i.pages * i.qty, 0);
    const totalSheets = s.items.reduce(
      (acc, i) => acc + calculateSheetsPerCopy(i.pages, i.side as "single" | "duplex") * i.qty,
      0
    );
    const subtotal = s.items.reduce((acc, i) => acc + i.lineTotal, 0);
    const cost = s.items.reduce((acc, i) => acc + i.lineCost, 0);
    const remaining = Math.max(0, s.total - s.paid);

    const [ord] = await db
      .insert(orders)
      .values({
        orderNumber: s.num,
        customerId: s.cust.id,
        customerName: s.cust.name,
        customerPhone: s.cust.phone,
        status: s.status,
        cancelReason: s.cancelReason ?? null,
        totalPages,
        totalSheets,
        subtotalPiasters: subtotal,
        discountPiasters: s.discount,
        totalPiasters: s.total,
        costPiasters: cost,
        profitPiasters: s.total - cost,
        paidPiasters: s.paid,
        remainingPiasters: remaining,
        roundingStepPiasters: 50,
        deliveryDate,
        pricingSnapshotJson: JSON.stringify({ paper: pA4_80.name, roundingStepPiasters: 50, frozenAt: createdAt.toISOString() }),
        createdBy: salesUser.id,
        createdAt,
        updatedAt: createdAt,
      })
      .returning();

    for (const it of s.items) {
      const spc = calculateSheetsPerCopy(it.pages, it.side as "single" | "duplex");
      const [oi] = await db
        .insert(orderItems)
        .values({
          orderId: ord.id,
          bookId: it.book.id,
          partId: it.part?.id ?? null,
          titleSnapshot: it.title,
          pageCount: it.pages,
          sheetsPerCopy: spc,
          totalSheets: spc * it.qty,
          quantity: it.qty,
          paperName: pA4_80.name,
          paperSize: "A4",
          colorMode: it.color,
          sideMode: it.side,
          finishingSummary: it.fin,
          unitPricePiasters: it.unitPrice,
          lineTotalPiasters: it.lineTotal,
          lineCostPiasters: it.lineCost,
        })
        .returning();

      prnSeq++;
      await db.insert(printJobs).values({
        jobNumber: `PRN-${prnSeq}`,
        orderId: ord.id,
        orderItemId: oi.id,
        bookId: it.book.id,
        partId: it.part?.id ?? null,
        fileTitle: it.title,
        filePath: it.part?.pdfPath ?? it.book.pdfPath,
        printerName: "Ricoh MP 6002 (أبيض وأسود - إنتاج)",
        pageRange: `1-${it.pages}`,
        copies: it.qty,
        colorMode: it.color,
        sideMode: it.side,
        paperSize: "A4",
        orientation: "portrait",
        estimatedSheets: spc * it.qty,
        status: s.printStatus,
        confirmedManually: s.printStatus === "printing_confirmed" || s.printStatus === "completed",
        confirmedBy: s.printStatus === "printing_confirmed" || s.printStatus === "completed" ? printerUser.id : null,
        createdBy: salesUser.id,
        createdAt,
        updatedAt: createdAt,
      });
    }

    const [inv] = await db
      .insert(invoices)
      .values({
        invoiceNumber: s.inv,
        orderId: ord.id,
        customerId: s.cust.id,
        customerName: s.cust.name,
        customerPhone: s.cust.phone,
        status: s.status === "cancelled" ? "cancelled" : "issued",
        cancelReason: s.cancelReason ?? null,
        subtotalPiasters: subtotal,
        discountPiasters: s.discount,
        totalPiasters: s.total,
        paidPiasters: s.paid,
        remainingPiasters: remaining,
        issuedBy: salesUser.id,
        issuedAt: createdAt,
      })
      .returning();

    if (s.paid > 0) {
      await db.insert(payments).values({
        orderId: ord.id,
        invoiceId: inv.id,
        customerId: s.cust.id,
        amountPiasters: s.paid,
        method: s.paid >= s.total ? "cash" : "partial",
        note: s.paid >= s.total ? "سداد كامل عند الطلب" : "دفعة مقدمة",
        recordedBy: salesUser.id,
        createdAt,
      });
    }
  }

  // Sync sequences past seeded values
  await db.insert(sequences).values([
    { name: "order", currentValue: 1008 },
    { name: "invoice", currentValue: 1008 },
    { name: "print_job", currentValue: prnSeq },
  ]);

  // 8. Two open student baskets (multi-student workflow)
  const [bsk1] = await db
    .insert(baskets)
    .values({
      label: "سلة: عمر خالد",
      customerId: c1.id,
      customerName: c1.name,
      customerPhone: c1.phone,
      status: "open",
      createdBy: salesUser.id,
    })
    .returning();

  await db.insert(basketItems).values([
    {
      basketId: bsk1.id,
      bookId: bPhys.id,
      partId: null,
      titleSnapshot: bPhys.title,
      pageCount: 101,
      quantity: 1,
      paperId: pA4_80.id,
      colorMode: "bw",
      sideMode: "duplex",
      finishingIdsJson: JSON.stringify([fWire.id, fCover.id]),
      sortOrder: 1,
    },
  ]);

  const [bsk2] = await db
    .insert(baskets)
    .values({
      label: "سلة: مريم أحمد",
      customerId: c2.id,
      customerName: c2.name,
      customerPhone: c2.phone,
      status: "open",
      createdBy: salesUser.id,
    })
    .returning();

  await db.insert(basketItems).values([
    {
      basketId: bsk2.id,
      bookId: bChem.id,
      partId: insertedParts[5].id,
      titleSnapshot: `${bChem.title} — ${insertedParts[5].title}`,
      pageCount: insertedParts[5].pageCount,
      quantity: 1,
      paperId: pA4_80.id,
      colorMode: "bw",
      sideMode: "duplex",
      finishingIdsJson: JSON.stringify([fWire.id]),
      sortOrder: 1,
    },
  ]);

  // 9. Expenses (last 7 days)
  await db.insert(expenses).values([
    { title: "فاتورة كهرباء المحل", category: "utilities", amountPiasters: 185000, expenseDate: new Date(now - 6 * dayMs), note: "شهر الحالي", recordedBy: admin.id },
    { title: "صيانة دورية ماكينة ريكو 6002", category: "maintenance", amountPiasters: 65000, expenseDate: new Date(now - 4 * dayMs), note: "تغيير رول سخان وتنظيف", recordedBy: admin.id },
    { title: "نقل وشحن ورق من الفجالة", category: "operating", amountPiasters: 25000, expenseDate: new Date(now - 3 * dayMs), recordedBy: invUser.id },
    { title: "مستلزمات نظافة وضيافة", category: "admin", amountPiasters: 14000, expenseDate: new Date(now - 2 * dayMs), recordedBy: admin.id },
    { title: "شراء أكياس تغليف مطبوعة", category: "materials", amountPiasters: 42000, expenseDate: new Date(now - 1 * dayMs), recordedBy: invUser.id },
    { title: "إنترنت أرضي للمكتبة", category: "utilities", amountPiasters: 35000, expenseDate: new Date(now), recordedBy: admin.id },
  ]);

  // 10. Settings (Strictly NO tax settings!)
  await db.insert(settings).values([
    { key: "shop_name_ar", value: "الجمال برنت" },
    { key: "shop_name_en", value: "ALGAMMAL PRINT" },
    { key: "shop_slogan", value: "مكتبتك .. وطابعتك .. في مكان واحد" },
    { key: "shop_phone", value: "0100-555-8899 / 02-24189012" },
    { key: "shop_address", value: "14 شارع عباس العقاد، مدينة نصر، القاهرة" },
    { key: "invoice_footer", value: "شكراً لتعاملكم مع الجمال برنت – فاتورة بيع عادية (البضاعة المطبوعة حسب الطلب لا ترد إلا لوجود عيب طباعة)." },
    { key: "currency_symbol", value: "ج.م" },
    { key: "rounding_step_piasters", value: "50" },
    { key: "default_profit_margin_percent", value: "35" },
    { key: "foxit_reader_path", value: "C:\\Program Files (x86)\\Foxit Software\\Foxit PDF Reader\\FoxitPDFReader.exe" },
    { key: "data_root_path", value: "./data" },
    { key: "backup_retention_count", value: "14" },
    { key: "auto_daily_backup", value: "true" },
    { key: "default_printer", value: "Ricoh MP 6002 (أبيض وأسود - إنتاج)" },
    {
      key: "printers_list",
      value: JSON.stringify([
        "Ricoh MP 6002 (أبيض وأسود - إنتاج)",
        "Konica Minolta Bizhub C458 (ملون)",
        "HP LaserJet Pro M404dn (سريع)",
        "Canon imageRUNNER 2525",
      ]),
    },
  ]);

  // 11. Activity Logs
  await db.insert(activityLogs).values([
    { userId: admin.id, action: "تهيئة النظام", entityType: "system", details: "تم إنشاء قاعدة البيانات وتحميل بيانات المكتبة الأولية" },
    { userId: admin.id, action: "إضافة كتاب", entityType: "book", entityId: String(bPhys.id), details: `${bPhys.title} (101 صفحة)` },
    { userId: salesUser.id, action: "إنشاء طلب", entityType: "order", entityId: "ORD-1007", details: "سنتر الأوائل التعليمي - 15 نسخة" },
    { userId: printerUser.id, action: "تأكيد طباعة", entityType: "print_job", entityId: "PRN-1003", details: "تم التأكيد اليدوي لخروج الورق" },
    { userId: invUser.id, action: "تنبيه مخزون", entityType: "inventory", entityId: "PAP-A4-70", details: "الرصيد أقل من حد إعادة الطلب (8 رزمة)" },
  ]);

  console.log("✅ ALGAMMAL PRINT seed completed successfully!");
}

seed()
  .catch((err) => {
    console.error("❌ Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await client.close();
  });
