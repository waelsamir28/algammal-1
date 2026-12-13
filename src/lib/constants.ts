export const APP_NAME_AR = "الجمال برنت";
export const APP_NAME_EN = "ALGAMMAL PRINT";
export const APP_SLOGAN = "مكتبتك .. وطابعتك .. في مكان واحد";

export const ORDER_STATUS_META: Record<
  string,
  { label: string; color: string; dot: string }
> = {
  new: {
    label: "جديد",
    color: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800",
    dot: "bg-blue-500",
  },
  preparing: {
    label: "قيد التجهيز",
    color: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
    dot: "bg-amber-500",
  },
  ready_to_print: {
    label: "جاهز للطباعة",
    color: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800",
    dot: "bg-indigo-500",
  },
  printing: {
    label: "قيد الطباعة",
    color: "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800",
    dot: "bg-orange-500",
  },
  ready_for_pickup: {
    label: "جاهز للاستلام",
    color: "bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800",
    dot: "bg-teal-500",
  },
  delivered: {
    label: "تم التسليم",
    color: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
    dot: "bg-emerald-500",
  },
  cancelled: {
    label: "ملغي",
    color: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800",
    dot: "bg-rose-500",
  },
};

export const ORDER_STATUS_LIST = [
  "new",
  "preparing",
  "ready_to_print",
  "printing",
  "ready_for_pickup",
  "delivered",
  "cancelled",
] as const;

export const PRINT_STATUS_META: Record<
  string,
  { label: string; en: string; color: string; dot: string }
> = {
  prepared: {
    label: "تم التجهيز",
    en: "Prepared",
    color: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
    dot: "bg-slate-500",
  },
  opened_in_foxit: {
    label: "مفتوح في Foxit",
    en: "Opened in Foxit",
    color: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800",
    dot: "bg-sky-500",
  },
  printing: {
    label: "جارٍ الطباعة",
    en: "Printing",
    color: "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800",
    dot: "bg-orange-500",
  },
  printing_confirmed: {
    label: "تم تأكيد الطباعة",
    en: "Printing Confirmed",
    color: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800",
    dot: "bg-indigo-500",
  },
  completed: {
    label: "اكتملت",
    en: "Completed",
    color: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
    dot: "bg-emerald-500",
  },
  failed: {
    label: "فشلت",
    en: "Failed",
    color: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800",
    dot: "bg-rose-500",
  },
  cancelled: {
    label: "ملغاة",
    en: "Cancelled",
    color: "bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:border-zinc-700",
    dot: "bg-zinc-500",
  },
};

export const PRINT_STATUS_LIST = [
  "prepared",
  "opened_in_foxit",
  "printing",
  "printing_confirmed",
  "completed",
  "failed",
  "cancelled",
] as const;

export const ROLE_LABELS: Record<string, string> = {
  admin: "مدير النظام",
  sales: "موظف مبيعات",
  printer: "موظف طباعة",
  inventory: "مسؤول مخزون",
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: "نقدي",
  credit: "آجل",
  partial: "دفع جزئي",
  full: "دفع كامل",
  transfer: "تحويل / محفظة",
};

export const INVENTORY_CATEGORY_LABELS: Record<string, string> = {
  paper: "ورق طباعة",
  wire: "سلك حلزوني",
  cover: "أغلفة",
  cardboard: "كرتون",
  staple: "دبابيس",
  packaging: "خامات تغليف",
  ink: "أحبار ومستلزمات",
  other: "أخرى",
};

export const MOVEMENT_TYPE_LABELS: Record<
  string,
  { label: string; sign: "in" | "out" | "both" }
> = {
  purchase: { label: "شراء / توريد", sign: "in" },
  issue: { label: "صرف خامات", sign: "out" },
  print_consumption: { label: "استهلاك طباعة", sign: "out" },
  adjustment: { label: "تسوية مخزون", sign: "both" },
  return_in: { label: "مرتجع وارد", sign: "in" },
  return_out: { label: "مرتجع لمورد", sign: "out" },
  stocktake: { label: "جرد فعلي", sign: "both" },
};

export const EXPENSE_CATEGORY_LABELS: Record<string, string> = {
  materials: "مشتريات خامات",
  operating: "مصروفات تشغيلية",
  admin: "مصروفات إدارية",
  maintenance: "صيانة طابعات",
  utilities: "كهرباء ومرافق",
  other: "مصروفات أخرى",
};

export const COLOR_MODE_LABELS: Record<string, string> = {
  bw: "أبيض وأسود",
  color: "ملون",
};

export const SIDE_MODE_LABELS: Record<string, string> = {
  single: "وجه واحد",
  duplex: "وجهين (Duplex)",
};

export const DEFAULT_PRINTERS = [
  "Ricoh MP 6002 (أبيض وأسود - إنتاج)",
  "Konica Minolta Bizhub C458 (ملون)",
  "HP LaserJet Pro M404dn (سريع)",
  "Canon imageRUNNER 2525",
];

export const DEFAULT_COVERS = [
  "/images/covers/math-cover.jpg",
  "/images/covers/physics-cover.jpg",
  "/images/covers/chemistry-cover.jpg",
  "/images/covers/arabic-cover.jpg",
  "/images/covers/english-cover.jpg",
  "/images/covers/biology-cover.jpg",
  "/images/covers/history-cover.jpg",
];
