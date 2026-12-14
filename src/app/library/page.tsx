"use client";

import React, { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  BookOpen,
  LayoutGrid,
  List,
  AlignJustify,
  Library,
  Star,
  Plus,
  Search,
  ShoppingBasket,
  Scissors,
  Eye,
  FolderPlus,
  FileText,
  Trash2,
} from "lucide-react";
import clsx from "clsx";
import { Card, EmptyState, Modal, Spinner, useToast } from "@/components/ui";
import { DEFAULT_COVERS } from "@/lib/constants";
import { formatDateAr } from "@/lib/format";

interface BookPart {
  id: number;
  bookId: number;
  title: string;
  startPage: number;
  endPage: number;
  pageCount: number;
  pdfPath: string | null;
}

interface BookItem {
  id: number;
  title: string;
  stageId: number | null;
  stageName: string | null;
  gradeId: number | null;
  gradeName: string | null;
  subjectId: number | null;
  subjectName: string | null;
  teacherId: number | null;
  teacherName: string | null;
  author: string | null;
  description: string | null;
  coverUrl: string | null;
  pdfPath: string | null;
  pageCount: number;
  partsCount: number;
  isFavorite: boolean;
  usageCount: number;
  createdAt: string;
  parts: BookPart[];
}

interface Taxonomy {
  stages: { id: number; name: string }[];
  grades: { id: number; stageId: number; name: string }[];
  subjects: { id: number; name: string }[];
  teachers: { id: number; name: string; subjectId: number | null }[];
}

type ViewMode = "bookshelf" | "grid" | "list" | "compact";

