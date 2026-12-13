"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ShoppingBasket,
  Plus,
  Trash2,
  Calculator,
  CheckCircle2,
  UserPlus,
  FileSpreadsheet,
  Sparkles,
} from "lucide-react";
import clsx from "clsx";
import { Card, EmptyState, Modal, Spinner, useToast } from "@/components/ui";
import { formatEGP, parseEGPToPiasters } from "@/lib/money";
import {
  calculateBasketPricing,
  ColorMode,
  FinishingConfig,
  PaperConfig,
  PricingItemInput,
  PrintRateConfig,
  SideMode,
} from "@/lib/pricing-engine";

interface BasketItem {
  id: number;
  basketId: number;
  bookId: number | null;
  partId: number | null;
  titleSnapshot: string;
  pageCount: number;
  blankPages: number;
  quantity: number;
  paperId: number | null;
  colorMode: string;
  sideMode: string;
  finishingIdsJson: string;
}

interface Basket {
  id: number;
  label: string;
  customerId: number | null;
  customerName: string | null;
  customerPhone: string | null;
  discountPiasters: number;
  notes: string | null;
  items: BasketItem[];
}

interface BookOpt {
  id: number;
  title: string;
  pageCount: number;
  parts: { id: number; title: string; pageCount: number }[];
}

interface CustomerOpt {
  id: number;
  name: string;
  phone: string | null;
}

