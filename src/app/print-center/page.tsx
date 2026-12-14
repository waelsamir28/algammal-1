"use client";

import React, { useEffect, useState } from "react";
import {
  Printer,
  ExternalLink,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Plus,
  Info,
  Play,
  ShieldCheck,
} from "lucide-react";
import { Card, Modal, Spinner, StatusBadge, useToast } from "@/components/ui";
import {
  COLOR_MODE_LABELS,
  PRINT_STATUS_LIST,
  PRINT_STATUS_META,
  SIDE_MODE_LABELS,
} from "@/lib/constants";
import { formatDateTimeAr } from "@/lib/format";

interface PrintJob {
  id: number;
  jobNumber: string;
  orderId: number | null;
  orderNumber: string | null;
  customerName: string | null;
  fileTitle: string;
  filePath: string | null;
  printerName: string;
  pageRange: string;
  copies: number;
  colorMode: string;
  sideMode: string;
  paperSize: string;
  orientation: string;
  estimatedSheets: number;
  status: string;
  statusNote: string | null;
  confirmedManually: boolean;
  createdAt: string;
}

interface BookOpt {
  id: number;
  title: string;
  pageCount: number;
}

interface InvPaper {
  id: number;
  code: string;
  name: string;
  currentQty: number;
  unit: string;
  category: string;
}