function LibraryContent() {
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const [view, setView] = useState<ViewMode>("bookshelf");
  const [books, setBooks] = useState<BookItem[]>([]);
  const [taxonomy, setTaxonomy] = useState<Taxonomy>({ stages: [], grades: [], subjects: [], teachers: [] });
  const [baskets, setBaskets] = useState<{ id: number; label: string }[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [q, setQ] = useState(searchParams.get("q") || "");
  const [stageId, setStageId] = useState("");
  const [gradeId, setGradeId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [teacherId, setTeacherId] = useState("");
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [sort, setSort] = useState("recent");

  // Modals
  const [addOpen, setAddOpen] = useState(searchParams.get("new") === "1");
  const [taxOpen, setTaxOpen] = useState(false);
  const [prefColor, setPrefColor] = useState("bw");
  const [prefSide, setPrefSide] = useState("duplex");
  const [partCopies, setPartCopies] = useState<Record<number, number>>({});
  const [selectedBook, setSelectedBook] = useState<BookItem | null>(null);
  useEffect(() => {
    if (!selectedBook) return;
    let active = true;
    setPrefColor("bw"); setPrefSide("duplex"); setPartCopies({});
    fetch(`/api/books/${selectedBook.id}/preferences`).then(r => r.json()).then(data => {
      if (active) { setPrefColor(data.preferences?.colorMode || "bw"); setPrefSide(data.preferences?.sideMode || "duplex"); }
    }).catch(() => {});
    return () => { active = false; };
  }, [selectedBook?.id]);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // Add book form
  const [formTitle, setFormTitle] = useState("");
  const [formStage, setFormStage] = useState("");
  const [formGrade, setFormGrade] = useState("");
  const [formSubject, setFormSubject] = useState("");
  const [formTeacher, setFormTeacher] = useState("");
  const [formAuthor, setFormAuthor] = useState("");
  const [formDesc, setFormDesc] = useState("");
  const [formCover, setFormCover] = useState(DEFAULT_COVERS[0]);
  const [formFile, setFormFile] = useState<File | null>(null);
  const [coverPdf, setCoverPdf] = useState<File | null>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [importParts, setImportParts] = useState<{ title: string; startPage: string; endPage: string; includeCover: boolean }[]>([]);
  useEffect(() => {
    if (!formFile) { setLocalPreview(null); return; }
    const url = URL.createObjectURL(formFile); setLocalPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [formFile]);
  const [inspectedPages, setInspectedPages] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Taxonomy form
  const [taxType, setTaxType] = useState<"stage" | "grade" | "subject" | "teacher">("subject");
  const [taxName, setTaxName] = useState("");
  const [taxStageId, setTaxStageId] = useState("");

  const loadBooks = async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (stageId) params.set("stageId", stageId);
    if (gradeId) params.set("gradeId", gradeId);
    if (subjectId) params.set("subjectId", subjectId);
    if (teacherId) params.set("teacherId", teacherId);
    if (favoriteOnly) params.set("favorite", "1");
    params.set("sort", sort);

    const res = await fetch(`/api/books?${params.toString()}`, { cache: "no-store" });
    const data = await res.json();
    setBooks(data.books || []);
    setLoading(false);
  };

  const loadMeta = async () => {
    const [tRes, bRes] = await Promise.all([
      fetch("/api/taxonomy"),
      fetch("/api/baskets"),
    ]);
    setTaxonomy(await tRes.json());
    const bData = await bRes.json();
    setBaskets((bData.baskets || []).map((b: { id: number; label: string }) => ({ id: b.id, label: b.label })));
  };

  useEffect(() => {
    loadMeta();
  }, []);

  useEffect(() => {
    const timer = setTimeout(loadBooks, 180);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, stageId, gradeId, subjectId, teacherId, favoriteOnly, sort]);

  const handleFileChange = async (file: File | null) => {
    setFormFile(file);
    setInspectedPages(null);
    if (!file) return;
    const fd = new FormData();
    fd.append("pdf", file);
    const res = await fetch("/api/pdf/inspect", { method: "POST", body: fd });
    const data = await res.json();
    if (res.ok) {
      setInspectedPages(data.pageCount);
      if (!formTitle) setFormTitle(file.name.replace(/\.pdf$/i, ""));
    } else {
      toast(data.error || "ملف PDF غير صالح", "error");
    }
  };

  const handleAddBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) return;
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("title", formTitle.trim());
      if (formStage) fd.append("stageId", formStage);
      if (formGrade) fd.append("gradeId", formGrade);
      if (formSubject) fd.append("subjectId", formSubject);
      if (formAuthor) fd.append("author", formAuthor);
      if (formDesc) fd.append("description", formDesc);
      fd.append("coverUrl", formCover);
      if (formFile) fd.append("pdf", formFile);
      if (coverPdf) fd.append("coverPdf", coverPdf);
      fd.append("parts", JSON.stringify(importParts));

      const res = await fetch("/api/books", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error || "فشل حفظ الكتاب", "error");
        return;
      }
      toast("تم إضافة الكتاب بنجاح إلى المكتبة الرقمية");
      setAddOpen(false);
      setFormTitle("");
      setFormFile(null);
      setCoverPdf(null);
      setImportParts([]);
      setInspectedPages(null);
      setFormDesc("");
      setFormAuthor("");
      loadBooks();
    } finally {
      setSubmitting(false);
    }
  };

  const toggleFavorite = async (book: BookItem) => {
    const res = await fetch(`/api/books/${book.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isFavorite: !book.isFavorite }),
    });
    if (res.ok) {
      setBooks((prev) =>
        prev.map((b) => (b.id === book.id ? { ...b, isFavorite: !b.isFavorite } : b))
      );
    }
  };

  const addToBasket = async (bookId: number, partId?: number, quantity = 1) => {
    let targetBasketId = baskets[0]?.id;
    if (!targetBasketId) {
      const cRes = await fetch("/api/baskets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: "سلة طالب جديدة" }),
      });
      const cData = await cRes.json();
      targetBasketId = cData.basket?.id;
      loadMeta();
    }
    if (!targetBasketId) return;
    const res = await fetch(`/api/baskets/${targetBasketId}/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bookId, partId: partId ?? null, quantity }),
    });
    if (res.ok) {
      toast(`تمت الإضافة إلى ${baskets[0]?.label || "السلة"}`);
    } else {
      toast("تعذر الإضافة للسلة", "error");
    }
  };

  const handleDeleteBook = async (book: BookItem) => {
    if (!confirm(`هل أنت متأكد من حذف "${book.title}"؟`)) return;
    const res = await fetch(`/api/books/${book.id}`, { method: "DELETE" });
    if (res.ok) {
      toast("تم حذف الكتاب");
      setSelectedBook(null);
      loadBooks();
    }
  };

  const handleAddTaxonomy = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload =
      taxType === "grade"
        ? { type: "grade", name: taxName, stageId: Number(taxStageId) }
        : { type: taxType, name: taxName };
    const res = await fetch("/api/taxonomy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      toast(data.error || "تعذر الإضافة", "error");
      return;
    }
    toast("تمت الإضافة بنجاح");
    setTaxName("");
    loadMeta();
  };

  const filteredGrades = stageId
    ? taxonomy.grades.filter((g) => g.stageId === Number(stageId))
    : taxonomy.grades;

  // Group books into shelves of 4 for Bookshelf view
  const shelves: BookItem[][] = [];
  for (let i = 0; i < books.length; i += 4) {
    shelves.push(books.slice(i, i + 4));
  }

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
            المكتبة الرقمية للكتب والمذكرات
          </h2>
          <p className="text-xs text-slate-500">
            {books.length} كتاب ومذكرة · تنظيم حسب المرحلة والصف والمادة
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => setTaxOpen(true)} className="fluent-btn-secondary">
            <FolderPlus className="h-4 w-4" />
            إدارة التصنيفات
          </button>
          <button onClick={() => setAddOpen(true)} className="fluent-btn-primary">
            <Plus className="h-4 w-4" />
            إضافة كتاب / استيراد PDF
          </button>
        </div>
      </div>

      {/* Filters + View Switcher */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-6">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="بحث باسم الكتاب أو المؤلف..."
              className="fluent-input pr-9"
            />
          </div>
          <select value={stageId} onChange={(e) => { setStageId(e.target.value); setGradeId(""); }} className="fluent-input">
            <option value="">كل المراحل</option>
            {taxonomy.stages.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <select value={gradeId} onChange={(e) => setGradeId(e.target.value)} className="fluent-input">
            <option value="">كل الصفوف</option>
            {filteredGrades.map((g) => (
              <option key={g.id} value={g.id}>{g.name}</option>
            ))}
          </select>
          <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className="fluent-input">
            <option value="">كل المواد</option>
            {taxonomy.subjects.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setFavoriteOnly((v) => !v)}
              className={clsx(
                "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition",
                favoriteOnly
                  ? "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                  : "border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              )}
            >
              <Star className={clsx("h-3.5 w-3.5", favoriteOnly && "fill-amber-400 text-amber-500")} />
              المفضلة فقط
            </button>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="recent">الأحدث إضافة</option>
              <option value="popular">الأكثر استخداماً</option>
              <option value="title">أبجدياً</option>
            </select>
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
            {(
              [
                { id: "bookshelf", label: "رفوف", icon: Library },
                { id: "grid", label: "شبكي", icon: LayoutGrid },
                { id: "list", label: "جدولي", icon: List },
                { id: "compact", label: "مختصر", icon: AlignJustify },
              ] as const
            ).map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  onClick={() => setView(m.id)}
                  className={clsx(
                    "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition",
                    view === m.id
                      ? "bg-white text-blue-600 shadow-xs dark:bg-slate-900 dark:text-blue-400"
                      : "text-slate-500 hover:text-slate-700"
                  )}
                  title={m.label}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{m.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {/* Content */}
      {loading ? (
        <Spinner />
      ) : books.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="لا توجد كتب مطابقة للبحث"
          description="جرّب تغيير الفلاتر أو أضف كتاباً جديداً مع ملف PDF."
          action={
            <button onClick={() => setAddOpen(true)} className="fluent-btn-primary">
              <Plus className="h-4 w-4" />
              إضافة كتاب جديد
            </button>
          }
        />
      ) : view === "bookshelf" ? (
        <div className="space-y-8">
          {shelves.map((shelf, sIdx) => (
            <div key={sIdx}>
              <div className="grid grid-cols-2 gap-5 px-3 sm:grid-cols-4">
                {shelf.map((b) => (
                  <div key={b.id} className="group flex flex-col items-center">
                    <div
                      onClick={() => setSelectedBook(b)}
                      className="relative aspect-[3/4] w-full max-w-[190px] cursor-pointer overflow-hidden rounded-t-xl rounded-b-sm border border-slate-200 bg-slate-900 shadow-lg transition duration-200 group-hover:-translate-y-2 group-hover:shadow-2xl dark:border-slate-700"
                    >
                      <img
                        src={b.coverUrl || "/images/covers/math-cover.jpg"}
                        alt={b.title}
                        className="h-full w-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/25 to-transparent" />
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFavorite(b);
                        }}
                        className="absolute top-2 left-2 rounded-full bg-black/40 p-1.5 text-white backdrop-blur-xs transition hover:bg-black/60"
                      >
                        <Star className={clsx("h-3.5 w-3.5", b.isFavorite && "fill-amber-400 text-amber-400")} />
                      </button>
                      <div className="absolute top-2 right-2 rounded-md bg-blue-600/90 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                        {b.pageCount} ص
                      </div>
                      <div className="absolute inset-x-0 bottom-0 p-3 text-white">
                        <div className="line-clamp-2 text-xs font-bold leading-snug">{b.title}</div>
                        <div className="mt-1 truncate text-[10px] text-slate-300">
                          {b.subjectName || "—"}
                        </div>
                      </div>
                    </div>
                    <div className="mt-2 flex items-center gap-1">
                      <button
                        onClick={() => addToBasket(b.id)}
                        className="inline-flex items-center gap-1 rounded-md bg-orange-500 px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-orange-600"
                      >
                        <ShoppingBasket className="h-3 w-3" />
                        للسلة
                      </button>
                      <Link
                        href={`/pdf-studio?bookId=${b.id}`}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <Scissors className="h-3 w-3" />
                        {b.partsCount} جزء
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
              <div className="shelf-ledge mt-3 h-3.5 w-full rounded-full" />
            </div>
          ))}
        </div>
      ) : view === "grid" ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {books.map((b) => (
            <Card key={b.id} className="flex flex-col overflow-hidden transition hover:shadow-md">
              <div
                onClick={() => setSelectedBook(b)}
                className="relative h-44 cursor-pointer overflow-hidden bg-slate-900"
              >
                <img
                  src={b.coverUrl || "/images/covers/math-cover.jpg"}
                  alt={b.title}
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 to-transparent" />
                <span className="absolute top-2 right-2 rounded-md bg-blue-600 px-2 py-0.5 text-[11px] font-bold text-white tabular-nums">
                  {b.pageCount} صفحة
                </span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleFavorite(b);
                  }}
                  className="absolute top-2 left-2 rounded-full bg-black/40 p-1.5 text-white"
                >
                  <Star className={clsx("h-3.5 w-3.5", b.isFavorite && "fill-amber-400 text-amber-400")} />
                </button>
                <div className="absolute bottom-2 right-2 left-2 flex flex-wrap gap-1">
                  {b.subjectName && (
                    <span className="rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-xs">
                      {b.subjectName}
                    </span>
                  )}
                  {b.gradeName && (
                    <span className="rounded bg-orange-500/80 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      {b.gradeName}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex flex-1 flex-col p-4">
                <h3
                  onClick={() => setSelectedBook(b)}
                  className="line-clamp-2 cursor-pointer text-sm font-bold text-slate-900 hover:text-blue-600 dark:text-white"
                >
                  {b.title}
                </h3>
                <p className="mt-1 text-xs text-slate-500">{b.author || "—"}</p>
                <div className="mt-auto flex items-center justify-between gap-2 pt-3">
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {b.partsCount} أجزاء · {b.usageCount} طلب
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => addToBasket(b.id)}
                      className="rounded-lg bg-orange-500 p-1.5 text-white hover:bg-orange-600"
                      title="إضافة للسلة"
                    >
                      <ShoppingBasket className="h-3.5 w-3.5" />
                    </button>
                    <Link
                      href={`/pdf-studio?bookId=${b.id}`}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                      title="تقسيم PDF"
                    >
                      <Scissors className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : view === "list" ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-500 dark:bg-slate-900/60">
                <tr>
                  <th className="px-4 py-3">الكتاب / المذكرة</th>
                  <th className="px-4 py-3">المرحلة والصف</th>
                  <th className="px-4 py-3">المادة</th>

                  <th className="px-4 py-3">الصفحات</th>
                  <th className="px-4 py-3">الأجزاء</th>
                  <th className="px-4 py-3">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {books.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <button
                        onClick={() => setSelectedBook(b)}
                        className="flex items-center gap-2.5 text-right font-bold hover:text-blue-600"
                      >
                        <img src={b.coverUrl || "/images/covers/math-cover.jpg"} alt="" className="h-10 w-8 rounded object-cover" />
                        <span>{b.title}</span>
                      </button>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">{b.gradeName || b.stageName || "—"}</td>
                    <td className="px-4 py-3 text-xs">{b.subjectName || "—"}</td>

                    <td className="px-4 py-3 font-bold tabular-nums">{b.pageCount}</td>
                    <td className="px-4 py-3 tabular-nums">{b.partsCount}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <button onClick={() => addToBasket(b.id)} className="fluent-btn-accent px-2.5 py-1 text-xs">
                          للسلة
                        </button>
                        <Link href={`/pdf-studio?bookId=${b.id}`} className="fluent-btn-secondary px-2.5 py-1 text-xs">
                          تقسيم
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <Card className="divide-y divide-slate-100 dark:divide-slate-800">
          {books.map((b) => (
            <div key={b.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40">
              <div className="flex min-w-0 items-center gap-2">
                <FileText className="h-4 w-4 shrink-0 text-blue-600" />
                <button onClick={() => setSelectedBook(b)} className="truncate font-bold hover:text-blue-600">
                  {b.title}
                </button>
                <span className="hidden text-slate-400 sm:inline">({b.subjectName || "عام"})</span>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <span className="font-semibold text-slate-600 tabular-nums dark:text-slate-300">{b.pageCount} ص</span>
                <button onClick={() => addToBasket(b.id)} className="font-bold text-orange-600 hover:underline">
                  + للسلة
                </button>
              </div>
            </div>
          ))}
        </Card>
      )}

      {/* Book Detail Modal */}
      <Modal
        open={!!selectedBook}
        onClose={() => setSelectedBook(null)}
        title={selectedBook?.title || ""}
        maxWidth="max-w-2xl"
      >
        {selectedBook && (
          <div className="space-y-4">
            <div className="flex flex-col gap-4 sm:flex-row">
              <img
                src={selectedBook.coverUrl || "/images/covers/math-cover.jpg"}
                alt={selectedBook.title}
                className="h-48 w-36 shrink-0 rounded-xl object-cover shadow-md"
              />
              <div className="flex-1 space-y-2 text-sm">
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800">
                    <span className="text-slate-400">المرحلة / الصف:</span>
                    <div className="font-bold">{selectedBook.gradeName || selectedBook.stageName || "—"}</div>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800">
                    <span className="text-slate-400">المادة:</span>
                    <div className="font-bold">
                      {selectedBook.subjectName || "—"}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800">
                    <span className="text-slate-400">عدد الصفحات:</span>
                    <div className="font-bold tabular-nums">{selectedBook.pageCount} صفحة</div>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800">
                    <span className="text-slate-400">تاريخ الإضافة:</span>
                    <div className="font-bold">{formatDateAr(selectedBook.createdAt)}</div>
                  </div>
                </div>
                {selectedBook.description && (
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {selectedBook.description}
                  </p>
                )}
                <div className="flex flex-wrap gap-2 pt-2">
                  <button onClick={() => addToBasket(selectedBook.id)} className="fluent-btn-accent text-xs">
                    <ShoppingBasket className="h-3.5 w-3.5" />
                    إضافة الكتاب كاملاً للسلة
                  </button>
                  {selectedBook.pdfPath && (
                    <button
                      onClick={() => setPreviewUrl(`/api/files?path=${encodeURIComponent(selectedBook.pdfPath!)}`)}
                      className="fluent-btn-secondary text-xs"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      معاينة PDF
                    </button>
                  )}
                  <Link href={`/pdf-studio?bookId=${selectedBook.id}`} className="fluent-btn-secondary text-xs">
                    <Scissors className="h-3.5 w-3.5" />
                    فتح في استوديو PDF
                  </Link>
                  <button
                    onClick={() => handleDeleteBook(selectedBook)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    حذف
                  </button>
                </div>
              </div>
            </div>

            <div className="rounded-xl border p-3 space-y-2">
              <div className="text-sm font-bold">إعدادات الطباعة المفضلة للكتاب وأجزائه</div>
              <div className="flex flex-wrap gap-2">
                <select value={prefColor} onChange={e => setPrefColor(e.target.value)} className="fluent-input w-auto"><option value="bw">أبيض وأسود</option><option value="color">ألوان</option></select>
                <select value={prefSide} onChange={e => setPrefSide(e.target.value)} className="fluent-input w-auto"><option value="single">وجه واحد</option><option value="duplex">وجهين</option></select>
                <button type="button" className="fluent-btn-secondary" onClick={async () => { const res = await fetch(`/api/books/${selectedBook.id}/preferences`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ colorMode: prefColor, sideMode: prefSide }) }); toast(res.ok ? "تم حفظ إعدادات الكتاب للمرات القادمة" : "تعذر الحفظ", res.ok ? "success" : "error"); }}>حفظ الإعدادات</button>
              </div>
            </div>
            <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
              <h4 className="mb-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                أجزاء الكتاب ({selectedBook.parts.length})
              </h4>
              {selectedBook.parts.length === 0 ? (
                <p className="text-xs text-slate-400">لم يتم تقسيم هذا الكتاب إلى أجزاء بعد.</p>
              ) : (
                <div className="space-y-2">
                  {selectedBook.parts.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700"
                    >
                      <div>
                        <div className="font-bold">{p.title}</div>
                        <div className="text-[11px] text-slate-400 tabular-nums">
                          صفحات {p.startPage} – {p.endPage} ({p.pageCount} صفحة)
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {p.pdfPath && (
                          <button
                            onClick={() => setPreviewUrl(`/api/files?path=${encodeURIComponent(p.pdfPath!)}`)}
                            className="fluent-btn-secondary px-2 py-1 text-[11px]"
                          >
                            معاينة
                          </button>
                        )}
                        <label className="text-[11px]">النسخ <input type="number" min={1} value={partCopies[p.id] || 1} onChange={e => setPartCopies(old => ({ ...old, [p.id]: Math.max(1, Number(e.target.value) || 1) }))} className="fluent-input inline-block w-16 py-1" /></label>
                        <button
                          onClick={() => addToBasket(selectedBook.id, p.id, partCopies[p.id] || 1)}
                          className="fluent-btn-accent px-2.5 py-1 text-[11px]"
                        >
                          + للسلة
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* PDF Preview Modal */}
      <Modal open={!!previewUrl} onClose={() => setPreviewUrl(null)} title="معاينة ملف PDF" maxWidth="max-w-4xl">
        {previewUrl && (
          <iframe src={previewUrl} className="h-[72vh] w-full rounded-xl border border-slate-200" title="PDF Preview" />
        )}
      </Modal>

      {/* Add Book Modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="استيراد كتاب وتقسيمه" maxWidth="max-w-4xl">
        <form onSubmit={handleAddBook} className="space-y-4">
          <div className="rounded-xl border-2 border-dashed border-blue-300 bg-blue-50/50 p-4 text-center dark:border-blue-800 dark:bg-blue-950/20">
            <input
              type="file"
              required
              accept="application/pdf,.pdf"
              onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
              className="mx-auto block text-xs file:ml-3 file:rounded-lg file:border-0 file:bg-blue-600 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-blue-700"
            />
            {inspectedPages !== null && (
              <div className="mt-2 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                ✓ تم التحقق من الملف — عدد الصفحات المستخرج تلقائياً: {inspectedPages} صفحة
              </div>
            )}
          </div>

          {localPreview && <iframe src={localPreview} className="h-[45vh] w-full rounded-lg border" title="معاينة الكتاب" />}
          <div className="space-y-2 rounded-xl border p-3">
            <label className="block text-sm font-bold">غلاف PDF اختياري (يوضع أول الكتاب)</label>
            <input type="file" accept="application/pdf,.pdf" onChange={e => setCoverPdf(e.target.files?.[0] || null)} className="text-xs" />
            <p className="text-xs text-slate-500">أرقام التقسيم تخص الملف الأصلي بدون الغلاف؛ اختر لكل جزء هل تضيف الغلاف أوله.</p>
            {importParts.map((part, i) => <div key={i} className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2 dark:bg-slate-800">
              <input className="fluent-input" placeholder="اسم الجزء" value={part.title} onChange={e => setImportParts(old => old.map((p, n) => n === i ? { ...p, title: e.target.value } : p))} required />
              <button type="button" className="fluent-btn-secondary" onClick={() => setImportParts(old => old.filter((_, n) => n !== i))}>حذف الجزء</button>
              <input className="fluent-input" type="number" min="1" max={inspectedPages || undefined} placeholder="من صفحة" value={part.startPage} onChange={e => setImportParts(old => old.map((p, n) => n === i ? { ...p, startPage: e.target.value } : p))} required />
              <input className="fluent-input" type="number" min="1" max={inspectedPages || undefined} placeholder="إلى صفحة" value={part.endPage} onChange={e => setImportParts(old => old.map((p, n) => n === i ? { ...p, endPage: e.target.value } : p))} required />
              <label className="col-span-2 text-xs"><input type="checkbox" disabled={!coverPdf} checked={part.includeCover && !!coverPdf} onChange={e => setImportParts(old => old.map((p, n) => n === i ? { ...p, includeCover: e.target.checked } : p))} /> إضافة الغلاف لهذا الجزء</label>
            </div>)}
            <button type="button" className="fluent-btn-secondary" onClick={() => setImportParts(old => [...old, { title: "", startPage: "1", endPage: String(inspectedPages || 1), includeCover: false }])}>إضافة جزء</button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold">اسم الكتاب أو المذكرة *</label>
              <input value={formTitle} onChange={(e) => setFormTitle(e.target.value)} className="fluent-input" required />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">المرحلة التعليمية</label>
              <select value={formStage} onChange={(e) => setFormStage(e.target.value)} className="fluent-input">
                <option value="">— اختر —</option>
                {taxonomy.stages.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">الصف الدراسي</label>
              <select value={formGrade} onChange={(e) => setFormGrade(e.target.value)} className="fluent-input">
                <option value="">— اختر —</option>
                {taxonomy.grades
                  .filter((g) => !formStage || g.stageId === Number(formStage))
                  .map((g) => (
                    <option key={g.id} value={g.id}>{g.name}</option>
                  ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">المادة</label>
              <select value={formSubject} onChange={(e) => setFormSubject(e.target.value)} className="fluent-input">
                <option value="">— اختر —</option>
                {taxonomy.subjects.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold">المؤلف (اختياري)</label>
              <input value={formAuthor} onChange={(e) => setFormAuthor(e.target.value)} className="fluent-input" />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold">الوصف والملاحظات</label>
              <textarea value={formDesc} onChange={(e) => setFormDesc(e.target.value)} rows={2} className="fluent-input" />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAddOpen(false)} className="fluent-btn-secondary">
              إلغاء
            </button>
            <button type="submit" disabled={submitting} className="fluent-btn-primary">
              {submitting ? "جاري الحفظ..." : "حفظ الكتاب"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Taxonomy Modal */}
      <Modal open={taxOpen} onClose={() => setTaxOpen(false)} title="إدارة المراحل والصفوف والمواد">
        <form onSubmit={handleAddTaxonomy} className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <select value={taxType} onChange={(e) => setTaxType(e.target.value as typeof taxType)} className="fluent-input">
              <option value="stage">مرحلة تعليمية</option>
              <option value="grade">صف دراسي</option>
              <option value="subject">مادة دراسية</option>
            </select>
            {taxType === "grade" && (
              <select value={taxStageId} onChange={(e) => setTaxStageId(e.target.value)} className="fluent-input" required>
                <option value="">اختر المرحلة</option>
                {taxonomy.stages.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            )}
          </div>
          <div className="flex gap-2">
            <input
              value={taxName}
              onChange={(e) => setTaxName(e.target.value)}
              placeholder="الاسم الجديد..."
              className="fluent-input"
              required
            />
            <button type="submit" className="fluent-btn-primary shrink-0">
              إضافة
            </button>
          </div>
        </form>
        <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
            <div className="mb-1.5 font-bold text-slate-500">المواد ({taxonomy.subjects.length})</div>
            <div className="flex flex-wrap gap-1">
              {taxonomy.subjects.map((s) => (
                <span key={s.id} className="rounded-md bg-white px-2 py-0.5 shadow-2xs dark:bg-slate-900">{s.name}</span>
              ))}
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default function LibraryPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <LibraryContent />
    </Suspense>
  );
}