export default function BasketPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [baskets, setBaskets] = useState<Basket[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [books, setBooks] = useState<BookOpt[]>([]);
  const [customers, setCustomers] = useState<CustomerOpt[]>([]);

  const [papers, setPapers] = useState<PaperConfig[]>([]);
  const [rates, setRates] = useState<PrintRateConfig[]>([]);
  const [finishings, setFinishings] = useState<FinishingConfig[]>([]);
  const [roundingStep, setRoundingStep] = useState<number>(50);

  // Add item picker
  const [pickerOpen, setPickerOpen] = useState(false);
  const [customTitle, setCustomTitle] = useState("");
  const [customPages, setCustomPages] = useState("101");

  // Checkout controls
  const [discountEgp, setDiscountEgp] = useState("0");
  const [paidEgp, setPaidEgp] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [custName, setCustName] = useState("");
  const [custPhone, setCustPhone] = useState("");
  const [custId, setCustId] = useState<number | null>(null);
  const [checkingOut, setCheckingOut] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    const [bRes, pRes, bkRes, cRes] = await Promise.all([
      fetch("/api/baskets", { cache: "no-store" }),
      fetch("/api/pricing", { cache: "no-store" }),
      fetch("/api/books", { cache: "no-store" }),
      fetch("/api/customers", { cache: "no-store" }),
    ]);
    const bData = await bRes.json();
    const pData = await pRes.json();
    const bkData = await bkRes.json();
    const cData = await cRes.json();

    const list: Basket[] = bData.baskets || [];
    setBaskets(list);
    setPapers(pData.papers || []);
    setRates(pData.rates || []);
    setFinishings(pData.finishings || []);
    setRoundingStep(pData.roundingStepPiasters || 50);
    setBooks(bkData.books || []);
    setCustomers(cData.customers || []);

    if (list.length > 0) {
      const next = activeId && list.some((b) => b.id === activeId) ? activeId : list[0].id;
      setActiveId(next);
    } else {
      setActiveId(null);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeBasket = useMemo(
    () => baskets.find((b) => b.id === activeId) || null,
    [baskets, activeId]
  );

  useEffect(() => {
    if (activeBasket) {
      setCustName(activeBasket.customerName || "");
      setCustPhone(activeBasket.customerPhone || "");
      setCustId(activeBasket.customerId);
      setDiscountEgp((activeBasket.discountPiasters / 100).toFixed(2));
      setPaidEgp("");
    }
  }, [activeBasket?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const defaultPaper = papers.find((p) => (p as PaperConfig & { isDefault?: boolean }).isDefault) || papers[0];

  const pricing = useMemo(() => {
    if (!activeBasket || !defaultPaper) return null;
    const inputs: PricingItemInput[] = activeBasket.items.map((it) => {
      const paper = papers.find((p) => p.id === it.paperId) || defaultPaper;
      const colorMode = (it.colorMode === "color" ? "color" : "bw") as ColorMode;
      const sideMode = (it.sideMode === "single" ? "single" : "duplex") as SideMode;
      const rate =
        rates.find(
          (r) => r.paperId === paper.id && r.colorMode === colorMode && r.sideMode === sideMode
        ) || {
          paperId: paper.id,
          colorMode,
          sideMode,
          pricePerPagePiasters: 50,
          costPerPagePiasters: 12,
        };
      let fIds: number[] = [];
      try {
        fIds = JSON.parse(it.finishingIdsJson || "[]");
      } catch {
        fIds = [];
      }
      return {
        pageCount: it.pageCount,
        blankPages: it.blankPages,
        quantity: it.quantity,
        colorMode,
        sideMode,
        paper,
        rate,
        finishings: finishings.filter((f) => fIds.includes(f.id)),
      };
    });
    return calculateBasketPricing(inputs, parseEGPToPiasters(discountEgp), roundingStep);
  }, [activeBasket, papers, rates, finishings, defaultPaper, discountEgp, roundingStep]);

  const createBasket = async () => {
    const label = prompt("اسم الطالب أو السلة:", `سلة طالب #${baskets.length + 1}`);
    if (!label) return;
    const res = await fetch("/api/baskets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label: label.trim(), customerName: label.replace(/^سلة[:\s]*/, "").trim() }),
    });
    const data = await res.json();
    if (res.ok) {
      setBaskets((prev) => [data.basket, ...prev]);
      setActiveId(data.basket.id);
      toast("تم فتح سلة جديدة منفصلة");
    }
  };

  const deleteBasket = async (id: number) => {
    if (!confirm("حذف هذه السلة؟")) return;
    await fetch(`/api/baskets/${id}`, { method: "DELETE" });
    loadAll();
  };

  const addItem = async (payload: { bookId?: number; partId?: number; titleSnapshot?: string; pageCount?: number }) => {
    if (!activeBasket) return;
    const res = await fetch(`/api/baskets/${activeBasket.id}/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      toast("تمت إضافة العنصر للسلة");
      setPickerOpen(false);
      loadAll();
    }
  };

  const updateItem = async (itemId: number, patch: Record<string, unknown>) => {
    if (!activeBasket) return;
    const res = await fetch(`/api/baskets/${activeBasket.id}/items/${itemId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const data = await res.json();
      setBaskets((prev) =>
        prev.map((b) =>
          b.id === activeBasket.id
            ? { ...b, items: b.items.map((it) => (it.id === itemId ? data.item : it)) }
            : b
        )
      );
    }
  };

  const removeItem = async (itemId: number) => {
    if (!activeBasket) return;
    await fetch(`/api/baskets/${activeBasket.id}/items/${itemId}`, { method: "DELETE" });
    setBaskets((prev) =>
      prev.map((b) =>
        b.id === activeBasket.id ? { ...b, items: b.items.filter((it) => it.id !== itemId) } : b
      )
    );
  };

  const handleCheckout = async () => {
    if (!activeBasket || !pricing) return;
    if (!custName.trim()) {
      toast("يرجى إدخال اسم العميل أو الطالب", "error");
      return;
    }
    setCheckingOut(true);
    try {
      const paidPiasters =
        paidEgp.trim() === ""
          ? paymentMethod === "credit"
            ? 0
            : pricing.totalPiasters
          : parseEGPToPiasters(paidEgp);

      const res = await fetch(`/api/baskets/${activeBasket.id}/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: custId,
          customerName: custName.trim(),
          customerPhone: custPhone.trim(),
          saveCustomer: !custId,
          discountPiasters: parseEGPToPiasters(discountEgp),
          roundingStepPiasters: roundingStep,
          paidPiasters,
          paymentMethod,
          deliveryDate: deliveryDate || null,
          createPrintJobs: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error || "فشل حفظ الطلب", "error");
        return;
      }
      toast(`تم إنشاء الطلب ${data.order.orderNumber} والفاتورة ${data.invoice.invoiceNumber} بنجاح`);
      router.push(`/orders/${data.order.id}/invoice`);
    } finally {
      setCheckingOut(false);
    }
  };

  if (loading) return <Spinner />;

  return (
    <div className="space-y-5">
      {/* Multi-student Basket Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {baskets.map((b) => (
            <div
              key={b.id}
              className={clsx(
                "inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition cursor-pointer",
                b.id === activeId
                  ? "border-blue-600 bg-blue-600 text-white shadow-sm"
                  : "border-slate-200 bg-white text-slate-700 hover:border-blue-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              )}
              onClick={() => setActiveId(b.id)}
            >
              <ShoppingBasket className="h-3.5 w-3.5" />
              <span>{b.label}</span>
              <span
                className={clsx(
                  "rounded-full px-1.5 text-[10px] tabular-nums",
                  b.id === activeId ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600 dark:bg-slate-700"
                )}
              >
                {b.items.length}
              </span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  deleteBasket(b.id);
                }}
                className="opacity-70 hover:opacity-100"
                title="إغلاق السلة"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}
          <button onClick={createBasket} className="fluent-btn-secondary text-xs">
            <UserPlus className="h-3.5 w-3.5 text-blue-600" />
            سلة طالب جديدة
          </button>
        </div>
      </div>

      {!activeBasket ? (
        <EmptyState
          icon={ShoppingBasket}
          title="لا توجد سلال مفتوحة"
          description="افتح سلة جديدة لكل طالب أو عميل لتجميع المذكرات والأجزاء دون خلط الطلبات."
          action={
            <button onClick={createBasket} className="fluent-btn-primary">
              <Plus className="h-4 w-4" />
              فتح سلة جديدة
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Items List */}
          <div className="space-y-4 xl:col-span-8">
            <Card className="p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    عناصر السلة — {activeBasket.label}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    يُحسب عدد الأوراق بدقة مستقلاً عن عدد صفحات PDF (مثال: 101 صفحة وجهين = 51 ورقة)
                  </p>
                </div>
                <button onClick={() => setPickerOpen(true)} className="fluent-btn-primary text-xs">
                  <Plus className="h-3.5 w-3.5" />
                  إضافة كتاب / جزء
                </button>
              </div>

              {activeBasket.items.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 py-10 text-center text-xs text-slate-400">
                  السلة فارغة — اضغط «إضافة كتاب / جزء» للبدء
                </div>
              ) : (
                <div className="space-y-3">
                  {activeBasket.items.map((it, idx) => {
                    const calc = pricing?.items[idx];
                    let fIds: number[] = [];
                    try {
                      fIds = JSON.parse(it.finishingIdsJson || "[]");
                    } catch {
                      fIds = [];
                    }
                    return (
                      <div
                        key={it.id}
                        className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 dark:border-slate-700 dark:bg-slate-900/50"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-sm font-bold text-slate-900 dark:text-white">
                              {it.titleSnapshot}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] tabular-nums">
                              <span className="rounded bg-blue-100 px-2 py-0.5 font-bold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                                {it.pageCount} صفحة PDF
                              </span>
                              {calc && (
                                <span className="rounded bg-orange-100 px-2 py-0.5 font-extrabold text-orange-700 dark:bg-orange-950 dark:text-orange-300">
                                  = {calc.sheetsPerCopy} ورقة / نسخة ({calc.totalSheets} ورقة إجمالي)
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-extrabold text-slate-900 tabular-nums dark:text-white">
                              {calc ? formatEGP(calc.lineTotalPiasters) : "—"}
                            </span>
                            <button
                              onClick={() => removeItem(it.id)}
                              className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
                          <div>
                            <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">الكمية</label>
                            <input
                              type="number"
                              min={1}
                              value={it.quantity}
                              onChange={(e) => updateItem(it.id, { quantity: Number(e.target.value) })}
                              className="fluent-input py-1.5 text-xs tabular-nums"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">نوع الورق</label>
                            <select
                              value={it.paperId || defaultPaper?.id || ""}
                              onChange={(e) => updateItem(it.id, { paperId: Number(e.target.value) })}
                              className="fluent-input py-1.5 text-xs"
                            >
                              {papers.map((p) => (
                                <option key={p.id} value={p.id}>{p.name}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">الألوان</label>
                            <select
                              value={it.colorMode}
                              onChange={(e) => updateItem(it.id, { colorMode: e.target.value })}
                              className="fluent-input py-1.5 text-xs"
                            >
                              <option value="bw">أبيض وأسود</option>
                              <option value="color">ملون</option>
                            </select>
                          </div>
                          <div>
                            <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">الوجه</label>
                            <select
                              value={it.sideMode}
                              onChange={(e) => updateItem(it.id, { sideMode: e.target.value })}
                              className="fluent-input py-1.5 text-xs"
                            >
                              <option value="duplex">وجهين (Duplex)</option>
                              <option value="single">وجه واحد</option>
                            </select>
                          </div>
                        </div>

                        {/* Finishing checkboxes */}
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-bold text-slate-400">التشطيب:</span>
                          {finishings.map((f) => {
                            const active = fIds.includes(f.id);
                            return (
                              <button
                                key={f.id}
                                type="button"
                                onClick={() => {
                                  const next = active ? fIds.filter((x) => x !== f.id) : [...fIds, f.id];
                                  updateItem(it.id, { finishingIds: next });
                                }}
                                className={clsx(
                                  "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition",
                                  active
                                    ? "border-blue-500 bg-blue-600 text-white"
                                    : "border-slate-200 bg-white text-slate-600 hover:border-blue-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                )}
                              >
                                {f.name} (+{formatEGP(f.pricePiasters, false)})
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>

          {/* Pricing Engine Summary & Checkout */}
          <div className="space-y-4 xl:col-span-4">
            <Card className="p-5 space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
                <Calculator className="h-5 w-5 text-blue-600" />
                <div>
                  <h3 className="text-sm font-extrabold">ملخص محرك التسعير</h3>
                  <p className="text-[10px] text-slate-400">حسابات دقيقة بالقروش · بدون ضرائب</p>
                </div>
              </div>

              {pricing && (
                <>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-xl bg-blue-50 p-3 text-center dark:bg-blue-950/40">
                      <div className="text-[11px] text-blue-600 dark:text-blue-300">إجمالي الصفحات</div>
                      <div className="text-xl font-extrabold text-blue-900 tabular-nums dark:text-white">
                        {pricing.totalPages}
                      </div>
                    </div>
                    <div className="rounded-xl bg-orange-50 p-3 text-center dark:bg-orange-950/40">
                      <div className="text-[11px] text-orange-600 dark:text-orange-300">الأوراق الفعلية</div>
                      <div className="text-xl font-extrabold text-orange-700 tabular-nums dark:text-orange-300">
                        {pricing.totalSheets}
                      </div>
                    </div>
                  </div>

                  {/* Cost Breakdown (Internal) */}
                  <div className="space-y-1.5 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-900/60">
                    <div className="mb-1 flex items-center gap-1 text-[11px] font-bold text-slate-500">
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                      تفصيل التكلفة التقديرية (داخلي)
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">تكلفة الورق:</span>
                      <span className="font-semibold tabular-nums">{formatEGP(pricing.paperCostPiasters)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">نسبة الهالك:</span>
                      <span className="font-semibold tabular-nums">{formatEGP(pricing.wasteCostPiasters)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">تكلفة الطباعة (حبر):</span>
                      <span className="font-semibold tabular-nums">{formatEGP(pricing.printCostPiasters)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">تكلفة التشطيب:</span>
                      <span className="font-semibold tabular-nums">{formatEGP(pricing.finishingCostPiasters)}</span>
                    </div>
                    <div className="flex justify-between border-t border-slate-200 pt-1.5 font-bold dark:border-slate-700">
                      <span>إجمالي التكلفة:</span>
                      <span className="tabular-nums">{formatEGP(pricing.totalCostPiasters)}</span>
                    </div>
                    <div className="flex justify-between font-bold text-emerald-600 dark:text-emerald-400">
                      <span>صافي الربح المتوقع:</span>
                      <span className="tabular-nums">{formatEGP(pricing.profitPiasters)}</span>
                    </div>
                  </div>

                  {/* Customer & Discount & Rounding */}
                  <div className="space-y-2.5 text-xs">
                    <div>
                      <label className="mb-1 block font-semibold">اختيار عميل مسجل</label>
                      <select
                        value={custId || ""}
                        onChange={(e) => {
                          const id = Number(e.target.value) || null;
                          setCustId(id);
                          const found = customers.find((c) => c.id === id);
                          if (found) {
                            setCustName(found.name);
                            setCustPhone(found.phone || "");
                          }
                        }}
                        className="fluent-input py-1.5 text-xs"
                      >
                        <option value="">— عميل جديد / نقدي —</option>
                        {customers.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        value={custName}
                        onChange={(e) => setCustName(e.target.value)}
                        placeholder="اسم العميل *"
                        className="fluent-input py-1.5 text-xs"
                      />
                      <input
                        value={custPhone}
                        onChange={(e) => setCustPhone(e.target.value)}
                        placeholder="رقم الهاتف"
                        className="fluent-input py-1.5 text-xs tabular-nums"
                        dir="ltr"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">الخصم (ج.م)</label>
                        <input
                          type="number"
                          step="0.25"
                          min={0}
                          value={discountEgp}
                          onChange={(e) => setDiscountEgp(e.target.value)}
                          className="fluent-input py-1.5 text-xs tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">التقريب</label>
                        <select
                          value={roundingStep}
                          onChange={(e) => setRoundingStep(Number(e.target.value))}
                          className="fluent-input py-1.5 text-xs"
                        >
                          <option value={25}>أقرب 0.25 ج.م</option>
                          <option value={50}>أقرب 0.50 ج.م</option>
                          <option value={100}>أقرب 1.00 ج.م</option>
                          <option value={1}>بدون تقريب</option>
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">طريقة الدفع</label>
                        <select
                          value={paymentMethod}
                          onChange={(e) => setPaymentMethod(e.target.value)}
                          className="fluent-input py-1.5 text-xs"
                        >
                          <option value="cash">نقدي (كامل)</option>
                          <option value="partial">دفع جزئي</option>
                          <option value="credit">آجل</option>
                          <option value="transfer">تحويل / محفظة</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">المدفوع الآن (ج.م)</label>
                        <input
                          type="number"
                          step="0.5"
                          min={0}
                          value={paidEgp}
                          onChange={(e) => setPaidEgp(e.target.value)}
                          placeholder={paymentMethod === "credit" ? "0.00" : (pricing.totalPiasters / 100).toFixed(2)}
                          className="fluent-input py-1.5 text-xs tabular-nums"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">موعد التسليم</label>
                      <input
                        type="date"
                        value={deliveryDate}
                        onChange={(e) => setDeliveryDate(e.target.value)}
                        className="fluent-input py-1.5 text-xs"
                      />
                    </div>
                  </div>

                  {/* Final Sale Price */}
                  <div className="rounded-2xl bg-[#0F1E3A] p-4 text-white">
                    <div className="flex justify-between text-xs text-slate-300">
                      <span>المجموع الفرعي:</span>
                      <span className="tabular-nums">{formatEGP(pricing.rawSubtotalPiasters)}</span>
                    </div>
                    {pricing.discountPiasters > 0 && (
                      <div className="mt-1 flex justify-between text-xs text-orange-300">
                        <span>الخصم:</span>
                        <span className="tabular-nums">-{formatEGP(pricing.discountPiasters)}</span>
                      </div>
                    )}
                    <div className="mt-2 flex items-baseline justify-between border-t border-white/15 pt-2">
                      <span className="text-sm font-bold">السعر النهائي:</span>
                      <span className="text-2xl font-extrabold text-orange-400 tabular-nums">
                        {formatEGP(pricing.totalPiasters)}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-1 text-[10px] text-slate-300">
                      <Sparkles className="h-3 w-3 text-orange-400" />
                      يتم تثبيت الأسعار داخل الطلب فور الحفظ
                    </div>
                  </div>

                  <button
                    onClick={handleCheckout}
                    disabled={checkingOut || activeBasket.items.length === 0}
                    className="fluent-btn-accent w-full py-3 text-sm"
                  >
                    <CheckCircle2 className="h-4.5 w-4.5" />
                    {checkingOut ? "جاري حفظ الطلب والفاتورة..." : "حفظ كطلب وإصدار فاتورة بيع"}
                  </button>
                </>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* Add Book/Part Picker Modal */}
      <Modal open={pickerOpen} onClose={() => setPickerOpen(false)} title="إضافة كتاب أو جزء أو عمل مخصص" maxWidth="max-w-2xl">
        <div className="space-y-4">
          {/* Quick custom job */}
          <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3 dark:border-blue-900 dark:bg-blue-950/30">
            <div className="mb-2 text-xs font-bold text-blue-800 dark:text-blue-300">
              طباعة سريعة / ملف خارجي (بإدخال عدد الصفحات)
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="وصف الملف (مثال: ملزمة مراجعة)"
                className="fluent-input flex-1 text-xs"
              />
              <input
                type="number"
                min={1}
                value={customPages}
                onChange={(e) => setCustomPages(e.target.value)}
                className="fluent-input w-24 text-xs tabular-nums"
                placeholder="الصفحات"
              />
              <button
                onClick={() => {
                  if (!customTitle.trim()) return;
                  addItem({ titleSnapshot: customTitle.trim(), pageCount: Number(customPages) || 1 });
                  setCustomTitle("");
                }}
                className="fluent-btn-primary text-xs"
              >
                إضافة
              </button>
            </div>
          </div>

          <div className="max-h-96 space-y-2 overflow-y-auto">
            {books.map((b) => (
              <div key={b.id} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold">{b.title} ({b.pageCount} ص)</span>
                  <button onClick={() => addItem({ bookId: b.id })} className="fluent-btn-accent px-2.5 py-1 text-[11px]">
                    + الكتاب كاملاً
                  </button>
                </div>
                {b.parts.length > 0 && (
                  <div className="mt-2 space-y-1 border-t border-slate-100 pt-2 dark:border-slate-800">
                    {b.parts.map((p) => (
                      <div key={p.id} className="flex items-center justify-between text-[11px] text-slate-500">
                        <span>↳ {p.title} ({p.pageCount} ص)</span>
                        <button
                          onClick={() => addItem({ bookId: b.id, partId: p.id })}
                          className="font-bold text-blue-600 hover:underline"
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
        </div>
      </Modal>
    </div>
  );
}
