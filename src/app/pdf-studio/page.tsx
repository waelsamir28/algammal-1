"use client";

import React, { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import {
  Scissors,
  Combine,
  History,
  FolderSearch,
  Eye,
  Trash2,
  Upload,
  CheckCircle2,
  RefreshCw,
  ArrowUp,
  ArrowDown,
  FileText,
} from "lucide-react";
import { Card, Spinner, useToast } from "@/components/ui";
import { formatBytes, formatDateTimeAr } from "@/lib/format";

interface BookPart {
  id: number;
  bookId: number;
  title: string;
  startPage: number;
  endPage: number;
  pageCount: number;
  pdfPath: string | null;
  sortOrder: number;
}

interface FileVersion {
  id: number;
  versionNumber: number;
  filePath: string;
  pageCount: number;
  fileSizeBytes: number;
  note: string | null;
  createdAt: string;
}

interface BookRow {
  id: number;
  title: string;
  pageCount: number;
  pdfPath: string | null;
  parts: BookPart[];
}

interface WatchFolder {
  id: number;
  folderPath: string;
  autoImport: boolean;
  isActive: boolean;
  lastScannedAt: string | null;
  pendingFiles: string[];
}

function PdfStudioContent() {
  const params = useSearchParams();
  const { toast } = useToast();
  const [tab, setTab] = useState<"split" | "merge" | "versions" | "watch">("split");
  const [books, setBooks] = useState<BookRow[]>([]);
  const [selectedId, setSelectedId] = useState<number>(Number(params.get("bookId") || 0));
  const [parts, setParts] = useState<BookPart[]>([]);
  const [versions, setVersions] = useState<FileVersion[]>([]);
  const [previewPath, setPreviewPath] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Split form
  const [partTitle, setPartTitle] = useState("");
  const [startPage, setStartPage] = useState("1");
  const [endPage, setEndPage] = useState("10");
  const [splitting, setSplitting] = useState(false);

  // Merge form
  const [mergeTitle, setMergeTitle] = useState("");
  const [mergeSources, setMergeSources] = useState<{ kind: "book" | "part"; id: number; label: string; pages: number }[]>([]);
  const [merging, setMerging] = useState(false);

  // Replace version
  const [replaceFile, setReplaceFile] = useState<File | null>(null);
  const [replaceNote, setReplaceNote] = useState("");
  const [replacing, setReplacing] = useState(false);

  // Watch folders
  const [folders, setFolders] = useState<WatchFolder[]>([]);
  const [scanningId, setScanningId] = useState<number | null>(null);

  const loadBooks = async () => {
    setLoading(true);
    const res = await fetch("/api/books", { cache: "no-store" });
    const data = await res.json();
    const list: BookRow[] = data.books || [];
    setBooks(list);
    if (!selectedId && list.length > 0) {
      setSelectedId(list[0].id);
    }
    setLoading(false);
  };

  const loadBookDetail = async (id: number) => {
    if (!id) return;
    const res = await fetch(`/api/books/${id}`, { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setParts(data.parts || []);
    setVersions(data.versions || []);
    setPreviewPath(data.book?.pdfPath || null);
    if (data.book?.pageCount) {
      setEndPage(String(Math.min(20, data.book.pageCount)));
    }
  };

  const loadWatchFolders = async () => {
    const res = await fetch("/api/pdf/watch-folders", { cache: "no-store" });
    const data = await res.json();
    setFolders(data.folders || []);
  };

  useEffect(() => {
    loadBooks();
    loadWatchFolders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (selectedId) loadBookDetail(selectedId);
  }, [selectedId]);

  const currentBook = books.find((b) => b.id === selectedId) || null;

  const handleSplit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentBook) return;
    setSplitting(true);
    try {
      const res = await fetch("/api/pdf/split", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookId: currentBook.id,
          title: partTitle.trim(),
          startPage: Number(startPage),
          endPage: Number(endPage),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error || "فشل التقسيم", "error");
        return;
      }
      toast(`تم إنشاء الجزء "${data.part.title}" والتحقق من سلامته (${data.part.pageCount} صفحة)`);
      setPartTitle("");
      loadBookDetail(currentBook.id);
      loadBooks();
    } finally {
      setSplitting(false);
    }
  };

  const handleDeletePart = async (part: BookPart) => {
    if (!confirm(`تأكيد حذف الجزء "${part.title}"؟ الملف الأصلي سيبقى سليماً.`)) return;
    const res = await fetch(`/api/pdf/parts/${part.id}`, { method: "DELETE" });
    if (res.ok) {
      toast("تم حذف الجزء");
      if (currentBook) loadBookDetail(currentBook.id);
    }
  };

  const handleRenamePart = async (part: BookPart) => {
    const next = prompt("الاسم الجديد للجزء:", part.title);
    if (!next || !next.trim()) return;
    const res = await fetch(`/api/pdf/parts/${part.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: next.trim() }),
    });
    if (res.ok) {
      toast("تم تعديل الاسم");
      if (currentBook) loadBookDetail(currentBook.id);
    }
  };

  const handleReorderPart = async (part: BookPart, delta: number) => {
    await fetch(`/api/pdf/parts/${part.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sortOrder: Math.max(1, part.sortOrder + delta) }),
    });
    if (currentBook) loadBookDetail(currentBook.id);
  };

  const handleMerge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mergeSources.length < 2) {
      toast("اختر ملفين على الأقل للدمج", "error");
      return;
    }
    setMerging(true);
    try {
      const res = await fetch("/api/pdf/merge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: mergeTitle.trim(),
          sources: mergeSources.map((s) => ({ kind: s.kind, id: s.id })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error || "فشل الدمج", "error");
        return;
      }
      toast(`تم دمج الملفات في كتاب جديد (${data.book.pageCount} صفحة)`);
      setMergeTitle("");
      setMergeSources([]);
      loadBooks();
    } finally {
      setMerging(false);
    }
  };

  const handleReplaceVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentBook || !replaceFile) return;
    setReplacing(true);
    try {
      const fd = new FormData();
      fd.append("pdf", replaceFile);
      fd.append("versionNote", replaceNote || "تحديث نسخة PDF");
      const res = await fetch(`/api/books/${currentBook.id}`, { method: "PATCH", body: fd });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error || "فشل استبدال الملف", "error");
        return;
      }
      toast("تم حفظ النسخة الجديدة مع الاحتفاظ بالنسخة القديمة في السجل");
      setReplaceFile(null);
      setReplaceNote("");
      loadBookDetail(currentBook.id);
      loadBooks();
    } finally {
      setReplacing(false);
    }
  };

  const addWatchFolder = async () => {
    const folderName = prompt("اسم المجلد الجديد داخل مجلد مراقبة البرنامج (بالإنجليزية والأرقام):");
    if (!folderName) return;
    const res = await fetch("/api/pdf/watch-folders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ folderName, autoImport: false }) });
    const data = await res.json();
    if (!res.ok) { toast(data.error || "تعذرت إضافة المجلد", "error"); return; }
    toast("تم إنشاء مجلد المراقبة؛ ضع ملفات PDF فيه ثم اضغط فحص واستيراد الآن");
    loadWatchFolders();
  };

  const handleScanFolder = async (folderId: number) => {
    setScanningId(folderId);
    try {
      const res = await fetch("/api/pdf/watch-folders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "scan", folderId }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error || "فشل فحص المجلد", "error");
        return;
      }
      toast(
        data.importedCount > 0
          ? `تم استيراد ${data.importedCount} ملف PDF تلقائياً إلى المكتبة`
          : "لا توجد ملفات PDF جديدة في المجلد",
        data.importedCount > 0 ? "success" : "info"
      );
      loadWatchFolders();
      loadBooks();
    } finally {
      setScanningId(null);
    }
  };

  if (loading) return <Spinner />;

  return (
    <div className="space-y-5">
      {/* Header + Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
            استوديو إدارة وتقسيم ملفات PDF
          </h2>
          <p className="text-xs text-slate-500">
            محرك معالجة آمن (pdf-lib — ترخيص MIT تجاري) · الملف الأصلي لا يُعدّل أبداً
          </p>
        </div>
        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
          {(
            [
              { id: "split", label: "تقسيم ومعاينة", icon: Scissors },
              { id: "merge", label: "دمج ملفات", icon: Combine },
              { id: "versions", label: "سجل الإصدارات", icon: History },
              { id: "watch", label: "مجلدات المراقبة", icon: FolderSearch },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  tab === t.id
                    ? "bg-blue-600 text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {tab === "split" && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Controls */}
          <div className="space-y-4 xl:col-span-5">
            <Card className="p-4 space-y-3">
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
                اختر الكتاب الأصلي للتقسيم
              </label>
              <select
                value={selectedId}
                onChange={(e) => setSelectedId(Number(e.target.value))}
                className="fluent-input"
              >
                {books.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title} ({b.pageCount} صفحة)
                  </option>
                ))}
              </select>
              {currentBook && (
                <div className="flex items-center justify-between rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-800 dark:bg-blue-950/50 dark:text-blue-300">
                  <span>إجمالي صفحات الملف الأصلي:</span>
                  <span className="font-extrabold tabular-nums">{currentBook.pageCount} صفحة</span>
                </div>
              )}
            </Card>

            <Card className="p-4">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-bold">
                <Scissors className="h-4 w-4 text-orange-500" />
                استخراج جزء جديد كملف PDF مستقل
              </h3>
              <form onSubmit={handleSplit} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">اسم الجزء *</label>
                  <input
                    value={partTitle}
                    onChange={(e) => setPartTitle(e.target.value)}
                    placeholder="مثال: الفصل الرابع – مراجعة"
                    className="fluent-input"
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold">من صفحة</label>
                    <input
                      type="number"
                      min={1}
                      max={currentBook?.pageCount || 1}
                      value={startPage}
                      onChange={(e) => setStartPage(e.target.value)}
                      className="fluent-input tabular-nums"
                      required
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold">إلى صفحة</label>
                    <input
                      type="number"
                      min={1}
                      max={currentBook?.pageCount || 1}
                      value={endPage}
                      onChange={(e) => setEndPage(e.target.value)}
                      className="fluent-input tabular-nums"
                      required
                    />
                  </div>
                </div>
                <button type="submit" disabled={splitting || !currentBook?.pdfPath} className="fluent-btn-accent w-full">
                  <Scissors className="h-4 w-4" />
                  {splitting ? "جاري التقسيم والتحقق..." : "تقسيم وحفظ الجزء"}
                </button>
              </form>
            </Card>

            <Card className="p-4">
              <h3 className="mb-3 text-sm font-bold">الأجزاء المسجلة ({parts.length})</h3>
              <div className="space-y-2">
                {parts.length === 0 ? (
                  <p className="text-xs text-slate-400">لا توجد أجزاء لهذا الكتاب بعد.</p>
                ) : (
                  parts.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-2.5 text-xs dark:border-slate-700"
                    >
                      <div className="min-w-0 flex-1">
                        <button
                          onClick={() => handleRenamePart(p)}
                          className="truncate font-bold hover:text-blue-600"
                          title="اضغط لإعادة التسمية"
                        >
                          {p.title}
                        </button>
                        <div className="text-[11px] text-slate-400 tabular-nums">
                          ص {p.startPage} – {p.endPage} · {p.pageCount} صفحة
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button onClick={() => handleReorderPart(p, -1)} className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800" title="أعلى">
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button onClick={() => handleReorderPart(p, 1)} className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800" title="أسفل">
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        {p.pdfPath && (
                          <button
                            onClick={() => setPreviewPath(p.pdfPath)}
                            className="rounded p-1 text-blue-600 hover:bg-blue-50"
                            title="معاينة"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => handleDeletePart(p)}
                          className="rounded p-1 text-rose-600 hover:bg-rose-50"
                          title="حذف"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>

          {/* Live PDF Preview */}
          <Card className="flex flex-col overflow-hidden xl:col-span-7">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 text-xs dark:border-slate-800">
              <div className="flex items-center gap-2 font-bold">
                <Eye className="h-4 w-4 text-blue-600" />
                معاينة مباشرة لملف PDF
              </div>
              {currentBook?.pdfPath && previewPath !== currentBook.pdfPath && (
                <button
                  onClick={() => setPreviewPath(currentBook.pdfPath)}
                  className="font-semibold text-blue-600 hover:underline"
                >
                  العودة للملف الأصلي
                </button>
              )}
            </div>
            {previewPath ? (
              <iframe
                src={`/api/files?path=${encodeURIComponent(previewPath)}`}
                className="min-h-[640px] w-full flex-1 bg-slate-100"
                title="PDF Viewer"
              />
            ) : (
              <div className="flex min-h-[480px] items-center justify-center text-sm text-slate-400">
                لا يوجد ملف PDF مرفق لهذا الكتاب
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === "merge" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card className="p-5">
            <h3 className="mb-3 text-sm font-bold">1. اختر الكتب أو الأجزاء للدمج</h3>
            <div className="max-h-96 space-y-2 overflow-y-auto">
              {books.filter((b) => b.pdfPath).map((b) => (
                <div key={b.id} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold">{b.title} ({b.pageCount} ص)</span>
                    <button
                      onClick={() =>
                        setMergeSources((prev) => [
                          ...prev,
                          { kind: "book", id: b.id, label: b.title, pages: b.pageCount },
                        ])
                      }
                      className="fluent-btn-secondary px-2 py-1 text-[11px]"
                    >
                      + إضافة
                    </button>
                  </div>
                  {b.parts.length > 0 && (
                    <div className="mt-2 space-y-1 border-t border-slate-100 pt-2 dark:border-slate-800">
                      {b.parts.map((p) => (
                        <div key={p.id} className="flex items-center justify-between text-[11px] text-slate-500">
                          <span>↳ {p.title} ({p.pageCount} ص)</span>
                          <button
                            onClick={() =>
                              setMergeSources((prev) => [
                                ...prev,
                                { kind: "part", id: p.id, label: `${b.title} - ${p.title}`, pages: p.pageCount },
                              ])
                            }
                            className="font-semibold text-blue-600 hover:underline"
                          >
                            + إضافة الجزء
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <h3 className="mb-3 text-sm font-bold">2. قائمة الدمج بالترتيب ({mergeSources.length})</h3>
            <form onSubmit={handleMerge} className="space-y-3">
              <input
                value={mergeTitle}
                onChange={(e) => setMergeTitle(e.target.value)}
                placeholder="عنوان الملف المدمج الجديد..."
                className="fluent-input"
                required
              />
              <div className="min-h-40 space-y-1.5 rounded-xl border border-dashed border-slate-300 p-3 dark:border-slate-700">
                {mergeSources.length === 0 ? (
                  <p className="py-10 text-center text-xs text-slate-400">أضف ملفين أو أكثر من القائمة اليمنى</p>
                ) : (
                  mergeSources.map((s, idx) => (
                    <div key={`${s.kind}-${s.id}-${idx}`} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800">
                      <span className="truncate font-medium">
                        {idx + 1}. {s.label} ({s.pages} ص)
                      </span>
                      <button
                        type="button"
                        onClick={() => setMergeSources((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-rose-500 hover:text-rose-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>إجمالي الصفحات المتوقع:</span>
                <span className="font-extrabold text-slate-900 tabular-nums dark:text-white">
                  {mergeSources.reduce((s, i) => s + i.pages, 0)} صفحة
                </span>
              </div>
              <button type="submit" disabled={merging || mergeSources.length < 2} className="fluent-btn-primary w-full">
                <Combine className="h-4 w-4" />
                {merging ? "جاري دمج الملفات..." : "دمج وحفظ ككتاب جديد"}
              </button>
            </form>
          </Card>
        </div>
      )}

      {tab === "versions" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card className="p-5 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-bold">اختر الكتاب</label>
              <select value={selectedId} onChange={(e) => setSelectedId(Number(e.target.value))} className="fluent-input">
                {books.map((b) => (
                  <option key={b.id} value={b.id}>{b.title}</option>
                ))}
              </select>
            </div>
            <form onSubmit={handleReplaceVersion} className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
              <h3 className="flex items-center gap-2 text-sm font-bold">
                <Upload className="h-4 w-4 text-blue-600" />
                رفع إصدار جديد (مع حفظ النسخة القديمة)
              </h3>
              <input
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => setReplaceFile(e.target.files?.[0] || null)}
                className="block w-full text-xs"
                required
              />
              <input
                value={replaceNote}
                onChange={(e) => setReplaceNote(e.target.value)}
                placeholder="ملاحظة التحديث (مثال: تعديل أخطاء طباعية)"
                className="fluent-input"
              />
              <button type="submit" disabled={replacing || !replaceFile} className="fluent-btn-primary">
                {replacing ? "جاري الأرشفة والرفع..." : "اعتماد الإصدار الجديد"}
              </button>
            </form>
          </Card>

          <Card className="p-5">
            <h3 className="mb-3 text-sm font-bold">سجل الإصدارات (Version History)</h3>
            <div className="space-y-2.5">
              {versions.map((v) => (
                <div key={v.id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-700">
                  <div>
                    <div className="flex items-center gap-2 font-bold">
                      <span className="rounded bg-blue-100 px-2 py-0.5 text-blue-700 tabular-nums dark:bg-blue-950 dark:text-blue-300">
                        v{v.versionNumber}
                      </span>
                      <span>{v.note || "إصدار ملف PDF"}</span>
                    </div>
                    <div className="mt-1 text-[11px] text-slate-400 tabular-nums">
                      {v.pageCount} صفحة · {formatBytes(v.fileSizeBytes)} · {formatDateTimeAr(v.createdAt)}
                    </div>
                  </div>
                  <a
                    href={`/api/files?path=${encodeURIComponent(v.filePath)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="fluent-btn-secondary px-2.5 py-1 text-[11px]"
                  >
                    فتح
                  </a>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === "watch" && (
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold">مجلدات الاستيراد</h3>
              <p className="text-xs text-slate-500">
                ضع ملفات PDF في المجلد ثم اضغط فحص واستيراد الآن. تُنقل الملفات المستوردة من المجلد إلى مكتبة البرنامج.
              </p>
            </div>
            <button onClick={addWatchFolder} className="fluent-btn-primary text-xs">إضافة مجلد</button>
            <button onClick={loadWatchFolders} className="fluent-btn-secondary text-xs">
              <RefreshCw className="h-3.5 w-3.5" />
              تحديث القائمة
            </button>
          </div>
          <div className="space-y-3">
            {folders.map((f) => (
              <div key={f.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-mono text-xs font-bold text-slate-700 dark:text-slate-200" dir="ltr">
                      {f.folderPath}
                    </div>
                    <div className="mt-1 text-[11px] text-slate-400">
                      آخر فحص: {f.lastScannedAt ? formatDateTimeAr(f.lastScannedAt) : "لم يُفحص بعد"}
                    </div>
                  </div>
                  <button
                    onClick={() => handleScanFolder(f.id)}
                    disabled={scanningId === f.id}
                    className="fluent-btn-primary text-xs"
                  >
                    <FolderSearch className="h-3.5 w-3.5" />
                    {scanningId === f.id ? "جاري الفحص..." : "فحص واستيراد الآن"}
                  </button>
                </div>
                {f.pendingFiles.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {f.pendingFiles.map((fn) => (
                      <span key={fn} className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                        <FileText className="h-3 w-3" />
                        {fn}
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="mt-2 flex items-center gap-1 text-[11px] text-emerald-600">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    لا توجد ملفات معلّقة
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

export default function PdfStudioPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <PdfStudioContent />
    </Suspense>
  );
}
