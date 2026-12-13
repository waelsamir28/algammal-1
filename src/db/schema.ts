import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

// ---------------------------------------------------------------------------
// Users, Auth & Audit
// ---------------------------------------------------------------------------
export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    username: text("username").notNull().unique(),
    fullName: text("full_name").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: text("role").notNull().default("sales"), // admin | sales | printer | inventory
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("users_username_idx").on(t.username)]
);

export const sessions = pgTable(
  "sessions",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)]
);

export const activityLogs = pgTable(
  "activity_logs",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    details: text("details"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("activity_logs_created_idx").on(t.createdAt)]
);

// ---------------------------------------------------------------------------
// Educational Taxonomy & Digital Library
// ---------------------------------------------------------------------------
export const stages = pgTable("stages", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const grades = pgTable(
  "grades",
  {
    id: serial("id").primaryKey(),
    stageId: integer("stage_id")
      .notNull()
      .references(() => stages.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("grades_stage_idx").on(t.stageId)]
);

export const subjects = pgTable("subjects", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
});

export const teachers = pgTable("teachers", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  phone: text("phone"),
  subjectId: integer("subject_id").references(() => subjects.id, {
    onDelete: "set null",
  }),
  notes: text("notes"),
});

export const books = pgTable(
  "books",
  {
    id: serial("id").primaryKey(),
    title: text("title").notNull(),
    stageId: integer("stage_id").references(() => stages.id, { onDelete: "set null" }),
    gradeId: integer("grade_id").references(() => grades.id, { onDelete: "set null" }),
    subjectId: integer("subject_id").references(() => subjects.id, {
      onDelete: "set null",
    }),
    teacherId: integer("teacher_id").references(() => teachers.id, {
      onDelete: "set null",
    }),
    author: text("author"),
    description: text("description"),
    coverUrl: text("cover_url"),
    pdfPath: text("pdf_path"),
    pageCount: integer("page_count").notNull().default(0),
    status: text("status").notNull().default("active"), // active | archived
    isFavorite: boolean("is_favorite").notNull().default(false),
    usageCount: integer("usage_count").notNull().default(0),
    notes: text("notes"),
    createdBy: integer("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    index("books_stage_idx").on(t.stageId),
    index("books_grade_idx").on(t.gradeId),
    index("books_subject_idx").on(t.subjectId),
    index("books_teacher_idx").on(t.teacherId),
  ]
);

export const bookParts = pgTable(
  "book_parts",
  {
    id: serial("id").primaryKey(),
    bookId: integer("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    startPage: integer("start_page").notNull(),
    endPage: integer("end_page").notNull(),
    pageCount: integer("page_count").notNull(),
    pdfPath: text("pdf_path"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("book_parts_book_idx").on(t.bookId)]
);

export const fileVersions = pgTable(
  "file_versions",
  {
    id: serial("id").primaryKey(),
    bookId: integer("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    partId: integer("part_id").references(() => bookParts.id, {
      onDelete: "set null",
    }),
    versionNumber: integer("version_number").notNull().default(1),
    filePath: text("file_path").notNull(),
    pageCount: integer("page_count").notNull().default(0),
    fileSizeBytes: integer("file_size_bytes").notNull().default(0),
    note: text("note"),
    createdBy: integer("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("file_versions_book_idx").on(t.bookId)]
);

export const watchFolders = pgTable("watch_folders", {
  id: serial("id").primaryKey(),
  folderPath: text("folder_path").notNull().unique(),
  autoImport: boolean("auto_import").notNull().default(true),
  defaultStageId: integer("default_stage_id").references(() => stages.id, {
    onDelete: "set null",
  }),
  defaultSubjectId: integer("default_subject_id").references(() => subjects.id, {
    onDelete: "set null",
  }),
  isActive: boolean("is_active").notNull().default(true),
  lastScannedAt: timestamp("last_scanned_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// ---------------------------------------------------------------------------
// Pricing Engine (All monetary values stored in INTEGER PIASTERS - NO TAX!)
// ---------------------------------------------------------------------------
export const pricingPapers = pgTable("pricing_papers", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  size: text("size").notNull().default("A4"), // A4 | A3 | A5
  sheetCostPiasters: integer("sheet_cost_piasters").notNull().default(25),
  wastePercentBps: integer("waste_percent_bps").notNull().default(300), // 300 = 3.00%
  isDefault: boolean("is_default").notNull().default(false),
  isActive: boolean("is_active").notNull().default(true),
});

export const pricingPrintRates = pgTable(
  "pricing_print_rates",
  {
    id: serial("id").primaryKey(),
    paperId: integer("paper_id")
      .notNull()
      .references(() => pricingPapers.id, { onDelete: "cascade" }),
    colorMode: text("color_mode").notNull(), // bw | color
    sideMode: text("side_mode").notNull(), // single | duplex
    pricePerPagePiasters: integer("price_per_page_piasters").notNull(),
    costPerPagePiasters: integer("cost_per_page_piasters").notNull(),
  },
  (t) => [
    uniqueIndex("print_rates_unique_idx").on(t.paperId, t.colorMode, t.sideMode),
  ]
);

export const pricingFinishing = pgTable("pricing_finishing", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  category: text("category").notNull().default("other"), // wire | binding | cover | cardboard | lamination | staple | other
  costPiasters: integer("cost_piasters").notNull().default(0),
  pricePiasters: integer("price_piasters").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
});

// ---------------------------------------------------------------------------
// Customers & Suppliers
// ---------------------------------------------------------------------------
export const customers = pgTable(
  "customers",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    phone: text("phone"),
    address: text("address"),
    notes: text("notes"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("customers_name_idx").on(t.name)]
);

export const suppliers = pgTable(
  "suppliers",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    phone: text("phone"),
    address: text("address"),
    suppliedItems: text("supplied_items"),
    notes: text("notes"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("suppliers_name_idx").on(t.name)]
);

export const supplierTransactions = pgTable(
  "supplier_transactions",
  {
    id: serial("id").primaryKey(),
    supplierId: integer("supplier_id")
      .notNull()
      .references(() => suppliers.id, { onDelete: "cascade" }),
    type: text("type").notNull(), // purchase | payment
    amountPiasters: integer("amount_piasters").notNull(),
    note: text("note"),
    performedBy: integer("performed_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("supplier_tx_supplier_idx").on(t.supplierId)]
);

// ---------------------------------------------------------------------------
// Student Baskets (Multi-customer POS staging)
// ---------------------------------------------------------------------------
export const baskets = pgTable("baskets", {
  id: serial("id").primaryKey(),
  label: text("label").notNull(),
  customerId: integer("customer_id").references(() => customers.id, {
    onDelete: "set null",
  }),
  customerName: text("customer_name"),
  customerPhone: text("customer_phone"),
  status: text("status").notNull().default("open"), // open | converted
  discountPiasters: integer("discount_piasters").notNull().default(0),
  notes: text("notes"),
  createdBy: integer("created_by").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const basketItems = pgTable(
  "basket_items",
  {
    id: serial("id").primaryKey(),
    basketId: integer("basket_id")
      .notNull()
      .references(() => baskets.id, { onDelete: "cascade" }),
    bookId: integer("book_id").references(() => books.id, { onDelete: "set null" }),
    partId: integer("part_id").references(() => bookParts.id, {
      onDelete: "set null",
    }),
    titleSnapshot: text("title_snapshot").notNull(),
    pageCount: integer("page_count").notNull(),
    blankPages: integer("blank_pages").notNull().default(0),
    quantity: integer("quantity").notNull().default(1),
    paperId: integer("paper_id").references(() => pricingPapers.id, {
      onDelete: "set null",
    }),
    colorMode: text("color_mode").notNull().default("bw"), // bw | color
    sideMode: text("side_mode").notNull().default("duplex"), // single | duplex
    finishingIdsJson: text("finishing_ids_json").notNull().default("[]"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("basket_items_basket_idx").on(t.basketId)]
);

// ---------------------------------------------------------------------------
// Orders, Invoices (Ordinary Sales ONLY - NO TAX!), Payments
// ---------------------------------------------------------------------------
export const sequences = pgTable("sequences", {
  name: text("name").primaryKey(),
  currentValue: integer("current_value").notNull().default(1000),
});

export const orders = pgTable(
  "orders",
  {
    id: serial("id").primaryKey(),
    orderNumber: text("order_number").notNull().unique(),
    customerId: integer("customer_id").references(() => customers.id, {
      onDelete: "set null",
    }),
    customerName: text("customer_name").notNull(),
    customerPhone: text("customer_phone"),
    status: text("status").notNull().default("new"), // new | preparing | ready_to_print | printing | ready_for_pickup | delivered | cancelled
    cancelReason: text("cancel_reason"),
    totalPages: integer("total_pages").notNull().default(0),
    totalSheets: integer("total_sheets").notNull().default(0),
    subtotalPiasters: integer("subtotal_piasters").notNull().default(0),
    discountPiasters: integer("discount_piasters").notNull().default(0),
    totalPiasters: integer("total_piasters").notNull().default(0),
    costPiasters: integer("cost_piasters").notNull().default(0),
    profitPiasters: integer("profit_piasters").notNull().default(0),
    paidPiasters: integer("paid_piasters").notNull().default(0),
    remainingPiasters: integer("remaining_piasters").notNull().default(0),
    roundingStepPiasters: integer("rounding_step_piasters").notNull().default(50),
    deliveryDate: timestamp("delivery_date"),
    notes: text("notes"),
    pricingSnapshotJson: text("pricing_snapshot_json"),
    createdBy: integer("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("orders_number_idx").on(t.orderNumber),
    index("orders_status_idx").on(t.status),
    index("orders_customer_idx").on(t.customerId),
    index("orders_created_idx").on(t.createdAt),
  ]
);

export const orderItems = pgTable(
  "order_items",
  {
    id: serial("id").primaryKey(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    bookId: integer("book_id").references(() => books.id, { onDelete: "set null" }),
    partId: integer("part_id").references(() => bookParts.id, {
      onDelete: "set null",
    }),
    titleSnapshot: text("title_snapshot").notNull(),
    pageCount: integer("page_count").notNull(),
    sheetsPerCopy: integer("sheets_per_copy").notNull(),
    totalSheets: integer("total_sheets").notNull(),
    quantity: integer("quantity").notNull().default(1),
    paperName: text("paper_name").notNull(),
    paperSize: text("paper_size").notNull().default("A4"),
    colorMode: text("color_mode").notNull().default("bw"),
    sideMode: text("side_mode").notNull().default("duplex"),
    finishingSummary: text("finishing_summary"),
    unitPricePiasters: integer("unit_price_piasters").notNull(),
    lineTotalPiasters: integer("line_total_piasters").notNull(),
    lineCostPiasters: integer("line_cost_piasters").notNull(),
    pricingSnapshotJson: text("pricing_snapshot_json"),
  },
  (t) => [index("order_items_order_idx").on(t.orderId)]
);

export const invoices = pgTable(
  "invoices",
  {
    id: serial("id").primaryKey(),
    invoiceNumber: text("invoice_number").notNull().unique(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "restrict" }),
    customerId: integer("customer_id").references(() => customers.id, {
      onDelete: "set null",
    }),
    customerName: text("customer_name").notNull(),
    customerPhone: text("customer_phone"),
    status: text("status").notNull().default("issued"), // issued | cancelled
    cancelReason: text("cancel_reason"),
    subtotalPiasters: integer("subtotal_piasters").notNull(),
    discountPiasters: integer("discount_piasters").notNull().default(0),
    totalPiasters: integer("total_piasters").notNull(),
    paidPiasters: integer("paid_piasters").notNull().default(0),
    remainingPiasters: integer("remaining_piasters").notNull().default(0),
    issuedBy: integer("issued_by").references(() => users.id, {
      onDelete: "set null",
    }),
    issuedAt: timestamp("issued_at").defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("invoices_number_idx").on(t.invoiceNumber),
    index("invoices_order_idx").on(t.orderId),
  ]
);

export const payments = pgTable(
  "payments",
  {
    id: serial("id").primaryKey(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "restrict" }),
    invoiceId: integer("invoice_id").references(() => invoices.id, {
      onDelete: "set null",
    }),
    customerId: integer("customer_id").references(() => customers.id, {
      onDelete: "set null",
    }),
    amountPiasters: integer("amount_piasters").notNull(),
    method: text("method").notNull().default("cash"), // cash | credit | partial | full | transfer
    note: text("note"),
    recordedBy: integer("recorded_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("payments_order_idx").on(t.orderId)]
);

// ---------------------------------------------------------------------------
// Print Center (Decoupled lifecycle from Orders!)
// ---------------------------------------------------------------------------
export const printJobs = pgTable(
  "print_jobs",
  {
    id: serial("id").primaryKey(),
    jobNumber: text("job_number").notNull().unique(),
    orderId: integer("order_id").references(() => orders.id, {
      onDelete: "set null",
    }),
    orderItemId: integer("order_item_id").references(() => orderItems.id, {
      onDelete: "set null",
    }),
    bookId: integer("book_id").references(() => books.id, { onDelete: "set null" }),
    partId: integer("part_id").references(() => bookParts.id, {
      onDelete: "set null",
    }),
    fileTitle: text("file_title").notNull(),
    filePath: text("file_path"),
    printerName: text("printer_name").notNull(),
    pageRange: text("page_range").notNull().default("الكل"),
    copies: integer("copies").notNull().default(1),
    colorMode: text("color_mode").notNull().default("bw"),
    sideMode: text("side_mode").notNull().default("duplex"),
    paperSize: text("paper_size").notNull().default("A4"),
    orientation: text("orientation").notNull().default("portrait"), // portrait | landscape
    estimatedSheets: integer("estimated_sheets").notNull().default(0),
    status: text("status").notNull().default("prepared"), // prepared | opened_in_foxit | printing | printing_confirmed | completed | failed | cancelled
    statusNote: text("status_note"),
    confirmedManually: boolean("confirmed_manually").notNull().default(false),
    confirmedBy: integer("confirmed_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdBy: integer("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    index("print_jobs_status_idx").on(t.status),
    index("print_jobs_order_idx").on(t.orderId),
  ]
);

// ---------------------------------------------------------------------------
// Inventory & Documented Movements
// ---------------------------------------------------------------------------
export const inventoryItems = pgTable(
  "inventory_items",
  {
    id: serial("id").primaryKey(),
    code: text("code").notNull().unique(),
    name: text("name").notNull(),
    category: text("category").notNull().default("paper"), // paper | wire | cover | cardboard | staple | packaging | ink | other
    unit: text("unit").notNull().default("رزمة"),
    purchasePricePiasters: integer("purchase_price_piasters").notNull().default(0),
    salePricePiasters: integer("sale_price_piasters").notNull().default(0),
    currentQty: integer("current_qty").notNull().default(0),
    reorderLevel: integer("reorder_level").notNull().default(5),
    supplierId: integer("supplier_id").references(() => suppliers.id, {
      onDelete: "set null",
    }),
    notes: text("notes"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("inventory_code_idx").on(t.code)]
);

export const inventoryMovements = pgTable(
  "inventory_movements",
  {
    id: serial("id").primaryKey(),
    itemId: integer("item_id")
      .notNull()
      .references(() => inventoryItems.id, { onDelete: "cascade" }),
    movementType: text("movement_type").notNull(), // purchase | issue | print_consumption | adjustment | return_in | return_out | stocktake
    qtyDelta: integer("qty_delta").notNull(),
    qtyBefore: integer("qty_before").notNull(),
    qtyAfter: integer("qty_after").notNull(),
    unitCostPiasters: integer("unit_cost_piasters").notNull().default(0),
    referenceType: text("reference_type"),
    referenceId: text("reference_id"),
    note: text("note"),
    performedBy: integer("performed_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("inv_movements_item_idx").on(t.itemId)]
);

// ---------------------------------------------------------------------------
// Expenses, Settings, Backups
// ---------------------------------------------------------------------------
export const expenses = pgTable(
  "expenses",
  {
    id: serial("id").primaryKey(),
    title: text("title").notNull(),
    category: text("category").notNull().default("operating"), // materials | operating | admin | maintenance | utilities | other
    amountPiasters: integer("amount_piasters").notNull(),
    expenseDate: timestamp("expense_date").defaultNow().notNull(),
    note: text("note"),
    recordedBy: integer("recorded_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("expenses_date_idx").on(t.expenseDate)]
);

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const backups = pgTable("backups", {
  id: serial("id").primaryKey(),
  fileName: text("file_name").notNull(),
  filePath: text("file_path").notNull(),
  backupType: text("backup_type").notNull().default("manual"), // manual | daily
  sizeBytes: integer("size_bytes").notNull().default(0),
  recordCount: integer("record_count").notNull().default(0),
  status: text("status").notNull().default("verified"), // verified | failed
  createdBy: integer("created_by").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