export default function PrintCenterPage() {
  const { toast } = useToast();
  const [jobs, setJobs] = useState<PrintJob[]>([]);
  const [printers, setPrinters] = useState<string[]>([]);
  const [foxitPath, setFoxitPath] = useState("");
  const [books, setBooks] = useState<BookOpt[]>([]);
  const [papersInv, setPapersInv] = useState<InvPaper[]>([]);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);

  const [newOpen, setNewOpen] = useState(false);
  const [newBookId, setNewBookId] = useState("");
  const [newPrinter, setNewPrinter] = useState("");
  const [newCopies, setNewCopies] = useState("1");
  const [newColor, setNewColor] = useState("bw");
  const [newSide, setNewSide] = useState("duplex");
  const [newSize, setNewSize] = useState("A4");
  const [newOrientation, setNewOrientation] = useState("portrait");

  const [confirmJob, setConfirmJob] = useState<PrintJob | null>(null);
  const [consumeItemId, setConsumeItemId] = useState("");
  const [consumeQty, setConsumeQty] = useState("0");
  const [confirmNote, setConfirmNote] = useState("");

  const load = async () => {
    setLoading(true);
    const [jRes, bRes, iRes] = await Promise.all([
      fetch("/api/print-jobs", { cache: "no-store" }),
      fetch("/api/books"),
      fetch("/api/inventory"),
    ]);
    const jData = await jRes.json();
    const bData = await bRes.json();
    const iData = await iRes.json();
    setJobs(jData.jobs || []);
    setPrinters(jData.printers || []);
    setFoxitPath(jData.foxitPath || "");
    if (!newPrinter && jData.printers?.[0]) setNewPrinter(jData.printers[0]);
    setBooks(bData.books || []);
    setPapersInv((iData.items || []).filter((x: InvPaper) => x.category === "paper"));
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const searchPrinters = async () => {
    const res = await fetch("/api/printers");
    const data = await res.json();
    if (!res.ok) { toast(data.error || "تعذر البحث عن الطابعات", "error"); return; }
    const found: string[] = data.printers || [];
    setPrinters(found);
    if (found[0]) setNewPrinter(found[0]);
    await fetch("/api/settings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ printers_list: JSON.stringify(found), default_printer: found[0] || "" }) });
    toast(found.length ? `تم العثور على ${found.length} طابعة` : "لم يتم العثور على طابعات");
  };

  const updateStatus = async (job: PrintJob, status: string, extra?: Record<string, unknown>) => {
    const res = await fetch(`/api/print-jobs/${job.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, ...extra }),
    });
    if (res.ok) {
      toast(`تم تحديث حالة المهمة ${job.jobNumber} إلى «${PRINT_STATUS_META[status]?.label}»`);
      load();
    } else {
      const data = await res.json();
      toast(data.error || "تعذر تحديث حالة الطباعة", "error");
    }
    return res.ok;
  };

  const handleOpenInFoxit = async (job: PrintJob) => {
    await updateStatus(job, "opened_in_foxit", {
      statusNote: "تم فتح الملف للمعاينة/الطباعة — يلزم تأكيد يدوي لخروج الورق فعلياً",
    });
    if (job.filePath) {
      window.open(`/api/files?path=${encodeURIComponent(job.filePath)}`, "_blank");
    }
  };

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/print-jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bookId: Number(newBookId),
        printerName: newPrinter,
        copies: Number(newCopies),
        colorMode: newColor,
        sideMode: newSide,
        paperSize: newSize,
        orientation: newOrientation,
      }),
    });
    if (res.ok) {
      toast("تم تجهيز مهمة الطباعة");
      setNewOpen(false);
      load();
    }
  };

  const handleManualConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmJob) return;
    const ok = await updateStatus(confirmJob, "completed", {
      confirmedManually: true,
      statusNote: confirmNote || "تم التأكيد اليدوي لخروج الورق واكتمال الطباعة",
    });
    if (!ok) return;
    setConfirmJob(null);
    setConfirmNote("");
    setConsumeQty("0");
    setConsumeItemId("");
  };

  const filtered = filter === "all" ? jobs : jobs.filter((j) => j.status === filter);

  if (loading) return <Spinner />;

  return (
    <div className="space-y-5">
      {/* Important Technical Honesty Banner */}
      <div className="flex items-start gap-3 rounded-2xl border border-sky-200 bg-sky-50/80 p-4 text-xs text-sky-900 dark:border-sky-900 dark:bg-sky-950/30 dark:text-sky-200">
        <Info className="mt-0.5 h-4.5 w-4.5 shrink-0 text-sky-600" />
        <div>
          <span className="font-bold">ملاحظة تقنية هامة (فصل الدورات): </span>
          فتح ملف PDF في Foxit Reader أو المتصفح لا يعني إتمام الطباعة فعلياً، كما أن ظهور المهمة في قائمة الانتظار لا يثبت خروج الورق. لذلك تُسجّل حالات الطباعة السبع بشكل مستقل عن حالة الطلب، ويُعتمد <strong>التأكيد اليدوي</strong> بعد التأكد من خروج الورق.
          {foxitPath && (
            <span className="mt-1 block font-mono text-[10px] text-sky-700/80 dark:text-sky-400" dir="ltr">
              Foxit Path: {foxitPath}
            </span>
          )}
        </div>
      </div>

      <a href="/print-test" className="fluent-btn-secondary inline-flex text-xs">صفحة اختبار الطابعة</a>
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={() => setFilter("all")}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              filter === "all" ? "bg-[#0F1E3A] text-white" : "bg-white text-slate-600 border border-slate-200 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300"
            }`}
          >
            الكل ({jobs.length})
          </button>
          {PRINT_STATUS_LIST.map((st) => {
            const meta = PRINT_STATUS_META[st];
            const cnt = jobs.filter((j) => j.status === st).length;
            return (
              <button
                key={st}
                onClick={() => setFilter(st)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  filter === st
                    ? "bg-blue-600 text-white"
                    : "bg-white text-slate-600 border border-slate-200 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300"
                }`}
              >
                {meta.label} ({cnt})
              </button>
            );
          })}
        </div>
        <button onClick={() => setNewOpen(true)} className="fluent-btn-primary text-xs">
          <Plus className="h-4 w-4" />
          مهمة طباعة جديدة
        </button>
      </div>

      {/* Jobs Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-500 dark:bg-slate-900/60">
              <tr>
                <th className="px-4 py-3">رقم المهمة</th>
                <th className="px-4 py-3">الملف / الطلب</th>
                <th className="px-4 py-3">الطابعة والمواصفات</th>
                <th className="px-4 py-3">النسخ / الأوراق</th>
                <th className="px-4 py-3">الحالة</th>
                <th className="px-4 py-3">إجراءات الطباعة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((j) => {
                const meta = PRINT_STATUS_META[j.status] || PRINT_STATUS_META.prepared;
                return (
                  <tr key={j.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <td className="px-4 py-3">
                      <div className="font-bold text-blue-600 tabular-nums">{j.jobNumber}</div>
                      <div className="text-[10px] text-slate-400">{formatDateTimeAr(j.createdAt)}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="max-w-xs truncate font-bold text-slate-900 dark:text-white">
                        {j.fileTitle}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {j.orderNumber ? `طلب ${j.orderNumber} · ${j.customerName}` : "طباعة مباشرة"}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-medium">{j.printerName}</div>
                      <div className="text-[11px] text-slate-400">
                        {j.paperSize} · {COLOR_MODE_LABELS[j.colorMode]} · {SIDE_MODE_LABELS[j.sideMode]} · ص {j.pageRange}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums">
                      <div className="font-bold">{j.copies} نسخة</div>
                      <div className="text-orange-600 font-semibold">{j.estimatedSheets} ورقة</div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge label={meta.label} colorClass={meta.color} dotClass={meta.dot} />
                      {j.confirmedManually && (
                        <div className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-emerald-600">
                          <ShieldCheck className="h-3 w-3" />
                          مؤكد يدوياً
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {j.filePath && (
                          <button
                            onClick={() => handleOpenInFoxit(j)}
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-300"
                            title="فتح الملف للطباعة (Foxit / عارض PDF)"
                          >
                            <ExternalLink className="h-3 w-3" />
                            فتح / Foxit
                          </button>
                        )}
                        {["prepared", "opened_in_foxit"].includes(j.status) && (
                          <button
                            onClick={() => updateStatus(j, "printing")}
                            className="inline-flex items-center gap-1 rounded-lg bg-orange-500 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-orange-600"
                          >
                            <Play className="h-3 w-3" />
                            بدء
                          </button>
                        )}
                        {["opened_in_foxit", "printing", "printing_confirmed"].includes(j.status) && (
                          <button
                            onClick={() => setConfirmJob(j)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            تأكيد يدوي
                          </button>
                        )}
                        {!["completed", "cancelled", "failed"].includes(j.status) && (
                          <>
                            <button
                              onClick={() => updateStatus(j, "failed")}
                              className="rounded-lg p-1 text-rose-500 hover:bg-rose-50"
                              title="تسجيل فشل"
                            >
                              <AlertCircle className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => updateStatus(j, "cancelled")}
                              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                              title="إلغاء"
                            >
                              <XCircle className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* New Print Job Modal */}
      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="تجهيز مهمة طباعة جديدة">
        <form onSubmit={handleCreateJob} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold">الكتاب / الملف</label>
            <select value={newBookId} onChange={(e) => setNewBookId(e.target.value)} className="fluent-input" required>
              <option value="">— اختر كتاباً —</option>
              {books.map((b) => (
                <option key={b.id} value={b.id}>{b.title} ({b.pageCount} ص)</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">الطابعة</label>
            <button type="button" onClick={searchPrinters} className="fluent-btn-secondary mb-2 text-xs">بحث عن طابعات Windows</button>
            <select value={newPrinter} onChange={(e) => setNewPrinter(e.target.value)} className="fluent-input">
              {printers.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">عدد النسخ</label>
              <input type="number" min={1} value={newCopies} onChange={(e) => setNewCopies(e.target.value)} className="fluent-input tabular-nums" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">مقاس الورق</label>
              <select value={newSize} onChange={(e) => setNewSize(e.target.value)} className="fluent-input">
                <option value="A4">A4</option>
                <option value="A3">A3</option>
                <option value="A5">A5</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">الألوان</label>
              <select value={newColor} onChange={(e) => setNewColor(e.target.value)} className="fluent-input">
                <option value="bw">أبيض وأسود</option>
                <option value="color">ملون</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">الوجه</label>
              <select value={newSide} onChange={(e) => setNewSide(e.target.value)} className="fluent-input">
                <option value="duplex">وجهين (Duplex)</option>
                <option value="single">وجه واحد</option>
              </select>
            </div>
            <div className="col-span-2">
              <label className="mb-1 block text-xs font-semibold">الاتجاه</label>
              <select value={newOrientation} onChange={(e) => setNewOrientation(e.target.value)} className="fluent-input">
                <option value="portrait">طولي (Portrait)</option>
                <option value="landscape">عرضي (Landscape)</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setNewOpen(false)} className="fluent-btn-secondary">إلغاء</button>
            <button type="submit" className="fluent-btn-primary">
              <Printer className="h-4 w-4" />
              تجهيز المهمة
            </button>
          </div>
        </form>
      </Modal>

      {/* Manual Confirmation Modal */}
      <Modal open={!!confirmJob} onClose={() => setConfirmJob(null)} title={`تأكيد يدوي لاكتمال الطباعة — ${confirmJob?.jobNumber}`}>
        <form onSubmit={handleManualConfirm} className="space-y-3">
          <p className="rounded-lg bg-emerald-50 p-3 text-xs text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
            بالضغط على تأكيد، تقرّ بأن الورق ({confirmJob?.estimatedSheets} ورقة تقديرية) قد خرج فعلياً من الطابعة وبجودة سليمة. لن تتغير حالة الطلب تلقائياً حفاظاً على فصل الدورات.
          </p>
          <p className="text-xs text-slate-600">سيتم خصم {confirmJob?.estimatedSheets} ورقة تلقائياً من الصنف الأساسي PAPER مرة واحدة فقط، ولن تخصم الأغلفة أو السلك.</p>
          <div>
            <label className="mb-1 block text-xs font-semibold">ملاحظة التأكيد</label>
            <input value={confirmNote} onChange={(e) => setConfirmNote(e.target.value)} placeholder="مثال: تمت الطباعة بنجاح على ريكو 6002" className="fluent-input" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setConfirmJob(null)} className="fluent-btn-secondary">إلغاء</button>
            <button type="submit" className="fluent-btn-primary bg-emerald-600 hover:bg-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              تأكيد اكتمال الطباعة
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
